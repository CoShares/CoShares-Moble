import {beforeEach,describe,expect,it,vi} from "vitest";
const transport=vi.hoisted(()=>({invoke:vi.fn(),cleanup:vi.fn()}));
vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:async()=>({functions:{invoke:transport.invoke},cleanup:transport.cleanup})}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));
import {aiService} from "../src/services/ai";
import {CoachConfigurationSchema} from "../contracts/v1";
import {normalizeCoachReply} from "../src/adapters/base44/coach";
const request={soloProfileId:"solo-fixture",conversationId:"conversation-fixture",prompt:"  Review my holdings  ",modelId:"claude-opus",creditSource:"personal" as const,useData:true};
const reply={response:"## Research\nA saved response.",conversation_id:"conversation-fixture",persistence_status:"saved",model:"claude-opus",credit_source:"personal",credits_used:8,credits_refunded:7,balance:42};
describe("shared Solo AI service",()=>{
 beforeEach(()=>{vi.clearAllMocks();transport.invoke.mockResolvedValue({data:reply});});
 it("calls the existing web route once, with only the new prompt and chosen controls",async()=>{
  expect(await aiService.submitSoloPrompt(request)).toEqual({content:reply.response,conversationId:reply.conversation_id,persistence:"saved",modelId:reply.model,creditSource:"personal",creditsUsed:8,creditsRefunded:7,balance:42,dataUsed:[],completenessNote:null,memoryExtracted:false});
  expect(transport.invoke).toHaveBeenCalledExactlyOnceWith("aiCoachRun",{club_id:"solo-fixture",conversation_id:"conversation-fixture",messages:[{role:"user",content:"Review my holdings"}],model_id:"claude-opus",credit_source:"personal",auto_club_data:true,generate_title:false,client_request_id:expect.any(String)});
  expect(transport.cleanup).toHaveBeenCalledOnce();
 });
 it("matches web by sending the active transcript and enabling server report context",async()=>{
  await aiService.submitSoloPrompt({...request,prompt:"How has my portfolio performed over the last 10 days?",history:[{role:"user",content:"Review my goals"},{role:"assistant",content:"What time frame?"}]});
  expect(transport.invoke.mock.calls[0][1]).toMatchObject({auto_club_data:true,messages:[{role:"user",content:"Review my goals"},{role:"assistant",content:"What time frame?"},{role:"user",content:"How has my portfolio performed over the last 10 days?"}]});
 });
 it("keeps Circle conversations on the shared route with Circle credits and authorized report selection",async()=>{
  await aiService.submitCirclePrompt({...request,soloProfileId:"circle-fixture",creditSource:"club",prompt:"Compare member performance over the last 90 days",history:[{role:"user",content:"Review the Circle"},{role:"assistant",content:"Which period?"}]});
  expect(transport.invoke).toHaveBeenCalledExactlyOnceWith("aiCoachRun",{club_id:"circle-fixture",conversation_id:"conversation-fixture",messages:[{role:"user",content:"Review the Circle"},{role:"assistant",content:"Which period?"},{role:"user",content:"Compare member performance over the last 90 days"}],model_id:"claude-opus",credit_source:"club",auto_club_data:true,generate_title:false,client_request_id:expect.any(String)});
 });
 it("gives Club Coach only the server-owned read-only report contract",async()=>{
  const allowed=["club_summary","contributions_withdrawals","member_capital_allocation","holdings_realized_results","member_annual_statements","cpa_prep_package"];
  await aiService.submitClubPrompt({...request,soloProfileId:"club-fixture",creditSource:"club",environment:"club",reportMode:"auto",allowedReportIds:allowed,reportAccess:"authorized_read_only",directLedgerAccess:false});
  expect(transport.invoke.mock.calls[0][1]).toMatchObject({club_id:"club-fixture",environment:"club",report_mode:"auto",allowed_report_ids:allowed,report_access:"authorized_read_only",direct_ledger_access:false,auto_club_data:true});
 });
 it("accepts the current web response when optional accounting metadata is omitted",()=>{
  expect(normalizeCoachReply({response:"Report-backed answer",conversation_id:"conversation-fixture",model:"claude-sonnet",credit_source:"auto",credits_used:4,club_data_used:["Portfolio Summary"],completeness_note:"10 dated values were available.",memory_extracted:true})).toMatchObject({persistence:"saved",creditsRefunded:0,balance:0,dataUsed:["Portfolio Summary"],completenessNote:"10 dated values were available.",memoryExtracted:true});
 });
 it("does not discard a valid answer when web returns richer report and memory metadata",()=>{
  expect(normalizeCoachReply({response:"Answer",conversation_id:"conversation-fixture",credits_used:"3",club_data_used:[{report_name:"Portfolio Summary",rows:10}],memory_extracted:[{category:"preference"}],completeness_note:{available:10}})).toMatchObject({content:"Answer",persistence:"saved",creditsUsed:3,dataUsed:["Portfolio Summary"],memoryExtracted:true,completenessNote:null});
 });
 it("does not precreate or append messages, and explicitly disables data when off",async()=>{
  await aiService.submitSoloPrompt({...request,conversationId:undefined,useData:false});
  expect(transport.invoke).toHaveBeenCalledOnce();
  expect(transport.invoke.mock.calls[0][1]).toMatchObject({conversation_id:null,generate_title:true,auto_club_data:false});
 });
 it("preserves server rates without deriving or deducting credits",()=>{
  const config=CoachConfigurationSchema.parse({soloProfileId:"solo-fixture",useDataAllowed:false,models:[{id:"custom-model",label:"Configured",creditCostPer1kTokens:17,maxOutputTokens:500,isDefault:true}]});
  expect(config.models[0].creditCostPer1kTokens).toBe(17);
  expect(()=>CoachConfigurationSchema.parse({...config,models:[{...config.models[0],creditCostPer1kTokens:null}]})).toThrow();
 });
 it("keeps an explicitly failed save distinct and accepts the web conversation confirmation",async()=>{
  transport.invoke.mockResolvedValue({data:{...reply,persistence_status:"failed"}});
  expect(await aiService.submitSoloPrompt(request)).toMatchObject({persistence:"failed",creditsUsed:8,content:reply.response});
  expect(normalizeCoachReply({...reply,persistence_status:undefined}).persistence).toBe("saved");
  expect(normalizeCoachReply({...reply,conversation_id:null}).persistence).toBe("unconfirmed");
 });
 it.each([402,503])("does not retry a failed charged request (%s)",async status=>{
  transport.invoke.mockRejectedValue({response:{status,data:{error:status===402?"insufficient_credits":"ai_service_error"}}});
  await expect(aiService.submitSoloPrompt(request)).rejects.toThrow(status===402?/Not enough credits/:/could not complete/);
  expect(transport.invoke).toHaveBeenCalledOnce();
  expect(transport.cleanup).toHaveBeenCalledOnce();
 });
 it("rejects empty prompts without a backend request",async()=>{await expect(aiService.submitSoloPrompt({...request,prompt:"  "})).rejects.toThrow("Enter a message");expect(transport.invoke).not.toHaveBeenCalled();});
 it("does not route Solo reports through the obsolete generation function",async()=>{
  expect(transport.invoke.mock.calls.some(call=>call[0]==="mobileGenerateSoloReport")).toBe(false);
 });
});
