import {useEffect} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {cosharesApi} from "@/services/api";
import {restoreSession} from "@/services/auth";
import {queryRetry} from "@/query/client";
import {isCircleEmptyShell,retryEmptyShell} from "@/query/snapshots";
import {circleQueryKey,hasCircleReportingAccess} from "./navigation";

// Circle financials and privacy are ledger truth shared with web: they go
// stale in a minute and refetch on mount/foreground (within the daily
// snapshot rules for everything else), so a switch changed on web — or a
// pre-fix empty projection cached for 24h — cannot masquerade as current.
const retry=(failures:number,error:Error)=>queryRetry(failures,error);
const LEDGER_FRESH={staleTime:60_000,refetchOnMount:true,refetchOnWindowFocus:true} as const;
// Batch 8: an empty success shell on first load retries within the load
// (data gone on reload, back on the second reload); snapshot protection in
// the query client keeps verified data if a later shell still slips through.
const ledgerRead=<T,>(fetch:()=>Promise<T>)=>retryEmptyShell(fetch,isCircleEmptyShell);

export function useCircleEnvironment(environmentId:string){
 const client=useQueryClient();
 const identity=useQuery({queryKey:["session","current-user"],queryFn:restoreSession,staleTime:60_000});
 const userId=identity.data?.id;
 useEffect(()=>{if(!userId||!environmentId)return;client.removeQueries({queryKey:circleQueryKey(userId,environmentId,"portfolio"),exact:true});client.removeQueries({queryKey:circleQueryKey(userId,environmentId,"transactions"),exact:true});client.removeQueries({queryKey:circleQueryKey(userId,environmentId,"shared-portfolio"),exact:true});},[client,userId,environmentId]);
 const liveOverview=useQuery({queryKey:circleQueryKey(userId,environmentId,"overview"),queryFn:()=>ledgerRead(()=>cosharesApi.circleData(environmentId,"overview")),enabled:Boolean(userId&&environmentId),retry,retryDelay:attempt=>Math.min(750*2**attempt,5_000),...LEDGER_FRESH});
 // React Query retains the last verified user/environment-scoped response
 // through navigation and exposes a background refresh error without erasing
 // that data. Large financial payloads must never be polled into SecureStore.
 const overview=liveOverview;
 const enabled=Boolean(userId&&overview.data?.circle?.id===environmentId);
 // Restricted tabs require a fresh role/tier verification; cached data is only
 // used to keep the ordinary Circle workspace stable during brief outages.
 const restricted=Boolean(userId&&liveOverview.data?.circle?.id===environmentId&&hasCircleReportingAccess(liveOverview.data?.circle?.my_role,liveOverview.data?.circle?.tier));
 const members=useQuery({queryKey:circleQueryKey(userId,environmentId,"members"),queryFn:()=>cosharesApi.circleData(environmentId,"members"),enabled,retry});
 // Circle financial data comes from the existing web getCircleSharedData
 // loader, gated on device by each member's ledger switches. Never fall
 // back to generic portfolio/transaction sections: those shapes do not
 // prove account selection or effective per-category/per-field privacy.
 // Confirmation reads (Batch 9 fix 4): ledgerRead re-reads while the
 // payload is an empty shell or carries placeholder 0% performance rows,
 // and React Query keeps the last verified data on screen meanwhile. A
 // payload still partial after every re-read is stable, so it is marked
 // confirmed and accepted instead of held forever.
 const sharedRead=async()=>{const value=await ledgerRead(()=>cosharesApi.circleSharedData(environmentId,{id:userId,email:identity.data?.email}));return isCircleEmptyShell(value)?{...value,performance_confirmed:true}:value;};
 const sharedData=useQuery({queryKey:circleQueryKey(userId,environmentId,"shared-data"),queryFn:sharedRead,enabled,retry,...LEDGER_FRESH});
 const ideas=useQuery({queryKey:circleQueryKey(userId,environmentId,"ideas"),queryFn:()=>cosharesApi.circleData(environmentId,"ideas"),enabled,retry});
 const watchlists=useQuery({queryKey:circleQueryKey(userId,environmentId,"watchlists"),queryFn:()=>cosharesApi.circleData(environmentId,"watchlists"),enabled,retry});
 // The unused activity/reports sections are no longer fetched: reports are
 // built on the phone from the gated shared data, and nothing rendered activity.
 const privacy=useQuery({queryKey:circleQueryKey(userId,environmentId,"privacy"),queryFn:()=>ledgerRead(()=>cosharesApi.circleData(environmentId,"privacy")),enabled,retry,...LEDGER_FRESH});
 const ai=useQuery({queryKey:circleQueryKey(userId,environmentId,"ai"),queryFn:()=>cosharesApi.circleData(environmentId,"ai"),enabled:restricted,retry});
 // Circle administration exists on both Free and Premium Circles. Only
 // Reports/Coach are Premium-leader gated; tying settings to that entitlement
 // caused ordinary Free Circle management to remain permanently unloaded.
 const settings=useQuery({queryKey:circleQueryKey(userId,environmentId,"settings"),queryFn:()=>cosharesApi.circleData(environmentId,"settings"),enabled:enabled&&liveOverview.data?.isAdmin===true,retry});
 const circle=overview.data?.circle;
 const membership=circle?{environment:"circle" as const,environmentId:circle.id,name:circle.display_name,role:circle.my_role,tier:circle.tier,capabilities:[]}:undefined;
 const queries=[liveOverview,members,sharedData,ideas,watchlists,privacy,...(restricted?[ai]:[]),...(liveOverview.data?.isAdmin?[settings]:[])];
 const refresh=async()=>{
  // Establish access first, then refresh bounded groups. Firing every Circle
  // resource simultaneously was avoidable pressure on the shared transport.
  await liveOverview.refetch();
  for(let index=1;index<queries.length;index+=3)await Promise.allSettled(queries.slice(index,index+3).map(query=>query.refetch()));
 };
 return {identity,overview,liveOverview,members,sharedData,ideas,watchlists,privacy,ai,settings,membership,hasReportingAccess:restricted,membershipResolved:liveOverview.isSuccess,dashboardCircle:circle?{id:circle.id,displayName:circle.display_name,roleInCircle:circle.my_role}:undefined,refresh};
}
