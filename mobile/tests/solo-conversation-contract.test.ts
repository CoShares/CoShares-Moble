import {describe,it,expect} from "vitest";
import {SoloConversationDetailSchema} from "../contracts/v1";

const conversation={id:"fixture-conversation",title:"Research",lastPreview:null,messageCount:0,lastModel:null,createdAt:"2026-08-30T00:00:00Z",updatedAt:"2026-08-30T00:00:00Z"};
const envelope={apiVersion:"v1",generatedAt:"2026-08-30T00:00:00Z"};
describe("Shared Solo conversation detail contract",()=>{
 it("loads legacy detail without inventing balances or requiring list data",()=>{
  const messages=[{role:"user",content:"Research topic",timestamp:"2026-08-30T00:00:00Z"}];
  const result=SoloConversationDetailSchema.parse({...envelope,conversation:{...conversation,messages}});
  expect(result.messages).toEqual(messages);
  expect(result).not.toHaveProperty("credits");
 });
 it("preserves all normalized messages in server order and their IDs",()=>{
  const messages=Array.from({length:75},(_,i)=>({id:`message-${i}`,role:i%2?"assistant":"user",content:`Fixture ${i}`,sequence:i}));
  const result=SoloConversationDetailSchema.parse({...envelope,conversation,messages});
  expect(result.messages).toEqual(messages);
  expect(result.messages).toHaveLength(75);
 });
 it("accepts an explicitly empty conversation",()=>{
  expect(SoloConversationDetailSchema.parse({...envelope,conversation,messages:[]}).messages).toEqual([]);
 });
 it("prefers authoritative message rows over a legacy embedded snapshot",()=>{
  const result=SoloConversationDetailSchema.parse({...envelope,conversation:{...conversation,messages:[{role:"user",content:"Old snapshot"}]},messages:[]});
  expect(result.messages).toEqual([]);
 });
 it("does not disguise missing or invalid messages as empty history",()=>{
  expect(SoloConversationDetailSchema.safeParse({...envelope,conversation}).success).toBe(false);
  expect(SoloConversationDetailSchema.safeParse({...envelope,conversation,messages:[{role:"user",content:null}]}).success).toBe(false);
 });
});
