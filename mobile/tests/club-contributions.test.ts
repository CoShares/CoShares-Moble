import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:vi.fn()}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));
import {
  contributionIdempotencyKey,
  contributionInPeriod,
  contributionMemberName,
  contributionPeriodLabel,
  contributionTotals,
  isClubContributionAdmin,
  isConfirmedStripeContribution,
  shiftContributionPeriod,
  startOfContributionPeriod,
} from "../src/features/club/contributions";
import { normalizeClubData } from "../src/adapters/base44/api";

describe("Club contribution system", () => {
  const items:any[] = [
    {id:"a",userId:"u1",memberName:"Alex",amount:100,status:"approved",date:"2026-12-02",weekKey:"2026-11-29",source:"manual",type:"manual"},
    {id:"b",userId:"u1",memberName:"Alex",amount:50,status:"approved",date:"2026-12-10",weekKey:"2026-12-06",source:"stripe",type:"contribution",paymentStatus:"succeeded"},
    {id:"c",userId:"u2",memberName:"Blair",amount:75,status:"pending",date:"2026-11-30",weekKey:"2026-11-29",source:"manual",type:"manual"},
  ];

  it("keeps week, month, and year presentation windows anchored to ledger dates", () => {
    const anchor=new Date("2026-12-08T12:00:00");
    expect(contributionPeriodLabel(anchor,"week")).toBe("Week of 2026-12-06");
    expect(contributionPeriodLabel(anchor,"month")).toMatch(/December 2026/);
    expect(contributionPeriodLabel(anchor,"year")).toBe("2026");
    expect(contributionInPeriod(items[1],anchor,"week")).toBe(true);
    expect(contributionInPeriod(items[0],anchor,"week")).toBe(false);
    expect(contributionTotals(items,anchor,"month")).toEqual([expect.objectContaining({userId:"u1",total:150,count:2})]);
    expect(shiftContributionPeriod(startOfContributionPeriod(anchor,"month"),"month",-1).getMonth()).toBe(10);
  });

  it("identifies backend-confirmed Stripe rows and stable duplicate guards", () => {
    expect(isConfirmedStripeContribution(items[1])).toBe(true);
    expect(isConfirmedStripeContribution({...items[1],paymentStatus:"processing"})).toBe(false);
    expect(contributionIdempotencyKey("club-1","u1","2026-12-10")).toBe("club-contribution:club-1:u1:2026-12-10");
    expect(isClubContributionAdmin("admin")).toBe(true);
    expect(isClubContributionAdmin("member")).toBe(false);
  });

  it("resolves contribution owners from the Club roster instead of showing a generic label", () => {
    const roster=[{id:"membership-1",userId:"u1",name:"Alex Rivera",email:"alex@example.com"}];
    expect(contributionMemberName({userId:"u1",memberName:"Club member",memberEmail:null},roster)).toBe("Alex Rivera");
    expect(contributionMemberName({userId:null,memberName:undefined,memberEmail:"alex@example.com"},roster)).toBe("Alex Rivera");
  });

  it("normalizes approvals, computed catch-up, Stripe verification, and placeholders (Batch 18)", () => {
    const result=normalizeClubData({
      // Manual rows are the record set; the ledger twin never appears.
      manualContributions:{items:[...items,{id:"backlog-1",userId:"u1",memberName:"Alex",amount:25,status:"approved",date:"2026-10-12",week_key:"2026-10-11",created_date:"2026-11-01T18:00:00Z"}]},
      ledgerEntries:{items:[{id:"entry-1",userId:"u1",amount:999,entry_type:"contribution",created_date:"2026-11-01T18:00:00Z"}]},
      pendingApprovals:[{id:"week-1",userId:"u2",userName:"Blair",weekKey:"2026-11-29",weekStart:"2026-11-29",weekEnd:"2026-12-05",totalAmount:75,status:"submitted"}],
      // Catch-up is computed from the period config + approved rows,
      // like web CatchUpTracker — never a server catch-up row.
      settings:{catch_up_periods_json:JSON.stringify([{start_date:"2026-12-06",end_date:"2026-12-12",max_amount:200,frequency:"weekly"}])},
      contributionPayment:{stripeEnabled:true,memberVerified:true,clubVerified:true,checkoutUrl:"https://checkout.stripe.com/example"},
      placeholders:[{id:"p1",displayName:"Offline Member",status:"active",assignedUserName:"Alex"}],
    },"club-1","contributions");
    expect(result.contributions.pendingApprovals[0]).toMatchObject({userName:"Blair",status:"submitted"});
    expect(result.contributions.items.find(item=>item.id==="backlog-1")).toMatchObject({date:"2026-10-12",submittedAt:"2026-11-01T18:00:00Z",approved:true});
    expect(result.contributions.items.some(item=>item.id==="entry-1")).toBe(false);
    // Approved in the catch-up window: u1 $50 (Dec 10) of $200 expected.
    expect(result.contributions.catchUp).toEqual([expect.objectContaining({userId:"u1",amount:150,totalContributed:50,maxExpected:200,status:"behind"})]);
    expect(result.contributions.payment).toMatchObject({stripeEnabled:true,memberVerified:true,clubVerified:true});
    expect(result.contributions.placeholders[0].assignedUserName).toBe("Alex");
    // All-time club total = approved manual sum (100+50+25); the pending
    // $75 and the $999 ledger row never count.
    expect(result.contributions.total).toBe(175);
  });
});
