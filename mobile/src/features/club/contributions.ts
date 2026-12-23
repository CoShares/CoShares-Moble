import type { ClubData } from "../../../contracts/v1";

export type ContributionPeriod = "week" | "month" | "year";
export type ContributionItem = ClubData["contributions"]["items"][number];
type ContributionMember = { id: string; userId?: string | null; name: string; email?: string | null };

// Batch 18 (Derrick Dec 22, mirror web exactly): ManualContribution is the
// one contribution record set, exactly as web useClubFinancials derives
// it. Totals and ownership count APPROVED manual rows only (status
// approved, or the row's week submission approved), grouped by user_id
// only. Stripe rows are pending/processing display only — a settled
// Stripe contribution already has an approved manual twin the webhook
// created, and that twin is the counted record. LedgerEntry rows never
// enter the records list. Draft/submitted rows display as pending and
// never enter a total; rejected rows are excluded entirely.

export function isClubContributionAdmin(role?: string | null) {
  return /admin|owner/i.test(role ?? "");
}

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function startOfContributionPeriod(value: Date, period: ContributionPeriod) {
  const result = new Date(value);
  result.setHours(12, 0, 0, 0);
  if (period === "week") result.setDate(result.getDate() - result.getDay());
  if (period === "month") result.setDate(1);
  if (period === "year") result.setMonth(0, 1);
  return result;
}

export function shiftContributionPeriod(value: Date, period: ContributionPeriod, direction: -1 | 1) {
  const result = startOfContributionPeriod(value, period);
  if (period === "week") result.setDate(result.getDate() + direction * 7);
  if (period === "month") result.setMonth(result.getMonth() + direction);
  if (period === "year") result.setFullYear(result.getFullYear() + direction);
  return result;
}

export function contributionPeriodLabel(value: Date, period: ContributionPeriod) {
  const start = startOfContributionPeriod(value, period);
  if (period === "week") return `Week of ${dateKey(start)}`;
  if (period === "month") return start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return String(start.getFullYear());
}

const roundCents = (value: number) => Math.round(value * 100) / 100;
const normStatus = (value?: string | null) => (value ?? "").trim().toLowerCase();

// Web ManualContribution statuses are draft/submitted/approved/rejected.
// The mobile DTO may spell the approved state complete/completed/
// confirmed; those synonyms count as approved, nothing else does. An
// absent or unknown status is never counted — it displays as pending.
const APPROVED_STATUSES = new Set(["approved", "complete", "completed", "confirmed", "paid", "succeeded"]);
const REJECTED_STATUSES = new Set(["rejected", "declined", "void", "voided", "cancelled", "canceled", "failed", "refunded"]);

export type ApprovableContribution = {
  status?: string | null;
  weekSubmissionId?: string | null;
  approved?: boolean;
  pending?: boolean;
};

export function isRejectedContribution(item: ApprovableContribution): boolean {
  return REJECTED_STATUSES.has(normStatus(item.status));
}

export function isApprovedContribution(
  item: ApprovableContribution,
  approvedSubmissionIds?: ReadonlySet<string>,
): boolean {
  if (isRejectedContribution(item)) return false;
  if (item.approved === true) return true;
  if (APPROVED_STATUSES.has(normStatus(item.status))) return true;
  return Boolean(
    item.weekSubmissionId && approvedSubmissionIds?.has(String(item.weekSubmissionId)),
  );
}

// Draft/submitted (and any other not-yet-approved, not-rejected) rows:
// shown as pending, never in a total. Pending Stripe rows land here too.
export function isPendingContribution(
  item: ApprovableContribution,
  approvedSubmissionIds?: ReadonlySet<string>,
): boolean {
  return !isRejectedContribution(item) && !isApprovedContribution(item, approvedSubmissionIds);
}

export function approvedSubmissionIdSet(
  weekSubmissions: Array<{ id: string; status?: string | null }> = [],
): Set<string> {
  return new Set(
    weekSubmissions.filter(item => normStatus(item.status) === "approved").map(item => String(item.id)),
  );
}

