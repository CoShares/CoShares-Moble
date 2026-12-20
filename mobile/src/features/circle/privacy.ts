export type CirclePrivacyCategories={
 open_holdings:boolean;
 position_details:boolean;
 closed_positions:boolean;
 cash_balance:boolean;
 gain_loss:boolean;
 performance:boolean;
};

type UnknownRow=Record<string,unknown>;
const row=(value:unknown):UnknownRow|undefined=>value&&typeof value==="object"&&!Array.isArray(value)?value as UnknownRow:undefined;

/**
 * The six-category ledger policy is authoritative. The legacy fields are read
 * only because Base44 uses them for the same six switches on the current web
 * screen; no missing permission is inferred as enabled.
 */
const explicitBool=(value:unknown):boolean|undefined=>value===true||value===1||value==="true"?true:value===false||value===0||value==="false"?false:undefined;
// Denial wins inside one record: web writes the legacy show_* fields, so a
// stale canonical privacy_categories value must never resurrect a switch web
// turned off (Batch 8: Position Details OFF on web, ON on mobile). Unknown
// stays unknown here; callers fail closed, never default-true.
export function explicitCirclePrivacyCategories(value:unknown):Partial<CirclePrivacyCategories>{
 const source=row(value),categories=row(source?.privacy_categories)??row(source?.privacyCategories)??row(source?.categories)??row(source?.privacy);
 const resolve=(...values:unknown[])=>{const parsed=values.map(explicitBool);return parsed.includes(false)?false:parsed.includes(true)?true:undefined;};
 const explicit:Partial<CirclePrivacyCategories>={
  open_holdings:resolve(categories?.open_holdings,categories?.openHoldings,categories?.show_open_holdings,categories?.show_holdings,source?.open_holdings,source?.show_open_holdings,source?.show_holdings),
  position_details:resolve(categories?.position_details,categories?.positionDetails,categories?.show_position_details,categories?.show_balances,source?.position_details,source?.show_position_details,source?.show_balances),
  closed_positions:resolve(categories?.closed_positions,categories?.closedPositions,categories?.show_closed_positions,source?.closed_positions,source?.show_closed_positions),
  cash_balance:resolve(categories?.cash_balance,categories?.cashBalance,categories?.show_cash_balance,categories?.show_cash,source?.cash_balance,source?.show_cash_balance,source?.show_cash),
  gain_loss:resolve(categories?.gain_loss,categories?.gainLoss,categories?.gain_loss_dollars,categories?.show_gain_loss,categories?.show_gains_losses,categories?.show_gains,source?.gain_loss,source?.gain_loss_dollars,source?.show_gain_loss,source?.show_gains_losses,source?.show_gains),
  performance:resolve(categories?.performance,categories?.performance_pct,categories?.performancePercent,categories?.show_performance,categories?.share_performance,source?.performance,source?.show_performance,source?.show_performance_pct,source?.share_performance,source?.performance_shared),
 };
 for(const key of Object.keys(explicit) as (keyof CirclePrivacyCategories)[])if(explicit[key]===undefined)delete explicit[key];
 return explicit;
}
export function circlePrivacyCategories(value:unknown):CirclePrivacyCategories{
 const explicit=explicitCirclePrivacyCategories(value);
 return {open_holdings:explicit.open_holdings===true,position_details:explicit.position_details===true,closed_positions:explicit.closed_positions===true,cash_balance:explicit.cash_balance===true,gain_loss:explicit.gain_loss===true,performance:explicit.performance===true};
}
// Batch 8: the switches read the same ledger record the Portfolio Hub gate
// uses — the viewer's row in getCircleSharedData privacies, surfaced as
// viewer_privacy — and the privacy section only fills categories that record
// does not speak for. A category neither source speaks for is OFF (unknown
// is not ON), so the screen can never show a switch the ledger denies.
export function resolveCirclePrivacySwitches(viewerLedger:unknown,privacySection:unknown):CirclePrivacyCategories{
 const ledger=explicitCirclePrivacyCategories(viewerLedger),section=explicitCirclePrivacyCategories(privacySection),pick=(key:keyof CirclePrivacyCategories)=>(ledger[key]??section[key])===true;
 return {open_holdings:pick("open_holdings"),position_details:pick("position_details"),closed_positions:pick("closed_positions"),cash_balance:pick("cash_balance"),gain_loss:pick("gain_loss"),performance:pick("performance")};
}

