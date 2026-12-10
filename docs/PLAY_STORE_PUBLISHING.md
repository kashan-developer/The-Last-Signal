# Publishing on Google Play

Requirements below were checked against Google's documentation in **December 2026**. Re-check before each release —
Play policies change. Nothing here has been submitted; publishing requires your own Play Console account and your
explicit action.

| Requirement | Status in this project | Source |
|---|---|---|
| New apps/updates must target **Android 16 (API 36)** or higher (enforced from 31 Aug 2026) | `targetSdkVersion = 37` (Capacitor 9 template) ✔ | https://developer.android.com/google/play/requirements/target-sdk · https://support.google.com/googleplay/android-developer/answer/11926878 |
| **16 KB memory page size** support for apps targeting Android 15+ (current docs: updates blocked from 1 Feb 2027 if unsupported) | No NDK code of our own; Capacitor/AdMob are Java/Kotlin + Google SDK. **Verify** with Play Console → App bundle explorer after first upload | https://developer.android.com/guide/practices/page-sizes |
| New **personal** developer accounts (created after 13 Nov 2023): **closed test with ≥12 testers opted in for 14 continuous days** before production access | You must recruit real testers (never paid fake installs) | https://support.google.com/googleplay/android-developer/answer/14151465 |
| Android App Bundle (AAB) | `android-release-aab.yml` builds a signed AAB | — |
| Play App Signing | Enroll; keep your **upload key** in GitHub Secrets only | — |
| Privacy policy URL | `website/privacy.html` template (fill TODOs, host it) | — |
| Data safety form | See table below | — |
| Content rating (IARC questionnaire) | Mild horror themes, no gore, no purchases of random items | — |
| Ads declaration | "Contains ads": **Yes** | — |
| Target audience | Not designed for children (set 13+ or 16+ as you decide) | — |

## Step by step
1. Create a Play Console developer account (one-time fee; currently US$25 — confirm at sign-up). Verify identity.
2. Create app → name "The Last Signal", default language, **Game**, Free, accept declarations (you do this yourself).
3. Generate an upload keystore locally (never commit it):
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```
   Add GitHub Secrets: `ANDROID_KEYSTORE_BASE64` (`base64 -w0 upload.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
4. Run **Actions → android-release-aab** (version 1.0.0 / code 1, production_ads=false for testing tracks).
5. Play Console → Testing → **Internal testing** → upload the AAB. Install via the tester link; play through all chapters.
6. **Closed testing**: create a track, add ≥12 testers by email list/Google Group, keep them opted in 14 days. Fix crashes from Android vitals.
7. Fill **Store listing** (texts in `publishing-assets/listing.md`, graphics in `publishing-assets/`), **Data safety**, **Content rating**, **Ads**, **Target audience**, **App access** (no login needed).
8. Apply for production access, then roll out to production (staged rollout 10–20% recommended).

## Data safety (draft — confirm against your final configuration)
| Data | Collected? | Notes |
|---|---|---|
| Device or other IDs (advertising ID) | Yes, by Google AdMob SDK | Advertising, fraud prevention, analytics (by Google). Shared with Google. |
| App interactions / diagnostics | Only if you enable analytics **and** the user consents | Off by default |
| Location (approximate, IP-derived) | By AdMob for ad serving | Not requested by the app |
| Personal info, contacts, photos, files, messages | No | — |
| Purchase history | Only if IAP enabled | Processed by Google Play |
Data is encrypted in transit (HTTPS). Users can delete local data in-app (Settings → Reset progress).

## Store graphics
| Asset | Size | File |
|---|---|---|
| App icon | 512×512 PNG | publishing-assets/icon-512.png |
| Feature graphic | 1024×500 | publishing-assets/feature-graphic-1024x500.png |
| Phone screenshots | 16:9 landscape, min 320 px side | publishing-assets/screenshots/ (captured from the real game) |

Regenerate them from the running game (no mock-ups):
```
npx vite --mode e2e --port 5173        # terminal 1
npm run store:graphics                 # terminal 2 (add --graphics-only to remake only icon + feature graphic)
npm run android:icons                  # launcher icons + splash from the same branding SVGs
```
The checked-in captures come from a software renderer; re-capture on a machine with a GPU (`--preset=high`)
for the final listing. Check the current size and count rules in Play Console before uploading.
