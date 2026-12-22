import {clearSession,loadAccessToken,subscribeToSession} from "./auth";
import {base44Configuration,createBase44Client} from "./client";
import {createRequestPool} from "../../services/request-pool";
export async function createAuthenticatedBase44Client(){
 const token=await loadAccessToken();
 if(!token)throw new Error("AUTHENTICATION_REQUIRED");
 return createBase44Client(token);
}

const pool=createRequestPool(6),reads=new Set(["mobileBootstrap","getDashboardMetrics","rbacService","mobileEnvironmentRead"]),pending=new Map<string,Promise<unknown>>();
let readGeneration=0;
subscribeToSession(authenticated=>{if(!authenticated){pool.cancelAll();pending.clear();}});
function stable(value:unknown):string{if(Array.isArray(value))return`[${value.map(stable).join(",")}]`;if(value&&typeof value==="object")return`{${Object.entries(value as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>`${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;return JSON.stringify(value);}
function isRead(name:string){return name.startsWith("mobileGet")||reads.has(name);}
function timeoutFor(name:string){if(name==="aiCoachRun")return 90_000;if(/sync/i.test(name))return 120_000;return isRead(name)?20_000:45_000;}
function remoteError(response:Response,payload:any){const nested=payload?.error,error=new Error(String(nested?.message??payload?.message??`Request failed (${response.status}).`)) as Error&{status?:number;code?:string;response?:unknown};error.status=response.status;error.code=nested?.code??payload?.code;error.response={status:response.status,data:payload};return error;}
async function perform(name:string,body:Record<string,unknown>,signal:AbortSignal){
 const token=await loadAccessToken();if(!token)throw new Error("AUTHENTICATION_REQUIRED");
 const {appId,serverUrl}=base44Configuration(),response=await fetch(`${serverUrl??"https://base44.app"}/api/apps/${appId}/functions/${name}`,{method:"POST",headers:{Authorization:`Bearer ${token}`,Accept:"application/json","Content-Type":"application/json","X-App-Id":appId},body:JSON.stringify(body),signal});
 const text=await response.text();let payload:unknown=null;if(text){try{payload=JSON.parse(text);}catch{payload=text;}}
 if(!response.ok){if(response.status===401)await clearSession();throw remoteError(response,payload);}
 return payload;
}
export function invokeBase44Function(name:string,body:Record<string,unknown>,options:{signal?:AbortSignal}={}){
 if(!isRead(name))readGeneration+=1;
 const key=isRead(name)?`${readGeneration}:${name}:${stable(body)}`:undefined;if(key&&pending.has(key))return pending.get(key)!;
 const request=pool.run(signal=>perform(name,body,signal),{signal:options.signal,timeoutMs:timeoutFor(name)});
 if(key){pending.set(key,request);void request.finally(()=>{if(pending.get(key)===request)pending.delete(key);}).catch(()=>undefined);}
 return request;
}
export const functionTransportState=()=>pool.snapshot();
