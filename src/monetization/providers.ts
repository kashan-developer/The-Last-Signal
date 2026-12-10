import type { AdProvider, ConsentResult } from './AdManager';
import { AD_CONFIG } from '../config/ads';
import { h } from '../utils/dom';

/**
 * Native Google AdMob via @capacitor-community/admob (Android). Imported lazily so the web bundle
 * never touches the plugin. Rewards resolve true ONLY from the SDK's onRewardedVideoAdReward event.
 */
export class NativeAdMobProvider implements AdProvider {
  readonly name = 'admob-native';
  private mod!: typeof import('@capacitor-community/admob');

  async init(): Promise<void> {
    this.mod = await import('@capacitor-community/admob');
    const ratingMap = { G: 'General', PG: 'ParentalGuidance', T: 'Teen', MA: 'MatureAudience' } as const;
    await this.mod.AdMob.initialize({
      initializeForTesting: AD_CONFIG.testMode,
      tagForChildDirectedTreatment: AD_CONFIG.tagForChildDirectedTreatment,
      tagForUnderAgeOfConsent: AD_CONFIG.tagForUnderAgeOfConsent,
      maxAdContentRating: ratingMap[AD_CONFIG.maxAdContentRating] as never,
    });
  }

  async requestConsent(): Promise<ConsentResult> {
    const { AdMob, AdmobConsentStatus } = this.mod;
    let info = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: AD_CONFIG.tagForUnderAgeOfConsent });
    if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
    return { canRequestAds: info.canRequestAds, status: info.status, privacyOptionsRequired: info.privacyOptionsRequirementStatus === ('REQUIRED' as typeof info.privacyOptionsRequirementStatus) };
  }

  async showPrivacyOptions(): Promise<void> { await this.mod.AdMob.showPrivacyOptionsForm(); }

  async loadRewarded(): Promise<void> { await this.mod.AdMob.prepareRewardVideoAd({ adId: AD_CONFIG.rewardedId, isTesting: AD_CONFIG.testMode, immersiveMode: true }); }

  async showRewarded(): Promise<boolean> {
    const { AdMob, RewardAdPluginEvents } = this.mod;
    let rewarded = false;
    const handles = [
      await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { rewarded = true; }),
    ];
    try {
      const dismissed = new Promise<void>((res) => { void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => res()).then((hd) => handles.push(hd)); void AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => res()).then((hd) => handles.push(hd)); });
      await AdMob.showRewardVideoAd();
      await dismissed;
      return rewarded;
    } finally { handles.forEach((hd) => void hd.remove()); }
  }

  async loadInterstitial(): Promise<void> { await this.mod.AdMob.prepareInterstitial({ adId: AD_CONFIG.interstitialId, isTesting: AD_CONFIG.testMode, immersiveMode: true }); }

  async showInterstitial(): Promise<void> {
    const { AdMob, InterstitialAdPluginEvents } = this.mod;
    const handles: { remove: () => Promise<void> }[] = [];
    try {
      const closed = new Promise<void>((res) => { void AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => res()).then((hd) => handles.push(hd)); void AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => res()).then((hd) => handles.push(hd)); });
      await AdMob.showInterstitial();
      await closed;
    } finally { handles.forEach((hd) => void hd.remove()); }
  }

  async showBanner(): Promise<void> {
    const { AdMob, BannerAdPosition, BannerAdSize } = this.mod;
    await AdMob.showBanner({ adId: AD_CONFIG.bannerId, isTesting: AD_CONFIG.testMode, position: BannerAdPosition.BOTTOM_CENTER, adSize: BannerAdSize.ADAPTIVE_BANNER, margin: 0 });
  }
  async hideBanner(): Promise<void> { await this.mod.AdMob.hideBanner().catch(() => {}); }
}

/**
 * DEVELOPMENT/E2E ONLY: simulates the ad lifecycle in the browser so flows (pause, reward, dedupe,
 * cooldown) can be tested without the native SDK. Clearly labelled; never used in production builds.
 */
export class SimulatedAdProvider implements AdProvider {
  readonly name = 'simulated-dev';
  failNextLoad = false;
  skipReward = false;
  durationMs = 2500;
  async init(): Promise<void> {}
  async requestConsent(): Promise<ConsentResult> { return { canRequestAds: true, status: 'NOT_REQUIRED', privacyOptionsRequired: false }; }
  async showPrivacyOptions(): Promise<void> { alert('Simulated privacy options form (native builds show Google UMP).'); }
  async loadRewarded(): Promise<void> { await new Promise((r) => setTimeout(r, 300)); if (this.failNextLoad) { this.failNextLoad = false; throw new Error('simulated no-fill'); } }
  async loadInterstitial(): Promise<void> { await new Promise((r) => setTimeout(r, 300)); }
  private overlay(label: string, canClose: boolean): Promise<boolean> {
    return new Promise((res) => {
      let finished = false;
      const el = h('div', { class: 'ad-overlay', 'data-testid': 'sim-ad' }, h('div', { class: 'kicker' }, 'Simulated test ad — development build only'), h('h2', { style: 'font-weight:400' }, label));
      const btn = h('button', { class: 'btn', 'data-testid': 'sim-ad-close', onclick: () => { el.remove(); res(finished); } }, 'Close');
      void canClose; btn.textContent = 'Close (no reward yet)';
      el.append(btn); document.getElementById('ui')!.append(el);
      setTimeout(() => { finished = true; btn.disabled = false; btn.textContent = 'Close (reward earned)'; }, this.durationMs);
    });
  }
  async showRewarded(): Promise<boolean> { const watched = await this.overlay('Rewarded video', false); return watched && !this.skipReward; }
  async showInterstitial(): Promise<void> { await this.overlay('Interstitial', true); }
}
