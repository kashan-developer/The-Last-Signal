# Implementation status — The Last Signal 1.0.0

Last updated: 2026-12-10. This file lists what was **actually run** and its result, and what was **not**
verified. Nothing here should be read as a claim beyond what is written.

## Verified (executed in the development container)

| Check | Command | Result |
|---|---|---|
| TypeScript (strict) | `npm run typecheck` | clean, 0 errors |
| Unit tests (Vitest) | `npm test` | **39 / 39 passed** (save/migrations/corruption, puzzles + layout solutions, story wiring audit, missions, ads caps/consent with a mock provider, settings) |
| Production web build | `npm run build` | succeeds; Babylon chunk 7.58 MB (1.67 MB gzip) — size warning only |
| Release-config guard | `node scripts/validate-release-config.mjs` | test mode passes; production mode **fails as intended** without real AdMob ids |
| E2E (Playwright, Chromium + SwiftShader) | `npm run test:e2e` in GitHub Actions (`test.yml`) | **6 / 6 passed** (run 48616884505). The first CI run failed 3/6 and exposed two real bugs (consent popup race, wrong car-door id), both fixed |
| Debug APK | GitHub Actions `android-apk.yml` | **builds** (run 48616884732); artifact `the-last-signal-debug-apk` (~70 MB). Not yet installed on a phone |
| Every chapter loads | scripted headless loads of chapters 1–5 | all reach `playing` with no page errors |
| Visual review | headless screenshots (software GL, low preset) of every chapter | terrain, roads, buildings, interiors, screens and lighting render; issues found were fixed (terrain winding, light falloff, emissive screens, a mis-scaled shelf model) |
| Store screenshots | `node scripts/capture-store-assets.mjs` | 7 real captures + 512 icon + 1024×500 feature graphic produced (software renderer: dark, the tower in 06 barely visible — re-capture on a GPU) |
| Android launcher icons / splash | `node scripts/android-icons.mjs` | generated from the original branding SVGs |
| Capacitor Android project | `cap add android` / `cap sync android` (via Node 24) | project generated and synced; 6 plugins detected |

## Not verified / not done

- **The debug APK has not been installed on a real device** yet. The signed release **AAB has never been built**
  (`android-release-aab.yml` needs the keystore secrets first).
- **Native AdMob / UMP / Play Billing never executed on a device.** Only the simulated provider (E2E) and
  a mock (unit tests) ran. Ads stay on Google test ids; billing is disabled until real products exist.
- **Performance on real phones is unmeasured.** All rendering checks used a software renderer (~1–15 fps),
  which says nothing about device frame rate.
- **No full playthrough by a human.** Story wiring is checked by the audit test and per-chapter loads; each puzzle's
  logic is unit-tested; but the five chapters have not been played end to end, so pacing, difficulty and
  softlocks need a manual pass.

## Placeholders (honest list)

- Characters (Lena, Tomas, sleepers, silhouettes) are **simple capsule / silhouette stand-ins**, not character models.
- The player's car and all buildings are **procedural geometry** with CC0 PBR textures — not authored models.
- **All audio is synthesized** by `scripts/generate-audio.mjs` (original, no third-party audio). There is **no voice acting**; dialogue is subtitles.
- Store screenshots come from the software renderer at reduced quality; re-capture on a real GPU before publishing.
- Website pages and the Play listing contain explicit `TODO` fields for business details that only the owner can supply.

## Known issues

- `npm audit` (dev dependencies only) reports 1 high-severity advisory in `tar` pulled in by the Capacitor CLI;
  production dependencies report 0. Not in the shipped app.
- Bundle size: Babylon.js is not tree-shaken further; ~1.7 MB gzip JS + ~69 MB assets (models 41 MB, textures 14 MB,
  audio 8.7 MB, HDRIs 5 MB). Play's AAB limit is fine, but first launch on slow devices should be measured.
- Some interiors (chapter 3 bunker without power) are intentionally very dark; tune after device testing.

## Exact continuation steps

1. Download the `the-last-signal-debug-apk` artifact from the latest `android-apk` run and install it on a phone.
2. (Optional) Merge the branch into `main` if you want a conventional default branch.
3. Play through all chapters on the device; note FPS (Settings → show FPS) and adjust presets in
   `src/config/graphics.ts` / `src/rendering/GraphicsManager.ts`.
4. Create the upload keystore locally (see `docs/ANDROID_BUILD.md`), add the four `ANDROID_*` GitHub Secrets,
   run `android-release-aab.yml` with test ads, upload to Play internal testing.
5. Fill every `TODO` in `website/` and `publishing-assets/listing.md`, host the website, then follow
   `docs/PLAY_STORE_PUBLISHING.md` (closed test with 12 testers for 14 days for new personal accounts).
6. Only after AdMob approval: put real ids in GitHub Secrets and run the release workflow with `production_ads`.
