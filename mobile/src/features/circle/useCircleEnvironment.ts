import {useEffect} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {cosharesApi} from "@/services/api";
import {restoreSession} from "@/services/auth";
import {circleQueryKey,hasCircleReportingAccess} from "./navigation";

export function useCircleEnvironment(environmentId:string){
 const client=useQueryClient();
 const identity=useQuery({queryKey:["session","current-user"],queryFn:restoreSession,staleTime:60_000});
 const userId=identity.data?.id;
 useEffect(()=>{if(!userId||!environmentId)return;client.removeQueries({queryKey:circleQueryKey(userId,environmentId,"portfolio"),exact:true});client.removeQueries({queryKey:circleQueryKey(userId,environmentId,"transactions"),exact:true});},[client,userId,environmentId]);
 const liveOverview=useQuery({queryKey:circleQueryKey(userId,environmentId,"overview"),queryFn:()=>cosharesApi.circleData(environmentId,"overview"),enabled:Boolean(userId&&environmentId),retry:3,retryDelay:attempt=>Math.min(750*2**attempt,5_000)});
 // React Query retains the last verified user/environment-scoped response
 // through navigation and exposes a background refresh error without erasing
 // that data. Large financial payloads must never be polled into SecureStore.
 const overview=liveOverview;
 const enabled=Boolean(userId&&overview.data?.circle?.id===environmentId);
 // Restricted tabs require a fresh role/tier verification; cached data is only
 // used to keep the ordinary Circle workspace stable during brief outages.
 const restricted=Boolean(userId&&liveOverview.data?.circle?.id===environmentId&&hasCircleReportingAccess(liveOverview.data?.circle?.my_role,liveOverview.data?.circle?.tier));
 const members=useQuery({queryKey:circleQueryKey(userId,environmentId,"members"),queryFn:()=>cosharesApi.circleData(environmentId,"members"),enabled,retry:1});
 // Circle financial data must come from the server-authorized shared loader.
 // Never fall back to generic portfolio/transaction sections: those shapes do
 // not prove account selection or effective per-category/per-field privacy.
 const sharedPortfolio=useQuery({queryKey:circleQueryKey(userId,environmentId,"shared-portfolio"),queryFn:()=>cosharesApi.circleData(environmentId,"shared_portfolio"),enabled,retry:2});
 const ideas=useQuery({queryKey:circleQueryKey(userId,environmentId,"ideas"),queryFn:()=>cosharesApi.circleData(environmentId,"ideas"),enabled,retry:1});
 const activity=useQuery({queryKey:circleQueryKey(userId,environmentId,"activity"),queryFn:()=>cosharesApi.circleData(environmentId,"activity"),enabled,retry:1});
 const watchlists=useQuery({queryKey:circleQueryKey(userId,environmentId,"watchlists"),queryFn:()=>cosharesApi.circleData(environmentId,"watchlists"),enabled,retry:1});
 const reports=useQuery({queryKey:circleQueryKey(userId,environmentId,"reports"),queryFn:()=>cosharesApi.circleData(environmentId,"reports"),enabled:restricted,retry:1});
 const privacy=useQuery({queryKey:circleQueryKey(userId,environmentId,"privacy"),queryFn:()=>cosharesApi.circleData(environmentId,"privacy"),enabled,retry:1});
 const ai=useQuery({queryKey:circleQueryKey(userId,environmentId,"ai"),queryFn:()=>cosharesApi.circleData(environmentId,"ai"),enabled:restricted,retry:1});
 // Circle administration exists on both Free and Premium Circles. Only
 // Reports/Coach are Premium-leader gated; tying settings to that entitlement
 // caused ordinary Free Circle management to remain permanently unloaded.
 const settings=useQuery({queryKey:circleQueryKey(userId,environmentId,"settings"),queryFn:()=>cosharesApi.circleData(environmentId,"settings"),enabled:enabled&&liveOverview.data?.isAdmin===true,retry:1});
 const circle=overview.data?.circle;
 const membership=circle?{environment:"circle" as const,environmentId:circle.id,name:circle.display_name,role:circle.my_role,tier:circle.tier,capabilities:[]}:undefined;
 const queries=[liveOverview,members,sharedPortfolio,ideas,activity,watchlists,privacy,...(restricted?[reports,ai]:[]),...(liveOverview.data?.isAdmin?[settings]:[])];
 const refresh=async()=>{
  // Establish access first, then refresh bounded groups. Firing every Circle
  // resource simultaneously was avoidable pressure on the shared transport.
  await liveOverview.refetch();
  for(let index=1;index<queries.length;index+=3)await Promise.allSettled(queries.slice(index,index+3).map(query=>query.refetch()));
 };
 return {identity,overview,liveOverview,members,sharedPortfolio,ideas,activity,watchlists,reports,privacy,ai,settings,membership,hasReportingAccess:restricted,membershipResolved:liveOverview.isSuccess,dashboardCircle:circle?{id:circle.id,displayName:circle.display_name,roleInCircle:circle.my_role}:undefined,refresh};
}
