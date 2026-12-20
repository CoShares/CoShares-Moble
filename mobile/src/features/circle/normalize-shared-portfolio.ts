import {explicitCirclePrivacyCategories,isCircleCashHolding} from "./privacy";
function rows(value:unknown):any[]{if(Array.isArray(value))return value.filter(item=>item&&typeof item==="object"&&!Array.isArray(item));if(value&&typeof value==="object"){const items=(value as any).items;if(Array.isArray(items))return rows(items);return Object.values(value as any).filter(item=>item&&typeof item==="object"&&!Array.isArray(item));}return [];}
function numeric(value:unknown):number|null{if(typeof value==="number"&&Number.isFinite(value))return value;if(typeof value==="string"&&value.trim()&&Number.isFinite(Number(value)))return Number(value);return null;}
function explicitBoolean(value:unknown):boolean|undefined{if(typeof value==="boolean")return value;if(value===1||value==="true")return true;if(value===0||value==="false")return false;return undefined;}
function firstBoolean(...values:unknown[]):boolean|undefined{for(const value of values){const parsed=explicitBoolean(value);if(parsed!==undefined)return parsed;}return undefined;}
function text(value:unknown):string{return typeof value==="string"?value:value==null?"":String(value);}
function dateText(value:unknown):string|null{if(typeof value==="string"&&value)return value;if(typeof value==="number"&&Number.isFinite(value)&&Math.abs(value)<4102444800000){try{return new Date(value).toISOString();}catch{return null;}}return null;}
// The six canonical categories plus the two legacy-only switches the web
// loader still uses (transactions, allocations). Only categories a record
// explicitly sent: a partial object must not invent denials for missing
// switches, and the complete six-category stamp is attached only when all
// six are explicit after merging the member's ledger record with the row.
type Category="open_holdings"|"position_details"|"closed_positions"|"cash_balance"|"gain_loss"|"performance"|"transactions"|"allocations";
const SIX:Category[]=["open_holdings","position_details","closed_positions","cash_balance","gain_loss","performance"];
function explicitCategories(value:any):Partial<Record<Category,boolean>>{
 const source=value?.privacy_categories??value?.privacyCategories??value?.categories??value?.privacy;
 const fromSource=source&&typeof source==="object"?source:{};
 const explicit:Partial<Record<Category,boolean>>={
  open_holdings:firstBoolean(fromSource.open_holdings,fromSource.openHoldings,fromSource.show_open_holdings,fromSource.show_holdings,value?.show_holdings,value?.show_open_holdings),
  position_details:firstBoolean(fromSource.position_details,fromSource.positionDetails,fromSource.show_position_details,fromSource.show_balances,value?.show_position_details,value?.show_balances),
  closed_positions:firstBoolean(fromSource.closed_positions,fromSource.closedPositions,fromSource.show_closed_positions,value?.show_closed_positions),
  cash_balance:firstBoolean(fromSource.cash_balance,fromSource.cashBalance,fromSource.show_cash_balance,fromSource.show_cash,value?.show_cash_balance,value?.show_cash),
  gain_loss:firstBoolean(fromSource.gain_loss,fromSource.gainLoss,fromSource.gain_loss_dollars,fromSource.show_gain_loss,fromSource.show_gains_losses,fromSource.show_gains,value?.show_gain_loss,value?.show_gains_losses,value?.show_gains),
  performance:firstBoolean(fromSource.performance,fromSource.performance_pct,fromSource.performancePercent,fromSource.show_performance,fromSource.share_performance,value?.show_performance,value?._show_performance,value?.share_performance,value?.performance_shared),
  transactions:firstBoolean(fromSource.transactions,fromSource.show_transactions,value?.show_transactions),
  allocations:firstBoolean(fromSource.allocations,fromSource.show_allocations,value?.show_allocations),
 };
 // Denial wins inside one record (Batch 8): a stale canonical value must
 // not override the legacy show_* switch web actually writes, or the Hub
 // gate and the privacy switches disagree with web.
 Object.assign(explicit,explicitCirclePrivacyCategories(value));
 for(const key of Object.keys(explicit) as Category[])if(explicit[key]===undefined)delete explicit[key];
 return explicit;
}
function memberFields(item:any,index:number){return {member_name:text(item.member_name??item.memberName??item.user_name??item.userName??item.name)||"Circle member",member_id:text(item.member_id??item.memberId??item.user_id??item.userId??item.id)||`member-${index}`,member_email:text(item.member_email??item.memberEmail??item.user_email??item.userEmail??item.email)||undefined,is_viewer:firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe,item.is_self)??false,privacy_authorized:firstBoolean(item.privacy_authorized,item.privacyAuthorized)};}
const OVERRIDE_ALIASES:Record<string,Category>={open_holdings:"open_holdings",show_holdings:"open_holdings",position_details:"position_details",show_balances:"position_details",closed_positions:"closed_positions",show_closed_positions:"closed_positions",cash_balance:"cash_balance",show_cash:"cash_balance",gain_loss:"gain_loss",show_gains_losses:"gain_loss",show_gains:"gain_loss",performance:"performance",show_performance:"performance",transactions:"transactions",show_transactions:"transactions",allocations:"allocations",show_allocations:"allocations"};

