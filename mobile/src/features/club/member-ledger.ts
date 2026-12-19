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

function memberKey(value:unknown){return typeof value==="string"?value.trim().toLowerCase():"";}

export function mergeMemberContributionData(roster:any[],contributions:any[],clubTotal:number|null|undefined){
  const byId=new Map<string,number>(),byName=new Map<string,number>();
  for(const item of contributions){
    const amount=typeof item.amount==="number"&&Number.isFinite(item.amount)?item.amount:0;
    if(item.userId)byId.set(String(item.userId),(byId.get(String(item.userId))??0)+amount);
    const name=memberKey(item.memberName);
    if(name)byName.set(name,(byName.get(name)??0)+amount);
  }
  return roster.map(member=>{
    const contributed=(member.userId?byId.get(String(member.userId)):undefined)??byName.get(memberKey(member.name));
    const ownershipPercent=contributed!=null&&clubTotal?contributed/clubTotal*100:null;
    return {...member,contributionTotal:contributed??null,contributionPercent:ownershipPercent,ownershipPercent,totalValue:null};
  });
}
