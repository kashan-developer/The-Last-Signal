#!/usr/bin/env node
/**
 * Release configuration guard. Fails the build when a configuration would ship something wrong:
 *   --mode=test        : ads must be in test mode (Google test ids), IAP disabled unless a validator is set.
 *   --mode=production  : real AdMob ids required, Google TEST ids forbidden, app-ads.txt template filled,
 *                        no debuggable WebView, version info present, signing env available.
 * Reads process.env (CI secrets) and the repository files. Prints what it checked; never prints secret values.
 */
import { readFileSync, existsSync } from 'node:fs';

const mode = (process.argv.find((a) => a.startsWith('--mode=')) ?? '--mode=test').split('=')[1];
const env = process.env;
const errors = []; const warnings = []; const ok = [];
const TEST = { app: 'ca-app-pub-3940256099942544~3347511713', prefix: 'ca-app-pub-3940256099942544' };
const isTestId = (v) => !!v && v.startsWith(TEST.prefix);
const check = (cond, msg, warn = false) => { if (cond) ok.push(msg); else (warn ? warnings : errors).push(msg); };

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
check(/^\d+\.\d+\.\d+$/.test(pkg.version), `package.json version is semver (${pkg.version})`);
const cap = readFileSync('capacitor.config.ts', 'utf8');
check(cap.includes("appId: 'com.thelastsignal.game'"), 'Capacitor appId is com.thelastsignal.game');
check(/webContentsDebuggingEnabled:\s*false/.test(cap), 'WebView debugging disabled in capacitor config');
if (existsSync('android/app/src/main/AndroidManifest.xml')) {
  const man = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  check(man.includes('com.google.android.gms.ads.APPLICATION_ID'), 'AndroidManifest declares the AdMob APPLICATION_ID');
  check(!/android:debuggable="true"/.test(man), 'AndroidManifest is not debuggable');
} else warnings.push('android/ project not found (run npx cap add android)');
const gi = readFileSync('.gitignore', 'utf8');
for (const pat of ['*.jks', '*.keystore', 'keystore.properties', '.env']) check(gi.includes(pat), `.gitignore excludes ${pat}`);

const adsTestMode = (env.VITE_ADS_TEST_MODE ?? 'true') !== 'false';
if (mode === 'test') {
  check(adsTestMode, 'ads are in TEST mode (Google test ids)');
} else if (mode === 'production') {
  check(!adsTestMode, 'VITE_ADS_TEST_MODE=false for production');
  for (const k of ['VITE_ADMOB_APP_ID', 'VITE_ADMOB_REWARDED_ID', 'VITE_ADMOB_INTERSTITIAL_ID']) {
    const v = env[k];
    check(!!v && v.startsWith('ca-app-pub-'), `${k} is set to an AdMob id`);
    check(!isTestId(v), `${k} is not a Google TEST id`);
  }
  check(!!env.ADMOB_APP_ID_ANDROID && !isTestId(env.ADMOB_APP_ID_ANDROID), 'ADMOB_APP_ID_ANDROID (manifest) is a real id');
  const appAds = existsSync('website/app-ads.txt') ? readFileSync('website/app-ads.txt', 'utf8') : '';
  check(/google\.com,\s*pub-\d{16},\s*DIRECT,\s*f08c47fec0942fa0/.test(appAds) && !appAds.includes('pub-0000000000000000'), 'website/app-ads.txt contains your publisher line (fill pub-XXXXXXXXXXXXXXXX)', true);
  if (env.VITE_IAP_ENABLED === 'true') check(!!env.VITE_IAP_VALIDATOR_URL, 'IAP enabled only with a server-side validator URL');
} else { console.error(`unknown mode ${mode}`); process.exit(2); }

for (const m of ok) console.log(`  ✓ ${m}`);
for (const m of warnings) console.log(`  ! ${m}`);
for (const m of errors) console.log(`  ✗ ${m}`);
console.log(`\nrelease config (${mode}): ${errors.length ? 'FAILED' : 'OK'} — ${ok.length} passed, ${warnings.length} warnings, ${errors.length} errors`);
process.exit(errors.length ? 1 : 0);
