# TestFlight security and permissions

## Implemented in the native app

- Base44 remains the only identity provider. Hosted login, provider choices, and email verification are unchanged.
- Base44 access tokens and verified identity are stored in iOS Keychain through Expo SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`.
- Face ID or Touch ID can be enabled from Profile & Settings. The biometric authorization is bound to the device's current biometric enrollment; an invalidated binding signs the user out instead of bypassing the lock.
- Returning users with a valid local session are prompted to unlock. The app locks after five minutes in the background, can be locked manually, and hides content immediately while inactive so the iOS app-switcher preview does not expose portfolio data.
- Secure sign-out removes the Base44 session, biometric binding, report/Coach context stored locally, and user-scoped query caches.
- Profile & Settings exposes notification, selected-photo, and camera permission state. Permission requests occur only after a user action. Camera access is used only when the user selects Camera while composing a Feed post.
- The production EAS profile uses App Store distribution and automatic build-number increments. Native permission strings and the Face ID, notifications, photo-picker, camera, and Keychain plugins are configured for iOS builds.

## Native build and physical-device acceptance checks

These checks require a new iOS development/TestFlight build because Face ID, notifications, and their entitlements are native modules; an older installed development client cannot gain them from a JavaScript reload.

1. Confirm the production Apple bundle identifier and signing team before the first App Store build. The repository currently retains `com.coshares.mobile.dev` because no approved production identifier was provided.
2. On Face ID and Touch ID devices, test enable, cancel, failure, success, manual lock, cold launch, background for less than five minutes, and background for more than five minutes.
3. Add or remove a biometric enrollment and confirm CoShares requires a fresh Base44 sign-in.
4. Expire/revoke a Base44 session and confirm the next authenticated request clears local credentials and returns to hosted login.
5. Verify the app-switcher snapshot shows only the CoShares privacy cover.
6. Test notification, limited/full photo-library, camera, denied, and Settings-redirection states on physical iPhones.
7. Confirm secure logout clears cached member data when signing into a different account on the same phone.

## Backend work intentionally not fabricated

- Passkeys require Base44/web authentication support for WebAuthn registration, challenge verification, credential recovery, and hosted-login integration. Native should consume that same Base44 flow when available.
- A trusted-device list requires server-owned device registration, revocation, last-used metadata, risk policy, and audit records. A client-only trusted-device flag would not be secure.
- Remote push notifications require Base44-owned device-token registration, per-user notification preferences, delivery jobs, token rotation/removal, and authorization-safe payloads. The native app currently requests permission only; it does not register a push token or claim background delivery.
- Replacing or relaxing email verification remains a Base44 identity-policy decision and was not changed in mobile.
