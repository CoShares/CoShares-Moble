import { QueryClient } from "@tanstack/react-query";
import {ServiceError} from "../services/errors";
import {preserveVerifiedSnapshot} from "./snapshots";

export function queryRetry(failures:number,error:unknown){
 if(error instanceof ServiceError&&["unauthenticated","forbidden","not_found","invalid_response"].includes(error.code))return false;
 if((error as {name?:string})?.name==="AbortError")return false;
 return failures<3;
}
const STALE_WINDOW=60_000;
const CACHE_WINDOW=60*60_000;

export const queryClient = new QueryClient({defaultOptions:{queries:{
 staleTime:STALE_WINDOW,
 gcTime:CACHE_WINDOW,
 retry:queryRetry,
 retryDelay:attempt=>Math.min(600*2**attempt,5_000),
 // Snapshots are retained while navigating; 60s stale tier means
 // foreground/revisit/reconnect refetches actually fire. Circle financials opt out
 // per query (short staleTime + mount/focus refetch) so a ledger privacy
 // change on web reaches the phone without waiting out this window.
 // Batch 11 lifecycle: returning to the app (foreground after a call,
 // screen revisit, network recovery) refetches only queries past their
 // staleTime. Verified data stays on screen while that happens, and
 // snapshot protection rejects empty shells, so a refetch can never
 // blank a screen or flash a wrong zero.
 refetchOnMount:true,
 refetchOnReconnect:true,
 refetchOnWindowFocus:true,
 structuralSharing:preserveVerifiedSnapshot,
},mutations:{retry:false}}});
export const environmentQueryKey = (userId: string, environment: string, environmentId: string, resource: string) => ["v1", userId, environment, environmentId, resource] as const;