export type CircleSharedDataViewer={id?:string;email?:string};

/** Batch 7 channel change (Derrick, Dec 20, 2026): the mobileGetCircleData
 * shared portfolio section does not exist on the server ("Unknown section"),
 * and its other sections carry no member financials. Circle financials now
 * come from the existing deployed web function getCircleSharedData — the
 * same loader the web Portfolio Hub and Coach use — and no new Base44
 * section is added. That loader already nulls most denied fields, but it
 * includes cash/money-market holdings regardless of the Cash Balance switch
 * and ships raw privacies/selections/account ids alongside. So the phone is
 * the enforcement gate: per-member explicit categories are built from the
 * privacies ledger records (canonical six + legacy show_*), merged with any
 * row-level categories, and every denied value is discarded here, before
 * state, reports, or Coach context. Raw privacies/selections/account_id
 * never enter the DTO.
 *
 * Gate rules, in order: the viewer's own rows always keep their values;
 * an explicit denial (ledger record, row category, or privacy_authorized
 * false) always wins; an admin-overridden category respects the loader,
 * which already applied the override, and is never re-denied from the
 * member record; row flags (_vis/show_*) are secondary evidence when no
 * ledger record speaks; and when neither a record nor a flag speaks for a
 * cross-member financial value, the value is dropped (fail closed) — the
 * performance row itself is kept with show_performance false so the admin
 * diagnostic counts it as dropped instead of silently vanishing. */
