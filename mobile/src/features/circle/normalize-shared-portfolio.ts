import {isCircleCashHolding} from "./privacy";
function rows(value:unknown):any[]{if(Array.isArray(value))return value.filter(item=>item&&typeof item==="object"&&!Array.isArray(item));if(value&&typeof value==="object"){const items=(value as any).items;if(Array.isArray(items))return rows(items);return Object.values(value as any).filter(item=>item&&typeof item==="object"&&!Array.isArray(item));}return [];}
function numeric(value:unknown):number|null{if(typeof value==="number"&&Number.isFinite(value))return value;if(typeof value==="string"&&value.trim()&&Number.isFinite(Number(value)))return Number(value);return null;}
function explicitBoolean(value:unknown):boolean|undefined{if(typeof value==="boolean")return value;if(value===1||value==="true")return true;if(value===0||value==="false")return false;return undefined;}
function firstBoolean(...values:unknown[]):boolean|undefined{for(const value of values){const parsed=explicitBoolean(value);if(parsed!==undefined)return parsed;}return undefined;}
function text(value:unknown):string{return typeof value==="string"?value:value==null?"":String(value);}
function dateText(value:unknown):string|null{if(typeof value==="string"&&value)return value;if(typeof value==="number"&&Number.isFinite(value)&&Math.abs(value)<4102444800000){try{return new Date(value).toISOString();}catch{return null;}}return null;}
// Only categories the server explicitly sent. A partial categories object
// must not invent denials for the missing switches: unknown is not "no"
// (that invented Performance denial blanked authorized comparison rows).
// The complete six-category object is attached only when all six are
// explicit; an explicit Performance denial is folded into
// show_performance=false by the caller so it still wins.
function explicitCategories(value:any){
 const source=value?.privacy_categories??value?.privacyCategories??value?.categories??value?.privacy;
 const fromSource=source&&typeof source==="object"?source:{};
 const explicit={
  open_holdings:firstBoolean(fromSource.open_holdings,fromSource.openHoldings,fromSource.show_open_holdings,fromSource.show_holdings,value?.show_holdings,value?.show_open_holdings),
  position_details:firstBoolean(fromSource.position_details,fromSource.positionDetails,fromSource.show_position_details,fromSource.show_balances,value?.show_position_details,value?.show_balances),
  closed_positions:firstBoolean(fromSource.closed_positions,fromSource.closedPositions,fromSource.show_closed_positions,value?.show_closed_positions),
  cash_balance:firstBoolean(fromSource.cash_balance,fromSource.cashBalance,fromSource.show_cash_balance,fromSource.show_cash,value?.show_cash_balance,value?.show_cash),
  gain_loss:firstBoolean(fromSource.gain_loss,fromSource.gainLoss,fromSource.gain_loss_dollars,fromSource.show_gain_loss,fromSource.show_gains_losses,value?.show_gain_loss,value?.show_gains_losses,value?.show_gains),
  performance:firstBoolean(fromSource.performance,fromSource.performance_pct,fromSource.performancePercent,fromSource.show_performance,fromSource.share_performance,value?.show_performance,value?._show_performance,value?.share_performance,value?.performance_shared),
 };
 const complete=Object.values(explicit).every(item=>item!==undefined)?explicit as Record<keyof typeof explicit,boolean>:undefined;
 return {explicit,complete};
}
function memberFields(item:any,index:number){return {member_name:text(item.member_name??item.memberName??item.user_name??item.userName??item.name)||"Circle member",member_id:text(item.member_id??item.memberId??item.user_id??item.userId??item.id)||`member-${index}`,member_email:text(item.member_email??item.memberEmail??item.user_email??item.userEmail??item.email)||undefined,is_viewer:firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe,item.is_self)??false,privacy_authorized:firstBoolean(item.privacy_authorized,item.privacyAuthorized)};}

/** Adapts the established web projection and the newer ledger-enriched form
 * into one native DTO. It never reads a generic/raw Circle portfolio.
 * Only the shared DTO fields are returned: spreading the raw server
 * payload (raw members/privacies/selections/circle records) into the
 * strict contract let one null field in an unrelated section reject the
 * whole authorized projection, and pulled other members' privacy and
 * account-selection records into client state they never belonged in. */
