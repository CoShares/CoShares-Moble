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
const bool=(value:unknown)=>value===true;

/**
 * The six-category ledger policy is authoritative. The legacy fields are read
 * only because Base44 uses them for the same six switches on the current web
 * screen; no missing permission is inferred as enabled.
 */
export function circlePrivacyCategories(value:unknown):CirclePrivacyCategories{
 const source=row(value),categories=row(source?.privacy_categories)??row(source?.privacyCategories)??row(source?.categories);
 return {
  open_holdings:bool(categories?.open_holdings??categories?.openHoldings??source?.show_open_holdings??source?.show_holdings),
  position_details:bool(categories?.position_details??categories?.positionDetails??source?.show_position_details??source?.show_balances),
  closed_positions:bool(categories?.closed_positions??categories?.closedPositions??source?.show_closed_positions),
  cash_balance:bool(categories?.cash_balance??categories?.cashBalance??source?.show_cash_balance??source?.show_cash),
  gain_loss:bool(categories?.gain_loss??categories?.gainLoss??source?.show_gain_loss??source?.show_gains_losses),
  performance:bool(categories?.performance??source?.show_performance),
 };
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

// Rows reaching this check come only from the server's shared_portfolio
// projection, which Base44 already privacy-filtered (member category
// switches + admin Circle Privacy Control + participating accounts). That
// projection proves authorization by including the row and by its field
// flags (_vis, _show_performance, show_*); it does not stamp every row
// with privacy_authorized/privacy_categories metadata. Requiring that
// metadata (the Dec 18 rule) therefore dropped every authorized
// cross-member row — the wrong privacy blockage. Explicit denials still
// win; missing metadata is unknown, not a denial.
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
 if(key==="open_holdings"&&source.show_holdings===false)return false;
 if(key==="closed_positions"&&source.show_closed_positions===false)return false;
 if(key==="gain_loss"&&(source.show_gains===false||source.show_gains_losses===false))return false;
 return true;
}

export const circlePrivacyControls:[keyof CirclePrivacyCategories,string,string][]=[
 ["open_holdings","Open Holdings","Names and tickers of holdings"],
 ["position_details","Position Details","Quantities, prices, market values, and average cost basis"],
 ["closed_positions","Closed Positions","Fully sold positions and close dates"],
 ["cash_balance","Cash Balance","Cash held in participating accounts"],
 ["gain_loss","Gain/Loss ($)","Dollar results, portfolio value, realized and unrealized gains"],
 ["performance","Performance (%)","Percentage results and returns"],
];
