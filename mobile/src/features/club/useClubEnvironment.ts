import { useQuery } from "@tanstack/react-query";
import { cosharesApi } from "@/services/api";
import { restoreSession } from "@/services/auth";
import { clubAccessSource, clubQueryKey } from "./navigation";
import { mergeMemberContributionData } from "./member-ledger";

export function useClubEnvironment(environmentId: string, resource="overview") {
  const identity = useQuery({ queryKey: ["session", "current-user"], queryFn: restoreSession, staleTime: 60_000 });
  const bootstrap = useQuery({ queryKey: ["v1", identity.data?.id, "bootstrap"], queryFn: cosharesApi.bootstrap, enabled: Boolean(identity.data?.id), retry: 2, staleTime: 120_000 });
  const dashboard = useQuery({ queryKey: ["v1", identity.data?.id, "dashboard"], queryFn: cosharesApi.dashboard, enabled: Boolean(identity.data?.id), retry: 2, staleTime: 120_000 });
  // mobileGetClubData validates the authenticated membership server-side. Let
  // that authoritative read establish access even if dashboard/bootstrap has a
  // transient failure, instead of withholding the Club request and showing 0.
  const overviewData=useQuery({queryKey:clubQueryKey(identity.data?.id,environmentId,"data-overview"),queryFn:()=>cosharesApi.clubData(environmentId,"overview"),enabled:Boolean(identity.data?.id&&environmentId),retry:2,staleTime:60_000});
  const bootstrapMembership = bootstrap.data?.environments.find(item => item.environment === "club" && item.environmentId === environmentId);
  const dashboardClub = dashboard.data?.dashboard.clubs.find(item => item.id === environmentId);
  const source=clubAccessSource(environmentId,bootstrap.data?.environments.filter(item=>item.environment==="club").map(item=>item.environmentId)??[],dashboard.data?.dashboard.clubs.map(item=>item.id)??[]);
  const directClub=overviewData.data?.club;
  const membership = bootstrapMembership ?? (source==="dashboard"&&dashboardClub ? {environment:"club" as const,environmentId,name:dashboardClub.displayName,role:dashboardClub.roleInClub,capabilities:[]} : directClub ? {environment:"club" as const,environmentId,name:directClub.name,role:directClub.role,tier:directClub.tier,capabilities:directClub.capabilities} : undefined);
  const membershipResolved = bootstrap.isSuccess || dashboard.isSuccess || overviewData.isSuccess;
  const portfolio = useQuery({
    queryKey: clubQueryKey(identity.data?.id, environmentId, "portfolio"),
    queryFn: () => cosharesApi.portfolio({ environment: "club", environmentId }),
    enabled: Boolean(identity.data?.id && membership),
    retry: 1,
  });
  const resourceData=useQuery({queryKey:clubQueryKey(identity.data?.id,environmentId,`data-${resource}`),queryFn:()=>cosharesApi.clubData(environmentId,resource),enabled:Boolean(identity.data?.id&&membership&&resource!=="overview"),retry:1});
  const membersData=useQuery({queryKey:clubQueryKey(identity.data?.id,environmentId,"data-members"),queryFn:()=>cosharesApi.clubData(environmentId,"members"),enabled:Boolean(identity.data?.id&&membership&&(resource==="portfolio"||resource==="members"||resource==="contributions"||resource==="reports")),retry:1});
  const contributionsData=useQuery({queryKey:clubQueryKey(identity.data?.id,environmentId,"data-contributions"),queryFn:()=>cosharesApi.clubData(environmentId,"contributions"),enabled:Boolean(identity.data?.id&&membership&&(resource==="portfolio"||resource==="members"||resource==="contributions")),retry:1});
  const bankData=useQuery({queryKey:clubQueryKey(identity.data?.id,environmentId,"data-bank_accounts"),queryFn:()=>cosharesApi.clubData(environmentId,"bank_accounts"),enabled:Boolean(identity.data?.id&&membership&&resource==="portfolio"),retry:1});
  const data=resource==="overview"?overviewData:resourceData;
  const refresh = async () => {
    const tasks: Promise<unknown>[] = [bootstrap.refetch(), dashboard.refetch()];
    if (membership) tasks.push(portfolio.refetch(),overviewData.refetch());
    if (membership&&resource!=="overview") tasks.push(resourceData.refetch());
    if (membership&&(resource==="portfolio"||resource==="members"||resource==="contributions"||resource==="reports")) tasks.push(membersData.refetch());
    if (membership&&(resource==="portfolio"||resource==="members"||resource==="contributions")) tasks.push(contributionsData.refetch());
    if (membership&&resource==="portfolio") tasks.push(bankData.refetch());
    await Promise.all(tasks);
  };
  const contributionResponse=contributionsData.data?.contributions,clubContributionTotal=contributionResponse?.total??overviewData.data?.overview.clubContributionTotal;
  const members=mergeMemberContributionData(membersData.data?.more.members??[],contributionResponse?.items??[],clubContributionTotal);
  return { identity, bootstrap, dashboard, portfolio, data, overviewData, membersData, contributionsData, members, bankData, membership, membershipResolved, dashboardClub, refresh };
}
