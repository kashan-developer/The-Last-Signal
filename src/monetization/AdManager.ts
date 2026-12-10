import { AD_CONFIG, GOOGLE_TEST_IDS, type RewardPlacement } from '../config/ads';
import { Emitter } from '../utils/events';

export type AdEvents = {
  showing: { kind: 'rewarded' | 'interstitial' };
  closed: { kind: 'rewarded' | 'interstitial' };
  rewarded: { placement: RewardPlacement };
  availability: { rewarded: boolean; interstitial: boolean };
  error: { kind: string; message: string };
};

export interface ConsentResult { canRequestAds: boolean; status: string; privacyOptionsRequired: boolean; }

/** Provider abstraction: native AdMob on Android, a dev simulator on web dev builds, or none. */
export interface AdProvider {
  readonly name: string;
  init(): Promise<void>;
  requestConsent(): Promise<ConsentResult>;
  showPrivacyOptions(): Promise<void>;
  loadRewarded(): Promise<void>;
  /** resolves with true ONLY when the SDK's reward callback fired */
  showRewarded(): Promise<boolean>;
  loadInterstitial(): Promise<void>;
  showInterstitial(): Promise<void>;
  showBanner?(): Promise<void>;
  hideBanner?(): Promise<void>;
}

export class AdUnavailableError extends Error {}

const withTimeout = <T>(p: Promise<T>, ms: number, label: string) => new Promise<T>((res, rej) => {
  const t = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms);
  p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
});

/**
 * Central ad controller.
 * - consent first (Google UMP via the plugin); no ad requests until `canRequestAds`
 * - preloads one rewarded + one interstitial; exponential backoff on load failure
 * - rewarded ads are always opt-in; rewards are granted only after the SDK's reward callback,
 *   once per show (duplicate callbacks ignored), with cooldown and per-session caps
 * - interstitials only at natural breaks (caller decides) with frequency caps; never if the player
 *   owns "Remove Forced Ads"
 * - pauses game + audio while an ad is on screen; everything keeps working offline / without ads
 */
export class AdManager extends Emitter<AdEvents> {
  rewardedReady = false;
  interstitialReady = false;
  consent: ConsentResult = { canRequestAds: false, status: 'UNKNOWN', privacyOptionsRequired: false };
  private initialized = false;
  private loadingRewarded = false;
  private loadingInterstitial = false;
  private rewardedRetry = 0;
  private interstitialRetry = 0;
  private lastRewardedAt = 0;
  private lastInterstitialAt = 0;
  private rewardedThisSession = 0;
  private chaptersSinceInterstitial = 0;
  private showing = false;
  private timers: number[] = [];
  noInterstitials = false; // premium entitlement
  offline = false;

  constructor(public provider: AdProvider | null, private now: () => number = () => Date.now()) { super(); }

  get enabled() { return AD_CONFIG.enabled && !!this.provider; }
  get isShowing() { return this.showing; }

  async init(): Promise<void> {
    if (!this.enabled || this.initialized) return;
    this.validateConfig();
    try {
      await this.provider!.init();
      this.consent = await this.provider!.requestConsent();
      this.initialized = true;
      if (this.consent.canRequestAds) { void this.loadRewarded(); void this.loadInterstitial(); }
    } catch (e) { this.emit('error', { kind: 'init', message: String(e) }); }
  }

  /** Refuse to run a production build with test ids, or a test build with missing ids. */
  validateConfig(): void {
    const ids = [AD_CONFIG.rewardedId, AD_CONFIG.interstitialId];
    if (!AD_CONFIG.testMode) {
      if (ids.some((id) => !id || !id.startsWith('ca-app-pub-'))) throw new Error('[ads] production mode requires real AdMob unit ids (see docs/ADMOB_SETUP.md)');
      if (ids.some((id) => Object.values(GOOGLE_TEST_IDS).includes(id as never))) throw new Error('[ads] production mode is using Google TEST ids');
    }
  }

  async showPrivacyOptions(): Promise<void> { await this.provider?.showPrivacyOptions(); }
  async refreshConsent(): Promise<void> { if (this.provider) { this.consent = await this.provider.requestConsent(); if (this.consent.canRequestAds) { void this.loadRewarded(); void this.loadInterstitial(); } } }

