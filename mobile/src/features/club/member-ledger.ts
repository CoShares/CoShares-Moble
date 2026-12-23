import { isApprovedContribution } from "./contributions";

export function mergeMemberLedgerData(roster:any[],capital:any[],clubTotal:number|null|undefined){
  const capitalById=new Map(capital.filter(item=>item.userId).map(item=>[item.userId,item]));
  return roster.map(member=>{
    const ledger=member.userId?capitalById.get(member.userId):undefined;
    // mobileGetClubData's ownership result is the same authoritative result
    // rendered by web. Capital is only a compatibility fallback when that
    // result omits contributed principal; it never overrides ownership.
    const contributionTotal=member.contributionTotal??ledger?.contributionTotal;
    const ownershipPercent=member.ownershipPercent??(clubTotal&&contributionTotal!=null?contributionTotal/clubTotal*100:null);
    return {...member,contributionTotal,contributionPercent:member.contributionPercent??ownershipPercent,ownershipPercent};
  });
}

// Batch 18, mirroring web useClubFinancials: member contribution totals
// and ownership derive from APPROVED manual rows only, credited by
// contributor user_id only — never email or name. Placeholder rows
// (user_id = placeholder id, not on the roster) count in the club total
// denominator exactly as on web, and credit nobody on the roster; after
// web assignment their rows carry the real user_id and credit that
// member. Draft/submitted/pending rows never enter ownership.
export function mergeMemberContributionData(roster:any[],contributions:any[],clubTotal:number|null|undefined){
  const totals=new Map<any,number>();
  const rosterByUserId=new Map<string,any>();
  for(const member of roster){
    if(member.userId)rosterByUserId.set(String(member.userId),member);
    if(member.id&&!rosterByUserId.has(String(member.id)))rosterByUserId.set(String(member.id),member);
  }
  for(const item of contributions){
    if(!isApprovedContribution(item))continue;
    const amount=typeof item.amount==="number"&&Number.isFinite(item.amount)?item.amount:0;
    const member=item.userId?rosterByUserId.get(String(item.userId)):undefined;
    if(member)totals.set(member,Math.round(((totals.get(member)??0)+amount)*100)/100);
  }
  return roster.map(member=>{
    const contributed=totals.get(member);
    const ownershipPercent=contributed!=null&&clubTotal?contributed/clubTotal*100:null;
    return {...member,contributionTotal:contributed??null,contributionPercent:ownershipPercent,ownershipPercent,totalValue:null};
  });
}
