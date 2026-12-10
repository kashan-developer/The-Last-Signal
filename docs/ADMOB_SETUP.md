# AdMob setup

The game ships with **Google's official test ids** and `VITE_ADS_TEST_MODE=true`. Real ads are never requested
until you configure your own ids and build with test mode off. During development and automated tests, ads come
from `SimulatedAdProvider` (web) or Google test units (Android) — **never click live ads yourself**.

## Integration (already implemented)
- Plugin: `@capacitor-community/admob` 9.x (`src/monetization/providers.ts` → `NativeAdMobProvider`).
- Controller: `src/monetization/AdManager.ts` — consent first (UMP), preloads, timeout + exponential backoff,
  rewarded cooldown/caps, interstitial caps (every 2 chapters, ≥4 min apart), never during gameplay,
  reward granted only on the SDK reward callback, game/audio paused while an ad shows, fully inert offline.
- Placements (`src/config/ads.ts`): rewarded — battery refill, medkit, extra hint, retry from checkpoint with
  full health; interstitial — after the chapter-complete screen; banner — off.
- Privacy options entry point: Settings → Privacy → "Ad privacy options" (UMP privacy options form).

## Go live
1. Create an AdMob account, add the Android app (after it exists on Play, link it).
2. Create ad units: **Rewarded** and **Interstitial**. Copy the App ID (`ca-app-pub-…~…`) and unit ids (`…/…`).
3. AdMob → Privacy & messaging → create a **GDPR consent message** (and US state regulations message if relevant) for the app. The game calls UMP automatically.
4. Add GitHub Secrets: `VITE_ADMOB_APP_ID_ANDROID`, `VITE_ADMOB_REWARDED_ID`, `VITE_ADMOB_INTERSTITIAL_ID`.
5. Fill `website/app-ads.txt` with your `pub-` id and host it at the root of your Play "Website" domain.
6. Run android-release-aab with **production_ads = true**. `scripts/validate-release-config.mjs --mode=production` refuses to build if any id is missing or a Google test id.
7. Test the production build on your own device only with your device registered as a **test device** in AdMob (Settings → Test devices) so you never generate invalid traffic.

## Policy notes
- Rewarded ads are always optional and clearly labelled with the reward before showing.
- No ads during cinematics, puzzles or combat-like moments; interstitials only at chapter breaks.
- "Remove Forced Ads" purchase (when IAP is enabled) disables interstitials; rewarded stays optional.
