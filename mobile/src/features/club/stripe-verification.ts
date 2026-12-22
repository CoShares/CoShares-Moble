// Stripe verification state for Club contributions.
//
// Server truth (Dec 21, 2026): Base44 now derives one shared Stripe
// Verification status per side — "Verified", "Pending", "Not Started", or
// "Action Required" — from the records Stripe writes (member identity
// record, Club connected-account record). The solo mobile overview returns
// the member status and the club status list / Club overview returns the
// Club status. The payment endpoint refuses checkout unless both sides are
// Verified, so mobile enables Stripe only when both sides read Verified.
//
// This module reads that status under every field-name variant the payloads
// have used, plus the older shapes web computed from (identity
// verification_status, Club Stripe onboarding_status/charges_enabled,
// settings stripe_contributions_enabled, stripeStatus.available). A side
// whose status never arrived is "unknown" — never reported to the member
// as unverified, and never fake-enabled.

export type StripeVerificationStatus = "Verified" | "Pending" | "Not Started" | "Action Required";

export interface StripePaymentState {
  stripeEnabled: boolean;
  /** True when an explicit available/enabled/toggle value arrived. */
  stripeEnabledKnown: boolean;
  memberVerified: boolean;
  memberVerificationKnown: boolean;
  memberVerificationStatus: StripeVerificationStatus | null;
  clubVerified: boolean;
  clubVerificationKnown: boolean;
  clubVerificationStatus: StripeVerificationStatus | null;
  checkoutUrl: string | null;
  unavailableReason: string | null;
}

export const emptyStripePaymentState = (): StripePaymentState => ({
  stripeEnabled: false,
  stripeEnabledKnown: false,
  memberVerified: false,
  memberVerificationKnown: false,
  memberVerificationStatus: null,
  clubVerified: false,
  clubVerificationKnown: false,
  clubVerificationStatus: null,
  checkoutUrl: null,
  unavailableReason: null,
});

const STATUS_BY_KEY: Record<string, StripeVerificationStatus> = {
  verified: "Verified",
  complete: "Verified",
  completed: "Verified",
  approved: "Verified",
  passed: "Verified",
  pending: "Pending",
  in_progress: "Pending",
  processing: "Pending",
  under_review: "Pending",
  not_started: "Not Started",
  none: "Not Started",
  action_required: "Action Required",
  restricted: "Action Required",
  restricted_soon: "Action Required",
  failed: "Action Required",
  canceled: "Action Required",
  cancelled: "Action Required",
  requires_action: "Action Required",
};

/** Case/underscore/space-insensitive status parse. Null = not a status. */
export function parseStripeVerificationStatus(value: unknown): StripeVerificationStatus | null {
  if (value === true) return "Verified";
  if (typeof value !== "string") return null;
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return STATUS_BY_KEY[key] ?? null;
}

type Bag = Record<string, any>;
const isBag = (value: unknown): value is Bag =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
/** Entity-filter style sections arrive as arrays; the own record is first. */
const asBag = (value: unknown): Bag | null =>
  isBag(value) ? value : Array.isArray(value) && isBag(value[0]) ? value[0] : null;

interface SideCandidate {
  status: StripeVerificationStatus | null;
  known: boolean;
  /** Higher wins: shared status field > status string > boolean > derived. */
  priority: number;
}

const statusCandidate = (value: unknown, priority: number): SideCandidate | null => {
  // A status may arrive wrapped: { status: "Verified", verified_at: ... }.
  const raw = isBag(value) ? value.status ?? value.verification_status ?? value.verificationStatus ?? value.stripe_verification ?? value.stripeVerification : value;
  const status = parseStripeVerificationStatus(raw);
  return status ? { status, known: true, priority } : null;
};

const boolCandidate = (value: unknown, priority: number): SideCandidate | null =>
  typeof value === "boolean" ? { status: value ? "Verified" : null, known: true, priority } : null;

function pick(candidates: (SideCandidate | null)[]): SideCandidate | null {
  let best: SideCandidate | null = null;
  for (const candidate of candidates) {
    if (candidate && (!best || candidate.priority >= best.priority)) best = candidate;
  }
  return best;
}

