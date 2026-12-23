import { z } from "zod";

// Batch 6 per-row recovery: one malformed row must not blank a whole section
// (the Batch 5 shared-data hardening, spread to every Circle surface).
// Rows that fail their schema are dropped; null text/numbers read as empty.
const tolerantArray=<T extends z.ZodTypeAny>(item:T)=>z.preprocess(value=>Array.isArray(value)?value.filter(row=>item.safeParse(row).success):value,z.array(item).default([]));
const textOrEmpty=z.string().nullable().optional().transform(value=>value??"");
const numberOrZero=z.number().nullable().optional().transform(value=>value??0);

export const EnvironmentRefSchema = z.discriminatedUnion("environment", [
  z.object({ environment: z.literal("club"), environmentId: z.string().min(1) }),
  z.object({ environment: z.literal("solo"), environmentId: z.string().min(1) }),
  z.object({ environment: z.literal("circle"), environmentId: z.string().min(1) }),
]);
export type EnvironmentRef = z.infer<typeof EnvironmentRefSchema>;

export const CapabilitySchema = z.enum([
  "read:overview", "read:portfolio", "read:activity", "read:members",
  "read:ideas", "read:reports", "write:idea", "write:comment",
  "write:reaction", "write:vote", "write:manual_contribution",
  "write:privacy", "launch:broker", "launch:payment",
]);
export type Capability = z.infer<typeof CapabilitySchema>;

export const EnvironmentSummarySchema = EnvironmentRefSchema.and(z.object({
  name: textOrEmpty, role: textOrEmpty, tier: z.string().nullable().optional().transform(value=>value??undefined), capabilities: tolerantArray(CapabilitySchema),
  // Shared Stripe Verification status (Verified/Pending/Not Started/Action
  // Required) the club status list returns; kept under either field name.
  stripeVerification:z.string().nullable().optional(), stripe_verification:z.string().nullable().optional(),
}).passthrough());

export const BootstrapResponseSchema = z.object({
  apiVersion: z.literal("v1"),
  user: z.object({ id: z.string(), displayName: z.string(), email: z.string().email().optional() }),
  environments: tolerantArray(EnvironmentSummarySchema),
});
export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>;

export const PlatformAccessResponseSchema = z.object({
  allowed: z.boolean(),
  reason: z.string().optional(),
});
export type PlatformAccessResponse = z.infer<typeof PlatformAccessResponseSchema>;


// Batch 24: Solo Ledgers "Users" columns are Tier (free/elite) and Status
// (Derrick Dec 23). Mobile never read those column names — it only expected
// lowercase subscription.tier/status in the function DTOs, so a payload
// carrying the ledger columns (Tier/Status, top-level or under user/users)
// parsed to empty tier/status and rendered Free. Normalize every casing
// and nesting into subscription.tier/status before parsing.
const tierStatusFrom=(raw:any)=>{
 const roots=[raw?.subscription,raw?.profile,raw?.soloProfile,raw?.solo_profile,raw?.user,Array.isArray(raw?.users)?raw.users[0]:raw?.users,raw?.identity,raw?.membership,raw?.soloUser,raw?.solo_user,raw?.data?.subscription,raw?.data?.profile,raw?.data,raw?.result?.subscription,raw?.result,raw];
 let tier="",status="";
 for(const r of roots){ if(!r||typeof r!=="object")continue;
  if(!tier) tier=String(r.subscription_tier??r.subscriptionTier??r.tier??r.Tier??r.TIER??r.membership_tier??r.membershipTier??"").trim();
  if(!status) status=String(r.subscription_status??r.subscriptionStatus??r.status??r.Status??r.STATUS??r.membership_status??r.membershipStatus??"").trim();
  if(tier&&status)break; }
 return {tier,status};
};
const withTierStatus=(raw:any)=>{
 if(!raw||typeof raw!=="object")return raw;
 const {tier,status}=tierStatusFrom(raw);
 if(!tier&&!status)return raw;
 return {...raw,subscription:{...(raw.subscription??{}),tier:raw.subscription?.tier||tier,status:raw.subscription?.status||status}};
};
const BillingStatusObjectSchema=z.object({
 apiVersion:z.literal("v1").optional(),generatedAt:z.string().optional(),
 // Batch 23: one unexpected ledger field must never kill the whole billing
 // read (Derrick Dec 23: Elite in ledger, Free + error banner on screen).
 // Every field degrades to a safe default; provider is free text.
 subscription:z.object({tier:textOrEmpty,status:textOrEmpty,provider:textOrEmpty,currentPeriodStart:z.string().nullable().optional(),currentPeriodEnd:z.string().nullable().optional(),willRenew:z.boolean().nullable().optional(),sponsored:z.boolean().nullable().optional().transform(v=>v??false)}).passthrough().default({tier:"",status:"",provider:"",sponsored:false}),
 elite:z.object({eligible:z.boolean().nullable().optional().transform(v=>v??false),trialEligible:z.boolean().nullable().optional().transform(v=>v??false),trialUsed:z.boolean().nullable().optional().transform(v=>v??false),eligibilityReason:z.string().nullable().optional()}).passthrough().default({eligible:false,trialEligible:false,trialUsed:false}),
 storeKit:z.object({enabled:z.boolean().nullable().optional().transform(v=>v??false),verificationReady:z.boolean().nullable().optional().transform(v=>v??false),canPurchase:z.boolean().nullable().optional().transform(v=>v??false),productIds:z.array(z.string()).nullable().optional().transform(v=>v??[]),appAccountToken:z.string().uuid().nullable().optional().catch(null),unavailableReason:z.string().nullable().optional()}).passthrough().default({enabled:false,verificationReady:false,canPurchase:false,productIds:[]}),
 accountDeletion:z.object({supported:z.boolean(),unavailableReason:z.string().nullable().optional()}).default({supported:false}),
}).passthrough();
export const BillingStatusSchema=z.preprocess(withTierStatus,BillingStatusObjectSchema);
export type BillingStatus=z.infer<typeof BillingStatusObjectSchema>;
export const AppleTransactionSyncSchema=z.object({verified:z.boolean(),entitlementSynchronized:z.boolean(),duplicate:z.boolean().default(false),message:z.string().optional(),subscription:BillingStatusObjectSchema.shape.subscription.optional()}).passthrough();
export type AppleTransactionSync=z.infer<typeof AppleTransactionSyncSchema>;
// Batch 24 revised (Derrick Dec 23): mobileGetSoloData is live against the
// Solo ledger. action:"subscription" is the member's own Tier/Status read
// (signed-in member only; soloProfileId cross-check only server-side).
// Describe catalog is server-side, so parse every documented naming:
// subscription_tier/subscription_status (real SoloProfile columns),
// Tier/Status (ledger UI labels), tier/status, any nesting, envelope
// {apiVersion,generatedAt,action,...}. Tier+Status only; empty = unknown.
const SoloSubscriptionObjectSchema=z.object({
 apiVersion:z.string().optional(),generatedAt:z.string().optional(),action:z.string().optional(),
 subscription:z.object({tier:textOrEmpty,status:textOrEmpty,provider:textOrEmpty,sponsored:z.boolean().nullable().optional().transform(v=>v??false),currentPeriodStart:z.string().nullable().optional(),currentPeriodEnd:z.string().nullable().optional()}).passthrough().default({tier:"",status:"",provider:"",sponsored:false}),
}).passthrough();
export const SoloSubscriptionSchema=z.preprocess(withTierStatus,SoloSubscriptionObjectSchema);
export type SoloSubscription=z.infer<typeof SoloSubscriptionObjectSchema>;
// Account deletion shares the web Platform Ops Deletions workflow. The mobile
// function is a thin authenticated wrapper over that one server workflow:
// eligibility/blockers first, nominee transfer for sole admins, identity
// verification, then the server revokes access and marks the Solo Ledger
// Deleted. Mobile never simulates deletion locally.
export const AccountDeletionGroupSchema=z.object({environment:z.enum(["club","circle","community","organization"]),id:z.string(),name:z.string().default(""),role:z.string().default("member"),soleAdmin:z.boolean().default(false),memberCount:z.number().int().nonnegative().default(0),nominees:z.array(z.object({userId:z.string(),name:z.string().default("Member"),email:z.string().default("")}).passthrough()).default([])}).passthrough();
export const AccountDeletionStatusSchema=z.object({
 apiVersion:z.literal("v1").optional(),generatedAt:z.string().optional(),
 supported:z.boolean().default(false),
 state:z.enum(["eligible","blocked","awaiting_nominee","awaiting_identity","processing","deleted","unavailable"]).default("unavailable"),
 blockers:z.array(z.object({code:z.string(),message:z.string(),environment:z.string().optional(),groupId:z.string().optional(),groupName:z.string().optional()}).passthrough()).default([]),
 groups:z.array(AccountDeletionGroupSchema).default([]),
 holds:z.array(z.object({code:z.string(),message:z.string()}).passthrough()).default([]),
 identityVerification:z.object({required:z.boolean().default(true),method:z.string().default("reauthentication"),verified:z.boolean().default(false)}).passthrough().default({required:true,method:"reauthentication",verified:false}),
 nominee:z.object({groupId:z.string().optional(),userId:z.string().optional(),status:z.enum(["none","invited","accepted","declined"]).default("none")}).passthrough().optional(),
 message:z.string().optional(),unavailableReason:z.string().nullable().optional(),
}).passthrough();
export type AccountDeletionStatus=z.infer<typeof AccountDeletionStatusSchema>;
export const AccountDeletionActionSchema=z.object({apiVersion:z.literal("v1").optional(),action:z.string().optional().default(""),ok:z.boolean().default(false),state:AccountDeletionStatusSchema.shape.state.optional(),message:z.string().optional(),error:z.object({code:z.string(),message:z.string()}).optional(),status:AccountDeletionStatusSchema.optional()}).passthrough();
export type AccountDeletionAction=z.infer<typeof AccountDeletionActionSchema>;

