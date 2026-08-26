# CoShares Repository Instructions

These rules apply to every Codex task in this repository.

## Product boundaries

- Build the CoShares native member app with React Native, Expo, and TypeScript for iOS and Android.
- Base44 is the only backend, database, and identity provider. Do not create a replacement database, user store, or authentication system.
- The existing Base44 application remains the production web app. Do not edit its frontend, routes, or production behavior from this repository.
- Platform administration, hidden admin portals, ambassador administration, diagnostics, and native billing administration are outside mobile v1.

## Data and authorization

- Club, Solo, and Circle are separate environments. Their data must never cross boundaries in API responses, application state, navigation, logs, tests, or caches.
- Club access requires an active Club membership and must honor the member's Club role and LLC eligibility.
- Solo access is allowed only when `SoloProfile.user_id` matches the authenticated Base44 user.
- Circle access requires an active Circle membership and must use the existing privacy-filtered Circle data source. A Circle never owns or creates a pooled brokerage portfolio.
- Mobile clients must not perform direct entity CRUD for sensitive Club, Solo, Circle, portfolio, or brokerage data. Use authenticated, versioned mobile Base44 functions that derive authorization server-side.
- Never trust a client-supplied user ID, role, environment type, or environment ID as proof of authorization. Verify the authenticated user and requested resource on every operation.
- Because Club and Solo portfolio rows both use `club_id`, every mobile DTO and cache key must include the server-derived `environment` discriminator and environment ID.

## Authentication and secrets

- Use Base44 hosted authentication. Never collect user credentials in the native app.
- Store access tokens only in secure device storage. Validate callback origin, path, state, expiration, and single use before accepting a session.
- Never log tokens, secrets, callback URLs containing tokens, raw brokerage payloads, personal financial values, or provider credentials.
- Clear credentials and all user-scoped caches on logout or account change.

## Brokerage and payments

- Brokerage connections are read-only in native code. Do not add trades, orders, transfers, money movement, provider-token access, or connection mutations.
- Broker authorization, account selection, Stripe, payments, and other sensitive flows remain hosted web flows. Protect mobile returns with opaque, short-lived, single-use state.
- Circle portfolio responses must remain privacy-filtered and must never expose direct brokerage connection records.

## Architecture and naming

- Use TypeScript and Expo Router. Keep shared versioned request/response contracts under `contracts/`.
- Name additive mobile Base44 functions with the `mobile` prefix. Do not break or rename existing Base44 functions or entities.
- Use `club`, `solo`, and `circle` consistently for environment discriminator values.
- Namespace query keys and persisted cache entries by API version, authenticated user, environment, environment ID, and resource.
- Return presentation-specific DTOs containing only fields needed by the current screen.

## Quality and testing

- Add or update tests for every authorization, callback, DTO, navigation, or cache change.
- Test users who belong to multiple Clubs and Circles plus a Solo profile. Substitute IDs across environments and require 403/404 with no disclosure or mutation.
- Verify Circle privacy behavior for holdings, balances, activity, selected accounts, and closed positions.
- Keep brokerage-write operations absent and test that they remain unavailable.
- Run the relevant type checks, unit tests, contract tests, and Expo configuration checks. State clearly when a check cannot be run.
- Do not claim physical-device, hosted-auth, or app-store verification unless it actually ran on the named platform/build.

## Required task closeout

- Every completed task must update `MOBILE_STATUS.md` before stopping.
- Keep `MOBILE_STATUS.md` in plain English for the founders. Record what changed, what passed, what is broken or blocked, and the next concrete actions.
- Do not mark work complete while `MOBILE_STATUS.md` is stale.