export function circlePrivacyMutation(categories:CirclePrivacyCategories,updatedAt?:string|null){
 return {
  action:"updatePrivacy",
  privacy_categories:categories,
  // Keep the current web ledger fields synchronized with the canonical six.
  show_holdings:categories.open_holdings,
  show_balances:categories.position_details,
  show_closed_positions:categories.closed_positions,
  show_cash:categories.cash_balance,
  show_gains_losses:categories.gain_loss,
  show_performance:categories.performance,
  ...(updatedAt?{expected_updated_date:updatedAt}:{}),
 };
}

export function privacyCategoryChanged(a:CirclePrivacyCategories,b:CirclePrivacyCategories){
 return (Object.keys(a) as (keyof CirclePrivacyCategories)[]).some(key=>a[key]!==b[key]);
}

// Cash Balance parity (Derrick, Dec 20, 2026): cash is its own category,
// 1-for-1 with web. A member can share every open holding while hiding how
// much cash they sit in: with Cash Balance off, cash and money-market
// holdings (SPAXX and equivalents) are absent for other members even when
// Open Holdings is on. Detection, in order: explicit server cash flags,
// cash/money-market asset type, known money-market tickers, then
// money-market/sweep/settlement naming. The viewer always sees their own.
const CASH_TICKERS=new Set(["SPAXX","FDRXX","FZFXX","VMFXX","VMRXX","SWVXX","SNVXX","SPRXX","TTTXX","GVMXX","MVMXX","FCASH","QACDS","PCOXX","UTIXX"]);
export function isCircleCashHolding(value:unknown):boolean{
 const source=row(value);if(!source)return false;
 if(source.is_cash_equivalent===true||source.isCashEquivalent===true||source.is_cash===true||source.isCash===true||source.cash_equivalent===true)return true;
 const assetType=String(source.asset_type??source.assetType??"").toLowerCase().replace(/[-_]/g," ");
 if(["cash","money market","cash equivalent","cash sweep","sweep","settlement cash"].includes(assetType))return true;
 const symbol=String(source.symbol??source.ticker??"").toUpperCase();
 if(CASH_TICKERS.has(symbol))return true;
 const name=String(source.security_name??source.securityName??source.name??"").toLowerCase();
 return /money market|cash sweep|settlement cash|core position|government cash reserves|federal money/.test(name);
}
export const CIRCLE_CASH_BALANCE_NOTE="Cash and money-market holdings (like SPAXX) in participating accounts. Off hides them from other members even when Open Holdings is on.";
export const CIRCLE_PARTICIPATING_ACCOUNTS_NOTE="Choosing which accounts participate is not on mobile yet. Until it is, the accounts selected on web participate under the six switches below; if none were ever selected, all connected Solo accounts participate. To change participating accounts today, use CoShares on web.";

export type CirclePrivacySaveDeps={
 manage:(body:Record<string,unknown>)=>Promise<{error?:{message:string}|null}>;
 // Refetch the ledger privacy record and the shared projection after the
 // write; both return the freshest server state, not the cache.
 refetchPrivacy:()=>Promise<unknown>;
 refetchSharedData:()=>Promise<unknown>;
};