const httpUrlOrNull=(value:unknown)=>{if(typeof value!=="string"||!value.trim())return null;try{const url=new URL(value.trim());return url.protocol==="https:"||url.protocol==="http:"?url.href:null;}catch{return null;}};
const textOrNull=(value:unknown)=>typeof value==="string"&&value.trim()?value.trim():null;
// Network members arrive only when Base44 Prompt 2 lands; aliases keep the
// client tolerant of snake_case/camelCase. Batch 10 (Derrick, Dec 21 2026):
// emails are shown in Network quick-adds so a member can be invited from
// the list; that direction supersedes the earlier consent-only default for
// email on this surface. Phone stays consent-gated (fail-closed).
export const NetworkMemberSchema=z.object({}).passthrough().transform((raw:any)=>{
 const contact=(raw.contact&&typeof raw.contact==="object")?raw.contact:{};
 const consented=raw.contactConsented===true||raw.contact_consented===true||raw.shareContactInfo===true||raw.share_contact_info===true||raw.contactSharingConsent===true||contact.consented===true;
 const sharedRaw=raw.sharedGroups??raw.shared_groups??raw.sharedEnvironments??raw.shared_environments??[];
 const sharedGroups=(Array.isArray(sharedRaw)?sharedRaw:[]).map((g:any)=>typeof g==="string"?g:textOrNull(g?.name??g?.displayName??g?.display_name)).filter((g:any):g is string=>!!g);
 for(const key of["sharedClub","shared_club","sharedCircle","shared_circle","clubName","circleName"]) {const v=textOrNull(raw[key]);if(v&&!sharedGroups.includes(v))sharedGroups.push(v);}
 return {id:textOrNull(raw.id??raw.userId??raw.user_id??raw.memberId??raw.member_id)??"",name:textOrNull(raw.name??raw.displayName??raw.display_name??raw.fullName??raw.full_name)??"CoShares member",avatarUrl:httpUrlOrNull(raw.avatarUrl??raw.avatar_url??raw.profilePicture??raw.profile_picture??raw.profilePictureUrl??raw.photoUrl??raw.photo_url),sharedGroups,contactConsented:consented,contactEmail:textOrNull(raw.contactEmail??raw.contact_email??raw.email??contact.email),contactPhone:consented?textOrNull(raw.contactPhone??raw.contact_phone??raw.phone??contact.phone):null};
});
export type NetworkMember=z.infer<typeof NetworkMemberSchema>;
export const DashboardResponseSchema = z.object({
  soloPortfolioValue: z.number(),
  soloHasConnection: z.boolean(),
  soloProfileId: z.string().nullable(),
  activeClubs: z.number().int().nonnegative(),
  activeCircles: z.number().int().nonnegative(),
  clubIndividualValue: z.number(),
  totalValue: z.number(),
  networkSize: z.number().int().nonnegative(),
  networkMembers: z.array(NetworkMemberSchema).optional(),
  network_members: z.array(NetworkMemberSchema).optional(),
  networkPeople: z.array(NetworkMemberSchema).optional(),
  dashboard: z.object({
    apiVersion: z.literal("v1"),
    user: z.object({ id: z.string(), displayName: z.string(), email: z.string().email() }),
    clubs: tolerantArray(z.object({ id: z.string(), displayName: textOrEmpty, roleInClub: textOrEmpty, activeMemberCount: z.number().int().nonnegative().nullable().optional(), stripeVerification:z.string().nullable().optional(), stripe_verification:z.string().nullable().optional() }).passthrough()),
    circles: tolerantArray(z.object({ id: z.string(), displayName: textOrEmpty, roleInCircle: textOrEmpty })),
  }),
}).transform(value=>{const {network_members,networkPeople,...rest}=value;return {...rest,networkMembers:value.networkMembers??network_members??networkPeople??[]};});
export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;

