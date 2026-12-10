# In-app purchases (Google Play Billing) — prepared, disabled

Products defined in `src/config/purchases.ts`: `remove_ads` (non-consumable: disables interstitials),
`story_expansion`, `env_themes`, `bonus_chapter` (marked unreleased — content not built), `support_pack`.
`PurchaseManager` uses `cordova-plugin-purchase` (CdvPurchase) **if installed**; the flow is
approved → **server-side verification** → finish → grant entitlement. There are **no fake purchases**: with
`VITE_IAP_ENABLED` unset the Premium screen shows items as unavailable.

To enable:
1. Confirm your country supports a Google Payments merchant account (see docs/PAYMENTS_PAKISTAN.md).
2. Play Console → Monetize → Products → create the product ids above (only those whose content exists).
3. Deploy a receipt validator (verifies the purchase token with the Google Play Developer API using a service
   account — keep that credential on the server, never in the app or repo). Set `VITE_IAP_VALIDATOR_URL`.
4. `npm i cordova-plugin-purchase && npx cap sync android`, set `VITE_IAP_ENABLED=true`.
5. Test with Play license testers on an internal-testing build. Test refunds/cancellation and restore.
