# Android build (Capacitor)

- Package: `com.thelastsignal.game` · versionName 1.0.0 / versionCode 1 (overridable via `VERSION_NAME` / `VERSION_CODE`)
- Landscape (`sensorLandscape`), GLES 3 required (WebGL 2), hardware acceleration on.
- minSdk 26, compile/target SDK 37 (Capacitor 9 defaults; Play requires target ≥ 36 as of Dec 2026).

## Local build
Requirements: **Node 24+** (Capacitor 9 CLI refuses older Node), JDK 21, Android SDK (Android Studio).
```bash
npm ci
```
```bash
npm run build
```
```bash
npx cap sync android
```
```bash
cd android && ./gradlew assembleDebug
```
APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Install with `adb install -r`.

## Signed release (local)
Create `android/keystore.properties` (git-ignored):
```
storeFile=/absolute/path/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```
then `./gradlew bundleRelease`. In CI the same values come from GitHub Secrets (see `.github/workflows/android-release-aab.yml`).

## Status in this repository
The Android project was generated with `cap add android` and configured (manifest, signing, AdMob placeholder).
**No APK/AAB has been built in this development environment** (no Android SDK here). The GitHub Actions
workflows are written to build them, but they have not been run yet — check the first run's logs.
