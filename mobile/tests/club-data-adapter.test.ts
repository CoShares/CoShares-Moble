import { describe, expect, it, vi } from "vitest";

vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:vi.fn()}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));

import { mergeClubContributionPages, normalizeClubData } from "../src/adapters/base44/api";
import { mergeMemberContributionData } from "../src/features/club/member-ledger";

describe("Club mobile DTO normalization",()=>{
  it("joins the published member and ownership arrays without placeholder names",()=>{
    const result=normalizeClubData({
      apiVersion:"v1",
      section:"members",
      members:[
        {id:"membership-1",userId:"user-1",userName:"Derrick Anderson",userEmail:"derrick@example.com",roleInClub:"admin",membershipStatus:"active"},
        {id:"membership-2",userId:"user-2",userName:"Jaylon Reed",userEmail:"jaylon@example.com",roleInClub:"member",membershipStatus:"active"},
      ],
      ownership:[
        {id:"old",userId:"user-1",totalContributed:900,clubTotal:4000,ownershipPct:22.5,snapshotDate:"2026-08-01"},
        {id:"latest",userId:"user-1",totalContributed:1250,clubTotal:5000,ownershipPct:25,snapshotDate:"2026-09-01"},
        {id:"jaylon",userId:"user-2",totalContributed:1750,clubTotal:5000,ownershipPct:35,snapshotDate:"2026-09-01"},
      ],
    },"club-havok","members");

    expect(result.more.members).toEqual([
      expect.objectContaining({id:"membership-1",name:"Derrick Anderson",email:"derrick@example.com",role:"admin",status:"active",contributionTotal:1250,ownershipPercent:25,contributionPercent:25}),
      expect.objectContaining({id:"membership-2",name:"Jaylon Reed",email:"jaylon@example.com",role:"member",status:"active",contributionTotal:1750,ownershipPercent:35,contributionPercent:35}),
    ]);
    expect(result.more.members.every(member=>member.name!=="Member")).toBe(true);
  });

  it("reads the exact shared overview aliases used by mobileGetClubData",()=>{
    const result=normalizeClubData({
      apiVersion:"v1",
      section:"overview",
      club:{id:"club-havok",displayName:"HAvOK",myRole:"admin",tier:"premium",activeMemberCount:8,status:"active"},
      summary:{memberCount:7,portfolioValue:30181.84,myTotalContributed:2500,clubTotalContributed:15000,myOwnershipPct:16.67},
    },"club-havok","overview");

    expect(result.club).toMatchObject({id:"club-havok",name:"HAvOK",role:"admin",tier:"premium",memberCount:7});
    expect(result.overview).toMatchObject({portfolioValue:30181.84,contributionTotal:2500,ownershipPercent:16.67});
  });

  it("uses the shared ledger member breakdown without recalculating ownership",()=>{
    const result=normalizeClubData({
      section:"members",
      members:[
        {id:"membership-1",userId:"user-1",userName:"Derrick Anderson",roleInClub:"admin",membershipStatus:"active"},
      ],
      contributionLedger:{member_breakdown:[
        {user_id:"user-1",total_contributed:1250,ownership_pct:25,current_value:7545.46},
      ]},
    },"club-havok","members");

    expect(result.more.members[0]).toMatchObject({
      contributionTotal:1250,
      contributionPercent:25,
      ownershipPercent:25,
      totalValue:7545.46,
    });
  });

  it("keeps authoritative ownership results instead of recalculating from ledger entries",()=>{
    const result=normalizeClubData({
      section:"members",
      members:[{id:"membership-1",userId:"user-1",userName:"Derrick Anderson",roleInClub:"admin",membershipStatus:"active",contributionTotal:6590,ownershipPct:30.4}],
      ownership:[{userId:"user-1",totalContributed:6590,ownershipPct:30.4}],
      clubTotalContributed:21676,
      ledgerEntries:{items:[
        {id:"entry-1",userId:"user-1",amount:4000},
        {id:"entry-2",userId:"user-1",amount:2800},
      ]},
    },"club-havok","members");

    expect(result.more.members[0]).toMatchObject({contributionTotal:6590});
    expect(result.more.members[0].ownershipPercent).toBeCloseTo(30.4);
    expect(result.more.members[0].contributionPercent).toBeCloseTo(30.4);
  });

  it("uses server voting eligibility and paged contribution/report records",()=>{
    const governance=normalizeClubData({proposals:[{id:"proposal-1",title:"Buy VOO",status:"open",canVote:false,voteCounts:{yes:3,no:1,abstain:2}}]},"club-1","governance");
    expect(governance.governance.proposals[0]).toMatchObject({canVote:false,yesVotes:3,noVotes:1,abstainVotes:2});

    const contributions=normalizeClubData({clubTotalContributed:21676,manualContributions:{items:[{id:"contribution-1",userId:"user-1",memberName:"Derrick",amount:6800,status:"approved",date:"2026-09-01"}]},weekSubmissions:[],placeholders:[]},"club-1","contributions");
    expect(contributions.contributions).toMatchObject({total:6800,items:[expect.objectContaining({id:"contribution-1",amount:6800})]});

    const reports=normalizeClubData({reports:{items:[{id:"report-1",reportName:"Club summary",summary:{total:22286}}]}},"club-1","reports");
    expect(reports.reports[0]).toMatchObject({id:"report-1",title:"Club summary",summary:{total:22286}});
  });

  it("normalizes the shared Club Coach configuration and conversation transcript",()=>{
    const result=normalizeClubData({available:true,clubId:"club-1",models:[{id:"claude-sonnet",label:"Claude Sonnet",creditCostPer1kTokens:5,isDefault:true}],useDataAllowed:true,allowMemberClubCredits:true,conversation:{id:"conversation-1",title:"Allocation review"},messages:[{id:"message-1",role:"user",content:"Review allocation"},{id:"message-2",role:"assistant",content:"## Review"}],credits:{clubAvailable:120}},"club-1","ai");
    expect(result.coach).toMatchObject({available:true,clubId:"club-1",useDataAllowed:true,allowMemberClubCredits:true,conversation:{id:"conversation-1",title:"Allocation review"},credits:{clubAvailable:120}});
    expect(result.coach.models[0]).toMatchObject({id:"claude-sonnet",isDefault:true});
    expect(result.coach.messages.map(item=>item.role)).toEqual(["user","assistant"]);
  });

  it("normalizes the exact paged portfolio payload returned by mobileGetClubData",()=>{
    const result=normalizeClubData({
      section:"portfolio",
      balances:[{id:"balance-1",currency:"USD",cash:1002.20,marketValue:30401.65,totalValue:31403.85}],
      holdings:{items:[{id:"holding-1",symbol:"GOOGL",securityName:"Alphabet",assetType:"Common Stock",quantity:10,price:175,marketValue:1750,costBasis:1200,unrealizedGainLoss:550,unrealizedGainLossPct:45.83}],total:1,hasMore:false,nextCursor:null},
      activities:{items:[{id:"activity-1",activityType:"BUY",symbol:"GOOGL",description:"Bought Alphabet",amount:-1200,quantity:10,price:120,tradeDate:"2026-09-01"}],total:1,hasMore:false,nextCursor:null},
      allocation:{byAssetType:[{assetType:"Common Stock",marketValue:30401.65,allocationPct:100}],totalInvested:30401.65},
      performance:{portfolioValue:30401.65,totalCost:18117,totalGain:12284.65,totalGainPct:67.81,unrealizedGainLoss:12284.65},
      activeSource:"snaptrade",
    },"club-1","portfolio");
    expect(result.portfolio?.holdings).toEqual([expect.objectContaining({symbol:"GOOGL",name:"Alphabet",marketValue:1750})]);
    expect(result.portfolio?.activity).toEqual([expect.objectContaining({id:"activity-1",type:"BUY",amount:-1200})]);
    expect(result.portfolio?.performance?.portfolioValue).toBe(30401.65);
  });

  it("merges exact member ownership and capital account DTO fields",()=>{
    const members=normalizeClubData({members:[{id:"membership-1",userId:"user-1",userName:"Derrick Anderson",roleInClub:"admin",membershipStatus:"active"}],ownership:[{userId:"user-1",userEmail:"derrick@example.com",totalContributed:6800,clubTotal:21676,ownershipPct:31.37,snapshotDate:"2026-09-18"}]},"club-1","members");
    const capital=normalizeClubData({capitalAccounts:{items:[{id:"capital-1",memberId:"user-1",memberName:"Derrick Anderson",currentCapital:6800,endingCapital:6800}],total:1,hasMore:false,nextCursor:null}},"club-1","capital");
    expect(members.more.members[0]).toMatchObject({name:"Derrick Anderson",contributionTotal:6800,ownershipPercent:31.37});
    expect(capital.more.members[0]).toMatchObject({userId:"user-1",name:"Derrick Anderson",contributionTotal:6800});
  });

  it("builds member ownership from contributions and never from inflated capital rows",()=>{
    const roster=[
      {id:"member-k",userId:"keondre",name:"Ke'Ondre Davis",contributionTotal:4435,ownershipPercent:20.46,contributionPercent:20.46},
      {id:"member-j",userId:"jaylon",name:"infojaylonford",contributionTotal:5437,ownershipPercent:25.08,contributionPercent:25.08},
    ];
    const contributions=[
      {id:"k-1",userId:"keondre",memberName:"Ke'Ondre Davis",amount:4000,status:"approved"},
      {id:"k-2",userId:"keondre",memberName:"Ke'Ondre Davis",amount:260,status:"approved"},
      {id:"j-1",userId:"jaylon",memberName:"infojaylonford",amount:4500,status:"approved"},
      {id:"j-2",userId:"jaylon",memberName:"infojaylonford",amount:452,status:"approved"},
    ];
    const result=mergeMemberContributionData(roster,contributions,21676);
    expect(result[0].contributionTotal).toBe(4260);
    expect(result[0].ownershipPercent).toBeCloseTo(19.6531,3);
    expect(result[1].contributionTotal).toBe(4952);
    expect(result[1].ownershipPercent).toBeCloseTo(22.8455,3);
  });

  it("merges every contributions page and removes overlapping entry ids",()=>{
    const merged=mergeClubContributionPages(
      {clubTotalContributed:21676,ledgerEntries:{items:[{id:"1",amount:4000},{id:"2",amount:260}],hasMore:true,nextCursor:"page-2"}},
      [{ledgerEntries:{items:[{id:"2",amount:260},{id:"3",amount:4500},{id:"4",amount:452}],hasMore:false,nextCursor:null}}],
    );
    expect(merged.ledgerEntries.items.map((item:any)=>item.id)).toEqual(["1","2","3","4"]);
    expect(merged.clubTotalContributed).toBe(21676);
  });

});
