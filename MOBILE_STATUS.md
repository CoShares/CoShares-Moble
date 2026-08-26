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

## What has passed testing

- Dependency installation passed on GitHub Actions using Node 20.20.2.
- TypeScript checking passed.
- Six unit tests passed, covering callback origin/state validation, environment validation, environment-separated cache keys, and Base44 app-ID validation.
- The Base44 SDK connection proof passed against production. Base44 answered the unauthenticated `auth.me()` request with HTTP 401, "Authentication required to view users." This proves the SDK reached the existing CoShares app and that anonymous access did not return a user session or data.
- Expo public configuration validation passed.
- The Expo development server startup smoke test passed in non-interactive offline mode.
- The Base44 reference and existing web application files were not modified.

These results prove that the project installs, compiles, tests, and starts in a Linux CI environment. They do not prove hosted login or native behavior on a phone.

## What is broken or blocked

- The pull request has not been merged into `main`.
- The production Base44 app ID is configured. The hosted-login URL, EAS project ID, and release universal-link domain still need verified configuration values.
- Authenticated production communication is not yet proven. The completed proof deliberately used no token; the next gate requires the approved hosted login to return a real Base44 session on non-production physical-device builds.
- Hosted Base44 authentication has not been tested on a physical iPhone or Android device.
- iOS and Android signed builds, safe-area behavior, deep-link return, session restoration, and logout have not been device-tested.
- `npm install` reports 18 transitive dependency audit findings: 11 moderate and 7 high. These must be reviewed before a production release; no forced breaking upgrade was applied automatically.
- The current app is a foundation and navigation shell, not the complete Club, Solo, and Circle member experience.

## What should happen next

1. Review and merge pull request #2.
2. Configure an approved Base44 hosted-login callback and EAS project through secure environment settings, not committed secrets.
3. Create non-production development builds and prove that hosted login returns a session whose `auth.me()` result has the same CoShares app ID on physical iOS and Android devices. Also test cancellation, restoration, expiry, account switching, and logout.
4. Review the dependency audit report and upgrade affected direct dependencies only where compatible with the selected Expo SDK.
5. Build Club, Solo, and Circle member features as small authorized vertical slices, keeping the Base44 export read-only and updating this file after every completed task.

