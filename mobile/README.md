# CoShares Mobile

Native Expo client for the existing CoShares Base44 application. Base44 remains the only backend, database, and identity provider.

## Safety boundaries

- Hosted Base44 authentication only; the app never collects credentials.
- Sensitive environment data is accessed through authenticated `mobile*` Base44 functions, not direct entity CRUD.
- Club, Solo, and Circle authorization is resolved server-side for every request.
- Brokerage data is read-only. Trades, transfers, connection changes, account selection, and payments remain hosted web flows.
- The existing Base44 web frontend is not part of this repository and is not modified by this project.

## Setup

1. Copy `.env.example` to `.env.local` and provide the existing Base44 app values.
2. Install dependencies with `npm install`.
3. Configure the Base44 hosted login allowlist for `coshares://auth/callback` in development and `https://mobile.coshares.com/auth/callback` for release.
4. Deploy only the additive functions under `base44/functions/mobile*` after reviewing isolation tests.
5. Run `npm run typecheck`, `npm test`, and `npx expo start`.

## Mandatory authentication gate

Before implementing or enabling additional member features, verify hosted login, cancellation, session restoration, expiry, logout, and account switching in signed physical-device builds on both iOS and Android. Do not ship if Base44 cannot safely return an authenticated session to the approved callbacks.
