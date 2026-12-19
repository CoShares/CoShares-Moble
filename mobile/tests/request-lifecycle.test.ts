import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {createRequestPool,RequestTimeoutError} from "../src/services/request-pool";

const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

describe("mobile request lifecycle",()=>{
 it("survives 100 navigation-style request waves without saturating the connection pool",async()=>{
  const pool=createRequestPool(6);let active=0,maxActive=0;
  const results=await Promise.allSettled(Array.from({length:100},(_,index)=>pool.run(async()=>{
   active+=1;maxActive=Math.max(maxActive,active);await wait(index%4);active-=1;
   if(index%17===0)throw new Error("interrupted connection");
   return index;
  },{timeoutMs:1_000})));
  expect(maxActive).toBeLessThanOrEqual(6);
  expect(results.filter(result=>result.status==="fulfilled").length).toBe(94);
  await expect(pool.run(async()=>"recovered",{timeoutMs:100})).resolves.toBe("recovered");
  expect(pool.snapshot()).toEqual({active:0,queued:0});
 });

 it("aborts a hung request and releases its slot",async()=>{
  const pool=createRequestPool(1);
  await expect(pool.run(signal=>new Promise((_resolve,reject)=>signal.addEventListener("abort",()=>reject(new RequestTimeoutError()),{once:true})),{timeoutMs:5})).rejects.toBeInstanceOf(RequestTimeoutError);
  await wait(0);
  await expect(pool.run(async()=>"next",{timeoutMs:100})).resolves.toBe("next");
 });

 it("starts the timeout only after a queued request receives a network slot",async()=>{
  const pool=createRequestPool(1);
  let release!:()=>void;
  const first=pool.run(()=>new Promise<void>(resolve=>{release=resolve}),{timeoutMs:100});
  const queued=pool.run(async()=>"started after waiting",{timeoutMs:10});
  await wait(25);
  expect(pool.snapshot()).toEqual({active:1,queued:1});
  release();
  await expect(first).resolves.toBeUndefined();
  await expect(queued).resolves.toBe("started after waiting");
 });

 it("keeps native session, focus, dedupe, finite timeout, and stale-cache recovery centralized",()=>{
  const auth=readFileSync(resolve(process.cwd(),"src/adapters/base44/auth.ts"),"utf8");
  const transport=readFileSync(resolve(process.cwd(),"src/adapters/base44/transport.ts"),"utf8");
  const lifecycle=readFileSync(resolve(process.cwd(),"src/query/QueryLifecycle.tsx"),"utf8");
  const client=readFileSync(resolve(process.cwd(),"src/adapters/base44/client.ts"),"utf8");
  expect(auth).toContain("isRejectedSession");
  expect(auth).toContain("previouslyVerified");
  expect(transport).toContain("pending");
  expect(transport).toContain("createRequestPool(6)");
  expect(transport).toContain("AbortSignal");
  expect(lifecycle).toContain("focusManager.setFocused");
  expect(lifecycle).not.toContain("refetchQueries");
  const queryClient=readFileSync(resolve(process.cwd(),"src/query/client.ts"),"utf8");
  expect(queryClient).toContain("staleTime:DAILY_DATA_WINDOW");
  expect(queryClient).toContain("refetchOnMount:false");
  expect(queryClient).toContain("refetchOnReconnect:false");
  expect(queryClient).toContain("refetchOnWindowFocus:false");
  expect(client).toContain("requiresAuth:false");
 });
});