  private backoff(n: number): number { return Math.min(AD_CONFIG.retryMaxMs, AD_CONFIG.retryBaseMs * 2 ** n); }

  async loadRewarded(): Promise<void> {
    if (!this.enabled || !this.consent.canRequestAds || this.rewardedReady || this.loadingRewarded) return;
    this.loadingRewarded = true;
    try {
      await withTimeout(this.provider!.loadRewarded(), AD_CONFIG.loadTimeoutMs, 'rewarded load');
      this.rewardedReady = true; this.rewardedRetry = 0;
    } catch (e) {
      this.rewardedReady = false;
      this.emit('error', { kind: 'rewarded-load', message: String(e) });
      const delay = this.backoff(this.rewardedRetry++);
      this.timers.push(window.setTimeout(() => void this.loadRewarded(), delay));
    } finally { this.loadingRewarded = false; this.emitAvailability(); }
  }

  async loadInterstitial(): Promise<void> {
    if (!this.enabled || !this.consent.canRequestAds || this.interstitialReady || this.loadingInterstitial || this.noInterstitials) return;
    this.loadingInterstitial = true;
    try {
      await withTimeout(this.provider!.loadInterstitial(), AD_CONFIG.loadTimeoutMs, 'interstitial load');
      this.interstitialReady = true; this.interstitialRetry = 0;
    } catch (e) {
      this.interstitialReady = false;
      this.emit('error', { kind: 'interstitial-load', message: String(e) });
      this.timers.push(window.setTimeout(() => void this.loadInterstitial(), this.backoff(this.interstitialRetry++)));
    } finally { this.loadingInterstitial = false; this.emitAvailability(); }
  }

  private emitAvailability() { this.emit('availability', { rewarded: this.canOfferReward(), interstitial: this.interstitialReady }); }

  /** Should the UI show an optional "watch an ad for X" button right now? */
  canOfferReward(): boolean {
    if (!this.enabled || !this.rewardedReady || this.showing) return false;
    if (this.rewardedThisSession >= AD_CONFIG.maxRewardedPerSession) return false;
    return this.now() - this.lastRewardedAt >= AD_CONFIG.rewardedCooldownSec * 1000;
  }

  /**
   * Show a rewarded ad. Returns true only if the SDK confirmed the reward. The caller grants the
   * reward; the `rewarded` event also fires exactly once per successful show.
   */
  async showRewarded(placement: RewardPlacement): Promise<boolean> {
    if (!this.canOfferReward()) return false;
    this.showing = true; this.rewardedReady = false;
    this.emit('showing', { kind: 'rewarded' });
    let granted = false;
    try {
      granted = (await this.provider!.showRewarded()) === true;
    } catch (e) {
      this.emit('error', { kind: 'rewarded-show', message: String(e) });
      granted = false;
    } finally {
      this.showing = false;
      this.emit('closed', { kind: 'rewarded' });
      void this.loadRewarded();
    }
    if (granted) {
      this.lastRewardedAt = this.now(); this.rewardedThisSession++;
      this.emit('rewarded', { placement });
    }
    return granted;
  }

  /** Call when a chapter-complete screen is dismissed. Shows an interstitial only if caps allow. */
  async maybeShowInterstitialAfterChapter(): Promise<boolean> {
    this.chaptersSinceInterstitial++;
    if (!this.enabled || this.noInterstitials || !this.interstitialReady || this.showing) return false;
    if (this.chaptersSinceInterstitial < AD_CONFIG.interstitialEveryNChapters) return false;
    if (this.now() - this.lastInterstitialAt < AD_CONFIG.interstitialMinIntervalSec * 1000) return false;
    this.showing = true; this.interstitialReady = false;
    this.emit('showing', { kind: 'interstitial' });
    try { await this.provider!.showInterstitial(); this.lastInterstitialAt = this.now(); this.chaptersSinceInterstitial = 0; return true; }
    catch (e) { this.emit('error', { kind: 'interstitial-show', message: String(e) }); return false; }
    finally { this.showing = false; this.emit('closed', { kind: 'interstitial' }); void this.loadInterstitial(); }
  }

  dispose(): void { this.timers.forEach(clearTimeout); this.timers = []; }
}
