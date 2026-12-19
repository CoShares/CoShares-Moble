import {describe,it,expect} from "vitest";
import {normalizeServiceError,unwrapResponse} from "../src/services/errors";
import {publicHttpsUrl} from "../src/services/config";
describe("CoShares service normalization",()=>{
 it("accepts wrapped and unwrapped payloads without rewriting stable IDs or values",()=>{
  const model={id:"permanent-co-shares-id",value:123.45};
  expect(unwrapResponse({data:model})).toEqual(model);expect(unwrapResponse(model)).toEqual(model);
 });
 it("does not turn backend rejection into success",()=>{
  expect(()=>unwrapResponse({data:{error:{code:"FORBIDDEN",message:"private diagnostics"}}})).toThrow("You do not have access");
  expect(()=>unwrapResponse({data:{success:false}})).toThrow("did not confirm");
 });
 it("does not expose provider diagnostics or credentials in public errors",()=>{
  const error=normalizeServiceError({response:{status:500,config:{headers:{Authorization:"secret"}}},message:"private financial payload"});
  expect(error.code).toBe("unavailable");expect(JSON.stringify(error)).not.toMatch(/secret|financial|Authorization/);
  expect(normalizeServiceError({name:"ZodError"}).code).toBe("invalid_response");
  expect(normalizeServiceError({response:{status:401}}).code).toBe("unauthenticated");
 });
 it("normalizes nested report entitlements and credit failures without exposing diagnostics",()=>{
  expect(normalizeServiceError({response:{status:403,data:{error:{code:"ELITE_REQUIRED",message:"private details"}}}}).message).toBe("This report requires an active Elite Solo membership.");
  expect(()=>unwrapResponse({data:{error:"insufficient_credits"}})).toThrow("Not enough credits");
  expect(()=>unwrapResponse({data:{error:{code:"NO_DATA"}}})).toThrow("No records");
  expect(normalizeServiceError({response:{data:{error:{code:"UNAUTHORIZED"}}}}).code).toBe("unauthenticated");
 });
 it("allows configurable public HTTPS endpoints, not credentials or unsafe schemes",()=>{
  expect(publicHttpsUrl("https://api.example.com/")).toBe("https://api.example.com");
  expect(publicHttpsUrl(undefined)).toBeUndefined();
  for(const url of ["http://api.example.com","https://user:password@example.com","https://example.com?token=secret","file:///tmp/key"]){expect(()=>publicHttpsUrl(url)).toThrow();}
 });
});
