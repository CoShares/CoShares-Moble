import type { ClubData } from "../../../contracts/v1";

export type ContributionPeriod = "week" | "month" | "year";
export type ContributionItem = ClubData["contributions"]["items"][number];
type ContributionMember = { id: string; userId?: string | null; name: string; email?: string | null };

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

export function contributionInPeriod(item: Pick<ContributionItem, "date" | "weekKey"> & { submittedAt?: string | null; dateIsEntryDate?: boolean }, value: Date, period: ContributionPeriod) {
  const resolved = resolveContributionDate(item).date;
  if (!resolved) return false;
  const date = new Date(`${resolved}T12:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const start = startOfContributionPeriod(value, period);
  const end = shiftContributionPeriod(start, period, 1);
  return date >= start && date < end;
}

// Ledger rows and their server-returned amounts/statuses stay authoritative.
// This helper only groups the rows for a selected presentation window.
export function contributionTotals(items: ContributionItem[], value: Date, period: ContributionPeriod) {
  const totals = new Map<string, { userId: string; name: string; total: number; count: number }>();
  for (const item of items) {
    if (!contributionInPeriod(item, value, period)) continue;
    // Batch 15: group by contributor identity (email, then name), never by
    // a userId that may be the admin who entered the row for someone else.
    const key = contributionContributorKey(item);
    const current = totals.get(key) ?? { userId: item.userId || key, name: item.memberName || item.memberEmail?.split("@")[0] || "Club member", total: 0, count: 0 };
    current.total += item.amount;
    current.count += 1;
    totals.set(key, current);
  }
  return [...totals.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function isConfirmedStripeContribution(item: ContributionItem) {
  const stripe = /stripe/i.test(`${item.source ?? ""} ${item.type ?? ""}`);
  if (!stripe) return false;
  return /succeeded|paid|confirmed/i.test(item.paymentStatus ?? "") && /approved|complete|completed/i.test(item.status);
}

export function contributionIdempotencyKey(clubId: string, userId: string, date: string) {
  return `club-contribution:${clubId}:${userId}:${date}`;
}

export function contributionMemberName(
  item: Pick<ContributionItem, "userId" | "memberName" | "memberEmail">,
  members: ContributionMember[],
  viewer?: { id?: string | null; name?: string | null; email?: string | null },
) {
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

// Batch 12 (Derrick Dec 21 screenshot 5): contribution records carry a
// ledger `date` (the day the contribution is FOR) and a `week_key` (the
// Sunday starting its week, "yyyy-MM-dd" on web). When the returned date
// disagrees with week_key, week_key wins for grouping/display — the
// payload's date was the entry date on backdated rows, which put 230
// records on one day.
//
// Batch 13 regression fix (Derrick Dec 21 11:26 PM): the mobile
// LedgerEntry DTO for those backdated rows carries NEITHER a ledger date
// NOR week_key — the only date on the row is the created/entry timestamp
// (pre-Batch-12 the adapter fell back to created_date, which is why all
// 230 read "For 2026-11-06"). Batch 12 removed that fallback, so every
// row resolved to null and period filtering silently dropped all of
// them while the server all-time total still counted them. Resolution
// order is now: true ledger date / week_key first (parsed in every
// format the ledger has used), then the entry timestamp as an honest,
// flagged fallback ("Recorded … · contribution date unavailable") so a
// record the all-time total counts can never vanish from its period.
// Rows with no usable date at all stay visible in an undated section.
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
}): { date: string | null; derivedFromWeek: boolean; derivedFromEntry: boolean } {
  const validDay = firstParseableDay(item.date);
  const validWeek = firstParseableDay(item.weekKey);
  if (validDay && validWeek) {
    const weekStart = dateKey(startOfContributionPeriod(new Date(`${validDay}T12:00:00`), "week"));
    if (weekStart !== validWeek) return { date: validWeek, derivedFromWeek: true, derivedFromEntry: false };
    return { date: validDay, derivedFromWeek: false, derivedFromEntry: false };
  }
  if (validDay) return { date: validDay, derivedFromWeek: false, derivedFromEntry: false };
  if (validWeek) return { date: validWeek, derivedFromWeek: true, derivedFromEntry: false };
  const entry = firstParseableDay(item.entryDate) ?? firstParseableDay(item.submittedAt);
  if (entry) return { date: entry, derivedFromWeek: false, derivedFromEntry: true };
  return { date: null, derivedFromWeek: false, derivedFromEntry: false };
}

// Records with no resolvable date in any field. These must surface in an
// honest undated section, never be dropped by a period filter while the
// all-time ledger total still counts them.
export function undatedContributions<T extends { date?: string | null; weekKey?: string | null; submittedAt?: string | null }>(items: T[]): T[] {
  return items.filter(item => !resolveContributionDate(item).date);
}

export function sortContributionsByDate<T extends { date?: string | null; weekKey?: string | null; submittedAt?: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const left = resolveContributionDate(a).date ?? "";
    const right = resolveContributionDate(b).date ?? "";
    return right.localeCompare(left);
  });
}

// Web parity (StripeContributionModal): 2.9% + $0.30 processing fee added
// on top, so the Club receives the full contribution amount.
export function stripeContributionFee(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round((amount * 0.029 + 0.3) * 100) / 100;
}

// Batch 15 (Derrick Dec 21 11:55 PM): "I'm seeing all of the contributions
// I've inputted for other people under my view." Manual rows an admin
// enters for another member can arrive with the ENTERER's id in userId
// while memberName/memberEmail name the contributor. My view must resolve
// the contributor, never the enterer: contributor email/name that points
// at another member wins over userId, an explicit name that is not the
// viewer never defaults into My view, and a row whose contributor cannot
// be determined stays out of My view (Club view still shows it).
export type ContributionViewer = { id?: string | null; email?: string | null; name?: string | null; membershipId?: string | null };

const normText = (value?: string | null) => value?.trim().toLowerCase() ?? "";
const emailPrefix = (value?: string | null) => normText(value).split("@")[0] ?? "";

export function contributionContributorKey(
  item: { userId?: string | null; memberName?: string | null; memberEmail?: string | null },
): string {
  const email = normText(item.memberEmail);
  if (email) return `email:${email}`;
  const name = normText(item.memberName);
  if (name && !/^(club\s+)?member$/.test(name)) return `name:${name}`;
  return item.userId || "unknown";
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
  const viewerEmail = normText(viewer.email);
  const itemEmail = normText(item.memberEmail);
  const itemName = normText(item.memberName);
  const viewerNames = new Set([normText(viewer.name), normText(viewer.name).split(" ")[0], emailPrefix(viewer.email)].filter(Boolean));
  for (const member of members) {
    if (memberMatchesViewer(member, viewer)) {
      if (viewer.id && member.userId === viewer.id) viewerNames.add(normText(member.name));
      if (viewerEmail && normText(member.email) === viewerEmail) viewerNames.add(normText(member.name));
      continue;
    }
    // Contributor fields pointing at another member beat any userId.
    if (itemEmail && normText(member.email) === itemEmail) return false;
    if (itemName && (normText(member.name) === itemName || emailPrefix(member.email) === itemName)) return false;
    if (item.userId && (member.userId === item.userId || member.id === item.userId)) {
      // userId belongs to another member; only an explicit viewer email
      // on the row can override it.
      return Boolean(viewerEmail && itemEmail === viewerEmail);
    }
  }
  if (viewerEmail && itemEmail) return itemEmail === viewerEmail;
  if (itemName && !/^(club\s+)?member$/.test(itemName)) {
    // An explicit contributor name that is not the viewer is someone
    // else's row, even when userId is the enterer (the viewer/admin).
    return viewerNames.has(itemName);
  }
  if (item.userId && viewer.id && item.userId === viewer.id) return true;
  if (item.userId && viewer.membershipId && item.userId === viewer.membershipId) return true;
  return false;
}

// Earliest resolvable contribution day across loaded records. The period
// navigator has no hard floor; this is the honest back-stop the UI can
// name, and it moves earlier automatically as fuller history loads.
export function earliestContributionDay(
  items: Array<Pick<ContributionItem, "date" | "weekKey"> & { submittedAt?: string | null }>,
): string | null {
  let earliest: string | null = null;
  for (const item of items) {
    const day = resolveContributionDate(item).date;
    if (day && (!earliest || day < earliest)) earliest = day;
  }
  return earliest;
}
