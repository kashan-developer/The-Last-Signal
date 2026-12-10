/**
 * Google Play Billing product catalogue. Purchases are DISABLED until:
 *  1. the products below exist in Play Console (same ids),
 *  2. `cordova-plugin-purchase` is installed (npm i cordova-plugin-purchase && npx cap sync),
 *  3. a server-side receipt validator URL is configured (VITE_IAP_VALIDATOR_URL),
 *  4. VITE_IAP_ENABLED=true.
 * See docs/IN_APP_PURCHASES.md. The core story never requires a purchase.
 */
export interface ProductDef { id: string; title: string; description: string; type: 'non-consumable' | 'consumable'; entitlement: string; }

export const PRODUCTS: ProductDef[] = [
  { id: 'remove_ads', title: 'Remove Forced Ads', description: 'Removes interstitial ads between chapters. Optional rewarded ads stay available.', type: 'non-consumable', entitlement: 'noInterstitials' },
  { id: 'story_expansion', title: 'Premium Story Expansion', description: 'Reserved for the post-launch "Static" epilogue (not yet released — not sold until it ships).', type: 'non-consumable', entitlement: 'expansion' },
  { id: 'env_themes', title: 'Exclusive Environment Themes', description: 'Alternative colour grades: "Winter Storm" and "Amber Dusk".', type: 'non-consumable', entitlement: 'themes' },
  { id: 'bonus_chapter', title: 'Bonus Mystery Chapter', description: 'Reserved for a future bonus chapter (not sold until it ships).', type: 'non-consumable', entitlement: 'bonusChapter' },
  { id: 'support_pack', title: 'Developer Support Pack', description: 'Say thanks. Unlocks a commemorative journal cover.', type: 'consumable', entitlement: 'supporter' },
];

export const IAP_CONFIG = {
  enabled: import.meta.env.VITE_IAP_ENABLED === 'true',
  validatorUrl: import.meta.env.VITE_IAP_VALIDATOR_URL ?? '',
  /** Products not yet shippable are hidden from the store screen. */
  unreleased: ['story_expansion', 'bonus_chapter'],
};