export const PortfolioDtoSchema = z.object({
  environment: z.enum(["club", "solo", "circle"]), environmentId: z.string(),
  connection: z.object({ connected: z.boolean(), provider: z.string().optional(), lastSyncedAt: z.string().optional() }),
  balances: z.array(z.object({ currency: z.string(), cash: z.number().nullable(), marketValue: z.number().nullable(), totalValue: z.number().nullable() })),
  holdings: z.array(z.object({ symbol: z.string(), name: z.string().optional(), assetType:z.string().optional(), quantity: z.number().nullable(), price: z.number().nullable(), marketValue: z.number().nullable(), costBasis:z.number().nullable().optional(), gainLoss: z.number().nullable(), gainLossPct:z.number().nullable().optional() })),
  activity: z.array(z.object({ id: z.string(), type: z.string(), symbol: z.string().optional(), description:z.string().optional(), assetType:z.string().optional(), amount: z.number().nullable(), quantity:z.number().nullable().optional(), price:z.number().nullable().optional(), date: z.string().nullable(), status: z.string().optional() })),
  allocation:z.object({byAssetType:z.array(z.object({assetType:z.string(),marketValue:z.number(),allocationPct:z.number()})),totalInvested:z.number()}).optional(),
  performance:z.object({portfolioValue:z.number(),totalCost:z.number().nullable(),totalGain:z.number().nullable(),totalGainPct:z.number().nullable(),unrealizedGainLoss:z.number().nullable()}).optional(),
  closedPositions:z.array(z.object({positionKey:z.string(),symbol:z.string(),securityName:z.string().nullable().optional(),assetType:z.string().nullable().optional(),costBasis:z.number(),proceeds:z.number(),totalGainLoss:z.number(),returnPct:z.number(),closeDate:z.string().nullable().optional()}).passthrough()).default([]),
  privacyFiltered: z.boolean(),
});
export type PortfolioDto = z.infer<typeof PortfolioDtoSchema>;

const ClubString=z.string().nullable().optional(),ClubNumber=z.number().nullable().optional();
const ClubContributionItemSchema=z.object({
 id:z.string(),userId:ClubString,memberName:z.string().optional(),memberEmail:ClubString,amount:z.number(),status:z.string(),date:ClubString,weekKey:ClubString,dateDerivedFromWeek:z.boolean().optional(),dateIsEntryDate:z.boolean().optional(),source:ClubString,notes:ClubString,type:ClubString,
 paymentStatus:ClubString,paymentReference:ClubString,enteredById:ClubString,weekSubmissionId:ClubString,approved:z.boolean().optional(),pending:z.boolean().optional(),memberVerified:z.boolean().nullable().optional(),clubVerified:z.boolean().nullable().optional(),submittedAt:ClubString,approvedAt:ClubString,reviewedBy:ClubString,
}).passthrough();
const ClubWeekSchema=z.object({
 id:z.string(),userId:z.string(),userName:z.string(),weekKey:z.string(),weekStart:z.string(),weekEnd:z.string(),totalAmount:z.number(),status:z.string(),isHistorical:z.boolean(),reviewedBy:z.string(),reviewedAt:z.string(),rejectionReason:z.string(),catchUpAmount:ClubNumber,
}).passthrough();
const ClubCatchUpSchema=z.object({id:z.string(),userId:ClubString,userName:z.string(),periodKey:z.string(),amount:ClubNumber,status:z.string(),asOfDate:ClubString,notes:ClubString}).passthrough();
export const ClubDataSchema=z.object({
 apiVersion:z.string().optional(),generatedAt:z.string().optional(),
 club:z.object({id:z.string(),name:z.string(),role:z.string(),tier:z.string().optional(),capabilities:z.array(z.string()).default([]),memberCount:z.number().int().nonnegative().optional(),description:ClubString,status:ClubString}).passthrough(),
 overview:z.object({totalValue:ClubNumber,portfolioValue:ClubNumber,bankValue:ClubNumber,clubTotalValue:ClubNumber,contributionTotal:ClubNumber,clubContributionTotal:ClubNumber,ownershipPercent:ClubNumber,memberValue:ClubNumber,recentActivity:z.array(z.object({id:z.string(),title:z.string(),detail:z.string().optional(),value:ClubString,date:ClubString}).passthrough()).default([]),onboarding:z.array(z.object({id:z.string(),label:z.string(),complete:z.boolean()}).passthrough()).default([])}).passthrough().default({}),
 brokerage:z.object({connected:z.boolean(),activeSource:ClubString,brokerageName:ClubString,status:ClubString,lastSynced:ClubString,accountCount:z.number().int().nonnegative()}).passthrough().optional(),
 portfolio:PortfolioDtoSchema.optional(),
 governance:z.object({proposals:z.array(z.object({id:z.string(),title:z.string(),description:ClubString,status:z.string(),deadline:ClubString,yesVotes:z.number().default(0),noVotes:z.number().default(0),abstainVotes:z.number().default(0),userVote:ClubString,canVote:z.boolean().default(false)}).passthrough()).default([])}).passthrough().default({proposals:[]}),
 contributions:z.object({
  total:ClubNumber,myTotal:ClubNumber,ownershipPercent:ClubNumber,historyMayBeIncomplete:z.boolean().default(false),recordsLoaded:z.boolean().default(false),
  items:z.array(ClubContributionItemSchema).default([]),weekSubmissions:z.array(ClubWeekSchema).default([]),pendingApprovals:z.array(ClubWeekSchema).default([]),catchUp:z.array(ClubCatchUpSchema).default([]),
  placeholders:z.array(z.object({id:z.string(),displayName:z.string(),notes:z.string(),status:z.string(),assignedUserId:ClubString,assignedUserName:ClubString}).passthrough()).default([]),
  payment:z.object({stripeEnabled:z.boolean().default(false),stripeEnabledKnown:z.boolean().default(false),memberVerified:z.boolean().default(false),memberVerificationKnown:z.boolean().default(false),memberVerificationStatus:z.enum(["Verified","Pending","Not Started","Action Required"]).nullable().optional(),clubVerified:z.boolean().default(false),clubVerificationKnown:z.boolean().default(false),clubVerificationStatus:z.enum(["Verified","Pending","Not Started","Action Required"]).nullable().optional(),checkoutUrl:ClubString,unavailableReason:ClubString}).passthrough().default({stripeEnabled:false,memberVerified:false,clubVerified:false}),
  settings:z.record(z.string(),z.unknown()).default({}),
 }).passthrough().default({items:[],weekSubmissions:[],pendingApprovals:[],catchUp:[],placeholders:[],payment:{stripeEnabled:false,memberVerified:false,clubVerified:false},settings:{}}),
 reports:z.array(z.object({id:z.string(),title:z.string(),period:ClubString,status:z.string().optional(),generatedAt:ClubString,summary:z.unknown().optional(),url:ClubString}).passthrough()).default([]),
 coach:z.object({available:z.boolean().default(false),lockedReason:ClubString,clubId:ClubString,models:z.array(z.object({id:z.string(),label:z.string(),creditCostPer1kTokens:z.number(),isDefault:z.boolean()}).passthrough()).default([]),useDataAllowed:z.boolean().default(false),allowMemberClubCredits:z.boolean().default(false),conversations:z.array(z.object({id:z.string(),title:z.string(),preview:ClubString,updatedAt:ClubString}).passthrough()).default([]),conversation:z.object({id:z.string(),title:z.string()}).passthrough().nullable().default(null),messages:z.array(z.object({id:z.string(),role:z.enum(["user","assistant","system"]),content:z.string(),createdAt:ClubString}).passthrough()).default([]),memory:z.array(z.object({id:z.string(),content:z.string(),category:ClubString,createdAt:ClubString}).passthrough()).default([]),credits:z.record(z.string(),z.unknown()).default({})}).passthrough().default({available:false,models:[],useDataAllowed:false,allowMemberClubCredits:false,conversations:[],conversation:null,messages:[],memory:[],credits:{}}),
 checklist:z.object({steps:z.array(z.object({key:z.string(),title:z.string(),description:z.string(),icon:z.string(),completed:z.boolean()}).passthrough()).default([]),completedCount:z.number().int().nonnegative().default(0),totalCount:z.number().int().nonnegative().default(0),completedAt:ClubString}).passthrough().default({steps:[],completedCount:0,totalCount:0}),
 more:z.object({members:z.array(z.object({id:z.string(),userId:ClubString,name:z.string(),role:z.string(),ownershipPercent:ClubNumber,contributionPercent:ClubNumber,contributionTotal:ClubNumber,totalValue:ClubNumber,email:ClubString,status:ClubString,memberVerified:z.boolean().nullable().optional(),memberVerificationStatus:z.enum(["Verified","Pending","Not Started","Action Required"]).nullable().optional()}).passthrough()).default([]),documents:z.array(z.object({id:z.string(),title:z.string(),url:ClubString,date:ClubString}).passthrough()).default([]),settings:z.record(z.string(),z.unknown()).default({}),adminActions:z.array(z.string()).default([])}).passthrough().default({members:[],documents:[],settings:{},adminActions:[]})
}).passthrough();
export const ClubMutationSchema=z.object({success:z.boolean(),message:z.string().optional(),code:z.string().optional(),updatedAt:z.string().optional()}).passthrough();
export type ClubData=z.infer<typeof ClubDataSchema>;export type ClubMutation=z.infer<typeof ClubMutationSchema>;

