import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {DashboardResponseSchema,NetworkMemberSchema,SocialContentItemSchema} from "../contracts/v1";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");
const dashboardBase={soloPortfolioValue:0,soloHasConnection:false,soloProfileId:null,activeClubs:1,activeCircles:1,clubIndividualValue:0,totalValue:0,networkSize:2,dashboard:{apiVersion:"v1",user:{id:"u1",displayName:"D",email:"d@example.com"},clubs:[],circles:[]}};

describe("Batch 3 network members contract",()=>{
 it("defaults to an empty list when Base44 returns count only",()=>{
  expect(DashboardResponseSchema.parse(dashboardBase).networkMembers).toEqual([]);
 });
 it("accepts snake_case members, shows email for quick-adds, strips phone without consent",()=>{
  const parsed=DashboardResponseSchema.parse({...dashboardBase,network_members:[
   {user_id:"a",display_name:"Ada",profile_picture:"https://example.com/a.png",shared_groups:[{name:"Circle One"}],"contact_email":"ada@example.com",contact_consented:true},
   {user_id:"b",display_name:"Ben",shared_circle:"Circle One",contact_email:"ben@example.com",contact_phone:"555-0100"},
  ]});
  expect(parsed.networkMembers[0]).toMatchObject({name:"Ada",avatarUrl:"https://example.com/a.png",sharedGroups:["Circle One"],contactEmail:"ada@example.com"});
  // Batch 10 (Derrick, Dec 21): emails shown in Network quick-adds.
  expect(parsed.networkMembers[1].contactEmail).toBe("ben@example.com");
  expect(parsed.networkMembers[1].contactPhone).toBeNull();
  expect(parsed.networkMembers[1].sharedGroups).toEqual(["Circle One"]);
 });
 it("rejects unsafe avatar URLs",()=>{
  expect(NetworkMemberSchema.parse({name:"Eve",avatarUrl:"javascript:alert(1)"}).avatarUrl).toBeNull();
 });
});

describe("Batch 3 feed image contract",()=>{
 const item={id:"1",contentType:"market_brief",categoryLabel:"",title:"T",feedPreview:"P",fullContent:"B",sources:[],pollOptions:[],ticker:null,topicKey:null,publishedAt:"2026-12-18",generatedAt:null,eligibleForShareCard:true};
 it("keeps a valid image URL and nulls absence or unsafe values",()=>{
  expect(SocialContentItemSchema.parse({...item,imageUrl:"https://example.com/i.png"}).imageUrl).toBe("https://example.com/i.png");
  expect(SocialContentItemSchema.parse(item).imageUrl).toBeNull();
  expect(SocialContentItemSchema.parse({...item,imageUrl:"not a url"}).imageUrl).toBeNull();
 });
 it("adapter accepts web image aliases and card renders with graceful absence",()=>{
  const api=read("src/adapters/base44/api.ts"),card=read("src/components/social/SocialCard.tsx");
  for(const alias of["image_url","cover_image_url","picture_url"])expect(api).toContain(alias);
  expect(card).toContain("item.imageUrl&&!imageFailed");
  expect(card).toContain("onError");
 });
});

describe("Batch 3 settings rows work or say so plainly",()=>{
 it("wires Financial privacy and Social safety to real screens",()=>{
  const settings=read("app/(tabs)/settings.tsx");
  expect(settings).toContain('router.push("/privacy")');
  expect(settings).toContain('router.push("/social-safety")');
  expect(settings).not.toContain("SERVICE REQUIRED");
  expect(settings).not.toContain('value="ENFORCED"');
 });
 it("privacy screen opens native Circle personal settings per Circle",()=>{
  const privacy=read("app/privacy.tsx");
  expect(privacy).toContain("panel=personal");
  expect(privacy).not.toContain("hostedFlowService");
  expect(privacy).toContain("No Circles yet");
 });
 it("social safety screen is honest about report/block not being live",()=>{
  const safety=read("app/social-safety.tsx");
  expect(safety).toContain("Report and block are not live yet");
  expect(safety).not.toContain("Report submitted");
 });
 it("network sheet replaces placeholder with member list and honest empty state",()=>{
  const dashboard=read("app/(tabs)/index.tsx");
  expect(dashboard).not.toContain("sheetPlaceholder");
  // Batch 10: searchable quick-add sheet replaces the inline list.
  expect(dashboard).toContain("NetworkSheet");
  const sheet=read("src/components/dashboard/NetworkSheet.tsx");
  expect(sheet).toContain("Invite to");
  expect(sheet).toContain("member.contactEmail");
 });
});
