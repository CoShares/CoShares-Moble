type RecordLike=Record<string,any>;

function object(value:unknown):RecordLike|undefined{return value&&typeof value==="object"&&!Array.isArray(value)?value as RecordLike:undefined;}
function positive(value:unknown){return typeof value==="number"&&Number.isFinite(value)&&value!==0;}

function dashboardState(value:unknown){
 const root=object(value),directory=object(root?.dashboard);
 if(!root||!directory||!Array.isArray(directory.clubs)||!Array.isArray(directory.circles))return undefined;
 const populated=directory.clubs.length>0||directory.circles.length>0||[root.soloPortfolioValue,root.clubIndividualValue,root.totalValue,root.activeClubs,root.activeCircles,root.networkSize].some(positive);
 return {populated};
}

function bootstrapState(value:unknown){
 const root=object(value);
 if(!root||!Array.isArray(root.environments))return undefined;
 return {populated:root.environments.length>0};
}

function soloPortfolioState(value:unknown){
 const root=object(value),performance=object(root?.performance),holdings=object(root?.holdings);
 if(!root||!performance||!Array.isArray(root.balances)||!holdings||typeof holdings.total!=="number")return undefined;
 const populated=root.balances.length>0||holdings.total>0||[performance.portfolioValue,performance.totalCost,performance.totalGain].some(positive);
 return {populated};
}

/** Keep a last verified populated snapshot when an intermittent backend read
 * returns an all-zero/empty shell. This is intentionally limited to the three
 * authoritative daily snapshot shapes; ordinary empty lists still update. */
export function preserveVerifiedSnapshot(previous:unknown,next:unknown){
 for(const inspect of [dashboardState,bootstrapState,soloPortfolioState]){
  const before=inspect(previous),after=inspect(next);
  if(before?.populated&&after&&!after.populated)return previous;
 }
 return next;
}
