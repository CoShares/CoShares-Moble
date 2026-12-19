import {beforeEach,describe,expect,it,vi} from "vitest";
const transport=vi.hoisted(()=>({invoke:vi.fn(),cleanup:vi.fn()}));
vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:async()=>({functions:{invoke:transport.invoke},cleanup:transport.cleanup})}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));
import {mobileApi} from "../src/api/mobile";
import {createApiService} from "../src/services/api";
const detail={apiVersion:"v1",generatedAt:"2026-08-31T00:00:00Z",conversation:{id:"conversation-fixture",title:"Research",lastPreview:null,messageCount:1,lastModel:null,createdAt:null,updatedAt:null,messages:[{role:"user",content:"Fixture topic"}]}};
describe("Solo shared storage API",()=>{
 beforeEach(()=>{vi.clearAllMocks();transport.invoke.mockResolvedValue({data:detail});});
 it("sends the shared backend's nested user-message contract",async()=>{
  const result=await mobileApi.appendSoloMessage("solo-fixture","conversation-fixture","Fixture topic");
  expect(transport.invoke).toHaveBeenCalledWith("mobileManageAIConversation",{action:"addMessage",soloProfileId:"solo-fixture",conversationId:"conversation-fixture",message:{role:"user",content:"Fixture topic"}});
  expect(result.messages).toEqual(detail.conversation.messages);
  expect(transport.cleanup).toHaveBeenCalledOnce();
 });
 it("creates through the same function and reads a confirmed conversation ID",async()=>{
  expect((await mobileApi.createSoloConversation("solo-fixture","Research")).conversation.id).toBe("conversation-fixture");
  expect(transport.invoke).toHaveBeenCalledWith("mobileManageAIConversation",{action:"create",soloProfileId:"solo-fixture",title:"Research"});
 });
 it("loads the shared history without requiring unrelated credit fields",async()=>{
  expect((await mobileApi.soloConversation("conversation-fixture")).messages).toHaveLength(1);
  expect(transport.invoke).toHaveBeenCalledWith("mobileGetSoloAI",{conversationId:"conversation-fixture"});
 });
 it("does not treat an unconfirmed mutation as success",async()=>{
  transport.invoke.mockResolvedValue({data:{error:{code:"VALIDATION_ERROR",message:"Not saved"}}});
  await expect(mobileApi.appendSoloMessage("solo-fixture","conversation-fixture","Fixture topic")).rejects.toThrow();
  expect(transport.cleanup).toHaveBeenCalledOnce();
 });
 it("allows a replacement adapter without changing the consumer operation",async()=>{
  const replacement=vi.fn(async()=>({apiVersion:"v1" as const,generatedAt:"2026-08-31T00:00:00Z",conversation:detail.conversation,messages:detail.conversation.messages}));
  const service=createApiService({...mobileApi,soloConversation:replacement});
  expect((await service.soloConversation("permanent-id")).messages).toHaveLength(1);
  expect(replacement).toHaveBeenCalledWith("permanent-id");
  expect(transport.invoke).not.toHaveBeenCalled();
 });
 it("keeps provider action names out of memory and archive callers",async()=>{
  transport.invoke.mockResolvedValue({data:{apiVersion:"v1",generatedAt:"2026-08-31T00:00:00Z",success:true}});
  await expect(mobileApi.addSoloMemory("solo-fixture","Fixture memory","other")).resolves.toMatchObject({success:true});
  expect(transport.invoke).toHaveBeenCalledWith("mobileManageAIMemory",{soloProfileId:"solo-fixture",content:"Fixture memory",category:"other",action:"add"});
  await expect(mobileApi.archiveSoloOpportunity("solo-fixture","idea-fixture")).resolves.toMatchObject({success:true});
  expect(transport.invoke).toHaveBeenCalledWith("mobileSaveSoloOpportunity",{soloProfileId:"solo-fixture",opportunityId:"idea-fixture",action:"delete"});
 });
});
