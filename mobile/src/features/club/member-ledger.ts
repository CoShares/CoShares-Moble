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
  // Batch 15: attribute by contributor email/name first. A row an admin
  // entered for someone else can carry the enterer's userId; crediting by
  // userId alone put other people's contributions on the admin.
  const totals=new Map<any,number>();
  const credit=(member:any,amount:number)=>{if(member)totals.set(member,(totals.get(member)??0)+amount);};
  for(const item of contributions){
    const amount=typeof item.amount==="number"&&Number.isFinite(item.amount)?item.amount:0;
    const email=memberKey(item.memberEmail),name=memberKey(item.memberName);
    const byEmail=email?roster.find(member=>memberKey(member.email)===email):undefined;
    const byName=!byEmail&&name?roster.find(member=>memberKey(member.name)===name||memberKey(member.email).split("@")[0]===name):undefined;
    if(byEmail||byName){credit(byEmail??byName,amount);continue;}
    if(name&&!/^(club\s+)?member$/.test(name))continue; // named contributor not on roster: never credit the enterer
    const byId=item.userId?roster.find(member=>String(member.userId)===String(item.userId)||String(member.id)===String(item.userId)):undefined;
    credit(byId,amount);
  }
  return roster.map(member=>{
    const contributed=totals.get(member);
    const ownershipPercent=contributed!=null&&clubTotal?contributed/clubTotal*100:null;
    return {...member,contributionTotal:contributed??null,contributionPercent:ownershipPercent,ownershipPercent,totalValue:null};
  });
}