const SHARED_STATUS_KEYS = [
  "stripe_verification", "stripeVerification",
  "stripe_verification_status", "stripeVerificationStatus",
];
const MEMBER_STATUS_KEYS = [
  "member_stripe_verification", "memberStripeVerification",
  "member_verification_status", "memberVerificationStatus",
  "identity_verification_status", "identityVerificationStatus",
  "user_verification_status", "userVerificationStatus",
  "kyc_status", "kycStatus",
];
const CLUB_STATUS_KEYS = [
  "club_stripe_verification", "clubStripeVerification",
  "club_verification_status", "clubVerificationStatus",
  "cash_account_status", "cashAccountStatus",
  "club_cash_account_status", "clubCashAccountStatus",
  "stripe_account_status", "stripeAccountStatus",
  "connected_account_status", "connectedAccountStatus",
  "account_verification_status", "accountVerificationStatus",
];
const MEMBER_BOOL_KEYS = [
  "memberVerified", "member_verified", "userVerified", "user_verified",
  "identityVerified", "identity_verified", "memberIdentityVerified",
  "member_identity_verified", "currentUserVerified", "current_user_verified",
  "myIdentityVerified", "kycVerified", "kyc_verified", "already_verified",
  "alreadyVerified",
];
const CLUB_BOOL_KEYS = [
  "clubVerified", "club_verified", "clubStripeVerified", "club_stripe_verified",
  "stripeAccountVerified", "stripe_account_verified", "cashAccountVerified",
  "cash_account_verified", "clubCashAccountVerified", "accountVerified",
  "account_verified", "connectedAccountVerified", "connected_account_verified",
];

function candidatesFrom(bags: Bag[], statusKeys: string[], boolKeys: string[], sharedStatus: boolean): SideCandidate[] {
  const out: SideCandidate[] = [];
  for (const bag of bags) {
    for (const key of statusKeys) out.push(statusCandidate(bag[key], 40) as SideCandidate);
    if (sharedStatus) for (const key of SHARED_STATUS_KEYS) out.push(statusCandidate(bag[key], 50) as SideCandidate);
    for (const key of boolKeys) out.push(boolCandidate(bag[key], 30) as SideCandidate);
  }
  return out.filter(Boolean);
}

/** Member identity side from one record/section (solo overview, member row). */
export function memberVerificationFrom(...sections: unknown[]): SideCandidate | null {
  return memberVerification(sections, true);
}

function memberVerification(sections: unknown[], sharedStatus: boolean): SideCandidate | null {
  const bags: Bag[] = [];
  const identityBags = new Set<Bag>();
  for (const section of sections) {
    const bag = asBag(section);
    if (!bag) continue;
    bags.push(bag);
    for (const key of ["identity", "user", "member", "currentUser", "current_user", "me", "profile",
      "identityVerification", "identity_verification", "userIdentityVerification",
      "user_identity_verification", "verification", "record"]) {
      const nested = asBag(bag[key]);
      if (nested) { bags.push(nested); identityBags.add(nested); }
    }
  }
  const candidates = candidatesFrom(bags, MEMBER_STATUS_KEYS, MEMBER_BOOL_KEYS, sharedStatus);
  for (const bag of bags) {
    // Bare verification_status / status only inside an identity-shaped bag,
    // so a membership or contribution status is never read as identity.
    if ("verification_status" in bag || "verificationStatus" in bag) {
      const c = statusCandidate(bag.verification_status ?? bag.verificationStatus, 40);
      if (c) candidates.push(c);
    }
    if ((identityBags.has(bag) || "user_id" in bag || "user_email" in bag || "verified_at" in bag || "last_error" in bag) && "status" in bag) {
      const c = statusCandidate(bag.status, 35);
      if (c) candidates.push(c);
    }
    const bare = boolCandidate(bag.is_verified ?? bag.isVerified, 30);
    if (bare) candidates.push(bare);
  }
  return pick(candidates);
}

