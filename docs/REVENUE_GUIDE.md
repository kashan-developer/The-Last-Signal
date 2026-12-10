# Revenue guide (estimates, not promises)

Nothing in this document is a forecast of what The Last Signal will earn. Ad revenue depends on country mix,
season, fill rate, ad quality, session length and policy compliance. Use the formula with **your own AdMob
reports** after launch; the scenario numbers below only illustrate how the formula behaves.

## Formula
```
daily ad revenue ≈ DAU × (rewarded views per DAU × rewarded eCPM / 1000
                         + interstitial impressions per DAU × interstitial eCPM / 1000)
monthly ≈ daily × 30            net to you ≈ AdMob earnings (AdMob already pays out net of Google's share)
IAP monthly ≈ DAU × 30 × payer conversion × average purchase   (Google Play service fee then applies)
```
- **DAU** — daily active users (Play Console → Statistics, or analytics if enabled).
- **Views per DAU** — this game caps rewarded at 12/session with a 45 s cooldown and shows at most one
  interstitial every 2 chapters, 4+ minutes apart (`src/config/ads.ts`). Realistic usage is far below the caps.
- **eCPM** — earnings per 1000 impressions, from AdMob → Reports. It varies enormously by country.

## Illustrative scenarios
Assumptions (deliberately conservative, mixed-country audience; replace with your data):
rewarded views/DAU = 0.6, rewarded eCPM = $4.00; interstitials/DAU = 0.4, interstitial eCPM = $2.00
→ per-DAU daily ≈ 0.6×4/1000 + 0.4×2/1000 = **$0.0032**.

| DAU | per day | per month (30 d) |
|---:|---:|---:|
| 100 | $0.32 | ≈ $9.60 |
| 500 | $1.60 | ≈ $48 |
| 1,000 | $3.20 | ≈ $96 |
| 5,000 | $16.00 | ≈ $480 |
| 10,000 | $32.00 | ≈ $960 |

Sensitivity: if your audience is mostly in high-eCPM markets, rewarded eCPM can be several times higher; in
low-eCPM markets it can be a fraction. Re-run the table with your AdMob numbers.

## Payout threshold
AdMob pays monthly once your balance reaches the payment threshold for your currency (rolls over otherwise). The
threshold and available payment methods depend on your payment address/currency — confirm on the AdMob
"payment thresholds" help page and in AdMob → Payments. See docs/PAYMENTS_PAKISTAN.md.

## What helps (within policy)
Good retention (finish-rate per chapter), genuinely useful rewards (they already are: battery, medkit, hint,
retry), never forcing rewarded ads, no ads during gameplay, and a working app-ads.txt.
**Never** click your own ads, ask others to click, or buy traffic that does — it gets accounts banned.

Sources checked Dec 2026: AdMob payment thresholds — https://support.google.com/admob/answer/2772208 ;
AdMob payment timelines — https://support.google.com/admob/answer/2772140
