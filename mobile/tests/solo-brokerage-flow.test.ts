import {beforeEach,describe,expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import {URL} from "node:url";
import {brokerageGroups,mergeBrokerages,reportAccountOptions,sharedAccountCount} from "../src/features/solo/brokerage-presentation";
import {SoloBrokerageActionSchema,SoloBrokerageDetailSchema} from "../contracts/v1";

const openBrowserAsync=vi.fn(),openAuthSessionAsync=vi.fn();
vi.mock("expo-constants",()=>({default:{expoConfig:{extra:{base44AppBaseUrl:"https://www.co-shares.com",hostedLoginUrl:"https://www.co-shares.com/login"}}}}));
vi.mock("expo-linking",()=>({createURL:vi.fn((path:string)=>`coshares://${path}`)}));
vi.mock("expo-web-browser",()=>({openBrowserAsync,openAuthSessionAsync,WebBrowserPresentationStyle:{PAGE_SHEET:"pageSheet"}}));
describe("hosted Solo brokerage flow",()=>{
 beforeEach(()=>{openBrowserAsync.mockReset();openAuthSessionAsync.mockReset();});
 it("opens the existing hosted Solo Accounts route and returns control to native",async()=>{
  openBrowserAsync.mockResolvedValue({type:"dismiss"});
  const flow=await import("../src/adapters/base44/hosted-flows");
  await expect(flow.openSoloBrokerage("solo-fixture_1")).resolves.toEqual({status:"returned"});
  expect(openBrowserAsync).toHaveBeenCalledExactlyOnceWith("https://www.co-shares.com/solo/solo-fixture_1/settings/accounts",expect.objectContaining({showTitle:true}));
 });
 it("rejects an unsafe profile reference before opening web content",async()=>{
  const flow=await import("../src/adapters/base44/hosted-flows");
  expect(()=>flow.brokerageFlowUrlForTesting("../other-user")).toThrow("Solo portfolio reference is invalid");
  expect(openBrowserAsync).not.toHaveBeenCalled();
 });
 it("opens the existing hosted Solo Payments route for membership management",async()=>{
  openBrowserAsync.mockResolvedValue({type:"dismiss"});
  const flow=await import("../src/adapters/base44/hosted-flows");
  await expect(flow.openSoloBilling("solo-fixture_1")).resolves.toEqual({status:"returned"});
  expect(openBrowserAsync).toHaveBeenCalledWith("https://www.co-shares.com/solo/solo-fixture_1/settings/payments",expect.objectContaining({showTitle:true}));
 });
 it("opens the exact shared web Circle settings routes from the native control center",async()=>{
  openBrowserAsync.mockResolvedValue({type:"dismiss"});
  const flow=await import("../src/adapters/base44/hosted-flows");
  await expect(flow.openCircleSettings("circle-fixture_1","personal")).resolves.toEqual({status:"returned"});
  await expect(flow.openCircleSettings("circle-fixture_1","members")).resolves.toEqual({status:"returned"});
  await expect(flow.openCircleSettings("circle-fixture_1","admin")).resolves.toEqual({status:"returned"});
  await expect(flow.openCircleSettings("circle-fixture_1","payments")).resolves.toEqual({status:"returned"});
  expect(openBrowserAsync.mock.calls.map(call=>call[0])).toEqual([
   "https://www.co-shares.com/circles/circle-fixture_1/settings/personal",
   "https://www.co-shares.com/circles/circle-fixture_1/circle/members",
   "https://www.co-shares.com/circles/circle-fixture_1/settings/admin",
   "https://www.co-shares.com/circles/circle-fixture_1/settings/payments",
  ]);
 expect(()=>flow.circleSettingsUrlForTesting("../other-circle","admin")).toThrow("Circle reference is invalid");
 });
 it("rewrites the legacy hosted application origin to the public CoShares domain",async()=>{
  const flow=await import("../src/adapters/base44/hosted-flows");
  expect(flow.canonicalHostedOrigin("https://coshares.base44.app/circles/example")).toBe("https://www.co-shares.com");
  expect(flow.canonicalHostedOrigin("https://www.co-shares.com/circles/example")).toBe("https://www.co-shares.com");
 });
 it("opens only a server-issued HTTPS Stripe contribution checkout",async()=>{
  openBrowserAsync.mockResolvedValue({type:"dismiss"});
  const flow=await import("../src/adapters/base44/hosted-flows");
  const checkout="https://checkout.stripe.com/c/pay/cs_test_123";
  await expect(flow.openContributionCheckout(checkout)).resolves.toEqual({status:"returned"});
  expect(openBrowserAsync).toHaveBeenCalledWith(checkout,expect.objectContaining({showTitle:true}));
  await expect(flow.openContributionCheckout("http://checkout.stripe.com/example")).rejects.toThrow("link is invalid");
 });
 it("opens a server-issued provider URL as an auth session that returns to native",async()=>{
  openAuthSessionAsync.mockResolvedValue({type:"success",url:"coshares://flow/callback"});
  const flow=await import("../src/adapters/base44/hosted-flows");
  const providerUrl="https://app.snaptrade.com/connect?connectionPortalVersion=v4&userId=signed";
  await expect(flow.openBrokerageRedirect(providerUrl)).resolves.toEqual({status:"returned"});
  expect(openAuthSessionAsync).toHaveBeenCalledExactlyOnceWith(providerUrl,"coshares://flow/callback");
  expect(()=>flow.serverIssuedBrokerageUrlForTesting("http://app.snaptrade.com/connect?token=x")).toThrow("link is invalid");
  expect(()=>flow.serverIssuedBrokerageUrlForTesting("https://user:pass@app.snaptrade.com/connect")).toThrow("link is invalid");
 });
 it("shows only allowlisted callback failures returned after Base44 processing",async()=>{
  const flow=await import("../src/adapters/base44/hosted-flows");
  openAuthSessionAsync.mockResolvedValueOnce({type:"success",url:"coshares://flow/callback?status=error&code=callback_failed&provider_secret=hidden"});
  await expect(flow.openBrokerageRedirect("https://platform.connecttrade.com/connect")).rejects.toThrow("could not save the brokerage connection");
  openAuthSessionAsync.mockResolvedValueOnce({type:"success",url:"coshares://flow/callback?status=error&code=raw_provider_payload"});
  await expect(flow.openBrokerageRedirect("https://app.snaptrade.com/connect")).rejects.toThrow("could not complete the brokerage connection");
 });
 it("keeps rules and provider operations out of the native screen and refreshes shared ledgers on return",()=>{
  const screen=readFileSync(new URL("../app/solo/accounts.tsx",import.meta.url),"utf8");
  expect(screen).toContain("cosharesApi.startSoloBrokerage");
  expect(screen).toContain("hostedFlowService.openBrokerageRedirect");
  expect(screen).toContain("Select your brokerage");
  expect(screen).toContain("overview.refetch()");
  expect(screen).toContain("portfolio.refetch()");
  expect(screen).toContain("invalidateQueries({queryKey:soloKey})");
  expect(screen).toContain("cosharesApi.syncSoloBrokerage");
  expect(screen).toContain("cosharesApi.updateSoloBrokerageAccounts");
  expect(screen).toContain("cosharesApi.manageSoloBrokerage");
  expect(screen).toContain("Account ••••");
  expect(screen).toContain("Last sync ·");
  expect(screen).not.toContain("maxHeight:260");
  expect(screen).not.toMatch(/snaptrade|connecttrade|broker_id|functions\.invoke|entities\./i);
  expect(screen).not.toMatch(/free.*(?:1|one)|elite.*unlimited/i);
 });
 it("accepts the exact published multi-provider brokerage and management shapes",()=>{
  expect(SoloBrokerageDetailSchema.parse({apiVersion:"v1",generatedAt:"2026-09-01T00:00:00Z",brokerages:[{id:"fidelity",provider:"snaptrade",name:"Fidelity",status:"connected",lastSynced:"2026-09-01T00:00:00Z",accounts:[{id:"a1",name:"Individual",maskedLast4:"1234",selected:true,lastSynced:"2026-09-01T00:00:00Z"}]},{id:"empower",provider:"connecttrade",name:"Empower",status:"connected",lastSynced:null,accounts:[{id:"a2",name:"IRA",maskedLast4:"9876",selected:false,lastSynced:null}]}],eligibility:{tier:"elite",isElite:true,canUseSnaptrade:true,canUseConnecttrade:true,maxConnections:99,activeSource:"snaptrade",currentConnections:2}}).brokerages).toHaveLength(2);
  expect(SoloBrokerageActionSchema.parse({success:true,redirectUrl:"https://provider.example/reconnect",error:null}).success).toBe(true);
  expect(SoloBrokerageActionSchema.parse({success:true,cleanedUp:true,provider:"snaptrade",error:null}).cleanedUp).toBe(true);
 });
 it("counts and groups the authoritative shared balance accounts instead of the failing overview aggregate",()=>{
  const balances=[{id:"1",accountId:"a",accountName:"Taxable",brokerageName:"Fidelity"},{id:"2",accountId:"b",accountName:"IRA",brokerageName:"Fidelity"},{id:"3",accountId:"c",accountName:"Individual",brokerageName:"Robinhood"}];
  const portfolio={balances} as never;
  expect(sharedAccountCount(portfolio)).toBe(3);
 expect(brokerageGroups(portfolio).map(group=>[group.name,group.accounts.length])).toEqual([["Fidelity",2],["Robinhood",1]]);
 });
 it("keeps an additional portfolio brokerage when status only returns Fidelity",()=>{
  const authoritative=[{id:"fidelity",name:"Fidelity",status:"connected",lastSynced:null,accounts:[{id:"a",name:"Taxable",maskedLast4:"1234",selected:true,lastSynced:null},{id:"b",name:"IRA",maskedLast4:"5678",selected:true,lastSynced:null}]}];
  const portfolio={balances:[{id:"1",accountId:"a",accountName:"Taxable",brokerageName:"Fidelity"},{id:"2",accountId:"b",accountName:"IRA",brokerageName:"Fidelity"},{id:"3",accountId:"c",accountName:"401(k)",brokerageName:"Empower"}]} as never;
  const result=mergeBrokerages(authoritative,portfolio);
  expect(result.map(group=>[group.name,group.accounts.length])).toEqual([["Fidelity",2],["Empower",1]]);
  expect(result[0].id).toBe("fidelity");
 expect(result[1]).toMatchObject({id:"shared-empower",sharedOnly:true});
 });
 it("does not label a zero-account launcher as the connected institution",()=>{
  const result=mergeBrokerages([{id:"etrade",name:"E*TRADE",status:"connected",lastSynced:null,accounts:[]}],{balances:[{id:"3",accountId:"c",accountName:"401(k)",brokerageName:"Empower"}]} as never);
  expect(result.map(group=>group.name)).toEqual(["Empower"]);
 });
 it("shows every ledger account once with its brokerage in the report picker",()=>{
  const portfolio={balances:[{id:"1",accountId:"f-roth",accountName:"Roth IRA",brokerageName:"Fidelity"},{id:"2",accountId:"f-overflow",accountName:"Individual Overflow",brokerageName:"Fidelity"},{id:"3",accountId:"e-roth",accountName:"Roth IRA",brokerageName:"Empower"}]} as never;
  expect(reportAccountOptions(portfolio,[{id:"duplicate",name:"Fidelity",status:"connected",lastSynced:null,accounts:[{id:"f-roth",name:"Roth IRA",maskedLast4:null,selected:true,lastSynced:null}]}])).toEqual([
   {key:"fidelity:f-roth",accountId:"f-roth",label:"Fidelity · Roth IRA"},
   {key:"fidelity:f-overflow",accountId:"f-overflow",label:"Fidelity · Individual Overflow"},
   {key:"empower:e-roth",accountId:"e-roth",label:"Empower · Roth IRA"},
  ]);
 });
 it("uses the existing provider sync routes and no native provider calls",()=>{
  const adapter=readFileSync(new URL("../src/adapters/base44/api.ts",import.meta.url),"utf8");
  expect(adapter).toContain('"snaptradeSyncPortfolio"');
  expect(adapter).toContain('"connecttradeSync"');
  expect(adapter).not.toContain('syncSoloBrokerage: () => invoke("mobileSyncSoloBrokerage"');
 });
});
