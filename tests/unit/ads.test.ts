import { describe, expect, it, vi } from 'vitest';
import { AdManager, type AdProvider } from '../../src/monetization/AdManager';
import { AD_CONFIG, GOOGLE_TEST_IDS } from '../../src/config/ads';

function mockProvider(over: Partial<AdProvider> = {}): AdProvider & { shows: number } {
  const p = {
    name: 'mock', shows: 0,
    init: async () => {}, requestConsent: async () => ({ canRequestAds: true, status: 'OBTAINED', privacyOptionsRequired: false }), showPrivacyOptions: async () => {},
    loadRewarded: async () => {}, showRewarded: async () => { p.shows++; return true; }, loadInterstitial: async () => {}, showInterstitial: async () => {},
    ...over,
  };
  return p;
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('AdManager', () => {
  it('uses Google test ids by default', () => {
    expect(AD_CONFIG.testMode).toBe(true);
    expect(AD_CONFIG.rewardedId).toBe(GOOGLE_TEST_IDS.rewarded);
  });
  it('grants a reward only when the SDK confirms it, then enforces the cooldown', async () => {
    let t = 1_000_000; const am = new AdManager(mockProvider(), () => t);
    await am.init(); await flush();
    expect(am.canOfferReward()).toBe(true);
    const rewarded = vi.fn(); am.on('rewarded', rewarded);
    expect(await am.showRewarded('extraBattery')).toBe(true);
    expect(rewarded).toHaveBeenCalledTimes(1);
    await flush();
    expect(am.canOfferReward()).toBe(false); // cooldown
    t += AD_CONFIG.rewardedCooldownSec * 1000 + 1;
    expect(am.canOfferReward()).toBe(true);
  });
  it('does not grant when the user closes early', async () => {
    const am = new AdManager(mockProvider({ showRewarded: async () => false }));
    await am.init(); await flush();
    const rewarded = vi.fn(); am.on('rewarded', rewarded);
    expect(await am.showRewarded('puzzleHint')).toBe(false);
    expect(rewarded).not.toHaveBeenCalled();
  });
  it('requests no ads without consent', async () => {
    const load = vi.fn(async () => {});
    const am = new AdManager(mockProvider({ requestConsent: async () => ({ canRequestAds: false, status: 'REQUIRED', privacyOptionsRequired: true }), loadRewarded: load }));
    await am.init(); await flush();
    expect(load).not.toHaveBeenCalled();
    expect(am.canOfferReward()).toBe(false);
  });
  it('caps interstitials to every N chapters and respects Remove Ads', async () => {
    let t = 1e9; const show = vi.fn(async () => {});
    const am = new AdManager(mockProvider({ showInterstitial: show }), () => t);
    await am.init(); await flush();
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) { results.push(await am.maybeShowInterstitialAfterChapter()); await flush(); t += 10 * 60 * 1000; }
    expect(results.filter(Boolean).length).toBe(Math.floor(4 / AD_CONFIG.interstitialEveryNChapters));
    am.noInterstitials = true; t += 1e7;
    expect(await am.maybeShowInterstitialAfterChapter()).toBe(false);
    expect(await am.maybeShowInterstitialAfterChapter()).toBe(false);
  });
  it('is fully inert without a provider (offline / no ads)', async () => {
    const am = new AdManager(null);
    await am.init();
    expect(am.canOfferReward()).toBe(false);
    expect(await am.showRewarded('extraBattery')).toBe(false);
    expect(await am.maybeShowInterstitialAfterChapter()).toBe(false);
  });
});