export function contributionInPeriod(
  item: Pick<ContributionItem, "date" | "weekKey"> & { dateIsEntryDate?: boolean },
  value: Date,
  period: ContributionPeriod,
) {
  const resolved = resolveContributionDate(item).date;
  if (!resolved) return false;
  const date = new Date(`${resolved}T12:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const start = startOfContributionPeriod(value, period);
  const end = shiftContributionPeriod(start, period, 1);
  return date >= start && date < end;
}

// Member totals for one period, web-style: approved manual rows only,
// grouped by user_id only — never email or name, which is what split one
// person into two totals and invented phantom placeholder groups.
// Placeholder rows group under their placeholder id like anyone else.
// A row with no user_id cannot be attributed; it lands in one honest
// unattributed bucket so member totals still reconcile with the period
// total instead of vanishing or crediting the enterer.
export function contributionTotals(
  items: ContributionItem[],
  value: Date,
  period: ContributionPeriod,
  approvedSubmissionIds?: ReadonlySet<string>,
) {
  const totals = new Map<string, { userId: string; name: string; total: number; count: number }>();
  // Id order first so the display name picked per user_id is the same on
  // every reload of the same data, whatever order the server sent.
  const ordered = [...items].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const item of ordered) {
    if (!isApprovedContribution(item, approvedSubmissionIds)) continue;
    if (!contributionInPeriod(item, value, period)) continue;
    const key = item.userId?.trim() ? String(item.userId) : "";
    const current = totals.get(key) ?? {
      userId: key,
      name: item.memberName?.trim() && !/^(club\s+)?member$/i.test(item.memberName.trim())
        ? item.memberName.trim()
        : "Member record unavailable",
      total: 0,
      count: 0,
    };
    if (current.name === "Member record unavailable" && item.memberName?.trim() && !/^(club\s+)?member$/i.test(item.memberName.trim())) {
      current.name = item.memberName.trim();
    }
    current.total = roundCents(current.total + item.amount);
    current.count += 1;
    totals.set(key, current);
  }
  return [...totals.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId),
  );
}

// All-time and period totals come from the same approved manual set as
// member totals — never the server LedgerEntry sums, which disagreed
// with the records on the same screen.
export function approvedContributionSum(
  items: ContributionItem[],
  approvedSubmissionIds?: ReadonlySet<string>,
  predicate?: (item: ContributionItem) => boolean,
): number {
  let total = 0;
  for (const item of items) {
    if (!isApprovedContribution(item, approvedSubmissionIds)) continue;
    if (predicate && !predicate(item)) continue;
    total += item.amount;
  }
  return roundCents(total);
}

export function periodApprovedTotal(
  items: ContributionItem[],
  value: Date,
  period: ContributionPeriod,
  approvedSubmissionIds?: ReadonlySet<string>,
): number {
  return approvedContributionSum(items, approvedSubmissionIds, item => contributionInPeriod(item, value, period));
}

export function isConfirmedStripeContribution(item: ContributionItem) {
  const stripe = /stripe/i.test(`${item.source ?? ""} ${item.type ?? ""}`);
  if (!stripe) return false;
  // The counted record is the approved manual twin the Stripe webhook
  // created on payment success; a pending/processing Stripe row is not
  // confirmed money yet.
  if (/pending|processing|failed|cancel|refund/i.test(item.paymentStatus ?? "")) return false;
  return isApprovedContribution(item) || /succeeded|paid|confirmed/i.test(item.paymentStatus ?? "");
}

export function contributionIdempotencyKey(clubId: string, userId: string, date: string) {
  return `club-contribution:${clubId}:${userId}:${date}`;
}

export function contributionMemberName(
  item: Pick<ContributionItem, "userId" | "memberName" | "memberEmail">,
  members: ContributionMember[],
  viewer?: { id?: string | null; name?: string | null; email?: string | null },
  placeholders: Array<{ id: string; displayName: string }> = [],
) {
  // Placeholder names resolve by placeholder id from the placeholders
  // list first, then the row's own user_name (non-admins may not receive
  // the list, and their totals must still name the placeholder).
  const placeholder = item.userId ? placeholders.find(candidate => candidate.id === item.userId) : undefined;
  if (placeholder?.displayName?.trim()) return placeholder.displayName.trim();
  const explicit = item.memberName?.trim();
  if (explicit && !/^(club\s+)?member$/i.test(explicit)) return explicit;
  const userId = item.userId?.trim();
  const email = item.memberEmail?.trim().toLowerCase();
  const member = members.find(candidate =>
    (userId && (candidate.userId === userId || candidate.id === userId)) ||
    (email && candidate.email?.trim().toLowerCase() === email),
  );
  if (member?.name?.trim()) return member.name.trim();
  if (userId && viewer?.id === userId) return viewer.name?.trim() || viewer.email?.split("@")[0] || "Member record unavailable";
  if (email) return email.split("@")[0];
  return "Member record unavailable";
}

// Batch 18 date rule, mirroring web: the manual row's `date` (the day
// the contribution is FOR) is authoritative. week_key (the Sunday
// starting its week) is used only when date is absent. The entry/created
// timestamp NEVER assigns a row to a period — a row with neither date
// nor week_key is undated and shows in the undated section, exactly the
// honest state web would have for it. (Batch 12/13 let week_key override
// a disagreeing date and fell back to the entry date; both moved rows
// into weeks web never put them in.)
export type ContributionDateInput = string | number | null | undefined | ReadonlyArray<string | number | null | undefined>;

function validDayKey(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 12);
  // Reject rollovers like 2026-02-30 instead of silently moving the record.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return dateKey(date);
}

// Parse one ledger date/week value to a local "yyyy-MM-dd" day key.
// Accepts yyyy-MM-dd (optionally a full ISO datetime — the written day is
// kept, never timezone-shifted), yyyy/MM/dd, MM/DD/YYYY, MM-DD-YYYY,
// ISO week keys ("2026-W40" → the Sunday starting that week, matching
// the Sunday week_key convention), and epoch seconds/milliseconds.
export function parseContributionDay(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : dateKey(date);
  }
  const text = value.trim();
  if (!text) return null;
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (match) return validDayKey(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (match) return validDayKey(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (match) return validDayKey(Number(match[3]), Number(match[1]), Number(match[2]));
  match = text.match(/^(\d{4})-?W(\d{1,2})$/i);
  if (match) {
    const year = Number(match[1]), week = Number(match[2]);
    if (week < 1 || week > 53) return null;
    // ISO week 1 contains Jan 4; its Monday minus one day is the Sunday
    // week_key for that week.
    const jan4 = new Date(year, 0, 4, 12);
    const monday = new Date(jan4);
    monday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (week - 1) * 7);
    monday.setDate(monday.getDate() - 1);
    return dateKey(monday);
  }
  if (/^\d{10,13}$/.test(text)) return parseContributionDay(Number(text));
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : dateKey(parsed);
}

function firstParseableDay(input: ContributionDateInput): string | null {
  const candidates = Array.isArray(input) ? input : [input];
  for (const candidate of candidates) {
    const day = parseContributionDay(candidate as string | number | null | undefined);
    if (day) return day;
  }
  return null;
}


export function resolveContributionDate(item: {
  date?: ContributionDateInput;
  weekKey?: ContributionDateInput;
  entryDate?: ContributionDateInput;
  submittedAt?: ContributionDateInput;
  dateIsEntryDate?: boolean;
}): { date: string | null; derivedFromWeek: boolean; derivedFromEntry: boolean } {
  // A date an older build stamped from the entry timestamp is not a
  // contribution date; ignore it so cached rows cannot re-enter a period.
  const validDay = item.dateIsEntryDate ? null : firstParseableDay(item.date);
  if (validDay) return { date: validDay, derivedFromWeek: false, derivedFromEntry: false };
  const validWeek = firstParseableDay(item.weekKey);
  if (validWeek) return { date: validWeek, derivedFromWeek: true, derivedFromEntry: false };
  return { date: null, derivedFromWeek: false, derivedFromEntry: false };
}

// Records with no contribution date or week. These surface in an honest
// undated section, never assigned to a period by their entry date.
export function undatedContributions<T extends { date?: string | null; weekKey?: string | null; dateIsEntryDate?: boolean }>(items: T[]): T[] {
  return items.filter(item => !resolveContributionDate(item).date);
}

// Deterministic order: contribution date descending, then id ascending,
// undated last. The same data reloads in the same order with the same
// totals, whatever order the server returned.
export function sortContributionsByDate<T extends { id?: string; date?: string | null; weekKey?: string | null; dateIsEntryDate?: boolean }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const left = resolveContributionDate(a).date ?? "";
    const right = resolveContributionDate(b).date ?? "";
    if (left !== right) return right.localeCompare(left);
    return String(a.id ?? "").localeCompare(String(b.id ?? ""));
  });
}

// Web parity (StripeContributionModal): 2.9% + $0.30 processing fee added
// on top, so the Club receives the full contribution amount.
export function stripeContributionFee(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round((amount * 0.029 + 0.3) * 100) / 100;
}

// Batch 18 My view: the contributor user_id decides — the signed-in id
// or the viewer's membership id. Web writes the contributor's id on
// every manual row (an admin entering for Jaylon writes Jaylon's id),
// so user_id is trusted exactly as web trusts it. The Batch 15
// name/email identity safety remains only as a fallback for rows that
// arrive with no user_id at all; email/name never group totals.
export type ContributionViewer = { id?: string | null; email?: string | null; name?: string | null; membershipId?: string | null };

const normText = (value?: string | null) => value?.trim().toLowerCase() ?? "";
const emailPrefix = (value?: string | null) => normText(value).split("@")[0] ?? "";

// Grouping key is the contributor user_id only.
export function contributionContributorKey(
  item: { userId?: string | null; memberName?: string | null; memberEmail?: string | null },
): string {
  return item.userId?.trim() ? String(item.userId) : "unknown";
}

function memberMatchesViewer(member: ContributionMember, viewer: ContributionViewer): boolean {
  if (viewer.id && (member.userId === viewer.id || member.id === viewer.id)) return true;
  if (viewer.membershipId && member.id === viewer.membershipId) return true;
  const viewerEmail = normText(viewer.email);
  return Boolean(viewerEmail && normText(member.email) === viewerEmail);
}

export function isOwnContribution(
  item: { userId?: string | null; memberName?: string | null; memberEmail?: string | null; enteredById?: string | null },
  viewer: ContributionViewer,
  members: ContributionMember[] = [],
): boolean {
  if (item.userId?.trim()) {
    return Boolean(
      (viewer.id && item.userId === viewer.id) ||
      (viewer.membershipId && item.userId === viewer.membershipId),
    );
  }
  // No contributor id on the row: Batch 15 identity safety. A row whose
  // contributor cannot be determined stays out of My view.
  const viewerEmail = normText(viewer.email);
  const itemEmail = normText(item.memberEmail);
  const itemName = normText(item.memberName);
  const viewerNames = new Set([normText(viewer.name), normText(viewer.name).split(" ")[0], emailPrefix(viewer.email)].filter(Boolean));
  for (const member of members) {
    if (memberMatchesViewer(member, viewer)) {
      viewerNames.add(normText(member.name));
      continue;
    }
    if (itemEmail && normText(member.email) === itemEmail) return false;
    if (itemName && (normText(member.name) === itemName || emailPrefix(member.email) === itemName)) return false;
  }
  if (viewerEmail && itemEmail) return itemEmail === viewerEmail;
  if (itemName && !/^(club\s+)?member$/.test(itemName)) return viewerNames.has(itemName);
  return false;
}

// Earliest contribution day across loaded records. The period navigator
// has no hard floor; this is the honest back-stop the UI can name, and
// it moves earlier automatically as fuller history loads.
export function earliestContributionDay(
  items: Array<Pick<ContributionItem, "date" | "weekKey"> & { dateIsEntryDate?: boolean }>,
): string | null {
  let earliest: string | null = null;
  for (const item of items) {
    const day = resolveContributionDate(item).date;
    if (day && (!earliest || day < earliest)) earliest = day;
  }
  return earliest;
}

// ─── Catch-up, computed like web CatchUpTracker ──────────────────────
// Config lives on ClubSettings.catch_up_periods_json: a list of
// {start_date, end_date, max_amount, frequency} periods. Expected per
// member = sum over periods of (periods elapsed × max_amount); actual =
// status-approved manual rows on/after the earliest period start,
// grouped by user_id (placeholders are their own rows, as on web).
// Catch-up = max(0, expected − actual); ahead at/above expected, on
// track within 10%, behind below that. No config in the payload means
// an honest empty result, never a server row of unknown origin.
export type CatchUpPeriod = {
  startDate: string;
  endDate: string | null;
  maxAmount: number;
  frequency: "weekly" | "monthly" | "quarterly";
};

export type CatchUpRow = {
  id: string;
  userId: string;
  userName: string;
  periodKey: string;
  amount: number;
  status: "ahead" | "on_track" | "behind";
  asOfDate: string;
  notes: string | null;
  totalContributed: number;
  maxExpected: number;
};

function catchUpPeriodFrom(value: unknown): CatchUpPeriod | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const startDate = parseContributionDay((row.start_date ?? row.startDate) as string);
  const endRaw = row.end_date ?? row.endDate;
  const endDate = endRaw ? parseContributionDay(endRaw as string) : null;
  const maxAmount = Number(row.max_amount ?? row.maxAmount);
  const frequency = normStatus(row.frequency as string);
  if (!startDate || !Number.isFinite(maxAmount) || maxAmount <= 0) return null;
  if (frequency !== "weekly" && frequency !== "monthly" && frequency !== "quarterly") return null;
  return { startDate, endDate, maxAmount, frequency };
}

export function parseCatchUpPeriods(config: unknown): CatchUpPeriod[] {
  if (config == null) return [];
  if (typeof config === "string") {
    if (!config.trim()) return [];
    try { return parseCatchUpPeriods(JSON.parse(config)); } catch { return []; }
  }
  if (Array.isArray(config)) {
    return config.map(catchUpPeriodFrom).filter((period): period is CatchUpPeriod => period !== null);
  }
  if (typeof config === "object") {
    const row = config as Record<string, unknown>;
    for (const key of ["catch_up_periods_json", "catchUpPeriodsJson", "catch_up_periods", "catchUpPeriods", "periods"]) {
      if (row[key] !== undefined) {
        const periods = parseCatchUpPeriods(row[key]);
        if (periods.length) return periods;
      }
    }
    for (const key of ["settings", "clubSettings", "club_settings"]) {
      if (row[key] !== undefined) {
        const periods = parseCatchUpPeriods(row[key]);
        if (periods.length) return periods;
      }
    }
  }
  return [];
}

// Ported from web periodsInRange: distinct Sun–Sat weeks, calendar
// months, or calendar quarters touched by [start, min(end, today)].
function catchUpPeriodsInRange(period: CatchUpPeriod, today: Date): number {
  const start = new Date(`${period.startDate}T12:00:00`);
  const rawEnd = period.endDate ? new Date(`${period.endDate}T12:00:00`) : today;
  const effective = rawEnd < today ? rawEnd : today;
  if (effective < start) return 0;
  if (period.frequency === "weekly") {
    const cursor = startOfContributionPeriod(start, "week");
    let count = 0;
    while (cursor <= effective) {
      count += 1;
      cursor.setDate(cursor.getDate() + 7);
    }
    return count;
  }
  if (period.frequency === "monthly") {
    return Math.max(0, (effective.getFullYear() * 12 + effective.getMonth()) - (start.getFullYear() * 12 + start.getMonth()) + 1);
  }
  return Math.max(
    0,
    Math.floor((effective.getFullYear() * 12 + effective.getMonth()) / 3) -
      Math.floor((start.getFullYear() * 12 + start.getMonth()) / 3) + 1,
  );
}

export function computeCatchUp(
  items: ContributionItem[],
  config: unknown,
  today: Date = new Date(),
): CatchUpRow[] {
  const periods = parseCatchUpPeriods(config);
  if (!periods.length) return [];
  const maxExpected = roundCents(
    periods.reduce((sum, period) => sum + catchUpPeriodsInRange(period, today) * period.maxAmount, 0),
  );
  const cutoff = periods.map(period => period.startDate).sort()[0];
  const totals = new Map<string, { userId: string; userName: string; total: number }>();
  const ordered = [...items].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const item of ordered) {
    // Approved rows only, the same approved set as every other total.
    if (!isApprovedContribution(item)) continue;
    const day = resolveContributionDate(item).date;
    if (!day || day < cutoff) continue;
    const userId = item.userId?.trim() ? String(item.userId) : "";
    if (!userId) continue;
    const current = totals.get(userId) ?? {
      userId,
      userName: item.memberName?.trim() || item.memberEmail?.trim() || userId,
      total: 0,
    };
    current.total = roundCents(current.total + item.amount);
    totals.set(userId, current);
  }
  return [...totals.values()]
    .map(member => ({
      id: `catch-up:${member.userId}`,
      userId: member.userId,
      userName: member.userName,
      periodKey: cutoff,
      amount: roundCents(Math.max(0, maxExpected - member.total)),
      status: (maxExpected <= 0 || member.total >= maxExpected * 0.9
        ? member.total >= maxExpected && maxExpected > 0 ? "ahead" : "on_track"
        : "behind") as CatchUpRow["status"],
      asOfDate: dateKey(today),
      notes: null,
      totalContributed: member.total,
      maxExpected,
    }))
    .sort((a, b) => b.totalContributed - a.totalContributed || a.userId.localeCompare(b.userId));
}
