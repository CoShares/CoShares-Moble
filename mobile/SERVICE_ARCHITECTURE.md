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

Batch 7 (Dec 20, 2026, founder decision): the shared portfolio section of
`mobileGetCircleData` is abandoned — the server answers "Unknown section"
and its other sections (overview/members/privacy/reports/activity/settings/
ai) carry no member financials. Identity, comparison mode, and the viewer's
switches still come from those sections. Circle member financials come from
the existing deployed web function `getCircleSharedData({circle_id})` — the
same loader the web Portfolio Hub and AI Coach use. No new Base44 section
is added, and native still never queries the generic Circle `portfolio` or
`transactions` sections.

That loader already nulls most denied fields, but it includes
cash/money-market holdings regardless of the Cash Balance switch and ships
raw `privacies`/`selections`/`account_id` alongside. The phone is therefore
the enforcement gate: the normalizer builds each member's explicit
categories from the ledger privacy records (canonical six plus legacy
`show_*`, including transactions/allocations), merges row-level categories
and `_vis`/`show_*` flags as secondary evidence, respects admin-overridden
categories the loader already applied, keeps the viewer's own rows, and
discards every denied or unknown cross-member financial value before it
reaches state, reports, or Coach context. Raw privacies, selections, and
account ids never enter the DTO. Reports are built only from that gated
DTO, transactions in reports are the viewer's own, and Coach reads no
direct shared financials.

The strict mobile response schema (`section: "shared_data"`,
`source: "getCircleSharedData"`) rejects a missing array or category flags.
Privacy or participating-account changes invalidate the shared-data query;
the admin diagnostic names the source and counts performance rows received,
rows sharing, and value-free drop reasons.