const CircleString=z.string().nullable().optional();
const CirclePage=<T extends z.ZodTypeAny>(item:T)=>z.object({items:z.array(item).default([]),total:z.number().int().nonnegative().default(0),hasMore:z.boolean().default(false),nextCursor:CircleString}).passthrough();
export const CircleIdentitySchema=z.object({id:z.string(),display_name:textOrEmpty,description:textOrEmpty,image_url:textOrEmpty,tier:z.string().nullable().optional().transform(value=>value||"free"),status:textOrEmpty,membership_mode:textOrEmpty,comparison_mode:z.string().nullable().optional().transform(value=>value||"benchmark"),comparison_enabled:z.boolean().nullable().optional().transform(value=>value??undefined),member_limit:numberOrZero,active_member_count:numberOrZero,community_id:textOrEmpty,organization_id:textOrEmpty,created_by_user_id:textOrEmpty,created_date:textOrEmpty,my_role:z.string().nullable().optional().transform(value=>value||"member"),my_membership_status:textOrEmpty}).passthrough();
export const CircleMemberSchema=z.object({id:z.string(),user_id:textOrEmpty,user_name:textOrEmpty,user_email:textOrEmpty,role_in_circle:z.string().nullable().optional().transform(value=>value||"member"),membership_status:z.string().nullable().optional().transform(value=>value||"active"),joined_date:textOrEmpty}).passthrough();
export const CircleIdeaSchema=z.object({id:z.string(),title:textOrEmpty,description:textOrEmpty,ticker:textOrEmpty,thesis:textOrEmpty,conviction_score:z.number().nullable().optional(),status:z.string().nullable().optional().transform(value=>value||"open"),created_by_user_id:textOrEmpty,created_by_name:textOrEmpty,created_date:textOrEmpty,updated_date:textOrEmpty,reaction_summary:z.record(z.string(),z.unknown()).default({})}).passthrough();
export const CircleActivityItemSchema=z.object({id:z.string(),activity_type:textOrEmpty,description:textOrEmpty,user_id:textOrEmpty,user_name:textOrEmpty,metadata:z.record(z.string(),z.unknown()).nullable().optional().transform(value=>value??{}),created_date:textOrEmpty}).passthrough();
export const CircleHoldingSchema=z.object({id:z.string(),circleId:z.string(),memberId:z.string(),security:z.string(),assetType:z.string(),shares:z.number(),costBasis:z.number(),marketValue:z.number(),unrealizedGainLoss:z.number(),valuationDate:z.string(),brokerageAccountId:z.string(),created_date:z.string()}).passthrough();
export const CircleTransactionSchema=z.object({id:z.string(),circleId:z.string(),memberId:z.string(),transactionId:z.string(),tradeDate:z.string(),type:z.string(),security:z.string(),shares:z.number(),price:z.number(),amount:z.number(),brokerageAccountId:z.string(),created_date:z.string()}).passthrough();
const CircleNullableNumber=z.number().nullable();
export const CirclePrivacyCategoriesSchema=z.object({open_holdings:z.boolean(),position_details:z.boolean(),closed_positions:z.boolean(),cash_balance:z.boolean(),gain_loss:z.boolean(),performance:z.boolean()}).passthrough();
const CircleSharedVisibilitySchema=z.object({symbol:z.boolean(),quantity:z.boolean(),price:z.boolean(),market_value:z.boolean(),cost_basis:z.boolean(),gain_loss:z.boolean()}).passthrough();
export const CircleSharedHoldingSchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),symbol:z.string(),security_name:z.string().default(""),quantity:CircleNullableNumber,price:CircleNullableNumber,market_value:CircleNullableNumber,cost_basis:CircleNullableNumber,gain_loss:CircleNullableNumber,gain_loss_pct:CircleNullableNumber,asset_type:z.string(),brokerage_name:z.string().default(""),is_cash_equivalent:z.boolean().default(false),show_cash:z.boolean().optional(),_vis:CircleSharedVisibilitySchema,_show_performance:z.boolean(),_admin_overridden:z.boolean().default(false),privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional(),is_viewer:z.boolean().default(false)}).passthrough();
export const CircleSharedCashSchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),cash_balance:CircleNullableNumber,total_value:CircleNullableNumber.optional(),show_cash:z.boolean().default(true),privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional(),is_viewer:z.boolean().default(false)}).passthrough();
export const CircleSharedAllocationSchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),asset_type:z.string(),market_value:CircleNullableNumber,pct:CircleNullableNumber,privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional(),is_viewer:z.boolean().default(false)}).passthrough();
export const CircleSharedPerformanceSchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),total_value:CircleNullableNumber,cost_basis:CircleNullableNumber,gain_loss:CircleNullableNumber,gain_loss_pct:CircleNullableNumber,show_balances:z.boolean(),show_gains:z.boolean(),show_performance:z.boolean(),is_viewer:z.boolean().default(false),admin_comparison_allowed:z.boolean().optional(),member_privacy_authorized:z.boolean().optional(),privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional()}).passthrough();
export const CircleSharedClosedPositionSchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),position_key:z.string(),symbol:z.string(),security_name:z.string().default(""),asset_type:z.string().default(""),quantity:CircleNullableNumber,cost_basis:CircleNullableNumber,proceeds:CircleNullableNumber,short_term_gain_loss:CircleNullableNumber,long_term_gain_loss:CircleNullableNumber,total_gain_loss:CircleNullableNumber,return_pct:CircleNullableNumber,open_date:CircleString,close_date:CircleString,_admin_overridden:z.boolean().default(false),privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional(),is_viewer:z.boolean().default(false)}).passthrough();
export const CircleSharedActivitySchema=z.object({member_name:z.string(),member_id:z.string(),member_email:z.string().optional(),activity_type:z.string().default(""),raw_type:z.string().default(""),symbol:z.string().default(""),security_name:z.string().default(""),description:z.string().default(""),asset_type:z.string().default(""),side:z.string().default(""),amount:CircleNullableNumber,quantity:CircleNullableNumber,price:CircleNullableNumber,fees:CircleNullableNumber,trade_date:z.string().default(""),settlement_date:CircleString,currency:z.string().default("USD"),status:z.string().default(""),brokerage_name:z.string().default(""),account_name:z.string().default(""),privacy_categories:CirclePrivacyCategoriesSchema.optional(),privacy_authorized:z.boolean().optional(),is_viewer:z.boolean().default(false)}).passthrough();
export const CircleSharedCategoryFlagsSchema=z.object({holdingsEnabled:z.boolean(),balancesEnabled:z.boolean(),allocationsEnabled:z.boolean(),performanceEnabled:z.boolean(),gainsEnabled:z.boolean(),cashEnabled:z.boolean(),transactionsEnabled:z.boolean(),closedPositionsEnabled:z.boolean()}).passthrough();
export const CircleDataSchema=z.object({
 apiVersion:z.string().optional(),generatedAt:z.string().optional(),section:z.string(),circle:CircleIdentitySchema.optional(),isAdmin:z.boolean().optional(),isPremium:z.boolean().optional(),roleInCircle:z.string().optional(),member_count:z.number().int().nonnegative().optional(),
 recent_ideas:tolerantArray(CircleIdeaSchema),recent_activity:tolerantArray(CircleActivityItemSchema),pending_join_requests:tolerantArray(z.object({id:z.string()}).passthrough()),
 members:tolerantArray(CircleMemberSchema),ideas:tolerantArray(CircleIdeaSchema),activity:tolerantArray(CircleActivityItemSchema),watchlists:tolerantArray(z.object({id:z.string(),name:textOrEmpty}).passthrough()),reports:tolerantArray(z.object({id:z.string(),report_id:textOrEmpty,report_name:textOrEmpty,reporting_period:textOrEmpty,generated_at:textOrEmpty,generated_by_name:textOrEmpty,pdf_file_url:textOrEmpty,summary:z.unknown().optional()}).passthrough()),
 privacy:z.object({id:textOrEmpty,user_id:textOrEmpty,show_balances:z.boolean().optional(),show_holdings:z.boolean().optional(),show_transactions:z.boolean().optional(),show_gains_losses:z.boolean().optional(),show_allocations:z.boolean().optional(),show_performance:z.boolean().optional(),show_cash:z.boolean().optional(),show_brokerage_activity:z.boolean().optional(),show_closed_positions:z.boolean().optional(),privacy_categories:CirclePrivacyCategoriesSchema.optional(),holdings_privacy:z.array(z.unknown()).default([]),updated_date:CircleString,can_update:z.boolean().default(false)}).passthrough().nullable().optional(),
 sharedHoldings:z.array(CircleSharedHoldingSchema).optional(),sharedActivities:z.array(CircleSharedActivitySchema).optional(),sharedAllocations:z.array(CircleSharedAllocationSchema).optional(),sharedPerformance:z.array(CircleSharedPerformanceSchema).optional(),sharedClosedPositions:z.array(CircleSharedClosedPositionSchema).optional(),sharedCash:z.array(CircleSharedCashSchema).optional(),categoryFlags:CircleSharedCategoryFlagsSchema.optional(),adminPrivacyMode:z.string().optional(),adminOverrides:z.array(z.string()).optional(),source:z.string().optional(),performance_rows_received:z.number().int().nonnegative().optional(),performance_confirmed:z.boolean().optional(),viewer_privacy:z.object({open_holdings:z.boolean().optional(),position_details:z.boolean().optional(),closed_positions:z.boolean().optional(),cash_balance:z.boolean().optional(),gain_loss:z.boolean().optional(),performance:z.boolean().optional()}).passthrough().optional(),benchmark:z.object({label:z.string().default("Benchmark"),return_pct:CircleNullableNumber,as_of_date:CircleString}).passthrough().optional(),
 holdings:CirclePage(CircleHoldingSchema).optional(),transactions:CirclePage(CircleTransactionSchema).optional(),conversations:z.union([z.array(z.object({id:z.string(),title:z.string()}).passthrough()),CirclePage(z.object({id:z.string(),title:z.string()}).passthrough())]).optional(),conversation:z.object({id:z.string(),title:z.string(),messages:z.array(z.object({role:z.string(),content:z.string()}).passthrough()).default([])}).passthrough().optional(),memories:z.array(z.object({id:z.string(),content:z.string()}).passthrough()).default([]),messages:CirclePage(z.object({id:z.string(),role:z.string().nullable().optional(),content:z.string().nullable().optional()}).passthrough()).optional(),
 ai_credits:z.object({tier:z.string().default("free"),circle_monthly_credits:z.number().default(0),circle_credits_balance:z.number().default(0),circle_credits_used:z.number().default(0),circle_period_end:z.string().default("")}).passthrough().optional(),models:z.unknown().optional(),pending_invitations:tolerantArray(z.object({id:z.string(),email:textOrEmpty,role_offered:textOrEmpty,status:textOrEmpty,created_date:textOrEmpty}).passthrough()),total:z.number().optional(),hasMore:z.boolean().optional(),nextCursor:CircleString
}).passthrough();
// Batch 7: Circle financials come from the existing web getCircleSharedData
// loader, gated on device by each member's ledger privacy switches. There is
// no mobileGetCircleData financial section; identity/mode/switches still
// come from its overview/privacy sections.
export const CircleSharedDataResponseSchema=CircleDataSchema.extend({section:z.literal("shared_data"),source:z.literal("getCircleSharedData"),sharedHoldings:z.array(CircleSharedHoldingSchema),sharedActivities:z.array(CircleSharedActivitySchema),sharedAllocations:z.array(CircleSharedAllocationSchema),sharedPerformance:z.array(CircleSharedPerformanceSchema),sharedClosedPositions:z.array(CircleSharedClosedPositionSchema),sharedCash:z.array(CircleSharedCashSchema).default([]),categoryFlags:CircleSharedCategoryFlagsSchema});
export const CircleMutationSchema=z.object({apiVersion:z.string().optional(),generatedAt:z.string().optional(),action:z.string().optional().default(""),comparison_mode:z.string().optional(),error:z.object({code:z.string(),message:z.string()}).optional()}).passthrough();
export type CircleData=z.infer<typeof CircleDataSchema>;export type CircleMutation=z.infer<typeof CircleMutationSchema>;
export const InteractionChannelSchema=z.enum(["everyone","co_leader","admin"]);
export const InteractionReactionSchema=z.enum(["like","love","celebrate","insightful","support"]);
export const InteractionReactionSummarySchema=z.object({total:z.number().int().nonnegative().default(0),counts:z.record(z.string(),z.number()).default({}),mine:InteractionReactionSchema.nullable().default(null)}).passthrough();
const InteractionCommentBaseSchema=z.object({id:z.string(),parent_comment_id:z.string().default(""),user_id:z.string().default(""),user_name:z.string().default("Member"),body:z.string().default(""),created_date:z.string().default(""),edited_at:z.string().nullable().optional(),is_deleted:z.boolean().default(false),reactions:InteractionReactionSummarySchema.default({total:0,counts:{},mine:null}),can_edit:z.boolean().default(false),can_delete:z.boolean().default(false)}).passthrough();
export const InteractionCommentSchema=InteractionCommentBaseSchema.extend({replies:tolerantArray(InteractionCommentBaseSchema)});
export const InteractionFeedPostSchema=z.object({id:z.string(),user_id:z.string().default(""),user_name:z.string().default("Member"),body:z.string().default(""),channel:InteractionChannelSchema.catch("everyone"),created_date:textOrEmpty,edited_at:z.string().nullable().optional(),pinned:z.boolean().default(false),pinned_at:z.string().nullable().optional(),images:z.array(z.object({file_uri:z.string(),name:z.string().default("")}).passthrough()).default([]),reactions:InteractionReactionSummarySchema.default({total:0,counts:{},mine:null}),comments:tolerantArray(InteractionCommentSchema),comment_count:z.number().int().nonnegative().default(0),can_edit:z.boolean().default(false),can_delete:z.boolean().default(false),can_comment:z.boolean().default(false),can_react:z.boolean().default(true),can_pin:z.boolean().default(false),unread:z.boolean().default(false)}).passthrough();
export const InteractionPollSchema=z.object({id:z.string(),question:textOrEmpty,channel:InteractionChannelSchema.catch("everyone"),status:z.string().default("open"),closes_at:z.string().nullable().optional(),created_date:z.string().default(""),created_by_user_id:z.string().default(""),created_by_name:z.string().default("Member"),options:z.array(z.object({index:z.number().int(),text:z.string(),votes:z.number().int().nonnegative().default(0),pct:z.number().nonnegative().default(0)})).default([]),total_votes:z.number().int().nonnegative().default(0),my_vote:z.number().int().nullable().default(null),can_vote:z.boolean().default(false),can_close:z.boolean().default(false),unread:z.boolean().default(false)}).passthrough();
export const InteractionFeedSchema=z.object({section:z.literal("feed").optional(),channel:InteractionChannelSchema.catch("everyone"),channels:tolerantArray(InteractionChannelSchema),can_post:z.record(z.string(),z.boolean()).default({}),can_comment:z.boolean().default(false),can_create_poll:z.boolean().default(false),can_manage:z.boolean().default(false),unread:z.record(z.string(),z.number()).default({}),unread_total:z.number().int().nonnegative().default(0),posts:tolerantArray(InteractionFeedPostSchema),polls:tolerantArray(InteractionPollSchema),last_read_at:z.union([z.string(),z.number()]).nullable().optional()}).passthrough();
const InteractionTaskAssignmentSchema=z.object({id:z.string(),task_id:textOrEmpty,user_id:textOrEmpty,user_name:textOrEmpty,status:z.string().default("open"),completed_at:z.string().nullable().optional(),last_read_at:z.string().nullable().optional()}).passthrough();
const InteractionTaskMessageSchema=z.object({id:z.string(),task_id:textOrEmpty,user_id:textOrEmpty,user_name:textOrEmpty,body:textOrEmpty,from_leader:z.boolean().default(false),created_date:z.string().default("")}).passthrough();
const InteractionTaskSchema=z.object({id:z.string(),title:textOrEmpty,instructions:z.string().default(""),due_date:z.string().nullable().optional(),status:z.string().default("open"),created_by_user_id:z.string().default(""),created_by_name:z.string().default(""),created_date:z.string().default(""),my_assignment:InteractionTaskAssignmentSchema.nullable().optional(),my_status:z.string().nullable().optional(),done_count:z.number().int().nonnegative().default(0),assignee_count:z.number().int().nonnegative().default(0),unread:z.boolean().default(false),can_complete:z.boolean().default(false),can_manage:z.boolean().default(false),messages:z.array(InteractionTaskMessageSchema).default([]),external_link_url:z.string().default(""),external_link_label:z.string().default(""),link_type:z.string().default("none"),link_id:z.string().default(""),link_label:z.string().default("")}).passthrough();
export const InteractionTasksSchema=z.object({section:z.literal("tasks").optional(),tasks:tolerantArray(InteractionTaskSchema),assignments:tolerantArray(InteractionTaskAssignmentSchema),messages:tolerantArray(InteractionTaskMessageSchema),unread:z.number().int().nonnegative().default(0),can_manage:z.boolean().default(false),me_id:z.string().default("")}).passthrough();
export const InteractionMeetingSchema=z.object({id:z.string(),title:textOrEmpty,meeting_at:textOrEmpty,meeting_format:z.string().default("in_person"),meeting_link:z.string().default(""),location:z.string().default(""),agenda:z.string().default(""),notes:z.string().default(""),decisions:z.string().default(""),attendees:z.array(z.unknown()).default([]),created_by_user_id:z.string().default(""),created_by_name:z.string().default(""),created_date:z.string().default(""),unread:z.boolean().default(false)}).passthrough();
export const InteractionMeetingsSchema=z.object({section:z.literal("meetings").optional(),meetings:tolerantArray(InteractionMeetingSchema),unread:z.number().int().nonnegative().default(0),can_manage:z.boolean().default(false)}).passthrough();
export const InteractionMutationSchema=z.object({action:z.string().optional().default(""),post:InteractionFeedPostSchema.optional(),comment:InteractionCommentBaseSchema.optional(),poll:InteractionPollSchema.optional(),task:InteractionTaskSchema.optional(),assignment:InteractionTaskAssignmentSchema.optional(),message:InteractionTaskMessageSchema.optional(),meeting:InteractionMeetingSchema.optional(),unread:z.record(z.string(),z.number()).optional(),total:z.number().optional(),deleted:z.boolean().optional()}).passthrough();