/** Club connected-account side from one record/section (club list row, overview). */
export function clubVerificationFrom(...sections: unknown[]): SideCandidate | null {
  const bags: Bag[] = [];
  const accountBags = new Set<Bag>();
  for (const section of sections) {
    const bag = asBag(section);
    if (!bag) continue;
    bags.push(bag);
    for (const key of ["club", "clubInfo", "cashAccount", "cash_account", "clubCashAccount",
      "club_cash_account", "clubStripeAccount", "club_stripe_account", "stripeAccount",
      "stripe_account", "connectedAccount", "connected_account", "verification", "record"]) {
      const nested = asBag(bag[key]);
      if (nested) { bags.push(nested); if (key !== "club" && key !== "clubInfo") accountBags.add(nested); }
    }
  }
  const candidates = candidatesFrom(bags, CLUB_STATUS_KEYS, CLUB_BOOL_KEYS, true);
  for (const bag of bags) {
    // Web's Club Cash Account rule: onboarding_status "complete" reads
    // Verified. charges_enabled only vetoes when explicitly false; the
    // older mobile rule required both fields and missed payloads that
    // carry only the cash-account status.
    const onboarding = bag.onboarding_status ?? bag.onboardingStatus;
    const charges = bag.charges_enabled ?? bag.chargesEnabled;
    if (typeof onboarding === "string" && onboarding.trim()) {
      const status = parseStripeVerificationStatus(onboarding);
      if (status) candidates.push({ status: status === "Verified" && charges === false ? "Action Required" : status, known: true, priority: 35 });
    } else if (typeof charges === "boolean") {
      candidates.push({ status: charges ? "Verified" : "Action Required", known: true, priority: 25 });
    }
    if ((accountBags.has(bag) || "stripe_account_id" in bag || "requirements_currently_due" in bag) && "status" in bag) {
      const c = statusCandidate(bag.status, 35);
      if (c) candidates.push(c);
    }
  }
  return pick(candidates);
}

function applySide(state: StripePaymentState, side: "member" | "club", candidate: SideCandidate | null) {
  if (!candidate) return;
  if (side === "member") {
    state.memberVerificationKnown = true;
    state.memberVerificationStatus = candidate.status;
    state.memberVerified = candidate.status === "Verified";
  } else {
    state.clubVerificationKnown = true;
    state.clubVerificationStatus = candidate.status;
    state.clubVerified = candidate.status === "Verified";
  }
}

/**
 * Normalize the payment state from one Club payload (any resource). Reads
 * every section that payload may carry: root, contributions, payment,
 * settings, club identity, overview, access/membership, more/management,
 * bank/cash-account and identity sections.
 */
