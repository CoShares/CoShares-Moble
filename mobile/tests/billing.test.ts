import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {AppleTransactionSyncSchema,BillingStatusSchema} from "../contracts/v1";

describe("native billing safety",()=>{
 it("requires a UUID account token and explicit verification readiness",()=>{
  const base={subscription:{tier:"free",status:"active",provider:"none",sponsored:false},elite:{eligible:true,trialEligible:true,trialUsed:false},storeKit:{enabled:true,verificationReady:true,canPurchase:true,productIds:["com.coshares.elite.monthly"],appAccountToken:"550e8400-e29b-41d4-a716-446655440000"},accountDeletion:{supported:false}};
  expect(BillingStatusSchema.parse(base).storeKit.canPurchase).toBe(true);
  // Batch 23: a malformed token degrades to null, never kills the billing read.
  expect(BillingStatusSchema.parse({...base,storeKit:{...base.storeKit,appAccountToken:"user-123"}}).storeKit.appAccountToken).toBeNull();
 });
 it("does not treat a locally successful purchase as synchronized access",()=>{
  expect(AppleTransactionSyncSchema.parse({verified:true,entitlementSynchronized:false}).entitlementSynchronized).toBe(false);
  expect(AppleTransactionSyncSchema.parse({verified:false,entitlementSynchronized:false}).verified).toBe(false);
 });
 it("guards the native module and finishes only after Base44 synchronization",()=>{
  const bridge=readFileSync("src/billing/storekit.ts","utf8"),screen=readFileSync("app/billing.tsx","utf8"),config=readFileSync("app.config.ts","utf8");
  expect(bridge).toContain('requireOptionalNativeModule("ExpoIap")');
  expect(bridge).not.toMatch(/^import \{.*\} from "expo-iap";/m);
  expect(screen).toMatch(/verifyAppleTransaction\(input\)[\s\S]+finishVerifiedTransaction\(purchase,/);
  expect(screen).toContain("entitlementSynchronized");
  expect(config).toContain('"expo-iap"');
 });
 it("keeps sponsored access and Club contributions outside personal Apple purchase activation",()=>{
  const screen=readFileSync("app/billing.tsx","utf8");
  expect(screen).toContain("Sponsored Elite");
  expect(screen).toContain("Club contributions");
  expect(screen).toContain("No duplicate memberships");
 });
});