const NullableNumber = z.number().nullable();
const NullableString = z.string().nullable();
const PagedSchema = <T extends z.ZodTypeAny>(item: T) => z.object({ items: z.array(item), total: z.number().int().nonnegative(), hasMore: z.boolean(), nextCursor: NullableString });
const SoloEnvelopeSchema = z.object({ apiVersion: z.literal("v1"), generatedAt: z.string() });
export const SoloIdentitySchema = z.object({ soloProfileId:z.string(), userId:z.string(), displayName:z.string(), investmentStrategy:NullableString.or(z.string()), strategyNotes:NullableString.or(z.string()), wizardCompleted:z.boolean(), onboardingSteps:z.array(z.unknown()), createdAt:NullableString.or(z.string()), updatedAt:NullableString.or(z.string()), stripeVerification:z.string().nullable().optional(), stripe_verification:z.string().nullable().optional(), verification_status:z.string().nullable().optional() }).passthrough();
export const SoloSummarySchema = z.object({ portfolioValue:z.number(), investedValue:z.number(), cashValue:z.number(), holdingsCount:z.number().int().nonnegative(), accountsCount:z.number().int().nonnegative(), activityCount:z.number().int().nonnegative() });
export const SoloBrokerageSchema = z.object({ connected:z.boolean(), activeSource:NullableString.or(z.string()), brokerageName:NullableString.or(z.string()), status:NullableString.or(z.string()), lastSynced:NullableString.or(z.string()), lastTxSyncDate:NullableString.or(z.string()), accountCount:z.number().int().nonnegative(), txSynced:z.boolean(), initialBackfillCompleted:z.boolean() });
export const SoloBrokerageDetailSchema=SoloEnvelopeSchema.extend({brokerages:z.array(z.object({id:z.string(),provider:z.string().optional(),name:z.string(),status:z.string(),lastSynced:NullableString.or(z.string()),accounts:z.array(z.object({id:z.string(),name:z.string(),maskedLast4:NullableString.or(z.string()),selected:z.boolean(),lastSynced:NullableString.or(z.string())}))})),catalog:z.array(z.object({id:z.string(),name:z.string()})).default([]),eligibility:z.object({tier:z.string(),isElite:z.boolean(),canUseSnaptrade:z.boolean(),canUseConnecttrade:z.boolean(),maxConnections:z.number(),activeSource:NullableString.or(z.string()),currentConnections:z.number().int().nonnegative()})});
export const SoloBrokerageActionSchema=z.object({apiVersion:z.literal("v1").optional(),generatedAt:z.string().optional(),success:z.boolean(),status:z.string().optional(),lastSynced:NullableString.or(z.string()).optional(),redirectUrl:NullableString.or(z.string()).optional(),message:NullableString.or(z.string()).optional(),error:NullableString.or(z.string()).optional(),code:NullableString.or(z.string()).optional(),updated:z.number().optional(),provider:z.string().optional(),cleanedUp:z.boolean().optional()});
export type SoloBrokerageDetail=z.infer<typeof SoloBrokerageDetailSchema>;export type SoloBrokerageAction=z.infer<typeof SoloBrokerageActionSchema>;
export const SoloCreditsSchema = z.object({ eliteAvailable:z.number(), eliteBalance:z.number(), eliteUsed:z.number(), eliteMonthlyCredits:z.number(), purchasedBalance:z.number(), purchasedUsed:z.number(), purchasedAvailable:z.number(), totalAvailable:z.number() });
export const SoloPermissionsSchema = z.object({ connecttradeAiEnabled:z.boolean(), connecttradeAiRoles:z.array(z.string()), notifications:z.record(z.string(),z.boolean()) });
export const SoloOverviewSchema = z.preprocess(withTierStatus,SoloEnvelopeSchema.extend({ identity:SoloIdentitySchema, summary:SoloSummarySchema, brokerage:SoloBrokerageSchema, subscription:z.object({ tier:textOrEmpty, status:textOrEmpty, sponsored:z.boolean().nullable().optional().transform(v=>v??false), provider:textOrEmpty, currentPeriodStart:NullableString.optional().default(null), currentPeriodEnd:NullableString.optional().default(null), monthlyCredits:numberOrZero, creditsBalance:numberOrZero, creditsUsed:numberOrZero, reservedCredits:numberOrZero, lastGrantDate:NullableString.optional().default(null) }).passthrough(), credits:SoloCreditsSchema, permissions:SoloPermissionsSchema, stripeVerification:z.string().nullable().optional(), stripe_verification:z.string().nullable().optional(), verification_status:z.string().nullable().optional() }).passthrough());
export type SoloOverview = z.infer<typeof SoloOverviewSchema>;
export const SoloHoldingSchema = z.object({ id:z.string(), symbol:z.string(), securityName:NullableString.or(z.string()), assetType:NullableString.or(z.string()), isCashEquivalent:z.boolean(), quantity:NullableNumber, price:NullableNumber, marketValue:NullableNumber, costBasis:NullableNumber, hasCostBasis:z.boolean(), unrealizedGainLoss:NullableNumber, unrealizedGainLossPct:NullableNumber, currency:z.string(), accountId:NullableString.or(z.string()), brokerageName:NullableString.or(z.string()), lastSynced:NullableString.or(z.string()) });
export const SoloPortfolioSchema = SoloEnvelopeSchema.extend({ balances:z.array(z.object({ id:z.string(), accountId:NullableString.or(z.string()), accountName:NullableString, brokerageName:NullableString.or(z.string()), currency:z.string(), cash:NullableNumber, marketValue:NullableNumber, totalValue:NullableNumber, lastSynced:NullableString.or(z.string()) })), holdings:PagedSchema(SoloHoldingSchema), cash:z.object({ brokerCash:z.number(), cashHoldingsMV:z.number(), totalCash:z.number(), cashHoldings:z.array(SoloHoldingSchema) }), allocation:z.object({ byAssetType:z.array(z.object({assetType:z.string(),marketValue:z.number(),allocationPct:z.number()})),totalInvested:z.number() }), performance:z.object({portfolioValue:z.number(),totalCost:z.number(),totalGain:z.number(),totalGainPct:z.number(),unrealizedGainLoss:z.number()}) });
export type SoloPortfolio = z.infer<typeof SoloPortfolioSchema>;
export const SoloActivitySchema = SoloEnvelopeSchema.extend({ activity:PagedSchema(z.object({ id:z.string(), activityType:z.string(), rawType:NullableString.or(z.string()), symbol:NullableString.or(z.string()), securityName:NullableString.or(z.string()), description:NullableString.or(z.string()), assetType:NullableString.or(z.string()), side:NullableString.or(z.string()), amount:NullableNumber, quantity:NullableNumber, price:NullableNumber, fees:NullableNumber, tradeDate:NullableString.or(z.string()), settlementDate:NullableString.or(z.string()), currency:z.string(), status:NullableString, brokerageName:NullableString.or(z.string()), accountName:NullableString.or(z.string()), syncedAt:NullableString.or(z.string()) })), closedPositions:z.array(z.object({ positionKey:z.string(),symbol:z.string(),securityName:NullableString.or(z.string()),assetType:NullableString.or(z.string()),quantity:z.number(),costBasis:z.number(),proceeds:z.number(),totalGainLoss:z.number(),shortTermGainLoss:z.number(),longTermGainLoss:z.number(),returnPct:z.number(),openDate:NullableString.or(z.string()),closeDate:NullableString.or(z.string()),buyCount:z.number(),sellCount:z.number() })) });
export type SoloActivity = z.infer<typeof SoloActivitySchema>;
export const SoloOpportunitySchema=z.object({id:z.string(),title:z.string(),notes:NullableString,status:z.string(),createdByName:NullableString,createdAt:NullableString});
export const SoloThesisSchema=z.object({id:z.string(),ticker:z.string(),companyName:NullableString,status:z.string(),summary:NullableString,strengths:z.array(z.unknown()),weaknesses:z.array(z.unknown()),opportunities:z.array(z.unknown()),threats:z.array(z.unknown()),riskFactors:z.array(z.unknown()),priceScenarios:z.record(z.string(),z.unknown()),targetPrice:NullableNumber,currentPrice:NullableNumber,timeHorizon:NullableString,convictionScores:z.record(z.string(),z.unknown()),avgConviction:NullableNumber,tags:z.array(z.string()),createdByName:NullableString,createdAt:NullableString});
const OpportunitySchema=SoloOpportunitySchema; const ThesisSchema=SoloThesisSchema;
export const SoloInvestSchema=SoloEnvelopeSchema.extend({opportunities:PagedSchema(OpportunitySchema),theses:PagedSchema(ThesisSchema)}); export type SoloInvest=z.infer<typeof SoloInvestSchema>;
export const SoloReportsSchema=SoloEnvelopeSchema.extend({reports:PagedSchema(z.object({id:z.string(),reportId:z.string(),reportName:z.string(),reportingPeriod:NullableString.or(z.string()),reportingPeriodType:NullableString.or(z.string()),periodKey:NullableString.or(z.string()),generatedAt:NullableString.or(z.string()),generatedByName:NullableString.or(z.string()),reportVersion:z.number(),pdfFileUrl:NullableString.or(z.string()),summary:z.unknown(),archiveTrigger:NullableString.or(z.string()),ledgerSourceNote:NullableString.or(z.string())}))}); export type SoloReports=z.infer<typeof SoloReportsSchema>;
const SoloConversationSchema=z.object({id:z.string(),title:z.string(),lastPreview:NullableString.or(z.string()),messageCount:z.number(),lastModel:NullableString.or(z.string()),createdAt:NullableString.or(z.string()),updatedAt:NullableString.or(z.string())});
const SoloMessageSchema=z.object({role:z.string(),content:z.string()}).passthrough();
// Detail reads do not include the list endpoint's balances and memory payload.
// Accept the existing nested messages and the shared-storage top-level form.
export const SoloConversationDetailSchema=SoloEnvelopeSchema.extend({
  conversation:SoloConversationSchema.extend({messages:z.array(SoloMessageSchema).optional()}),
  messages:z.array(SoloMessageSchema).optional(),
}).superRefine((value,ctx)=>{
  if(!value.messages&&!value.conversation.messages)ctx.addIssue({code:z.ZodIssueCode.custom,path:["messages"],message:"Conversation messages were not returned."});
}).transform(value=>({...value,messages:value.messages??value.conversation.messages!}));
const SoloAIBaseSchema=SoloEnvelopeSchema.extend({conversations:PagedSchema(SoloConversationSchema),conversation:SoloConversationSchema.nullable().optional(),messages:z.array(SoloMessageSchema).optional(),memory:z.array(z.object({id:z.string(),content:z.string(),category:z.string(),sourceType:NullableString.or(z.string()),source:NullableString.or(z.string()),createdByName:NullableString.or(z.string()),createdAt:NullableString.or(z.string())})),credits:SoloCreditsSchema,ledger:PagedSchema(z.object({id:z.string(),entryType:z.string(),creditSource:NullableString.or(z.string()),model:NullableString.or(z.string()),status:NullableString.or(z.string()),creditsUsed:z.number(),creditsAdded:z.number(),creditsRefunded:z.number(),balanceBefore:z.number(),balanceAfter:z.number(),inputTokens:z.number(),outputTokens:z.number(),totalTokens:z.number(),adminNotes:NullableString.or(z.string()),createdAt:NullableString.or(z.string())}))});
export const CoachConfigurationSchema=z.object({
 soloProfileId:z.string().min(1),
 models:z.array(z.object({id:z.string().min(1),label:z.string(),creditCostPer1kTokens:z.number().finite().nonnegative(),maxOutputTokens:z.number().int().positive(),isDefault:z.boolean()})),
 useDataAllowed:z.boolean(),
});
// Older servers can still load history; live sending requires public server configuration.
export const SoloAISchema=SoloAIBaseSchema.extend({coach:CoachConfigurationSchema.optional()});
export type SoloAI=z.infer<typeof SoloAISchema>;
export const SoloBankStatementsSchema=SoloEnvelopeSchema.extend({statements:PagedSchema(z.object({id:z.string()}).passthrough())}); export type SoloBankStatements=z.infer<typeof SoloBankStatementsSchema>;
export const SoloGeneratedReportSchema=SoloEnvelopeSchema.extend({report:z.object({reportId:z.string(),reportName:z.string(),title:z.string(),subtitle:z.string(),summary:z.array(z.object({label:z.string(),value:z.union([z.string(),z.number(),z.null()])}).passthrough()),tables:z.array(z.object({title:z.string(),columns:z.array(z.object({key:z.string(),label:z.string()}).passthrough()),rows:z.array(z.record(z.string(),z.unknown()))}).passthrough())}).passthrough(),period:z.object({year:z.number(),month:z.number().nullable().optional(),periodKey:z.string(),reportingPeriod:z.string(),periodType:z.string()}),archive:z.object({shouldArchiveImmediately:z.boolean(),version:z.number().nullable(),exportNote:z.string()}),brokerageSource:NullableString.or(z.string())}); export type SoloGeneratedReport=z.infer<typeof SoloGeneratedReportSchema>;
export const SoloMutationResponseSchema=z.object({apiVersion:z.literal("v1").optional(),generatedAt:z.string().optional()}).passthrough(); export type SoloMutationResponse=z.infer<typeof SoloMutationResponseSchema>;

