import {describe,expect,it} from "vitest";
import {BillingStatusSchema,SoloOverviewSchema} from "../contracts/v1";
import {resolveSoloMembership} from "../src/features/upsell/membership";
describe("Batch 24 Users Tier/Status columns",()=>{
 it("capitalized Tier/Status top-level",()=>{
  const b=BillingStatusSchema.parse({Tier:"elite",Status:"active"});
  expect(b.subscription.tier).toBe("elite");expect(b.subscription.status).toBe("active");
  expect(resolveSoloMembership({billing:b.subscription,billingAnswered:true}).state).toBe("elite");
 });
 it("Users row nested",()=>{
  const b=BillingStatusSchema.parse({users:[{Tier:"Elite",Status:"Active"}]});
  expect(resolveSoloMembership({billing:b.subscription}).state).toBe("elite");
 });
 it("user object + overview identity",()=>{
  const b=BillingStatusSchema.parse({user:{Tier:"elite",Status:"active"}});
  expect(resolveSoloMembership({billing:b.subscription}).state).toBe("elite");
 });
 it("free tier is free, empty payload is unknown never free",()=>{
  expect(resolveSoloMembership({billing:BillingStatusSchema.parse({Tier:"free",Status:"active"}).subscription}).state).toBe("free");
  expect(resolveSoloMembership({billing:BillingStatusSchema.parse({}).subscription,billingAnswered:true}).state).toBe("unknown");
 });
 it("elite tier ended status is not elite",()=>{
  expect(resolveSoloMembership({billing:{tier:"elite",status:"cancelled"}}).state).toBe("ended");
 });
});
import {SoloSubscriptionSchema} from "../contracts/v1";
describe("Batch 24 revised: mobileGetSoloData subscription",()=>{
 const env={apiVersion:"v1",generatedAt:"2026-12-23T17:00:00Z",action:"subscription"};
 it("real SoloProfile columns nested in subscription",()=>{
  const s=SoloSubscriptionSchema.parse({...env,subscription:{subscription_tier:"elite",subscription_status:"active"}});
  expect(s.subscription.tier).toBe("elite");expect(s.subscription.status).toBe("active");
  expect(resolveSoloMembership({solo:s.subscription})).toMatchObject({state:"elite",source:"solo",label:"Elite · Active",badge:"ACTIVE"});
 });
 it("columns under profile / top level / Tier-Status labels",()=>{
  for(const payload of [
   {...env,profile:{subscription_tier:"elite",subscription_status:"trialing"}},
   {...env,subscription_tier:"elite",subscription_status:"active"},
   {...env,subscription:{Tier:"elite",Status:"active"}},
   {...env,data:{subscription:{subscription_tier:"elite",subscription_status:"active"}}},
  ]) expect(resolveSoloMembership({solo:SoloSubscriptionSchema.parse(payload).subscription}).state).toBe("elite");
 });
 it("solo ledger outranks stale billing Free; free solo is free; empty unknown",()=>{
  expect(resolveSoloMembership({solo:{tier:"elite",status:"active"},billing:{tier:"free",status:"free"}}).state).toBe("elite");
  expect(resolveSoloMembership({solo:SoloSubscriptionSchema.parse({...env,subscription:{subscription_tier:"free",subscription_status:"free"}}).subscription}).state).toBe("free");
  expect(resolveSoloMembership({solo:SoloSubscriptionSchema.parse(env).subscription}).state).toBe("unknown");
 });
 it("billing/overview DTOs also parse real column names",()=>{
  expect(BillingStatusSchema.parse({subscription:{subscription_tier:"elite",subscription_status:"active"}}).subscription.tier).toBe("elite");
 });
});
