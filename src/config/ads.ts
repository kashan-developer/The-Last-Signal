/**
 * AdMob configuration.
 *
 * WHERE TO PASTE YOUR REAL IDS: create `.env.production` (never commit it) from `.env.example`:
 *   VITE_ADMOB_APP_ID=ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY      (also goes in android/app/src/main/res/values/strings.xml via the release workflow)
 *   VITE_ADMOB_REWARDED_ID=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
 *   VITE_ADMOB_INTERSTITIAL_ID=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
 *   VITE_ADMOB_BANNER_ID=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
 *   VITE_ADS_TEST_MODE=false
 * Without them the game uses Google's official public TEST ids below.
 * See docs/ADMOB_SETUP.md.
 */
export const GOOGLE_TEST_IDS = {
  appId: 'ca-app-pub-3940256099942544~3347511713',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  banner: 'ca-app-pub-3940256099942544/6300978111',
} as const;

const env = import.meta.env;
const testMode = (env.VITE_ADS_TEST_MODE ?? 'true') !== 'false';

export const AD_CONFIG = {
  enabled: (env.VITE_ADS_ENABLED ?? 'true') !== 'false',
  testMode,
  appId: testMode ? GOOGLE_TEST_IDS.appId : (env.VITE_ADMOB_APP_ID ?? ''),
  rewardedId: testMode ? GOOGLE_TEST_IDS.rewarded : (env.VITE_ADMOB_REWARDED_ID ?? ''),
  interstitialId: testMode ? GOOGLE_TEST_IDS.interstitial : (env.VITE_ADMOB_INTERSTITIAL_ID ?? ''),
  bannerId: testMode ? GOOGLE_TEST_IDS.banner : (env.VITE_ADMOB_BANNER_ID ?? ''),
  bannerEnabled: false, // banners stay off by default; only shown on non-gameplay screens if enabled
  /** Interstitials only after chapter-complete screens, at most every N completed chapters. */
  interstitialEveryNChapters: 2,
  interstitialMinIntervalSec: 240,
  rewardedCooldownSec: 45,
  maxRewardedPerSession: 12,
  loadTimeoutMs: 10000,
  retryBaseMs: 4000,
  retryMaxMs: 120000,
  rewards: {
    retryCheckpoint: { health: 100, battery: 1 },
    extraBattery: { item: 'battery', count: 1 },
    medicalSupply: { item: 'medkit', count: 1 },
    puzzleHint: { hints: 1 },
    chapterBonus: { cosmetic: true },
    bonusCosmetic: { cosmetic: true },
  },
  /** Treat users as under the age of consent / child-directed? Keep false only if your audience is 13+/16+ (see docs/PRIVACY_AND_DATA_SAFETY.md). */
  tagForChildDirectedTreatment: false,
  tagForUnderAgeOfConsent: false,
  maxAdContentRating: 'T' as 'G' | 'PG' | 'T' | 'MA',
};

export type RewardPlacement = keyof typeof AD_CONFIG.rewards;
