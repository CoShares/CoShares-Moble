# TestFlight billing, account, and moderation readiness

## Implemented in native mobile

- `expo-iap` is configured for a newly compiled development/TestFlight build. The existing QR client is protected by an optional-native-module check and will not crash if StoreKit support is absent.
- Profile & Settings links to one native Membership & Billing screen. It continues to read the existing Solo subscription record and preserves hosted Stripe management for existing web subscriptions.
- The Apple surface can load App Store product names, localized prices, and introductory-offer text; start a subscription purchase; explicitly restore purchases; and open Apple's subscription management.
- A purchase never changes access locally. Mobile sends the signed StoreKit purchase token and transaction identifiers to Base44, waits for both `verified` and `entitlementSynchronized`, and only then finishes the StoreKit transaction. Failed or incomplete verification remains pending and does not unlock Elite.
- Purchase and restoration use the server-issued UUID `appAccountToken`. Duplicate transaction handling, one-trial-per-member eligibility, Stripe conflict checks, Sponsored Elite, and final entitlement decisions remain server-owned.
- Profile & Settings retains Keychain sessions, biometrics, auto-lock, notification access, privacy information, secure logout, and explicit disclosures for unavailable account deletion and Social moderation services.

## Required Base44 work before purchases can be enabled

Implement authenticated `mobileGetBilling` and `mobileManageBilling` functions. Both must derive the member from the Base44 session and must not trust client identity, tier, provider, product ID, or eligibility claims.

`mobileGetBilling` must return the versioned `BillingStatusSchema` contract, including:

1. the current shared subscription record and its provider (`apple`, `stripe`, `sponsored`, or none);
2. individual Elite eligibility and authoritative one-personal-trial history;
3. approved App Store product IDs and a stable per-member UUID `appAccountToken`;
4. `canPurchase: false` when an active Stripe subscription, Sponsored Elite grant, ineligible trial state, unresolved transaction, or other duplicate-access risk exists;
5. current period, renewal state, and provider-specific management information; and
6. account-deletion availability and the approved retention disclosure.

`mobileManageBilling` with `action: verifyAppleTransaction` must:

1. idempotently lock on Apple transaction ID and original transaction ID;
2. verify the signed JWS with Apple's App Store Server Library/API, expected bundle ID, environment, product ID, and `appAccountToken`;
3. reject revoked, refunded, expired, mismatched, unverified, or reused transactions;
4. re-check trial eligibility and existing Stripe/Sponsored Elite access before activation;
5. update the same Base44 subscription record used by web, without creating another membership;
6. persist provider, original transaction ID, product, environment, expiration, renewal state, and audit metadata;
7. return `verified` and `entitlementSynchronized` only after the shared entitlement commit succeeds; and
8. consume App Store Server Notifications V2 for renewals, grace periods, billing retry, cancellations, refunds, revocations, and expiration.

App Store Connect still needs the final production bundle identifier, subscription group, product IDs, pricing, localized display copy, trial configuration, agreements, banking/tax setup, and sandbox testers. A signed TestFlight build is required to test the native StoreKit module.

## Account deletion and Social moderation gaps

- Account deletion needs an authenticated Base44 request/status/cancel workflow with recent reauthentication, ownership/admin transfer rules, Stripe and Apple subscription instructions, ledger and tax-record retention disclosures, cooling-off/status handling, and an auditable final deletion/anonymization process. Mobile intentionally does not erase only local data and call that account deletion.
- Social currently exposes curated published content, saves, and reactions. It has no server-authorized user-report, block, mute, appeal, or moderation-history functions. Add dedicated Base44 functions with stable reason codes, evidence minimization, rate limiting, target authorization, moderator auditing, and privacy-safe statuses before native controls are enabled.

## Sandbox acceptance matrix

Test on a physical iPhone using a signed sandbox/TestFlight build:

- eligible first-time member sees the App Store-configured trial and can use it once;
- prior-trial member does not receive a second personal trial;
- active Stripe and Sponsored Elite members cannot create a duplicate Apple entitlement;
- successful purchase remains locked until Base44 verification commits;
- interrupted verification resumes without a second charge or duplicate record;
- restore on a second device re-links the same original transaction;
- cancellation, expiration, refund, revocation, grace period, and billing recovery update Base44 through server notifications;
- Apple management opens for Apple subscriptions and hosted web management opens for Stripe;
- Club contributions never enter the StoreKit subscription workflow; and
- account switching cannot attach a transaction to another member.