export function normalizeStripePayment(rootValue: unknown): StripePaymentState {
  const root = asBag(rootValue) ?? {};
  const contributions = asBag(root.contributions) ?? {};
  const payment = asBag(root.contributionPayment ?? root.contribution_payment ??
    root.stripeContribution ?? root.stripe_contribution ?? contributions.payment ?? root.payment) ?? {};
  const stripeStatus = asBag(payment.stripeStatus ?? payment.stripe_status ??
    root.stripeStatus ?? root.stripe_status ?? contributions.stripeStatus ?? contributions.stripe_status) ?? {};
  const settings = asBag(payment.settings ?? root.settings ?? contributions.settings ??
    root.clubSettings ?? root.club_settings) ?? {};
  const clubBags = [root, contributions, payment, asBag(root.club) ?? {}, asBag(root.clubInfo) ?? {},
    asBag(root.overview) ?? {}, asBag(root.summary) ?? {}, asBag(root.more) ?? {},
    asBag(root.management) ?? {}, asBag(root.bank) ?? {}, asBag(root.banking) ?? {}];
  const memberBags = [root, contributions, payment, asBag(root.access) ?? {},
    asBag(root.membership) ?? {}, asBag(root.myMembership) ?? {}, asBag(root.overview) ?? {}];

  // Batch 14: mobileGetClubData contributions/settings return
  // stripeVerification: contributionEligibility(memberIdentity, clubAccount)
  // — the server's own both-sides gate. Read it as the primary source;
  // solo/club loader reads merged by the screen remain fallback.
  const eligibility = asBag(root.stripeVerification ?? root.stripe_verification ??
    contributions.stripeVerification ?? contributions.stripe_verification) ?? {};
  const eligibilityMember = eligibility.member ?? eligibility.memberIdentity ??
    eligibility.member_identity ?? eligibility.identity ?? eligibility.user ??
    eligibility.memberStatus ?? eligibility.member_status ??
    eligibility.memberVerification ?? eligibility.member_verification;
  const eligibilityClub = eligibility.club ?? eligibility.clubAccount ??
    eligibility.club_account ?? eligibility.account ?? eligibility.connectedAccount ??
    eligibility.connected_account ?? eligibility.clubStatus ?? eligibility.club_status ??
    eligibility.clubVerification ?? eligibility.club_verification;
  const eligibilityState = emptyStripePaymentState();
  applySide(eligibilityState, "member", pick([
    statusCandidate(eligibilityMember, 60),
    memberVerificationFrom(eligibilityMember),
    boolCandidate(eligibility.memberVerified ?? eligibility.member_verified ??
      eligibility.identityVerified ?? eligibility.identity_verified, 60),
  ]));
  applySide(eligibilityState, "club", pick([
    statusCandidate(eligibilityClub, 60),
    clubVerificationFrom(eligibilityClub),
    boolCandidate(eligibility.clubVerified ?? eligibility.club_verified ??
      eligibility.accountVerified ?? eligibility.account_verified, 60),
  ]));
  const eligibilityFlag = eligibility.eligible ?? eligibility.canContribute ??
    eligibility.can_contribute ?? eligibility.allowed ?? eligibility.ready;
  if (typeof eligibilityFlag === "boolean" && eligibilityFlag &&
      !eligibilityState.memberVerificationKnown && !eligibilityState.clubVerificationKnown) {
    // Server says eligible but sent no per-side status: both sides pass.
    applySide(eligibilityState, "member", { status: "Verified", known: true, priority: 60 });
    applySide(eligibilityState, "club", { status: "Verified", known: true, priority: 60 });
  }

  const state = emptyStripePaymentState();
  // A bare stripe_verification on a Club payload is the Club's shared
  // status; the member side reads it only from identity-shaped sections.
  // The solo overview (merged later by the screen) is the member authority.
  applySide(state, "member", pick([
    memberVerification(memberBags, false),
    memberVerificationFrom(root.identityVerification, root.identity_verification,
      payment.identityVerification, payment.identity_verification,
      root.currentUser, root.current_user, root.me, root.member, root.user),
  ]));
  applySide(state, "club", clubVerificationFrom(...clubBags));

  // Eligibility object wins over legacy shapes read above.
  if (eligibilityState.memberVerificationKnown) applySide(state, "member",
    { status: eligibilityState.memberVerificationStatus, known: true, priority: 60 });
  if (eligibilityState.clubVerificationKnown) applySide(state, "club",
    { status: eligibilityState.clubVerificationStatus, known: true, priority: 60 });

  const available = typeof stripeStatus.available === "boolean" ? stripeStatus.available : undefined;
  // Legacy server-computed availability fills only sides with no status of
  // their own; an explicit Pending/Action Required always wins over it.
  if (available === true) {
    if (!state.memberVerificationKnown) applySide(state, "member", { status: "Verified", known: true, priority: 10 });
    if (!state.clubVerificationKnown) applySide(state, "club", { status: "Verified", known: true, priority: 10 });
  }

  const toggle = settings.stripe_contributions_enabled ?? settings.stripeContributionsEnabled;
  const explicitEnabled = payment.stripeEnabled ?? payment.stripe_enabled ?? payment.enabled ??
    root.stripeEnabled ?? root.stripe_enabled;
  if (typeof explicitEnabled === "boolean" || available !== undefined || typeof toggle === "boolean") {
    state.stripeEnabledKnown = true;
    state.stripeEnabled = explicitEnabled !== false && available !== false && toggle !== false &&
      (explicitEnabled === true || available === true || toggle === true);
  } else {
    // No enabled flag arrived: mirror web, where the toggle defaults on and
    // both Verified sides are the whole gate.
    state.stripeEnabled = state.memberVerified && state.clubVerified;
  }
  state.checkoutUrl = payment.checkoutUrl ?? payment.checkout_url ?? payment.url ?? null;
  state.unavailableReason = payment.unavailableReason ?? payment.unavailable_reason ??
    stripeStatus.reason ?? null;
  return state;
}

/** Payment state carrying only the member side (solo mobile overview). */
export function memberStripePaymentState(soloOverview: unknown): StripePaymentState {
  const state = emptyStripePaymentState();
  applySide(state, "member", memberVerificationFrom(soloOverview));
  return state;
}

/** Payment state carrying only the Club side (club status list row/overview). */
export function clubStripePaymentState(clubRecord: unknown): StripePaymentState {
  const state = emptyStripePaymentState();
  applySide(state, "club", clubVerificationFrom(clubRecord));
  return state;
}

/**
 * Merge states from every payload already fetched, oldest first: the last
 * known status per side wins (authoritative loaders go last), an explicit
 * Stripe-off anywhere wins over derived-on, and unknown never overwrites
 * known.
 */
