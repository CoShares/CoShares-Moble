import { describe, expect, it } from "vitest";
import { investSections, isSoloDetail, soloAreas, soloAreaRoutes, soloDetails, soloDestinationDataSource, soloDirectDestinations, soloInlinePortfolioDestinations } from "../src/features/solo/placeholder";

describe("Solo placeholder navigation",()=>{
  it("maps every primary area to a distinct native route",()=>{
    expect(soloAreas.map(area=>area.key)).toEqual(["home","invest","coach","more"]);
    expect(new Set(Object.values(soloAreaRoutes)).size).toBe(4);
    expect(soloAreaRoutes.home).toBe("/solo");
  });
  it("provides Portfolio, Ideas, and Reports in Invest",()=>{
    expect(investSections.map(section=>section.key)).toEqual(["portfolio","ideas","reports"]);
  });
  it("exposes content records directly from their primary tab",()=>{
    expect(soloDirectDestinations).toEqual({conversation:"/solo/coach-conversation",opportunity:"/solo/idea-detail",report:"/solo/generate-report"});
    expect(Object.values(soloDirectDestinations).some(route=>route.includes("history")||route.includes("library"))).toBe(false);
  });
  it("treats portfolio destinations as complete inline views",()=>{
    expect(soloInlinePortfolioDestinations).toEqual(["performance","insights","holdings","allocation","activity","transactions","closed-positions"]);
    expect(new Set(soloInlinePortfolioDestinations).size).toBe(soloInlinePortfolioDestinations.length);
  });
  it("does not couple ledger destinations to the overview request",()=>{
    expect(soloDestinationDataSource.holdings).toBe("portfolio");
    expect(soloDestinationDataSource.allocation).toBe("portfolio");
    expect(soloDestinationDataSource.performance).toBe("portfolio");
    expect(soloDestinationDataSource.insights).toBe("portfolio");
    expect(soloDestinationDataSource["coach-conversation"]).toBe("ai");
  });
  it("resolves every declared drill-down to centralized placeholder content",()=>{
    const keys=Object.keys(soloDetails);
    expect(keys.length).toBeGreaterThan(20);
    for(const key of keys){ expect(isSoloDetail(key)).toBe(true); expect(soloDetails[key as keyof typeof soloDetails].rows.length).toBeGreaterThan(0); }
    expect(isSoloDetail("not-a-solo-route")).toBe(false);
  });
});
