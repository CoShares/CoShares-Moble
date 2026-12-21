import type { NetworkMember } from "@contracts/v1";

/** Network quick-add search: name, email, or shared group. */
export function filterNetworkMembers(
  members: readonly NetworkMember[],
  query: string,
): NetworkMember[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...members];
  return members.filter((member) =>
    [member.name, member.contactEmail ?? "", ...member.sharedGroups]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
}
