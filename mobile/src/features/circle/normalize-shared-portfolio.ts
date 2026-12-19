function rows(value:unknown):any[]{if(Array.isArray(value))return value;if(value&&typeof value==="object"&&Array.isArray((value as any).items))return (value as any).items;return [];}
function numeric(value:unknown):number|null{if(typeof value==="number"&&Number.isFinite(value))return value;if(typeof value==="string"&&value.trim()&&Number.isFinite(Number(value)))return Number(value);return null;}
function explicitBoolean(value:unknown):boolean|undefined{return typeof value==="boolean"?value:undefined;}
function privacyCategories(value:any){
 const source=value?.privacy_categories??value?.privacyCategories??value?.categories??value?.privacy;
 if(!source||typeof source!=="object")return undefined;
 const category=(...values:unknown[])=>{for(const value of values){const parsed=explicitBoolean(value);if(parsed!==undefined)return parsed;}return false;};
 return {open_holdings:category(source.open_holdings,source.openHoldings),position_details:category(source.position_details,source.positionDetails),closed_positions:category(source.closed_positions,source.closedPositions),cash_balance:category(source.cash_balance,source.cashBalance),gain_loss:category(source.gain_loss,source.gainLoss),performance:category(source.performance)};
}

/** Adapts the established web projection and the newer ledger-enriched form
 * into one native DTO. It never reads a generic/raw Circle portfolio. */
export function normalizeCircleSharedPortfolio(value:unknown){
 const root=(value&&typeof value==="object"&&!Array.isArray(value)?value:{}) as any;
 const performanceSource=rows(root.sharedPerformance??root.shared_performance??root.memberPerformance??root.member_performance??root.performance?.members??root.performance);
 const sharedPerformance=performanceSource.map((item:any,index)=>{
  const categories=privacyCategories(item),returnPct=numeric(item.gain_loss_pct??item.gainLossPct??item.return_pct??item.returnPct??item.total_return_pct??item.totalReturnPct??item.performance_pct??item.performancePct);
  const showPerformance=explicitBoolean(item.show_performance??item.showPerformance)??categories?.performance??(returnPct!=null);
  return {...item,member_name:String(item.member_name??item.memberName??item.user_name??item.userName??item.name??"Circle member"),member_id:String(item.member_id??item.memberId??item.user_id??item.userId??item.id??`member-${index}`),total_value:numeric(item.total_value??item.totalValue??item.portfolio_value??item.portfolioValue),cost_basis:numeric(item.cost_basis??item.costBasis),gain_loss:numeric(item.gain_loss??item.gainLoss??item.total_gain_loss??item.totalGainLoss),gain_loss_pct:returnPct,show_balances:explicitBoolean(item.show_balances??item.showBalances)??false,show_gains:explicitBoolean(item.show_gains??item.showGains??item.show_gain_loss??item.showGainLoss)??false,show_performance:showPerformance,is_viewer:explicitBoolean(item.is_viewer??item.isViewer)??false,admin_comparison_allowed:explicitBoolean(item.admin_comparison_allowed??item.adminComparisonAllowed),member_privacy_authorized:explicitBoolean(item.member_privacy_authorized??item.memberPrivacyAuthorized),privacy_authorized:explicitBoolean(item.privacy_authorized??item.privacyAuthorized),...(categories?{privacy_categories:categories}:{})};
 });
 const sharedHoldings=rows(root.sharedHoldings??root.shared_holdings),sharedActivities=rows(root.sharedActivities??root.shared_activities),sharedAllocations=rows(root.sharedAllocations??root.shared_allocations),sharedClosedPositions=rows(root.sharedClosedPositions??root.shared_closed_positions);
 const supplied=root.categoryFlags??root.category_flags??{};
 const categoryFlags={holdingsEnabled:explicitBoolean(supplied.holdingsEnabled??supplied.holdings_enabled)??(sharedHoldings.length>0),balancesEnabled:explicitBoolean(supplied.balancesEnabled??supplied.balances_enabled)??sharedPerformance.some((item:any)=>item.show_balances),allocationsEnabled:explicitBoolean(supplied.allocationsEnabled??supplied.allocations_enabled)??(sharedAllocations.length>0),performanceEnabled:explicitBoolean(supplied.performanceEnabled??supplied.performance_enabled)??sharedPerformance.some((item:any)=>item.show_performance),gainsEnabled:explicitBoolean(supplied.gainsEnabled??supplied.gains_enabled)??sharedPerformance.some((item:any)=>item.show_gains),cashEnabled:explicitBoolean(supplied.cashEnabled??supplied.cash_enabled)??false,transactionsEnabled:explicitBoolean(supplied.transactionsEnabled??supplied.transactions_enabled)??false,closedPositionsEnabled:explicitBoolean(supplied.closedPositionsEnabled??supplied.closed_positions_enabled)??(sharedClosedPositions.length>0)};
 return {...root,section:"shared_portfolio",sharedHoldings,sharedActivities,sharedAllocations,sharedPerformance,sharedClosedPositions,categoryFlags};
}
