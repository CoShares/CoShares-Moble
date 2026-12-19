import {beforeEach,describe,expect,it,vi} from "vitest";
const transport=vi.hoisted(()=>({invoke:vi.fn(),cleanup:vi.fn()}));
vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:async()=>({functions:{invoke:transport.invoke},cleanup:transport.cleanup})}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));
import {mobileApi} from "../src/api/mobile";

const brokerage={apiVersion:"v1",generatedAt:"2026-09-02T00:00:00Z",brokerages:[{id:"fidelity",provider:"snaptrade",name:"Fidelity",status:"connected",lastSynced:null,accounts:[{id:"a1",name:"IRA",maskedLast4:"1234",selected:true,lastSynced:null}]}],catalog:[],eligibility:{tier:"elite",isElite:true,canUseSnaptrade:true,canUseConnecttrade:true,maxConnections:99,activeSource:"snaptrade",currentConnections:1}};
const bootstrap={apiVersion:"v1",user:{id:"user-1",displayName:"Member"},environments:[{environment:"solo",environmentId:"solo-123",name:"My Portfolio",role:"owner",tier:"elite",capabilities:[]}]};
const dashboard={soloPortfolioValue:0,soloHasConnection:true,soloProfileId:"solo-canonical",activeClubs:0,activeCircles:0,clubIndividualValue:0,totalValue:0,networkSize:0,dashboard:{apiVersion:"v1",user:{id:"user-1",displayName:"Member",email:"member@example.com"},clubs:[],circles:[]}};

describe("Solo brokerage API adapter",()=>{
 beforeEach(()=>{vi.clearAllMocks();transport.invoke.mockImplementation(async(name:string)=>({data:name==="mobileGetSoloBrokerage"?brokerage:name==="getDashboardMetrics"?dashboard:name==="mobileBootstrap"?bootstrap:{success:true,accountsCount:1,holdingsCount:8}}));});
 it("passes the authenticated Solo environment ID to the existing web sync function",async()=>{
  await expect(mobileApi.syncSoloBrokerage()).resolves.toMatchObject({success:true});
  expect(transport.invoke).toHaveBeenCalledWith("snaptradeSyncPortfolio",{club_id:"solo-canonical"});
  expect(transport.invoke).not.toHaveBeenCalledWith("snaptradeSyncPortfolio",{});
 });
});