export function normalizeCircleSharedData(value:unknown,viewer:CircleSharedDataViewer={}){
 const root=(value&&typeof value==="object"&&!Array.isArray(value)?value:{}) as any;
 const nested=root.data??root.sharedData??root.shared_data??root.result;
 const sourceRoot=nested&&typeof nested==="object"&&!Array.isArray(nested)?{...root,...nested}:root;
 const adminOverridesRaw=Array.isArray(sourceRoot.adminOverrides)?sourceRoot.adminOverrides:Array.isArray(sourceRoot.admin_overrides)?sourceRoot.admin_overrides:[];
 const overridden=new Set<Category>(adminOverridesRaw.flatMap((item:unknown)=>typeof item==="string"&&OVERRIDE_ALIASES[item]?[OVERRIDE_ALIASES[item]]:[]));
 // Per-member ledger privacy, keyed by user id and email. The records
 // themselves are consumed here and discarded; only the merged explicit
 // categories (stamped when complete) ride the DTO.
 const ledgerByMember=new Map<string,Partial<Record<Category,boolean>>>();
 // The viewer's own ledger switches ride the DTO as viewer_privacy so the
 // privacy screen reads the exact record this gate enforces (Batch 8);
 // admin overrides never rewrite the member's own switch positions.
 let viewerPrivacy:Partial<Record<Category,boolean>>|undefined;
 for(const record of rows(sourceRoot.privacies??sourceRoot.privacy_records??sourceRoot.privacyRecords)){
  const categories=explicitCategories(record);
  const recordEmail=text(record.user_email??record.member_email??record.email).toLowerCase();
  if((viewer.id&&(record.user_id===viewer.id||record.member_id===viewer.id||record.userId===viewer.id||record.memberId===viewer.id))||(viewer.email&&recordEmail&&recordEmail===viewer.email.toLowerCase()))viewerPrivacy=Object.fromEntries(SIX.filter(key=>categories[key]!==undefined).map(key=>[key,categories[key]]));
  for(const key of [record.user_id,record.member_id,record.userId,record.memberId,typeof record.user_email==="string"?record.user_email.toLowerCase():undefined,typeof record.member_email==="string"?record.member_email.toLowerCase():undefined])if(typeof key==="string"&&key)ledgerByMember.set(key,categories);
 }
 const memberKey=(item:any)=>text(item.member_id??item.memberId??item.user_id??item.userId);
 const isViewer=(item:any)=>firstBoolean(item.is_viewer,item.isViewer,item.is_me,item.isMe,item.is_self)===true||Boolean(viewer.id&&memberKey(item)===viewer.id)||Boolean(viewer.email&&text(item.member_email??item.memberEmail??item.user_email??item.userEmail??item.email).toLowerCase()===viewer.email.toLowerCase());
 const mergedCategories=(item:any)=>{
  const ledger=ledgerByMember.get(memberKey(item))??ledgerByMember.get(text(item.member_email??item.memberEmail??item.user_email??item.userEmail).toLowerCase())??{};
  const rowCategories=explicitCategories(item),merged:Partial<Record<Category,boolean>>={...ledger,...rowCategories};
  // Explicit denial wins over a conflicting allow from the other source.
  for(const key of Object.keys(merged) as Category[])if(ledger[key]===false||rowCategories[key]===false)merged[key]=false;
  for(const key of overridden)merged[key]=true;
  return merged;
 };
 const stamp=(item:any)=>{const merged=mergedCategories(item);return SIX.every(key=>merged[key]!==undefined)?{privacy_categories:Object.fromEntries(SIX.map(key=>[key,merged[key]]))}:{};};
 // true = allowed, false = explicitly denied, undefined = unknown (drop
 // cross-member financial values). Row flags speak only when the merged
 // ledger/row categories are silent, and an explicit flag denial still
 // hides that field (per-holding field config rides _vis).
 const gate=(item:any,category:Category,rowFlag?:boolean):boolean|undefined=>{
  if(isViewer(item))return true;
  if(firstBoolean(item.privacy_authorized,item.privacyAuthorized,item.member_privacy_authorized,item.memberPrivacyAuthorized)===false)return false;
  if(overridden.has(category))return true;
  const merged=mergedCategories(item)[category];
  if(merged!==undefined)return merged;
  return rowFlag;
 };
 const performanceSource=rows(sourceRoot.sharedPerformance??sourceRoot.shared_performance??sourceRoot.memberPerformance??sourceRoot.member_performance??sourceRoot.performanceRows??sourceRoot.performance_rows??sourceRoot.memberReturns??sourceRoot.member_returns??sourceRoot.sharedReturns??sourceRoot.shared_returns??sourceRoot.performance?.members??sourceRoot.performance);
 const sharedPerformance=performanceSource.map((item:any,index)=>{
  const viewerRow=isViewer(item),returnPct=numeric(item.gain_loss_pct??item.gainLossPct??item.return_pct??item.returnPct??item.total_return_pct??item.totalReturnPct??item.performance_pct??item.performancePct??item.performance_percent??item.performancePercent??item.return_percentage??item.returnPercentage??item.gain_loss_percent??item.gainLossPercent??item.performance?.gain_loss_pct??item.performance?.return_pct??item.performance?.pct);
  const performanceFlag=firstBoolean(item.show_performance,item.showPerformance,item.share_performance,item.performance_shared),performanceGate=gate(item,"performance",performanceFlag);
  // Sharing membership never gets the viewer exception: the viewer counts
  // in the average/ranking only when their own Performance switch is on.
  const sharingPerformance=firstBoolean(item.privacy_authorized,item.privacyAuthorized,item.member_privacy_authorized,item.memberPrivacyAuthorized)!==false&&(overridden.has("performance")||(mergedCategories(item).performance??performanceFlag)===true);
  const gainGate=gate(item,"gain_loss",firstBoolean(item.show_gains,item.showGains,item.show_gain_loss,item.showGainLoss,item.show_gains_losses));
  const detailsGate=gate(item,"position_details",firstBoolean(item.show_balances,item.showBalances));
  // Gain/Loss ($) carries the dollar result and the portfolio value;
  // Position Details carries cost basis; Performance (%) carries the
  // return and benchmark/rank membership. Unknown drops the value; the
  // row stays so the diagnostic can count why it does not share.
  return {...memberFields(item,index),is_viewer:viewerRow,total_value:viewerRow||gainGate===true?numeric(item.total_value??item.totalValue??item.portfolio_value??item.portfolioValue):null,cost_basis:viewerRow||detailsGate===true?numeric(item.cost_basis??item.costBasis):null,gain_loss:viewerRow||gainGate===true?numeric(item.gain_loss??item.gainLoss??item.total_gain_loss??item.totalGainLoss):null,gain_loss_pct:viewerRow||performanceGate===true?returnPct:null,show_balances:detailsGate===true,show_gains:gainGate===true,show_performance:sharingPerformance,admin_comparison_allowed:firstBoolean(item.admin_comparison_allowed,item.adminComparisonAllowed),member_privacy_authorized:firstBoolean(item.member_privacy_authorized,item.memberPrivacyAuthorized),...stamp(item)};
 });
 const sharedHoldings=rows(sourceRoot.sharedHoldings??sourceRoot.shared_holdings).flatMap((item:any,index)=>{
  const vis=item._vis??item.visibility??{},viewerRow=isViewer(item),cash=isCircleCashHolding(item);
  const openGate=gate(item,"open_holdings",firstBoolean(vis.symbol));
  const cashGate=gate(item,"cash_balance",firstBoolean(vis.cash_balance,vis.cashBalance,vis.cash,item.show_cash_balance,item.show_cash,item.showCash));
  // Open Holdings off drops the row entirely for other members; Cash
  // Balance off (or unknown) drops cash/money-market rows entirely — the
  // loader sends SPAXX regardless of the switch, so this gate is what
  // keeps it out of the hub, the count, and reports. Viewer keeps both.
  if(!viewerRow&&openGate===false)return [];
  if(cash&&!viewerRow&&cashGate!==true)return [];
  const field=(category:Category,flag:unknown)=>viewerRow||(openGate===true&&gate(item,category,firstBoolean(flag))===true);
  const visibility={symbol:viewerRow||openGate===true||(cash&&cashGate===true),quantity:field("position_details",vis.quantity),price:field("position_details",vis.price),market_value:field("position_details",vis.market_value??vis.marketValue),cost_basis:field("position_details",vis.cost_basis??vis.costBasis),gain_loss:viewerRow||gate(item,"gain_loss",firstBoolean(vis.gain_loss,vis.gainLoss))===true};
  const showPerformance=viewerRow||gate(item,"performance",firstBoolean(item._show_performance,item.show_performance,item.showPerformance))===true;
  return [{...memberFields(item,index),is_viewer:viewerRow,symbol:visibility.symbol?text(item.symbol??item.ticker):"",security_name:visibility.symbol?text(item.security_name??item.securityName??item.name):"",quantity:visibility.quantity?numeric(item.quantity??item.shares):null,price:visibility.price?numeric(item.price):null,market_value:cash?numeric(item.market_value??item.marketValue??item.value??item.cash_balance??item.cashBalance):visibility.market_value?numeric(item.market_value??item.marketValue??item.value):null,cost_basis:visibility.cost_basis?numeric(item.cost_basis??item.costBasis):null,gain_loss:visibility.gain_loss?numeric(item.gain_loss??item.gainLoss):null,gain_loss_pct:showPerformance?numeric(item.gain_loss_pct??item.gainLossPct??item.return_pct??item.returnPct):null,asset_type:text(item.asset_type??item.assetType),brokerage_name:text(item.brokerage_name??item.brokerageName),is_cash_equivalent:cash,show_cash:cash&&(viewerRow||cashGate===true),_vis:visibility,_show_performance:showPerformance,_admin_overridden:firstBoolean(item._admin_overridden,item.admin_overridden)??false,...stamp(item)}];
 });
 const sharedActivities=rows(sourceRoot.sharedActivities??sourceRoot.shared_activities).flatMap((item:any,index)=>{
  const viewerRow=isViewer(item),transactionsGate=gate(item,"transactions",firstBoolean(item.show_transactions,item.showTransactions));
  if(!viewerRow&&transactionsGate===false)return [];
  if(!viewerRow&&isCircleCashHolding(item)&&gate(item,"cash_balance")!==true)return [];
  // Activity financials need explicit Transactions sharing (or the
  // viewer); unknown keeps only the non-financial shape. Reports use
  // viewer transactions only either way.
  const values=viewerRow||transactionsGate===true;
  return [{...memberFields(item,index),is_viewer:viewerRow,activity_type:text(item.activity_type??item.activityType??item.type),raw_type:text(item.raw_type??item.rawType),symbol:values?text(item.symbol??item.ticker):"",security_name:values?text(item.security_name??item.securityName):"",description:values?text(item.description):"",asset_type:text(item.asset_type??item.assetType),side:text(item.side),amount:values?numeric(item.amount):null,quantity:values?numeric(item.quantity??item.shares):null,price:values?numeric(item.price):null,fees:values?numeric(item.fees):null,trade_date:text(item.trade_date??item.tradeDate??item.date),settlement_date:dateText(item.settlement_date??item.settlementDate),currency:text(item.currency)||"USD",status:text(item.status),brokerage_name:text(item.brokerage_name??item.brokerageName),account_name:"",...stamp(item)}];
 });
 const sharedAllocations=rows(sourceRoot.sharedAllocations??sourceRoot.shared_allocations).flatMap((item:any,index)=>{
  const viewerRow=isViewer(item);
  if(!viewerRow&&gate(item,"allocations",firstBoolean(item.show_allocations,item.showAllocations))===false)return [];
  if(!viewerRow&&isCircleCashHolding(item)&&gate(item,"cash_balance")!==true)return [];
  // Allocation value/percent are Position Details; unknown or denied
  // discards them (null, never a fake zero).
  const values=viewerRow||gate(item,"position_details")===true;
  return [{...memberFields(item,index),is_viewer:viewerRow,asset_type:text(item.asset_type??item.assetType??item.label),market_value:values?numeric(item.market_value??item.marketValue??item.value):null,pct:values?numeric(item.pct??item.percent??item.percentage):null,...stamp(item)}];
 });
 const sharedClosedPositions=rows(sourceRoot.sharedClosedPositions??sourceRoot.shared_closed_positions).flatMap((item:any,index)=>{
  const viewerRow=isViewer(item),closedGate=gate(item,"closed_positions",firstBoolean(item.show_closed_positions,item.showClosedPositions));
  if(!viewerRow&&closedGate===false)return [];
  if(!viewerRow&&isCircleCashHolding(item)&&gate(item,"cash_balance")!==true)return [];
  // Closed Positions gates the row; Position Details quantity/cost/
  // proceeds; Gain/Loss dollar outcomes; Performance return percent.
  // Unknown closed sharing keeps only identity/dates, never values.
  const details=viewerRow||gate(item,"position_details")===true,gain=viewerRow||gate(item,"gain_loss")===true,performance=viewerRow||gate(item,"performance",firstBoolean(item._show_performance,item.show_performance))===true;
  return [{...memberFields(item,index),is_viewer:viewerRow,position_key:text(item.position_key??item.positionKey??item.id)||`${text(item.symbol??item.ticker)||"position"}-${index}`,symbol:text(item.symbol??item.ticker),security_name:text(item.security_name??item.securityName),asset_type:text(item.asset_type??item.assetType),quantity:details?numeric(item.quantity??item.shares):null,cost_basis:details?numeric(item.cost_basis??item.costBasis):null,proceeds:details?numeric(item.proceeds):null,short_term_gain_loss:gain?numeric(item.short_term_gain_loss??item.shortTermGainLoss):null,long_term_gain_loss:gain?numeric(item.long_term_gain_loss??item.longTermGainLoss):null,total_gain_loss:gain?numeric(item.total_gain_loss??item.totalGainLoss??item.gain_loss??item.gainLoss):null,return_pct:performance?numeric(item.return_pct??item.returnPct??item.gain_loss_pct??item.gainLossPct):null,open_date:dateText(item.open_date??item.openDate),close_date:dateText(item.close_date??item.closeDate),_admin_overridden:firstBoolean(item._admin_overridden,item.admin_overridden)??false,...stamp(item)}];
 });
 // Cash alias fix: the loader's sharedCashBalances rows carry the amount
 // in `cash`; sharedBalances rows carry `cash` (Cash Balance category)
 // and `total_value` (Gain/Loss category). Both merge per member into
 // sharedCash.cash_balance; account_id is never copied. Cash unknown or
 // denied drops the amount for other members; the viewer keeps their own.
 const cashByMember=new Map<string,any>();
 // The loader repeats the same cash in sharedCashBalances and in
 // sharedBalances: sum per-account rows within one source, never across
 // sources, or every cash balance doubles.
 const cashGroups=[rows(sourceRoot.sharedCashBalances??sourceRoot.shared_cash_balances),rows(sourceRoot.sharedCash??sourceRoot.shared_cash??sourceRoot.cashBalances??sourceRoot.cash_balances),rows(sourceRoot.sharedBalances??sourceRoot.shared_balances)];
 cashGroups.forEach((group,groupIndex)=>group.forEach((item:any,index)=>{
  const viewerRow=isViewer(item),cashGate=gate(item,"cash_balance",firstBoolean(item.show_cash_balance,item.show_cash,item.showCash)),gainGate=gate(item,"gain_loss",firstBoolean(item.show_gains,item.show_gains_losses));
  const amount=viewerRow||cashGate===true?numeric(item.cash_balance??item.cashBalance??item.cash_value??item.cashValue??item.cash??item.amount):null;
  const total=viewerRow||gainGate===true?numeric(item.total_value??item.totalValue):null;
  if(amount==null&&total==null)return;
  const fields=memberFields(item,index),existing=cashByMember.get(fields.member_id);
  if(existing){if(amount!=null&&existing.cashGroup===groupIndex)existing.cash_balance=(existing.cash_balance??0)+amount;else if(amount!=null&&existing.cash_balance==null){existing.cash_balance=amount;existing.cashGroup=groupIndex;existing.show_cash=true;}if(total!=null&&existing.totalGroup===groupIndex)existing.total_value=(existing.total_value??0)+total;else if(total!=null&&existing.total_value==null){existing.total_value=total;existing.totalGroup=groupIndex;}return;}
  cashByMember.set(fields.member_id,{...fields,is_viewer:viewerRow,cash_balance:amount,total_value:total,show_cash:amount!=null,cashGroup:amount!=null?groupIndex:-1,totalGroup:total!=null?groupIndex:-1,...stamp(item)});
 }));
 const sharedCash=[...cashByMember.values()].map(({cashGroup,totalGroup,...row}:any)=>row);
 const supplied=sourceRoot.categoryFlags??sourceRoot.category_flags??{};
 const categoryFlags={holdingsEnabled:(firstBoolean(supplied.holdingsEnabled,supplied.holdings_enabled)??false)||sharedHoldings.length>0,balancesEnabled:firstBoolean(supplied.balancesEnabled,supplied.balances_enabled)??sharedPerformance.some((item:any)=>item.show_balances),allocationsEnabled:(firstBoolean(supplied.allocationsEnabled,supplied.allocations_enabled)??false)||sharedAllocations.length>0,performanceEnabled:(firstBoolean(supplied.performanceEnabled,supplied.performance_enabled)??false)||sharedPerformance.some((item:any)=>item.show_performance&&item.gain_loss_pct!=null),gainsEnabled:firstBoolean(supplied.gainsEnabled,supplied.gains_enabled)??sharedPerformance.some((item:any)=>item.show_gains),cashEnabled:sharedCash.some((item:any)=>item.cash_balance!=null)||sharedHoldings.some((item:any)=>item.is_cash_equivalent),transactionsEnabled:firstBoolean(supplied.transactionsEnabled,supplied.transactions_enabled)??false,closedPositionsEnabled:(firstBoolean(supplied.closedPositionsEnabled,supplied.closed_positions_enabled)??false)||sharedClosedPositions.length>0};
 const adminOverrides=adminOverridesRaw.filter((item:unknown)=>typeof item==="string");
 return {section:"shared_data",source:"getCircleSharedData",performance_rows_received:performanceSource.length,sharedHoldings,sharedActivities,sharedAllocations,sharedPerformance,sharedClosedPositions,sharedCash,categoryFlags,...(typeof sourceRoot.adminPrivacyMode==="string"?{adminPrivacyMode:sourceRoot.adminPrivacyMode}:typeof sourceRoot.admin_privacy_mode==="string"?{adminPrivacyMode:sourceRoot.admin_privacy_mode}:{}),...(adminOverrides.length?{adminOverrides}:{}),...(viewerPrivacy&&Object.keys(viewerPrivacy).length?{viewer_privacy:viewerPrivacy}:{})};
}