// Ledger-as-source-of-truth save (Derrick, Dec 20, 2026): a switch changed on
// mobile must land in the same CirclePrivacy ledger record web reads, then
// the phone re-reads privacy + shared data so what it renders is the
// ledger's truth on both platforms. Success is reported only after the
// refetched ledger record matches the switches the member set; any failure
// (including an undeployed updatePrivacy action) throws so the UI rolls the
// switches back instead of faking a save.
export async function saveCirclePrivacyToLedger(deps:CirclePrivacySaveDeps,draft:CirclePrivacyCategories,updatedAt?:string|null):Promise<CirclePrivacyCategories>{
 let result:{error?:{message:string}|null};
 try{
  result=await deps.manage(circlePrivacyMutation(draft,updatedAt));
 }catch(error){
  throw new Error(`Privacy was not saved to the shared ledger, so your switches were put back. ${error instanceof Error?error.message:"Please retry."} If this keeps happening, the mobileManageCircle updatePrivacy server action may not be deployed yet.`);
 }
 if(result.error)throw new Error(`Privacy was not saved to the shared ledger, so your switches were put back. ${result.error.message}`);
 const [privacy]=await Promise.all([deps.refetchPrivacy(),deps.refetchSharedData()]);
 if(!privacy)throw new Error("Privacy may have saved, but the shared ledger could not be re-read to confirm it. Pull to refresh and check the switches before relying on them.");
 const confirmed=circlePrivacyCategories(privacy);
 if(privacyCategoryChanged(confirmed,draft)){
  throw new Error("The shared ledger did not confirm these privacy switches, so the ledger values are shown instead. Check the switches on web, then pull to refresh.");
 }
 return confirmed;
}

// Rows reaching this check come only from the gated getCircleSharedData
// DTO: the normalizer already discarded every value the member's ledger
// switches deny (Batch 7), so this is the render-side second check.
// Explicit denials still win; missing metadata on a row whose values
// survived the gate is unknown, not a denial (the Dec 18 blockage).
export function circleRowCategoryAuthorized(value:unknown,key:keyof CirclePrivacyCategories,viewerId?:string,viewerEmail?:string){
 const source=row(value);if(!source)return false;
 const memberId=typeof source.member_id==="string"?source.member_id:typeof source.memberId==="string"?source.memberId:"";
 const memberEmail=typeof source.member_email==="string"?source.member_email:typeof source.memberEmail==="string"?source.memberEmail:typeof source.user_email==="string"?source.user_email:"";
 if(source.is_viewer===true||source.isViewer===true||Boolean(viewerId&&memberId===viewerId)||Boolean(viewerEmail&&memberEmail&&memberEmail.toLowerCase()===viewerEmail.toLowerCase()))return true;
 if(source.privacy_authorized===false||source.privacyAuthorized===false||source.member_privacy_authorized===false)return false;
 const categories=row(source.privacy_categories)??row(source.privacyCategories)??row(source.categories);
 const categoryValue=categories?.[key]??categories?.[key.replace(/_([a-z])/g,(_,letter:string)=>letter.toUpperCase())];
 if(categoryValue===false)return false;
 if(categoryValue===true)return true;
 if(key==="performance"&&(source.show_performance===false||source._show_performance===false))return false;
 if(key==="open_holdings"&&(source.show_holdings===false||source.show_open_holdings===false))return false;
 if(key==="position_details"&&(source.show_position_details===false||source.show_balances===false))return false;
 if(key==="closed_positions"&&source.show_closed_positions===false)return false;
 if(key==="cash_balance"&&(source.show_cash_balance===false||source.show_cash===false))return false;
 if(key==="gain_loss"&&(source.show_gains===false||source.show_gains_losses===false||source.show_gain_loss===false))return false;
 return true;
}

export const circlePrivacyControls:[keyof CirclePrivacyCategories,string,string][]=[
 ["open_holdings","Open Holdings","Names and tickers of holdings"],
 ["position_details","Position Details","Quantities, prices, market values, and average cost basis"],
 ["closed_positions","Closed Positions","Fully sold positions and close dates"],
 ["cash_balance","Cash Balance",CIRCLE_CASH_BALANCE_NOTE],
 ["gain_loss","Gain/Loss ($)","Dollar results, portfolio value, realized and unrealized gains"],
 ["performance","Performance (%)","Percentage results and returns"],
];
