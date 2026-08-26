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

## What has passed testing

- Dependency installation passed on GitHub Actions using Node 20.20.2.
- TypeScript checking passed.
- Five unit tests passed, covering callback origin/state validation, environment validation, and environment-separated cache keys.
- Expo public configuration validation passed.
- The Expo development server startup smoke test passed in non-interactive offline mode.
- The Base44 reference and existing web application files were not modified.

These results prove that the project installs, compiles, tests, and starts in a Linux CI environment. They do not prove hosted login or native behavior on a phone.

## What is broken or blocked

- The pull request has not been merged into `main`.
- Base44 application IDs, hosted-login URL, EAS project ID, and release universal-link domain still need real configuration values.
- Hosted Base44 authentication has not been tested on a physical iPhone or Android device.
- iOS and Android signed builds, safe-area behavior, deep-link return, session restoration, and logout have not been device-tested.
- `npm install` reports 18 transitive dependency audit findings: 11 moderate and 7 high. These must be reviewed before a production release; no forced breaking upgrade was applied automatically.
- The current app is a foundation and navigation shell, not the complete Club, Solo, and Circle member experience.

## What should happen next

1. Review and merge pull request #2.
2. Supply non-production Base44 and EAS configuration values through secure environment settings, not committed files.
3. Create development builds and prove hosted login, cancellation, session restoration, expiry, account switching, and logout on physical iOS and Android devices.
4. Review the dependency audit report and upgrade affected direct dependencies only where compatible with the selected Expo SDK.
5. Build Club, Solo, and Circle member features as small authorized vertical slices, keeping the Base44 export read-only and updating this file after every completed task.
