# CoShares mobile service boundary

This is migration-ready structure around existing behavior, not a new API,
database, brokerage integration, model integration, or deployment.

## Dependency direction

Screens/components/features → `services/api` or `services/auth` → selected adapter.

Solo Coach uses `services/ai` → `services/api.runSoloCoach` → Base44 adapter →
the existing authenticated `aiCoachRun` server route. The adapter translates the
web route's snake-case fields into a `CoachReply`; no provider shape or secret
reaches the screen. The server owns model configuration, permitted context,
conversation persistence, credit reservation/charging/refunds, and Anthropic.
Native sending requires server-provided public model configuration and does not
retry paid mutations automatically. Missing configuration leaves history readable
but sending disabled. See MOBILE_STATUS for the pending server-side work.

- `services/ports.ts`: typed CoShares operations and requests. No SDK clients,
  function names, raw tokens, or arbitrary provider actions are exposed.
- `models/index.ts` and `contracts/v1.ts`: CoShares-owned domain models and runtime
  validation. Existing versioned contracts are reused, not duplicated.
- `services/api.ts`: selects Base44 today. Replace this adapter with another
  implementation of `CoSharesApi` later, keeping screen operations stable.
- `services/auth.ts`: hosted sign-in, session restoration/sign-out, and cache
  invalidation. `services/auth-callback.ts` validates state, origin and expiration.
- `adapters/base44`: SDK creation, provider endpoints/actions, authentication,
  secure token storage, and response parsing. Only `client.ts` loads the SDK.
- `services/errors.ts`: safe CoShares errors rather than raw SDK/config/payload
  objects. Confirmed mutation results are validated before returning success.

Legacy `api/*` and `auth/session`/`auth/callback` paths are compatibility exports,
not alternative implementations. Architecture tests disallow them in UI code.
Presentation keeps its current designs, navigation and query invalidation.

## IDs and normalization

The current shared contracts return stable server record `id` fields and explicit
relationship IDs (`soloProfileId`, `conversationId`, environment IDs). Preserve
these exactly for reads, writes, cache keys and saved routes. Do not generate UUIDs,
derive IDs from titles/email, or treat list indexes as permanent entity IDs.

Permanent CoShares IDs are explicitly deferred at the owner's request. Existing
IDs are retained unchanged; no permanent-ID fields, mapping or storage is added.

The adapter parses existing backend DTOs into the CoShares models, unwraps SDK
envelopes and nested message arrays, and normalizes failures. Financial values,
null states, record order, permissions and business rules remain authoritative
server results. Existing compatibility fields (for example brokerage permission
field names) remain unchanged to avoid breaking current behavior; future adapters
must map their own provider representation to these domain contracts.

## Configuration and credentials

- `EXPO_PUBLIC_COSHARES_API_BASE_URL`: public API origin. The current Base44 adapter
  uses this as SDK `serverUrl` (the SDK adds `/api`); omitted means its existing default.
- `EXPO_PUBLIC_BASE44_APP_BASE_URL`: optional Base44 application/function host.
- `EXPO_PUBLIC_COSHARES_LOGIN_URL`: hosted login URL; existing
  `EXPO_PUBLIC_BASE44_HOSTED_LOGIN_URL` remains a fallback.
- Existing Base44 app ID and EAS project ID settings remain supported.

All these values are public and bundled into the app. URLs must be HTTPS without
embedded credentials, query strings or fragments. Never add third-party private
keys or a Base44 service-role token to Expo config, `.env` public variables, source,
or device storage. Future third-party calls with private credentials belong in
server-side adapters; native calls only the authenticated CoShares service.
Only the signed-in user's session token is stored locally in SecureStore.

Changing URLs alone does not migrate providers: the replacement adapter must
implement authentication, response mapping and all supported operations. No
unimplemented provider toggle or fictitious backend has been added.

## Verification and next integration

Run `npm run typecheck` and `npm test`. Boundary tests prohibit SDK/network/token
access in screens, components and features. Transport tests mock Base44, preserving
the shared request shapes; auth tests retain hosted callback and SecureStore checks.
These do not replace real sign-in or device parity testing after a provider change.

Before a future API integration, implement its server endpoint and owner/environment
checks, then implement the relevant adapter method and contract tests. Never place
that workflow inside a screen. Do not add a duplicate local ledger or conversation store.

## Circle shared Portfolio Hub authorization boundary

The native Circle Portfolio Hub requests `mobileGetCircleData` with the
`shared_portfolio` section. That response is a fail-closed presentation DTO; native
does not query the generic Circle `portfolio` or `transactions` sections and does
not reconstruct privacy from raw financial rows.

Before returning this section, the Base44 function must:

1. authenticate with `auth.me()` and confirm an active `CircleMember` record for
   the signed-in user and requested Circle before using any service-role reads;
2. call the same effective privacy and selected-account loader used by the web
   Portfolio Hub;
3. return active-member-only `sharedHoldings`, `sharedActivities`,
   `sharedAllocations`, `sharedPerformance`, and `sharedClosedPositions`, plus the
   server-derived `categoryFlags`;
4. retain nulls and per-field holding visibility instead of substituting zero;
5. exclude raw brokerage connections, privacy records, account selections, and
   all unapproved financial fields from the mobile DTO; and
6. return 403/404 without financial data when the authenticated user is not an
   active member, including when a valid Circle ID is substituted from another
   membership.

The strict mobile response schema rejects a missing array, missing category flags,
or a response labeled as another section. This is intentional: an unsupported or
partial backend response renders an unavailable state instead of falling back to
cached or unfiltered financial data. Privacy or participating-account changes must
invalidate the shared Portfolio Hub response; the mobile hosted-settings return and
manual Circle refresh both refetch this section.
