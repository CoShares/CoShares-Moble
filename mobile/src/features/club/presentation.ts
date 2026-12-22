export function clubCurrency(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

export function clubTotalValue(balances: { totalValue: number | null }[]) {
  // No balances with a value means unknown, never a fabricated $0.
  if (!balances.some((balance) => balance.totalValue != null)) return null;
  return balances.reduce((sum, balance) => sum + (balance.totalValue ?? 0), 0);
}

export function clubPercent(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function clubCombinedValue(portfolioValue: number | null | undefined, bankValue: number | null | undefined, authoritativeClubTotal?: number | null) {
  if (authoritativeClubTotal != null && Number.isFinite(authoritativeClubTotal)) return authoritativeClubTotal;
  if (portfolioValue == null && bankValue == null) return null;
  return (portfolioValue ?? 0) + (bankValue ?? 0);
}