export function normalizeCircleSharedPortfolio(value:unknown){
 const root=(value&&typeof value==="object"&&!Array.isArray(value)?value:{}) as any;
 const nested=root.data??root.shared_portfolio??root.sharedPortfolio??root.result;
 const sourceRoot=nested&&typeof nested==="object"&&!Array.isArray(nested)?{...root,...nested}:root;
 const performanceSource=rows(sourceRoot.sharedPerformance??sourceRoot.shared_performance??sourceRoot.memberPerformance??sourceRoot.member_performance??sourceRoot.performanceRows??sourceRoot.performance_rows??sourceRoot.memberReturns??sourceRoot.member_returns??sourceRoot.sharedReturns??sourceRoot.shared_returns??sourceRoot.performance?.members??sourceRoot.performance);
 const sharedPerformance=performanceSource.map((item:any,index)=>{
  const categories=explicitCategories(item),returnPct=numeric(item.gain_loss_pct??item.gainLossPct??item.return_pct??item.returnPct??item.total_return_pct??item.totalReturnPct??item.performance_pct??item.performancePct??item.performance_percent??item.performancePercent??item.return_percentage??item.returnPercentage??item.gain_loss_percent??item.gainLossPercent??item.performance?.gain_loss_pct??item.performance?.return_pct??item.performance?.pct);
  const denied=categories.explicit.performance===false||firstBoolean(item.privacy_authorized,item.privacyAuthorized,item.member_privacy_authorized,item.memberPrivacyAuthorized)===false;
  const viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true;
  const showPerformance=!denied&&(firstBoolean(item.show_performance,item.showPerformance,item.share_performance,item.performance_shared)??categories.explicit.performance??(returnPct!=null));
  const showBalances=firstBoolean(item.show_balances,item.showBalances)??categories.explicit.position_details??false;
  const showGains=firstBoolean(item.show_gains,item.showGains,item.show_gain_loss,item.showGainLoss,item.show_gains_losses)??categories.explicit.gain_loss??false;
  // Batch 6 client-discard: a value whose category/flag denies it is nulled
  // on arrival, not merely hidden by components. If the server over-sends,
  // the phone does not hold it. The viewer's own row keeps its values.
  // Cash amounts ride sharedCash/sharedHoldings below, gated by the Cash
  // Balance category; a denied cash value is discarded, never retained.
  return {...memberFields(item,index),total_value:viewer||showBalances||showGains?numeric(item.total_value??item.totalValue??item.portfolio_value??item.portfolioValue):null,cost_basis:viewer||showBalances||showGains?numeric(item.cost_basis??item.costBasis):null,gain_loss:viewer||showGains?numeric(item.gain_loss??item.gainLoss??item.total_gain_loss??item.totalGainLoss):null,gain_loss_pct:viewer||showPerformance?returnPct:null,show_balances:showBalances,show_gains:showGains,show_performance:showPerformance,admin_comparison_allowed:firstBoolean(item.admin_comparison_allowed,item.adminComparisonAllowed),member_privacy_authorized:firstBoolean(item.member_privacy_authorized,item.memberPrivacyAuthorized),...(categories.complete?{privacy_categories:categories.complete}:{})};
 });
 // Normalize every section, not only performance: one holding/activity row
 // missing a newer field must not fail the whole projection parse and blank
 // the comparison card (Dec 18 device report). Visibility fails closed:
 // a field shows only when the server flag or its privacy category allows it.
 const sharedHoldings=rows(sourceRoot.sharedHoldings??sourceRoot.shared_holdings).flatMap((item:any,index)=>{const categories=explicitCategories(item),vis=item._vis??item.visibility??{},viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true;
  const visibility={symbol:firstBoolean(vis.symbol)??categories.explicit.open_holdings??false,quantity:firstBoolean(vis.quantity)??categories.explicit.position_details??false,price:firstBoolean(vis.price)??categories.explicit.position_details??false,market_value:firstBoolean(vis.market_value,vis.marketValue)??categories.explicit.position_details??false,cost_basis:firstBoolean(vis.cost_basis,vis.costBasis)??categories.explicit.position_details??false,gain_loss:firstBoolean(vis.gain_loss,vis.gainLoss)??categories.explicit.gain_loss??false};
  const showPerformance=firstBoolean(item._show_performance,item.show_performance,item.showPerformance)??categories.explicit.performance??false;
  // Cash Balance parity with web: cash/money-market holdings are their own
  // category. Explicit Cash Balance denial drops the whole row for other
  // members (name, ticker, amount, return, and the shared-holdings count)
  // even when Open Holdings is on; the viewer always sees their own cash.
  // Unknown is not a denial: a row the server projection included with no
  // cash flag is server-authorized (Batch 5 rule).
  const cash=isCircleCashHolding(item),cashFlag=firstBoolean(vis.cash_balance,vis.cashBalance,vis.cash,item.show_cash_balance,item.show_cash,item.showCash)??categories.explicit.cash_balance,showCash=viewer||cashFlag!==false;
  if(cash&&!showCash)return [];
  // Denied holding fields are discarded, not retained unrendered: symbol and
  // name under Open Holdings, quantity/price/value/cost under Position
  // Details (which needs Open Holdings, same as web), dollar gain under
  // Gain/Loss, percent under Performance. A cash amount shows under Cash
  // Balance itself, independent of Position Details.
  const details=(allowed:boolean)=>viewer||(visibility.symbol&&allowed);
  return [{...memberFields(item,index),symbol:viewer||visibility.symbol?text(item.symbol??item.ticker):"",security_name:viewer||visibility.symbol?text(item.security_name??item.securityName??item.name):"",quantity:details(visibility.quantity)?numeric(item.quantity??item.shares):null,price:details(visibility.price)?numeric(item.price):null,market_value:cash?numeric(item.market_value??item.marketValue??item.value??item.cash_balance??item.cashBalance):details(visibility.market_value)?numeric(item.market_value??item.marketValue??item.value):null,cost_basis:details(visibility.cost_basis)?numeric(item.cost_basis??item.costBasis):null,gain_loss:viewer||visibility.gain_loss?numeric(item.gain_loss??item.gainLoss):null,gain_loss_pct:viewer||showPerformance?numeric(item.gain_loss_pct??item.gainLossPct??item.return_pct??item.returnPct):null,asset_type:text(item.asset_type??item.assetType),brokerage_name:text(item.brokerage_name??item.brokerageName),is_cash_equivalent:cash,show_cash:cash&&showCash,_vis:visibility,_show_performance:showPerformance,_admin_overridden:firstBoolean(item._admin_overridden,item.admin_overridden)??false,...(categories.complete?{privacy_categories:categories.complete}:{})}];});
 const sharedActivities=rows(sourceRoot.sharedActivities??sourceRoot.shared_activities).filter((item:any)=>(firstBoolean(item.privacy_authorized,item.privacyAuthorized)!==false||firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true)&&(firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true||!isCircleCashHolding(item)||explicitCategories(item).explicit.cash_balance!==false)).map((item:any,index)=>{const categories=explicitCategories(item);return {...memberFields(item,index),activity_type:text(item.activity_type??item.activityType??item.type),raw_type:text(item.raw_type??item.rawType),symbol:text(item.symbol??item.ticker),security_name:text(item.security_name??item.securityName),description:text(item.description),asset_type:text(item.asset_type??item.assetType),side:text(item.side),amount:numeric(item.amount),quantity:numeric(item.quantity??item.shares),price:numeric(item.price),fees:numeric(item.fees),trade_date:text(item.trade_date??item.tradeDate??item.date),settlement_date:dateText(item.settlement_date??item.settlementDate),currency:text(item.currency)||"USD",status:text(item.status),brokerage_name:text(item.brokerage_name??item.brokerageName),account_name:text(item.account_name??item.accountName),...(categories.complete?{privacy_categories:categories.complete}:{})};});
 const sharedAllocations=rows(sourceRoot.sharedAllocations??sourceRoot.shared_allocations).filter((item:any)=>{const categories=explicitCategories(item),viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true;return viewer||!isCircleCashHolding(item)||categories.explicit.cash_balance!==false;}).map((item:any,index)=>{const categories=explicitCategories(item),viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true,denied=!viewer&&(categories.explicit.position_details===false||firstBoolean(item.privacy_authorized,item.privacyAuthorized)===false);
  // Allocation value/percent are Position Details: explicit denial discards
  // them (null, never a fake zero) instead of relying on the server strip.
  return {...memberFields(item,index),asset_type:text(item.asset_type??item.assetType??item.label),market_value:denied?null:numeric(item.market_value??item.marketValue??item.value),pct:denied?null:numeric(item.pct??item.percent??item.percentage),...(categories.complete?{privacy_categories:categories.complete}:{})};});
 const sharedClosedPositions=rows(sourceRoot.sharedClosedPositions??sourceRoot.shared_closed_positions).filter((item:any)=>firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true||!isCircleCashHolding(item)||explicitCategories(item).explicit.cash_balance!==false).map((item:any,index)=>{const categories=explicitCategories(item),viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true,closedDenied=!viewer&&(categories.explicit.closed_positions===false||firstBoolean(item.privacy_authorized,item.privacyAuthorized)===false),detailsDenied=!viewer&&categories.explicit.position_details===false,gainDenied=!viewer&&categories.explicit.gain_loss===false,performanceDenied=!viewer&&categories.explicit.performance===false;
  // Closed Positions gates the row identity/dates; Position Details gates
  // quantity/cost/proceeds; Gain/Loss gates dollar outcomes; Performance
  // gates return percent. Each denied value is discarded on arrival.
  return {...memberFields(item,index),position_key:text(item.position_key??item.positionKey??item.id)||`${text(item.symbol??item.ticker)||"position"}-${index}`,symbol:closedDenied?"":text(item.symbol??item.ticker),security_name:closedDenied?"":text(item.security_name??item.securityName),asset_type:text(item.asset_type??item.assetType),quantity:detailsDenied?null:numeric(item.quantity??item.shares),cost_basis:detailsDenied?null:numeric(item.cost_basis??item.costBasis),proceeds:detailsDenied?null:numeric(item.proceeds),short_term_gain_loss:gainDenied?null:numeric(item.short_term_gain_loss??item.shortTermGainLoss),long_term_gain_loss:gainDenied?null:numeric(item.long_term_gain_loss??item.longTermGainLoss),total_gain_loss:gainDenied?null:numeric(item.total_gain_loss??item.totalGainLoss??item.gain_loss??item.gainLoss),return_pct:performanceDenied?null:numeric(item.return_pct??item.returnPct??item.gain_loss_pct??item.gainLossPct),open_date:closedDenied?null:dateText(item.open_date??item.openDate),close_date:closedDenied?null:dateText(item.close_date??item.closeDate),_admin_overridden:firstBoolean(item._admin_overridden,item.admin_overridden)??false,...(categories.complete?{privacy_categories:categories.complete}:{})};});
 // Per-member cash balances (web Cash Balance category): explicit denial
 // drops the row and its amount for other members; viewer keeps their own.
 const sharedCash=rows(sourceRoot.sharedCash??sourceRoot.shared_cash??sourceRoot.sharedBalances??sourceRoot.shared_balances??sourceRoot.cashBalances??sourceRoot.cash_balances).flatMap((item:any,index)=>{const categories=explicitCategories(item),viewer=firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe)===true,cashFlag=firstBoolean(item.show_cash_balance,item.show_cash,item.showCash)??categories.explicit.cash_balance;
  if(!viewer&&cashFlag===false)return [];
  const amount=numeric(item.cash_balance??item.cashBalance??item.cash_value??item.cashValue??item.cash??item.amount);
  if(amount==null&&!viewer)return [];
  return [{...memberFields(item,index),cash_balance:amount,show_cash:true,...(categories.complete?{privacy_categories:categories.complete}:{})}];});
 const supplied=sourceRoot.categoryFlags??sourceRoot.category_flags??{};
 const categoryFlags={holdingsEnabled:(firstBoolean(supplied.holdingsEnabled,supplied.holdings_enabled)??false)||sharedHoldings.length>0,balancesEnabled:firstBoolean(supplied.balancesEnabled,supplied.balances_enabled)??sharedPerformance.some((item:any)=>item.show_balances),allocationsEnabled:(firstBoolean(supplied.allocationsEnabled,supplied.allocations_enabled)??false)||sharedAllocations.length>0,performanceEnabled:(firstBoolean(supplied.performanceEnabled,supplied.performance_enabled)??false)||sharedPerformance.some((item:any)=>item.show_performance&&item.gain_loss_pct!=null),gainsEnabled:firstBoolean(supplied.gainsEnabled,supplied.gains_enabled)??sharedPerformance.some((item:any)=>item.show_gains),cashEnabled:(firstBoolean(supplied.cashEnabled,supplied.cash_enabled)??false)||sharedCash.length>0||sharedHoldings.some((item:any)=>item.is_cash_equivalent),transactionsEnabled:firstBoolean(supplied.transactionsEnabled,supplied.transactions_enabled)??false,closedPositionsEnabled:(firstBoolean(supplied.closedPositionsEnabled,supplied.closed_positions_enabled)??false)||sharedClosedPositions.length>0};
 const adminOverrides=Array.isArray(sourceRoot.adminOverrides)?sourceRoot.adminOverrides.filter((item:unknown)=>typeof item==="string"):Array.isArray(sourceRoot.admin_overrides)?sourceRoot.admin_overrides.filter((item:unknown)=>typeof item==="string"):undefined;
 return {section:"shared_portfolio",performance_rows_received:performanceSource.length,sharedHoldings,sharedActivities,sharedAllocations,sharedPerformance,sharedClosedPositions,sharedCash,categoryFlags,...(typeof sourceRoot.adminPrivacyMode==="string"?{adminPrivacyMode:sourceRoot.adminPrivacyMode}:typeof sourceRoot.admin_privacy_mode==="string"?{adminPrivacyMode:sourceRoot.admin_privacy_mode}:{}),...(adminOverrides?{adminOverrides}:{})};
}
