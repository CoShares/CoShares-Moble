# CoShares native push notifications

## What exists in mobile now

- Profile & Settings contains an eligible, per-member notification preference surface with Solo, Club, Circle, Social, and General categories. Club and Circle controls are derived from the latest authenticated Dashboard/Bootstrap membership and role responses. Admin controls are never shown to ordinary members.
- The app requests notification permission only after a member action, obtains the native APNs device token plus Expo push token on a physical device, and stores an installation record in Keychain-backed, device-only secure storage.
- Preferences, quiet hours, up to 100 history records, and up to 250 duplicate event IDs are user-scoped and deleted on sign-out.
- Notification responses accept only allow-listed internal routes. Unknown, external, and privileged routes are rejected.
- The shared event catalog defines event-to-preference mapping, subject/member/admin recipient rules, and generic privacy-safe templates. Report-ready events are intentionally absent and performance events are disabled by default.
- Essential account-security notices are displayed as required because they may also travel through existing required channels.

## Mobile-owned delivery contract

Set `EXPO_PUBLIC_COSHARES_NOTIFICATIONS_URL` to a dedicated HTTPS origin. The app calls `PUT /v1/devices` with its authenticated Base44 bearer token, installation ID, APNs/Expo token, platform, app version, preferences, and quiet hours. The service must validate the Base44 identity and must not accept a user ID, role, or environment ID from the device as authorization.

Before every send, the service must re-read authorized Base44 data and confirm active membership and role, subject ownership for personal events, admin/co-leader status for administrative events, current preferences and quiet hours, privacy-safe template selection, and a stable deduplication event ID. Lock-screen templates must contain no financial value, ticker, holding, member name, or private task text.

The service must disable invalid APNs tokens and support device deletion on logout/account change. A future authenticated `GET /v1/history` can provide cross-device history; until then, history is on-device only.

## Missing authorized event data

No deployable notification service or Base44 webhook/polling contract is present in this repository. Closed-app delivery and continuous event detection therefore cannot run from the iOS app itself. The service still needs read-only event data for brokerage sync failures, contribution status/schedules, feed replies/reactions, task assignments/messages, meetings, membership requests, invitations, social interactions, security events, and announcements. If an existing Base44 mobile function does not expose an event or its authorized recipient set, that notification must remain unsent rather than inferred.

Base44 notification automations and Base44 records were not changed.
