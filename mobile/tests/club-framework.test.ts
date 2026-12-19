import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { clubAccessSource, clubAreas, clubInvestSections, clubQueryKey, clubRoute, hasClubAdministration } from "../src/features/club/navigation";
import { clubCombinedValue, clubTotalValue } from "../src/features/club/presentation";
import { PortfolioDtoSchema } from "../contracts/v1";

describe("native Club framework", () => {
  it("routes every Club area through the real environment ID", () => {
    expect(clubRoute("club/alpha")).toBe("/environment/club/club%2Falpha");
    expect(clubRoute("club-2", "invest")).toBe("/environment/club/club-2/invest");
    expect(clubAreas.map(item => item.key)).toEqual(["home", "invest", "coach", "more"]);
    expect(clubInvestSections.map(item => item.key)).toEqual(["portfolio", "contributions", "reports"]);
  });

  it("isolates cached resources by user and Club", () => {
    expect(clubQueryKey("user-1", "club-1", "portfolio")).not.toEqual(clubQueryKey("user-1", "club-2", "portfolio"));
    expect(clubQueryKey("user-1", "club-1", "portfolio")).not.toEqual(clubQueryKey("user-2", "club-1", "portfolio"));
  });

  it("shares the user-scoped membership cache and keeps the Club read as an access fallback",()=>{
    const dashboard=readFileSync(resolve(process.cwd(),"app/(tabs)/index.tsx"),"utf8");
    const clubHook=readFileSync(resolve(process.cwd(),"src/features/club/useClubEnvironment.ts"),"utf8");
    expect(dashboard).toContain('["v1", identity.data?.id, "bootstrap"]');
    expect(clubHook).toContain('["v1", identity.data?.id, "bootstrap"]');
    expect(clubHook).toContain("overviewData.isSuccess");
    expect(clubHook).toContain('enabled:Boolean(identity.data?.id&&environmentId)');
  });

  it("accepts either existing mobile-safe membership source without accepting another Club",()=>{
    expect(clubAccessSource("club-1",["club-1"],[])).toBe("bootstrap");
    expect(clubAccessSource("club-1",[],["club-1"])).toBe("dashboard");
    expect(clubAccessSource("club-2",["club-1"],["club-3"])).toBeNull();
  });

  it("uses server capabilities for management visibility", () => {
    expect(hasClubAdministration("member", ["read:overview", "write:vote"])).toBe(false);
    expect(hasClubAdministration("admin", ["read:overview", "write:vote"])).toBe(true);
    expect(hasClubAdministration("owner", ["launch:payment"])).toBe(true);
    expect(hasClubAdministration("admin", ["read:overview"])).toBe(false);
  });

  it("totals only existing ledger values", () => {
    expect(clubTotalValue([{ totalValue: 100 }, { totalValue: null }, { totalValue: 42.5 }])).toBe(142.5);
    expect(clubCombinedValue(30_181.84,5_893.65)).toBeCloseTo(36_075.49);
    expect(clubCombinedValue(30_181.84,5_893.65,40_000)).toBe(40_000);
  });

  it("keeps the dashboard directory as the only Club launcher", () => {
    const dashboard=readFileSync(resolve(process.cwd(),"app/(tabs)/index.tsx"),"utf8");
    expect(dashboard).toContain("/environment/club/${encodeURIComponent(item.id)}");
    expect(dashboard).not.toContain('destination: "clubs", selection: item.displayName');
  });

  it("does not add direct Base44 entity access to Club code", () => {
    for (const path of ["../src/components/club/ClubWorkspace.tsx","../src/features/club/useClubEnvironment.ts"]) {
      const source=readFileSync(resolve(process.cwd(),path.replace(/^\.\.\//,"")),"utf8");
      expect(source).not.toMatch(/base44\.entities|createAuthenticatedBase44Client/);
    }
  });

  it("uses the shared Club read and write functions",()=>{
    const adapter=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
    expect(adapter).toContain('invoke("mobileGetClubData", {environmentId,clubId:environmentId,club_id:environmentId,resource,section:resource,operation:resource,...options}');
    expect(adapter).not.toContain('contributedCapitalByMember');
    expect(adapter).toContain('root.contributionLedger?.member_breakdown');
    expect(adapter).toContain('invoke("mobileManageClub", {environmentId,clubId:environmentId,club_id:environmentId,...body}');
    const workspace=readFileSync(resolve(process.cwd(),"src/components/club/ClubWorkspace.tsx"),"utf8");
    expect(workspace).toContain('action:"voteProposal"');
    expect(workspace).toContain('invalidateQueries');
    const contributions=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/contributions/[view].tsx"),"utf8");
    for(const action of ["saveContribution","submitWeek"])expect(contributions).toContain(`action: "${action}"`);
    for(const action of ["approveWeek","rejectWeek"])expect(contributions).toContain(`"${action}"`);
    expect(contributions).toContain('action: "reopenWeek"');
    for(const forbidden of ["createPlaceholder","assignPlaceholder","deletePlaceholder"])expect(contributions).not.toContain(`action:"${forbidden}"`);
    expect(contributions).toContain("remain exclusive to the CoShares web platform");
    expect(contributions).toContain('Linking.openURL("https://www.co-shares.com")');
    expect(contributions).toContain("contributionMemberName");
    expect(contributions).toContain("`For ${contributionDate}`");
    expect(contributions).not.toContain('view === "catch-up"');
    expect(workspace).not.toContain('title="Catch-Up"');
    const reports=readFileSync(resolve(process.cwd(),"src/features/club/reporting.ts"),"utf8");
    expect(reports).toContain('action:"generateReport"');
    const checklist=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/checklist.tsx"),"utf8");
    expect(checklist).toContain('action:"updateChecklistStep"');
  });

  it("keeps Club Home and Portfolio on the Solo presentation framework",()=>{
    const workspace=readFileSync(resolve(process.cwd(),"src/components/club/ClubWorkspace.tsx"),"utf8");
    const detail=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/detail/[detail].tsx"),"utf8");
    expect(workspace).toContain('import { PlaceholderBars, SectionTitle } from "@/components/solo/SoloUI"');
    expect(workspace).toContain("TOTAL CLUB VALUE");
    expect(workspace).toContain("Explore your Club");
    expect(workspace).toContain('onPress={()=>open("members")}');
    expect(workspace).toContain("Open performance details");
    expect(detail).toContain('"performance", "holdings", "allocation", "closed-positions", "transactions", "members"');
    expect(workspace).toContain('SummaryCard eyebrow="MY PERCENTAGE"');
    expect(workspace).toContain('SummaryCard eyebrow="MY TOTAL"');
    expect(workspace).toContain("TOTAL CLUB VALUE");
    expect(workspace).toContain("overview?.clubTotalValue??clubCombinedValue(portfolioTotal,bankTotal)");
    expect(detail).toContain('placeholder="Search symbol, name, or asset type"');
    expect(detail).toContain('placeholder="Search closed positions"');
    expect(detail).toContain('placeholder="Search activity"');
    expect(detail).toContain("allocationTrack");
    expect(detail).toContain("filterChipOn");
    expect(detail).toContain('placeholder="Search members, role, or status"');
    expect(detail).toContain('key==="members"?"members":"portfolio"');
    expect(detail).not.toMatch(/base44\.entities|createAuthenticatedBase44Client/);
  });

  it("preserves the ledger fields needed for Solo-parity Club portfolio views",()=>{
    const parsed=PortfolioDtoSchema.parse({environment:"club",environmentId:"club-1",connection:{connected:true},balances:[],holdings:[{symbol:"MSFT",name:"Microsoft",assetType:"Common Stock",quantity:2,price:500,marketValue:1000,costBasis:800,gainLoss:200,gainLossPct:25}],activity:[{id:"tx-1",type:"BUY",symbol:"MSFT",description:"Bought shares",assetType:"Common Stock",amount:-800,quantity:2,price:400,date:"2026-09-15",status:"complete"}],allocation:{totalInvested:1000,byAssetType:[{assetType:"Common Stock",marketValue:1000,allocationPct:100}]},performance:{portfolioValue:1000,totalCost:800,totalGain:200,totalGainPct:25,unrealizedGainLoss:200},privacyFiltered:true});
    expect(parsed.holdings[0]).toMatchObject({assetType:"Common Stock",costBasis:800,gainLossPct:25});
    expect(parsed.activity[0]).toMatchObject({description:"Bought shares",quantity:2,price:400});
    expect(parsed.allocation?.byAssetType[0].allocationPct).toBe(100);
    expect(parsed.performance?.totalGainPct).toBe(25);
  });

  it("preserves Club member contribution, ownership, and value fields",()=>{
    const source=readFileSync(resolve(process.cwd(),"contracts/v1.ts"),"utf8");
    const adapter=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
    expect(source).toContain("contributionPercent:ClubNumber");
    expect(source).toContain("contributionTotal:ClubNumber");
    expect(source).toContain("totalValue:ClubNumber");
    expect(adapter).toContain("item.contribution_percentage");
    expect(adapter).toContain("item.memberValue");
    expect(adapter).toContain('resource==="members"&&rawArray');
    expect(adapter).toContain("root.contributionLedger?.member_breakdown");
    expect(adapter).not.toContain("contributedCapitalByMember");
  });

  it("returns from Club card details to the previous screen without changing root behavior",()=>{
    const shell=readFileSync(resolve(process.cwd(),"src/components/club/ClubShell.tsx"),"utf8");
    const detail=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/detail/[detail].tsx"),"utf8");
    expect(shell).toContain("backToPrevious&&router.canGoBack()");
    expect(shell).toContain('router.replace("/(tabs)")');
    expect(shell).toContain('"Return to previous screen":"Return to Dashboard"');
    expect(detail).toContain("backToPrevious");
  });
});
