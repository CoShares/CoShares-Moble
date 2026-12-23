import {describe,expect,it} from "vitest";
import {BillingStatusSchema,SoloOverviewSchema} from "../contracts/v1";
import {resolveSoloMembership} from "../src/features/upsell/membership";
describe("Batch 23 solo billing status",()=>{
 it("Elite ledger payload with unexpected fields still parses",()=>{
  const b=BillingStatusSchema.parse({subscription:{tier:"Elite",status:"Active",provider:"stripe_subscription",sponsored:null},storeKit:{productIds:null,appAccountToken:"not-a-uuid"}});
  expect(resolveSoloMembership({billing:b.subscription,billingAnswered:true}).state).toBe("elite");
 });
 it("missing elite/storeKit sections parse with defaults",()=>{
  const b=BillingStatusSchema.parse({subscription:{tier:"elite",status:"trialing",provider:"apple"}});
  expect(b.elite.eligible).toBe(false);
  expect(resolveSoloMembership({billing:b.subscription}).state).toBe("elite");
 });
 it("solo overview subscription nulls do not kill the read",()=>{
  const s=SoloOverviewSchema.shape.subscription.parse({tier:"elite",status:"active",monthlyCredits:null});
  expect(s.monthlyCredits).toBe(0);
  expect(resolveSoloMembership({overview:s}).state).toBe("elite");
 });
 it("both reads failed = unknown, never free",()=>{
  expect(resolveSoloMembership({}).state).toBe("unknown");
  expect(resolveSoloMembership({billingAnswered:true,billing:{tier:"free",status:"active"}}).state).toBe("free");
 });
});
