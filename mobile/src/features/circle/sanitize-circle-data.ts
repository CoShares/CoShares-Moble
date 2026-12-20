// Raw member/privacy/account-selection records must not sit in client state
// on any Circle section (Batch 6): drop raw sibling payloads, keep only the
// viewer's own privacy switches the settings screen reads, and pick known
// member fields. The shared_portfolio normalizer already does this for the
// financial projection; this covers overview/members/privacy/settings.
const RAW_CIRCLE_KEYS=["privacies","selections","member_privacies","memberPrivacies","effective_privacies","effectivePrivacies","privacy_by_member","privacyByMember","sharedBalances","shared_balances","holdings_privacy"];
const PRIVACY_KEYS=["id","user_id","show_balances","show_holdings","show_transactions","show_gains_losses","show_allocations","show_performance","show_cash","show_brokerage_activity","show_closed_positions","privacy_categories","updated_date","can_update"];
const MEMBER_KEYS=["id","user_id","user_name","user_email","role_in_circle","membership_status","joined_date"];
const pickKeys=(value:any,keys:string[])=>{if(!value||typeof value!=="object"||Array.isArray(value))return value;const out:Record<string,unknown>={};for(const key of keys)if(key in value)out[key]=value[key];return out;};
export function sanitizeCircleDataPayload(value:unknown):unknown{
 if(!value||typeof value!=="object"||Array.isArray(value))return value;
 const root={...(value as Record<string,unknown>)};
 for(const key of RAW_CIRCLE_KEYS)delete root[key];
 if(root.privacy&&typeof root.privacy==="object")root.privacy=pickKeys(root.privacy,PRIVACY_KEYS);
 if(Array.isArray(root.members))root.members=root.members.map(member=>pickKeys(member,MEMBER_KEYS));
 return root;
}
