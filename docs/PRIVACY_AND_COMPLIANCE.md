# Privacy & compliance

- No accounts; saves/settings stay on device (localStorage + IndexedDB mirror). "Reset progress" deletes them.
- First run shows a plain-language notice; analytics are **off** unless enabled at build time **and** accepted.
- Ads: Google UMP consent before any ad request (`AdManager.init`), privacy options form in Settings → Privacy.
  `tagForChildDirectedTreatment` / under-age-of-consent flags are false (game is not child-directed); max ad content rating T.
- Policy pages: `website/` templates with explicit TODOs for legal name, contact, effective date. Do not publish them
  until filled in; nothing in this repo asserts legal compliance on your behalf.
- No permissions beyond INTERNET, ACCESS_NETWORK_STATE, VIBRATE. AD_ID permission is merged by the Google Mobile Ads SDK.
- Secrets: never commit keystores, passwords, service-account JSON or real ad ids in code — use GitHub Secrets / `.env.local` (git-ignored).
