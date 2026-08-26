# CoShares Mobile Status

Last updated: August 26, 2026

## What has been built

- A separate Expo, React Native, and TypeScript application now lives under `mobile/`. The Base44 export ZIP remains an untouched, read-only reference at the repository root.
- The app has native Dashboard, Social, and Settings bottom tabs plus a workspace route that is explicitly structured for Club, Solo, and Circle.
- CoShares green and cream design tokens, accessible loading states, empty states, retryable error states, and basic responsive native layouts are in place.
- The foundation includes Expo Router, TanStack Query, Base44 SDK configuration, secure token storage, hosted-login callback validation, and logout cache clearing.
- Shared versioned DTOs identify every workspace as `club`, `solo`, or `circle` and keep query keys separated by environment.
- A GitHub Actions workflow installs dependencies, type-checks the project, runs unit tests, validates Expo configuration, and performs an Expo startup smoke test.
- The implementation is available for review in pull request #2 on the `codex/expo-foundation` branch.
- The mobile SDK now defaults to the existing production CoShares Base44 app ID, `68af168d9a8ec965957c3bb4`. This public routing ID was recovered from Base44-managed production asset paths repeated throughout the read-only reference export; no new Base44 project or resource was created.
- CI includes a read-only Base44 connection proof. It creates an anonymous SDK client and calls only `auth.me()`; it never reads entities or performs a write.
- The first native authentication flow is built. It opens the existing hosted CoShares login in the system browser, validates the callback and ten-minute state window, confirms the returned user belongs to the production CoShares Base44 app with `auth.me()`, and then uses the existing production `sendMfaCode` and `verifyMfaCode` functions for SendGrid email verification.
- A login token remains pending and cannot open the app until the six-digit 2FA code succeeds. After 2FA, the token is stored in device SecureStore and checked with `auth.me()` when the app reopens. Invalid or expired sessions are removed automatically.
- Authenticated routes now have a session guard. Sign-out removes the active token, pending token, login state, and cached app data. Hosted callback failures show a user-safe message without echoing provider details.
- Expo development-build support is configured with `expo-dev-client`, an installable Android APK profile, and an iPhone ad-hoc IPA profile. Development builds use separate `com.coshares.mobile.dev` identifiers and the verified hosted login at `https://coshares.base44.app/login`.
- The `cosharesllc` Expo account now has a CoShares Mobile EAS project. Its project ID is linked in the public app configuration; this is an Expo routing identifier, not a secret.

## What has passed testing

- Dependency installation passed on GitHub Actions using Node 20.20.2.
- TypeScript checking passed.
- Ten unit tests passed across three test files, covering callback origin/state validation, expired login attempts, safe bad-login errors, six-digit 2FA validation, environment separation, and Base44 app-ID validation.
- The Base44 SDK connection proof passed against production. Base44 answered the unauthenticated `auth.me()` request with HTTP 401, "Authentication required to view users." This proves the SDK reached the existing CoShares app and that anonymous access did not return a user session or data.
- Expo public configuration validation passed.
- The Expo development server startup smoke test passed in non-interactive offline mode.
- CI passed again after adding the EAS development client, build profiles, hosted-login URL, and Expo project link.
- The Base44 reference and existing web application files were not modified.

These results prove that the project installs, compiles, tests, and starts in a Linux CI environment. They do not prove hosted login or native behavior on a phone.

## What is broken or blocked

- The pull request has not been merged into `main`.
- The production Base44 app ID is configured. The hosted-login URL, EAS project ID, and release universal-link domain still need verified configuration values.
- Authenticated production communication is not yet proven. The completed proof deliberately used no token; the next gate requires the approved hosted login to return a real Base44 session on non-production physical-device builds.
- Hosted Base44 authentication has not been tested on a physical iPhone or Android device.
- No safe test-account credentials or access to its SendGrid inbox were provided, so a real hosted login, delivered email code, session restoration after process termination, bad-password response, and logout/re-login sequence have not yet been executed. Credentials and codes must not be committed or sent through CI logs.
- The hosted login URL is now configured, but the Base44 side of the `coshares://auth/callback` handoff is not yet proven or approved.
- No installable EAS artifact exists yet. Expo is waiting for permission to connect the private `CoShares/CoShares-Moble` GitHub repository so it can upload the code and run the builds.
- An iPhone device build additionally requires an Apple Developer team and registration of each test iPhone for ad-hoc signing. Those credentials and devices have not been verified.
- iOS and Android signed builds, safe-area behavior, deep-link return, session restoration, and logout have not been device-tested.
- `npm install` reports 18 transitive dependency audit findings: 11 moderate and 7 high. These must be reviewed before a production release; no forced breaking upgrade was applied automatically.
- The current app is a foundation and navigation shell, not the complete Club, Solo, and Circle member experience.

## What should happen next

1. Review and merge pull request #2.
2. Approve Expo's GitHub connection for only the CoShares mobile repository, then run the Android development build.
3. Designate a least-privilege CoShares test member with no brokerage connection and an inbox the founders control. Keep its credentials outside GitHub and CI.
4. Register the test iPhones with the Apple Developer team, create the iPhone development build, configure the approved Base44 callback, and run the first manual script: good login, receive and enter SendGrid 2FA, force-close/reopen, sign out, then attempt a deliberately bad login and confirm the error is clear.
5. Capture pass/fail results by platform in this file. Do not inspect or connect brokerage data during this test.
6. Review the dependency audit report and upgrade affected direct dependencies only where compatible with the selected Expo SDK.
7. Build Club, Solo, and Circle member features only after the authentication gate passes, keeping the Base44 export read-only and updating this file after every completed task.

