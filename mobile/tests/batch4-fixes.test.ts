import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {AccountDeletionStatusSchema,CircleSharedPortfolioResponseSchema} from "../contracts/v1";
import {normalizeCircleSharedPortfolio} from "../src/features/circle/normalize-shared-portfolio";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");

describe("Batch 4 device fixes",()=>{
 it("routes Financial privacy to the native Circle panel, never the web",()=>{
  const privacy=read("app/privacy.tsx"),workspace=read("src/components/circle/CircleWorkspace.tsx");
  expect(privacy).toContain("panel=personal");
  expect(privacy).not.toContain("hostedFlowService");
  expect(workspace).toContain('initialPanel={params.panel==="personal"?"personal":"menu"}');
  expect(workspace).toContain("circlePrivacyMutation(draft,privacy?.updated_date)");
  expect(workspace).not.toContain('openAccounts={()=>void open("personal")}');
 });
 it("gives billing a back button and registers settings screens without raw headers",()=>{
  expect(read("app/billing.tsx")).toContain("Back to Profile and Settings");
  const layout=read("app/_layout.tsx");
  for(const name of ["privacy","social-safety","delete-account"])expect(layout).toContain(`name="${name}" options={{ headerShown: false }}`);
 });
 it("defines a fail-closed deletion contract and a real native deletion path",()=>{
  const parsed=AccountDeletionStatusSchema.parse({supported:true,state:"blocked",groups:[{environment:"circle",id:"c1",name:"HAvOK",role:"admin",soleAdmin:true,nominees:[{userId:"u2",name:"Member"}]}]});
  expect(parsed.groups[0].soleAdmin).toBe(true);
  expect(AccountDeletionStatusSchema.parse({}).supported).toBe(false);
  const screen=read("app/delete-account.tsx"),settings=read("app/(tabs)/settings.tsx");
  expect(settings).toContain('router.push("/delete-account")');
  expect(screen).toContain("mobileManageAccountDeletion".length?"manageAccountDeletion":"");
  expect(screen).toContain("Type DELETE");
  expect(screen).not.toContain("Why deletion is unavailable");
 });
 it("scrolls the Network list without Pressable gesture theft",()=>{
  const dashboard=read("app/(tabs)/index.tsx");
  expect(dashboard).toContain("<FlatList style={styles.networkList}");
  expect(dashboard).toContain("nestedScrollEnabled");
  expect(dashboard).not.toContain("stopPropagation");
 });
 it("resolves private feed photos through signed URLs with honest states",()=>{
  const api=read("src/adapters/base44/api.ts"),screen=read("src/components/circle/CircleCommunityScreen.tsx");
  expect(api).toContain("CreateFileSignedUrl");
  expect(api).toContain("resolveInteractionPhoto");
  expect(screen).toContain("PostPhoto");
  expect(screen).toContain("Photo unavailable");
  expect(screen).not.toContain("source={{uri:image.file_uri}}");
 });
 it("normalizes a sparse shared-portfolio projection instead of blanking comparison",()=>{
  const normalized=normalizeCircleSharedPortfolio({data:{shared_performance:[{user_id:"u1",name:"Derrick",return_pct:4.5,show_performance:true,admin_comparison_allowed:true,member_privacy_authorized:true}],shared_holdings:[{ticker:"AAA",shares:"2",value:"100"}],shared_allocations:[{label:"Stock",value:100,percent:100}],shared_closed_positions:[{ticker:"BBB"}],shared_activities:[{type:"buy",amount:"5"}]}});
  const parsed=CircleSharedPortfolioResponseSchema.parse(normalized);
  expect(parsed.sharedPerformance[0].gain_loss_pct).toBe(4.5);
  expect(parsed.sharedHoldings[0]._vis.symbol).toBe(false);
  expect(parsed.sharedClosedPositions[0].position_key).toContain("BBB");
 });
});
