// Batch 12: a failed background refresh must never banner over verified
// data already on screen (Derrick Dec 21 screenshots 1-2). TanStack keeps
// isError true after a failed refetch even while cached data renders, so
// banners key off "error AND nothing verified to show", never isError alone.
export function showErrorBanner(query: { isError: boolean; data?: unknown }): boolean {
  return query.isError && (query.data === undefined || query.data === null);
}
