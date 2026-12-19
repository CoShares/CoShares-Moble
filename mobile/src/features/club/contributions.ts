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

export function contributionInPeriod(item: Pick<ContributionItem, "date">, value: Date, period: ContributionPeriod) {
  if (!item.date) return false;
  const date = new Date(`${item.date.slice(0, 10)}T12:00:00`);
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