export function mergeStripePaymentStates(states: (Partial<StripePaymentState> | null | undefined)[]): StripePaymentState {
  const merged = emptyStripePaymentState();
  let explicitOff = false;
  let explicitOn = false;
  for (const partial of states) {
    if (!partial) continue;
    const state = { ...emptyStripePaymentState(), ...partial };
    if (state.memberVerificationKnown) {
      merged.memberVerificationKnown = true;
      merged.memberVerificationStatus = state.memberVerificationStatus;
      merged.memberVerified = state.memberVerified;
    }
    if (state.clubVerificationKnown) {
      merged.clubVerificationKnown = true;
      merged.clubVerificationStatus = state.clubVerificationStatus;
      merged.clubVerified = state.clubVerified;
    }
    if (state.stripeEnabledKnown) {
      merged.stripeEnabledKnown = true;
      if (state.stripeEnabled) explicitOn = true; else explicitOff = true;
    }
    if (state.checkoutUrl) merged.checkoutUrl = state.checkoutUrl;
    if (state.unavailableReason) merged.unavailableReason = state.unavailableReason;
  }
  merged.stripeEnabled = merged.stripeEnabledKnown
    ? explicitOn && !explicitOff
    : merged.memberVerified && merged.clubVerified;
  return merged;
}

export type StripeGateKind =
  | "ready" | "other_member" | "member_not_verified" | "club_not_verified"
  | "verification_data_missing" | "stripe_disabled";

export interface StripeGate {
  ready: boolean;
  kind: StripeGateKind;
  reason: string;
}

const memberBlocker = (status: StripeVerificationStatus | null): string =>
  status === "Pending"
    ? "Your identity verification is Pending. Stripe unlocks once it reads Verified — you do not need to start over."
    : status === "Action Required"
      ? "Your identity verification is Action Required. Open CoShares web to finish it and unlock Stripe contributions."
      : status === "Not Started"
        ? "Your identity verification is Not Started. Verify your identity on CoShares web to unlock Stripe contributions."
        : "Verify your identity on CoShares web to unlock Stripe contributions.";

const clubBlocker = (status: StripeVerificationStatus | null): string =>
  status === "Pending"
    ? "The Club cash account verification is Pending. Stripe unlocks once it reads Verified."
    : status === "Action Required"
      ? "The Club cash account verification is Action Required. A Club admin can finish it on CoShares web."
      : status === "Not Started"
        ? "The Club cash account verification is Not Started. A Club admin can set it up on CoShares web."
        : "The Club Stripe account verification is not complete yet.";

/**
 * The one gate the Contribute sheet reads. Stripe is ready only when both
 * sides are Verified and Stripe is not explicitly off. A side whose status
 * never arrived reads as missing data — never as "go verify" — so a member
 * who already verified on web is never told to verify again.
 */
export function stripeGate(payment: Partial<StripePaymentState> | null | undefined, ownEntry = true): StripeGate {
  const state = { ...emptyStripePaymentState(), ...(payment ?? {}) };
  if (!ownEntry) {
    return { ready: false, kind: "other_member", reason: "Stripe checkout is tied to the verified member completing payment." };
  }
  if (state.memberVerified && state.clubVerified && state.stripeEnabled) {
    return { ready: true, kind: "ready", reason: "" };
  }
  const blockers: string[] = [];
  if (state.memberVerificationKnown && !state.memberVerified) blockers.push(memberBlocker(state.memberVerificationStatus));
  if (state.clubVerificationKnown && !state.clubVerified) blockers.push(clubBlocker(state.clubVerificationStatus));
  if (blockers.length) {
    return {
      ready: false,
      kind: state.memberVerificationKnown && !state.memberVerified ? "member_not_verified" : "club_not_verified",
      reason: blockers.join(" "),
    };
  }
  if (!state.memberVerificationKnown || !state.clubVerificationKnown) {
    const missing = !state.memberVerificationKnown && !state.clubVerificationKnown
      ? "Stripe verification status"
      : !state.memberVerificationKnown
        ? "Your identity verification status"
        : "The Club cash account verification status";
    return {
      ready: false,
      kind: "verification_data_missing",
      reason: `${missing} did not come through to the app yet, so Stripe stays off here. Manual entry still works — if you already verified on CoShares web, you do not need to verify again.`,
    };
  }
  return {
    ready: false,
    kind: "stripe_disabled",
    reason: state.unavailableReason || "Both verifications read Verified, but Stripe contributions are not enabled for this Club yet.",
  };
}
