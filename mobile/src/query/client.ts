import { QueryClient } from "@tanstack/react-query";
import {ServiceError} from "../services/errors";
import {preserveVerifiedSnapshot} from "./snapshots";

export function queryRetry(failures:number,error:unknown){
 if(error instanceof ServiceError&&["unauthenticated","forbidden","not_found","invalid_response"].includes(error.code))return false;
 if((error as {name?:string})?.name==="AbortError")return false;
 return failures<3;
}
const DAILY_DATA_WINDOW=24*60*60_000;

export const queryClient = new QueryClient({defaultOptions:{queries:{
 staleTime:DAILY_DATA_WINDOW,
 gcTime:DAILY_DATA_WINDOW,
 retry:queryRetry,
 retryDelay:attempt=>Math.min(600*2**attempt,5_000),
 // Daily snapshots are retained while navigating. Circle financials opt out
 // per query (short staleTime + mount/focus refetch) so a ledger privacy
 // change on web reaches the phone without waiting out this window.
 refetchOnMount:false,
 refetchOnReconnect:false,
 refetchOnWindowFocus:false,
 structuralSharing:preserveVerifiedSnapshot,
},mutations:{retry:false}}});
export const environmentQueryKey = (userId: string, environment: string, environmentId: string, resource: string) => ["v1", userId, environment, environmentId, resource] as const;
