import {describe,expect,it,vi} from "vitest";
import {SoloSubscriptionSchema} from "../contracts/v1";
import {normalizeServiceError,ServiceError} from "../src/services/errors";
import {resolveSoloMembership,resolveSoloSubscriptionRead} from "../src/features/upsell/membership";
describe("Batch 26 record no longer available",()=>{
 it("404 preserves server message instead of generic record text",()=>{
  const e=normalizeServiceError({status:404,response:{status:404,data:{error:{code:"NOT_FOUND",message:"Solo profile not found."}}}});
  expect(e.code).toBe("not_found");expect(e.message).toBe("Solo profile not found.");
  const bare=normalizeServiceError({status:404,message:"Request failed (404)."});
  expect(bare.message).toBe("This record is no longer available.");
 });
 it("primary 404 falls back to direct SoloProfile Tier/Status",async()=>{
  const direct=vi.fn(async()=>SoloSubscriptionSchema.parse({id:"sp1",subscription_tier:"elite",subscription_status:"active"}));
  const r=await resolveSoloSubscriptionRead(async()=>{throw new ServiceError("not_found","Solo profile not found.");},direct);
  expect(direct).toHaveBeenCalledOnce();
  expect(resolveSoloMembership({solo:r.subscription})).toMatchObject({state:"elite",source:"solo",badge:"ACTIVE"});
 });
 it("primary answer wins, direct never called; empty primary falls back",async()=>{
  const direct=vi.fn(async()=>SoloSubscriptionSchema.parse({subscription_tier:"elite",subscription_status:"active"}));
  const r=await resolveSoloSubscriptionRead(async()=>SoloSubscriptionSchema.parse({subscription:{tier:"free",status:"free"}}),direct);
  expect(r.subscription.tier).toBe("free");expect(direct).not.toHaveBeenCalled();
  const r2=await resolveSoloSubscriptionRead(async()=>SoloSubscriptionSchema.parse({}),direct);
  expect(r2.subscription.tier).toBe("elite");
 });
 it("both fail surfaces primary server message, never Free",async()=>{
  await expect(resolveSoloSubscriptionRead(
   async()=>{throw new ServiceError("not_found","Solo profile not found.");},
   async()=>{throw new Error("entity denied");},
  )).rejects.toThrow("Solo profile not found.");
 });
});