export const SocialContentTypeSchema=z.enum(["market_brief","company_spotlight","investing_education","etf_spotlight","weekly_recap","weekend_learning","community_poll","wealth_shift","inside_coshares","ownership_playbook","community_conversation"]);
export const SocialSourceSchema=z.object({title:z.string(),url:z.string().url().refine(value=>{try{const protocol=new URL(value).protocol;return protocol==="https:"||protocol==="http:";}catch{return false;}},"Source links must use HTTP or HTTPS")}).transform(value=>({...value,url:new URL(value.url).href}));
export const SocialContentItemSchema=z.object({
 id:z.string().min(1),contentType:SocialContentTypeSchema,categoryLabel:z.string(),title:z.string(),feedPreview:z.string(),fullContent:z.string(),
 sources:z.array(SocialSourceSchema),pollOptions:z.array(z.string()),ticker:NullableString,topicKey:NullableString,publishedAt:z.string(),
 generatedAt:NullableString,eligibleForShareCard:z.boolean(),imageUrl:z.string().nullable().optional().transform(value=>httpUrlOrNull(value)),
});
export const SocialSavedItemSchema=z.object({id:z.string().min(1),contentId:z.string().min(1),savedAt:z.string()});
export const SocialReactionTypeSchema=z.enum(["insightful","interesting","moving_forward"]);
export const SocialReactionSummarySchema=z.object({contentId:z.string().min(1),selected:SocialReactionTypeSchema.nullable(),counts:z.object({insightful:z.number().int().nonnegative(),interesting:z.number().int().nonnegative(),moving_forward:z.number().int().nonnegative()})});
export type SocialContentItem=z.infer<typeof SocialContentItemSchema>;
export type SocialSavedItem=z.infer<typeof SocialSavedItemSchema>;
export type SocialReactionType=z.infer<typeof SocialReactionTypeSchema>;
export type SocialReactionSummary=z.infer<typeof SocialReactionSummarySchema>;

export type MobileFunctionEnvelope<T> = { data: T } | { error: { code: string; message: string } };
