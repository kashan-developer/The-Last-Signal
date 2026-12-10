# Getting paid from Pakistan (AdMob & Google Play)

Verify every item below in your own AdMob / Play Console account — availability changes and depends on the
exact payment address you enter. This guide does not invent fees or guarantees.

## AdMob earnings
1. AdMob → Payments → add **payment address in Pakistan** and complete tax info / identity verification (PIN mailed to your address may be required).
2. Add a payment method. AdMob lists methods such as wire transfer, EFT, check depending on country. For Pakistan,
   **wire transfer to a bank account (SWIFT)** is the usual option — check what AdMob offers for your address.
3. Payments are monthly after the balance passes the threshold for your currency (see AdMob help 2772208).
4. Your bank account name must match the AdMob payee name. Ask your bank for its SWIFT/BIC and an IBAN.
5. Incoming foreign remittances may need a purpose code and are subject to SBP rules and bank fees; ask your bank.
6. Keep records for tax (FBR). Get professional tax advice; this document is not tax advice.

## Google Play developer registration fee & app sales
- Registration (one-time fee, currently US$25 — confirm on the Play Console sign-up page) needs an international-capable card.
- If you later sell in-app items, you need a **Google Payments merchant profile**; check whether merchant accounts are
  supported for Pakistan in Play Console's "Supported locations for developer & merchant registration" before enabling IAP.
  If not supported, keep `VITE_IAP_ENABLED=false` and rely on ads.

## Checklist
- [ ] AdMob payment address + verification PIN
- [ ] Tax information submitted
- [ ] Bank account with SWIFT/IBAN added and verified (test deposit if requested)
- [ ] Payee name matches bank account
- [ ] Play Console merchant support confirmed before any IAP
