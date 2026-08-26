# CoShares Mobile Status

Last updated: August 26, 2026

## What has been built

- A local Expo and React Native TypeScript foundation has been drafted.
- The draft includes native routing, Dashboard/Social/Settings tabs, CoShares colors, secure token storage, hosted-login callback validation, Base44 SDK setup, typed mobile DTOs, and initial Club/Solo/Circle portfolio screens.
- Additive Base44 function drafts authenticate the current user, resolve Club membership, Solo ownership, or Circle membership, and return limited mobile portfolio data.
- Circle portfolio reads delegate to the existing privacy-filtered Base44 Circle data function.
- Initial callback, environment-contract, and cache-isolation tests plus a GitHub Actions workflow have been drafted.
- `AGENTS.md` now records the permanent product, security, architecture, and testing rules for future Codex work.

## What has passed testing

- The Base44 reference project was inspected without changing it.
- The drafted Base44 functions were checked against the function style used in the existing Base44 export.
- The source tree was statically reviewed for obvious token, raw brokerage payload, and environment-isolation mistakes.

No automated tests, Expo builds, simulator tests, or physical-device tests have passed yet. The current workspace does not provide Node.js, npm, Git, Xcode, or Android tooling.

## What is broken or blocked

- The mobile source draft and these documents have not yet been committed to GitHub.
- The previous attempt to create a GitHub implementation branch was rejected before any repository change was made.
- The Base44 hosted-auth callback has not been configured or proven on iOS or Android. This is a mandatory release blocker.
- Production Base44 mobile functions have not been deployed.
- Universal links, app links, EAS project identifiers, signing, TestFlight, and Google Play configuration are not complete.
- The full member workflow described in the product plan is not implemented; the current source is an initial vertical slice.

## What should happen next

1. Commit the project foundation and these documents to a review branch in `CoShares/CoShares-Moble`.
2. Run dependency installation, TypeScript checks, unit tests, and Expo configuration validation in a Node-enabled development environment.
3. Configure a non-production Base44 hosted-auth return for `coshares://auth/callback` and prove login, cancellation, restoration, expiry, account switching, and logout on physical iOS and Android builds.
4. Review and deploy the additive mobile Base44 functions only after the cross-environment authorization tests pass.
5. Continue member workflows in small vertical slices, updating this file after every completed task.
