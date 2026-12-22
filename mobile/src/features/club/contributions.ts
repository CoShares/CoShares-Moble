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

export function contributionInPeriod(item: Pick<ContributionItem, "date" | "weekKey">, value: Date, period: ContributionPeriod) {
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
    const userId = item.userId || item.memberName || "unknown";
    const current = totals.get(userId) ?? { userId, name: item.memberName || "Club member", total: 0, count: 0 };
    current.total += item.amount;
    current.count += 1;
    totals.set(userId, current);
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
// Sunday starting its week). The created/backdated-entry timestamp is
// never the contribution date. When the returned date disagrees with
// week_key, week_key wins for grouping/display — the payload's date was
// the entry date on backdated rows, which put 230 records on one day.
export function resolveContributionDate(item: { date?: string | null; weekKey?: string | null }): { date: string | null; derivedFromWeek: boolean } {
  const day = item.date?.slice(0, 10) || null;
  const week = item.weekKey?.slice(0, 10) || null;
  const validDay = day && !Number.isNaN(new Date(`${day}T12:00:00`).getTime()) ? day : null;
  const validWeek = week && !Number.isNaN(new Date(`${week}T12:00:00`).getTime()) ? week : null;
  if (validDay && validWeek) {
    const weekStart = dateKey(startOfContributionPeriod(new Date(`${validDay}T12:00:00`), "week"));
    if (weekStart !== validWeek) return { date: validWeek, derivedFromWeek: true };
    return { date: validDay, derivedFromWeek: false };
  }
  if (validDay) return { date: validDay, derivedFromWeek: false };
  if (validWeek) return { date: validWeek, derivedFromWeek: true };
  return { date: null, derivedFromWeek: false };
}

export function sortContributionsByDate<T extends { date?: string | null; weekKey?: string | null }>(items: T[]): T[] {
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
