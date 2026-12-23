import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {isEliteSubscription,membershipVerdict,resolveElite,resolveSoloMembership} from "../src/features/upsell/membership";

describe("Batch 25 Tier/Status table",()=>{
 const rows:[string,string,string,string,boolean][]=[
  // tier, status, state, label, eliteAccess
  ["elite","active","elite","Elite · Active",true],
  ["elite","trialing","elite","Elite · Trial",true],
  ["elite","trial","elite","Elite · Trial",true],
  ["elite","","elite","Elite",true],
  ["elite","past_due","attention","Elite · Past due",false],
  ["elite","unpaid","attention","Elite · Unpaid",false],
  ["elite","incomplete","attention","Elite · Incomplete",false],
  ["elite","expired","ended","Elite · Expired",false],
  ["elite","canceled","ended","Elite · Canceled",false],
  ["elite","cancelled","ended","Elite · Canceled",false],
  ["free","free","free","Free",false],
  ["free","active","free","Free",false],
  ["","","unknown","Status unavailable",false],
 ];
 it.each(rows)("%s/%s -> %s %s access=%s",(tier,status,state,label,access)=>{
  const v=membershipVerdict({tier,status});
  expect(v.state).toBe(state);expect(v.label).toBe(label);
  expect(isEliteSubscription({tier,status})).toBe(access);
 });
 it("trial badge is TRIAL, never ACTIVE",()=>{
  expect(membershipVerdict({tier:"elite",status:"trialing"}).badge).toBe("TRIAL");
 });
 it("expired Elite is ended, never Free",()=>{
  const v=resolveSoloMembership({solo:{tier:"elite",status:"expired"}});
  expect(v.state).toBe("ended");expect(v.title).toBe("Elite membership ended");
 });
});

describe("Batch 25 Solo authoritative",()=>{
 it("Solo Free honored over stale billing/overview Elite",()=>{
  const v=resolveSoloMembership({solo:{tier:"free",status:"free"},billing:{tier:"elite",status:"active"},overview:{tier:"elite",status:"active"}});
  expect(v).toMatchObject({state:"free",source:"solo"});
  expect(resolveElite({solo:{tier:"free",status:"free"},billing:{tier:"elite",status:"active"},brokerageEligible:true})).toBe(false);
 });
 it("Solo ended honored over stale Elite",()=>{
  expect(resolveSoloMembership({solo:{tier:"elite",status:"expired"},overview:{tier:"elite",status:"active"}}).state).toBe("ended");
  expect(resolveElite({solo:{tier:"elite",status:"canceled"},billing:{tier:"elite",status:"active"}})).toBe(false);
 });
 it("Solo Elite honored over stale Free",()=>{
  expect(resolveSoloMembership({solo:{tier:"elite",status:"active"},billing:{tier:"free",status:"free"}}).state).toBe("elite");
 });
 it("fallback only when Solo carries no Tier/Status",()=>{
  expect(resolveSoloMembership({solo:{tier:"",status:""},billing:{tier:"elite",status:"trialing"}})).toMatchObject({state:"elite",source:"billing",label:"Elite · Trial"});
  expect(resolveSoloMembership({billing:{tier:"free",status:"free"},overview:{tier:"elite",status:"active"}})).toMatchObject({state:"free",source:"billing"});
  expect(resolveElite({brokerageEligible:true})).toBe(true);
  expect(resolveSoloMembership({}).state).toBe("unknown");
 });
});

describe("Batch 25 screen wiring",()=>{
 const detail=readFileSync(new URL("../app/solo/[detail].tsx",import.meta.url).pathname,"utf8");
 const more=readFileSync(new URL("../app/solo/more.tsx",import.meta.url).pathname,"utf8");
 it("no hard-coded Elite active; exact label/badge/title used",()=>{
  expect(detail).not.toContain("Elite · active");
  expect(more).not.toContain("Elite membership · active");
  expect(detail).toContain("membership.label");
  expect(detail).toContain("membership.badge");
  expect(detail).toContain("membership.title");
 });
 it("retry refetches the Solo subscription read",()=>{
  expect(detail).toContain("soloSub.refetch()");
  expect(more).toContain("soloSub.refetch()");
 });
 it("unknown offers retry, not an upgrade pitch",()=>{
  expect(detail).toContain("Retry status check");
 });
});
