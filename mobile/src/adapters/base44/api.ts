import { AccountDeletionActionSchema, AccountDeletionStatusSchema, AppleTransactionSyncSchema, BillingStatusSchema, BootstrapResponseSchema, CircleDataSchema, CircleMutationSchema, CircleSharedDataResponseSchema, ClubDataSchema, ClubMutationSchema, DashboardResponseSchema, EnvironmentRef, InteractionFeedSchema, InteractionMeetingsSchema, InteractionMutationSchema, InteractionTasksSchema, PlatformAccessResponseSchema, PortfolioDtoSchema, SocialContentItemSchema, SocialReactionSummarySchema, SocialSavedItemSchema, SocialSourceSchema, SoloActivitySchema, SoloAISchema, SoloBankStatementsSchema, SoloBrokerageActionSchema, SoloBrokerageDetailSchema, SoloInvestSchema, SoloMutationResponseSchema, SoloOverviewSchema, SoloPortfolioSchema, SoloReportsSchema, SoloSubscriptionSchema } from "@contracts/v1";
import * as base44Transport from "./transport";
import type { CoSharesApi } from "../../services/ports";
import { normalizeServiceError, ServiceError, unwrapResponse } from "../../services/errors";
import { SoloConversationDetailSchema } from "@contracts/v1";
import { coachRequestBody, normalizeCoachReply } from "./coach";
import {normalizeCircleSharedData} from "../../features/circle/normalize-shared-portfolio";
import {sanitizeCircleDataPayload} from "../../features/circle/sanitize-circle-data";
import {recordActivity,type ActivityAction,type ActivityEnvironmentType} from "../../services/activity";
import {approvedContributionSum,approvedSubmissionIdSet,computeCatchUp,isApprovedContribution,isRejectedContribution,parseCatchUpPeriods,resolveContributionDate,sortContributionsByDate} from "../../features/club/contributions";
import {memberVerificationFrom,normalizeStripePayment} from "../../features/club/stripe-verification";
import {resolveSoloSubscriptionRead} from "../../features/upsell/membership";
import {parsePaymentSheetSession} from "../../payments/review";
// Batch 10 Activity Ledger: meaningful mutations record once, here at the
// shared API layer, after the server confirms the member action. Views are
// recorded by screens via useActivityView. Money confirmations are
// server-only and deliberately absent from this map.
const INTERACTION_ACTIVITY:Record<string,ActivityAction>={feedPost:"post_created",feedComment:"comment_created",feedReact:"reaction_added",feedPollCreate:"poll_created",feedPollVote:"poll_voted",createIdea:"idea_shared",taskCreate:"task_created",taskComplete:"task_completed",taskMessage:"task_message_sent",meetingSave:"meeting_scheduled"};
const CIRCLE_ACTIVITY:Record<string,ActivityAction>={inviteMember:"member_invited",approveRequest:"join_request_approved",setComparisonMode:"comparison_mode_changed",updatePrivacy:"privacy_switch_changed"};
function recordMutation(action:ActivityAction|undefined,environmentType:ActivityEnvironmentType,environmentId?:string,details?:Record<string,string>){if(action)recordActivity({action,environmentType,environmentId,details});}
async function withActivity<T>(work:Promise<T>,action:ActivityAction|undefined,environmentType:ActivityEnvironmentType,environmentId?:string,details?:Record<string,string>):Promise<T>{const result=await work;recordMutation(action,environmentType,environmentId,details);return result;}
const {createAuthenticatedBase44Client}=base44Transport;

async function invoke<T>(name: string, body: Record<string, unknown>, parse: (value: unknown) => T): Promise<T> {
  try {
    // The fallback keeps adapter-level test doubles and older embedders
    // compatible while production uses the cancellable native transport.
    let response: unknown;
    const hasNativeTransport = Object.prototype.hasOwnProperty.call(base44Transport, "invokeBase44Function");
    if (hasNativeTransport) {
      response = await base44Transport.invokeBase44Function(name, body);
    } else {
      const client = await createAuthenticatedBase44Client();
      try {
        response = await client.functions.invoke(name, body);
      } finally {
        client.cleanup();
      }
    }
    return parse(unwrapResponse(response));
  } catch(error) {
    throw normalizeServiceError(error);
  }
}
async function soloEnvironmentId(){
  const dashboard=await invoke("getDashboardMetrics",{},v=>DashboardResponseSchema.parse(v));
  if(dashboard.soloProfileId)return dashboard.soloProfileId;
  const bootstrap=await invoke("mobileBootstrap",{apiVersion:"v1"},v=>BootstrapResponseSchema.parse(v));
  const id=bootstrap.environments.find(environment=>environment.environment==="solo")?.environmentId;
  if(!id)throw new Error("Your Solo portfolio is unavailable. Please refresh and retry.");
  return id;
}
function jsonArray(value:unknown):unknown[]{
 if(Array.isArray(value))return value;
 if(typeof value!=="string"||!value.trim())return [];
 try{const parsed=JSON.parse(value);return Array.isArray(parsed)?parsed:[];}catch{return [];}
}
function socialContent(record:any){
 const generatedAt=typeof record.generated_date==="string"?record.generated_date:null;
 return SocialContentItemSchema.parse({
  id:record.id,contentType:record.content_type,categoryLabel:record.category_label??"",title:record.title??"",feedPreview:record.feed_preview??"",fullContent:record.full_content??"",
  sources:jsonArray(record.source_info_json).flatMap(item=>{const parsed=SocialSourceSchema.safeParse(item);return parsed.success?[parsed.data]:[];}),
  pollOptions:jsonArray(record.poll_options_json).filter((item):item is string=>typeof item==="string"),ticker:record.ticker??null,topicKey:record.topic_key??null,
  publishedAt:record.actual_publish_date??generatedAt??record.created_date,generatedAt,eligibleForShareCard:record.eligible_for_share_card===true,
  imageUrl:record.image_url??record.cover_image_url??record.imageUrl??record.coverImageUrl??record.picture_url??record.photo_url??record.image??null,
 });
}
function savedItem(record:any){return SocialSavedItemSchema.parse({id:record.id,contentId:record.content_id,savedAt:record.saved_at??record.created_date});}
function array(value:unknown):any[]{if(Array.isArray(value))return value;if(value&&typeof value==="object"&&Array.isArray((value as any).items))return (value as any).items;return [];}
function number(value:unknown):number|null{if(typeof value==="number"&&Number.isFinite(value))return value;if(typeof value==="string"&&value.trim()&&Number.isFinite(Number(value)))return Number(value);return null;}
function memberRowKeys(row:any){return [row.userId,row.user_id,row.memberId,row.member_id,row.userEmail,row.user_email,typeof row.userName==="string"?`name:${row.userName.trim().toLowerCase()}`:null,typeof row.user_name==="string"?`name:${row.user_name.trim().toLowerCase()}`:null,typeof row.memberName==="string"?`name:${row.memberName.trim().toLowerCase()}`:null,typeof row.member_name==="string"?`name:${row.member_name.trim().toLowerCase()}`:null].filter((key):key is string=>typeof key==="string"&&key.length>0);}
function latestOwnershipByMember(rows:any[]){
 const byMember=new Map<string,any>();
 for(const row of rows){
  const keys=memberRowKeys(row);
  for(const key of keys){
   const current=byMember.get(key),currentDate=String(current?.snapshotDate??current?.snapshot_date??current?.lastUpdated??current?.last_updated??""),nextDate=String(row.snapshotDate??row.snapshot_date??row.lastUpdated??row.last_updated??"");
   if(!current||nextDate>=currentDate)byMember.set(key,row);
  }
 }
 return byMember;
}
function memberRow<T>(rows:Map<string,T>,member:any):T|undefined{for(const key of memberRowKeys(member)){if(rows.has(key))return rows.get(key);}return undefined;}
export function normalizeClubData(value:unknown,environmentId:string,resource?:string){
 const rawArray=Array.isArray(value)?value:null,root=(value&&typeof value==="object"&&!Array.isArray(value)?value:{}) as any,identity=root.club??root.identity??root.clubInfo??{},overview=root.overview??root.summary??{},access=root.access??root.membership??{};
 const nestedPortfolio=root.portfolio??root.ledger??root.portfolioData??(resource==="portfolio"?root:undefined);
 const portfolioCandidate=nestedPortfolio??((root.balances||root.portfolioBalances||root.holdings||root.portfolioHoldings||root.activity||root.transactions)?{balances:root.balances??root.portfolioBalances,holdings:root.holdings??root.portfolioHoldings,activity:root.activity??root.transactions,connection:root.connection??root.brokerage,privacyFiltered:root.privacyFiltered??root.privacy_filtered}:undefined);
 const directPortfolio=PortfolioDtoSchema.safeParse(portfolioCandidate);
 const holdings=array(portfolioCandidate?.holdings??portfolioCandidate?.portfolioHoldings??portfolioCandidate?.positions).map((item:any)=>({symbol:String(item.symbol??item.ticker??item.securitySymbol??"—"),name:item.name??item.securityName??item.security_name??undefined,assetType:item.assetType??item.asset_type??item.securityType??item.security_type??undefined,quantity:number(item.quantity??item.units),price:number(item.price??item.currentPrice??item.current_price),marketValue:number(item.marketValue??item.market_value??item.value),costBasis:number(item.costBasis??item.cost_basis??item.totalCostBasis),gainLoss:number(item.gainLoss??item.gain_loss??item.unrealizedGainLoss??item.unrealized_gain_loss),gainLossPct:number(item.gainLossPct??item.gain_loss_pct??item.unrealizedGainLossPct??item.unrealized_gain_loss_pct)}));
 const allocationSource=portfolioCandidate?.allocation??portfolioCandidate?.portfolioAllocation??root.allocation;
 const allocationRows=array(allocationSource?.byAssetType??allocationSource?.by_asset_type??allocationSource).map((item:any)=>({assetType:String(item.assetType??item.asset_type??item.category??"Other"),marketValue:number(item.marketValue??item.market_value??item.value)??0,allocationPct:number(item.allocationPct??item.allocation_pct??item.percentage??item.percent)??0}));
 const performanceSource=portfolioCandidate?.performance??portfolioCandidate?.portfolioPerformance??root.performance??overview.performance??{};
 const mappedPortfolio=!directPortfolio.success&&portfolioCandidate&&typeof portfolioCandidate==="object"?PortfolioDtoSchema.safeParse({environment:"club",environmentId,connection:{connected:Boolean(portfolioCandidate.connection?.connected??portfolioCandidate.brokerage?.connected??portfolioCandidate.connected??(portfolioCandidate.activeSource&&portfolioCandidate.activeSource!=="none")),provider:portfolioCandidate.connection?.provider??portfolioCandidate.brokerage?.provider??portfolioCandidate.provider??portfolioCandidate.activeSource??undefined,lastSyncedAt:portfolioCandidate.connection?.lastSyncedAt??portfolioCandidate.brokerage?.lastSynced??portfolioCandidate.lastSynced??portfolioCandidate.last_synced??undefined},balances:array(portfolioCandidate.balances??portfolioCandidate.portfolioBalances??portfolioCandidate.accountBalances).map((item:any)=>({currency:String(item.currency??"USD"),cash:number(item.cash??item.cash_balance??item.cashValue),marketValue:number(item.marketValue??item.market_value??item.investedValue),totalValue:number(item.totalValue??item.total_value??item.balance??item.value)})),holdings,activity:array(portfolioCandidate.activity??portfolioCandidate.activities??portfolioCandidate.transactions??portfolioCandidate.recentActivity).map((item:any,index)=>({id:String(item.id??item.transactionId??index),type:String(item.type??item.activityType??item.activity_type??"activity"),symbol:item.symbol??item.ticker??undefined,description:item.description??item.detail??item.memo??undefined,assetType:item.assetType??item.asset_type??undefined,amount:number(item.amount??item.total),quantity:number(item.quantity??item.units),price:number(item.price??item.tradePrice??item.trade_price),date:item.date??item.tradeDate??item.trade_date??item.createdAt??null,status:item.status??undefined})),allocation:allocationRows.length?{byAssetType:allocationRows,totalInvested:number(allocationSource?.totalInvested??allocationSource?.total_invested)??allocationRows.reduce((sum:any,item:any)=>sum+item.marketValue,0)}:undefined,performance:number(performanceSource.portfolioValue??performanceSource.portfolio_value??overview.totalValue??overview.portfolioValue??root.totalValue)!=null?{portfolioValue:number(performanceSource.portfolioValue??performanceSource.portfolio_value??overview.totalValue??overview.portfolioValue??root.totalValue)!,totalCost:number(performanceSource.totalCost??performanceSource.total_cost),totalGain:number(performanceSource.totalGain??performanceSource.total_gain??performanceSource.totalGainLoss),totalGainPct:number(performanceSource.totalGainPct??performanceSource.total_gain_pct??performanceSource.returnPct),unrealizedGainLoss:number(performanceSource.unrealizedGainLoss??performanceSource.unrealized_gain_loss??performanceSource.totalGain??performanceSource.total_gain)}:undefined,closedPositions:array(portfolioCandidate.closedPositions??portfolioCandidate.closed_positions).map((item:any)=>({positionKey:String(item.positionKey??item.position_key),symbol:String(item.symbol??"—"),securityName:item.securityName??item.security_name??null,assetType:item.assetType??item.asset_type??null,costBasis:number(item.costBasis??item.cost_basis)??0,proceeds:number(item.proceeds)??0,totalGainLoss:number(item.totalGainLoss??item.total_gain_loss)??0,returnPct:number(item.returnPct??item.return_pct)??0,closeDate:item.closeDate??item.close_date??null})),privacyFiltered:portfolioCandidate.privacyFiltered??portfolioCandidate.privacy_filtered??true}):null;
 const portfolio=directPortfolio.success?directPortfolio:(mappedPortfolio??PortfolioDtoSchema.safeParse(null));
 const proposals=array(root.governance?.proposals??root.proposals).map((item:any)=>{const deadline=item.deadline??item.votingDeadline??item.closesAt??item.closes_at??null,status=String(item.status??"active").toLowerCase(),hasVote=Boolean(item.myVote?.vote??item.userVote??item.user_vote),windowOpen=!deadline||new Date(deadline).getTime()>Date.now();return {id:String(item.id??item.proposalId??""),title:String(item.title??item.name??"Proposal"),description:item.description??item.summary??null,status,deadline,yesVotes:number(item.yesVotes??item.yes_votes??item.votesYes??item.votes_yes??item.voteCounts?.yes)??0,noVotes:number(item.noVotes??item.no_votes??item.votesNo??item.votes_no??item.voteCounts?.no)??0,abstainVotes:number(item.abstainVotes??item.abstain_votes??item.votesAbstain??item.votes_abstain??item.voteCounts?.abstain)??0,userVote:item.userVote??item.user_vote??item.myVote?.vote??null,canVote:Boolean(item.canVote??item.can_vote??item.actionState?.canVote??item.action_state?.can_vote??(!hasVote&&windowOpen&&["open","active","voting"].includes(status)))};}).filter((item:any)=>item.id);
 const contributionSource=root.contributions??root;
 // Batch 18 (Derrick Dec 22, mirror web exactly): ManualContribution is
 // the one record set. Records, totals, and ownership derive from
 // approved manual rows only (status approved, or week submission
 // approved), grouped by user_id. Settled Stripe rows are dropped — the
 // webhook already created their approved manual twin, which is the
 // counted record — and pending/processing Stripe rows display as
 // pending, never counted. LedgerEntry rows never enter the records
 // list (reversals included: a refund deletes the manual row on web, so
 // the manual set already reflects it). Draft/submitted rows display as
 // pending; rejected rows are excluded. All-time totals are the
 // approved-manual sum, never the server LedgerEntry sums.
 const placeholders=array(root.placeholders??contributionSource.placeholders).map((item:any)=>({id:String(item.id),displayName:String(item.displayName??item.display_name??"Placeholder"),notes:String(item.notes??""),status:String(item.status??"active"),assignedUserId:item.assignedUserId??item.assigned_user_id??null,assignedUserName:item.assignedUserName??item.assigned_user_name??null}));
 const placeholderNameById=new Map(placeholders.map((item:any)=>[item.id,item.displayName]));
 const mapWeek=(item:any)=>({id:String(item.id??item.weekKey??item.week_key??""),userId:String(item.userId??item.user_id??item.memberId??item.member_id??""),userName:String(item.userName??item.user_name??item.memberName??item.member_name??"Member"),weekKey:String(item.weekKey??item.week_key??""),weekStart:String(item.weekStart??item.week_start??""),weekEnd:String(item.weekEnd??item.week_end??""),totalAmount:number(item.totalAmount??item.total_amount)??0,status:String(item.status??"draft"),isHistorical:Boolean(item.isHistorical??item.is_historical),reviewedBy:String(item.reviewedBy??item.reviewed_by??""),reviewedAt:String(item.reviewedAt??item.reviewed_at??""),rejectionReason:String(item.rejectionReason??item.rejection_reason??""),catchUpAmount:number(item.catchUpAmount??item.catch_up_amount)});
 const weekSubmissions=array(root.weekSubmissions??root.week_submissions??contributionSource.weekSubmissions).map(mapWeek).filter((item:any)=>item.id&&item.weekKey);
 const pendingApprovals=array(root.pendingApprovals??root.pending_approvals??contributionSource.pendingApprovals).map(mapWeek).filter((item:any)=>item.id&&item.weekKey);
 const approvedSubmissionIds=approvedSubmissionIdSet(weekSubmissions);
 const submissionWeekById=new Map(weekSubmissions.map((item:any)=>[item.id,item.weekKey]));
 const mapContribution=(item:any,kind:string)=>{
  const rawUserId=item.contributorUserId??item.contributor_user_id??item.contributorId??item.contributor_id??item.memberUserId??item.member_user_id??item.forUserId??item.for_user_id??item.targetUserId??item.target_user_id??item.beneficiaryUserId??item.beneficiary_user_id??item.userId??item.user_id??item.memberId??item.member_id??null;
  const userId=rawUserId==null||rawUserId===""?null:String(rawUserId);
  const weekKey=item.weekKey??item.week_key??item.weekStart??item.week_start??item.contributionWeek??item.contribution_week??null;
  // Date authoritative; week_key only when date is absent; the entry
  // timestamp never assigns a period (see contributions.ts).
  const resolved=resolveContributionDate({date:[item.contributionDate,item.contribution_date,item.contributionForDate,item.contribution_for_date,item.forDate,item.for_date,item.targetDate,item.target_date,item.effectiveDate,item.effective_date,item.scheduledDate,item.scheduled_date,item.valueDate,item.value_date,item.periodDate,item.period_date,item.date],weekKey:[weekKey,item.week]});
  const row={
   id:String(item.id??item.entryId??item.entry_id??item.contributionId??""),
   // Contributor identity first; enteredById is captured separately and
   // never used as the contributor or for grouping.
   userId,
   enteredById:item.enteredById??item.entered_by_id??item.enteredBy??item.entered_by??item.createdById??item.created_by_id??item.createdBy??item.created_by??item.recordedById??item.recorded_by_id??item.recordedBy??item.recorded_by??item.submittedById??item.submitted_by_id??item.submittedBy??item.submitted_by??null,
   weekSubmissionId:item.weekSubmissionId??item.week_submission_id??item.submissionId??item.submission_id??null,
   // Placeholder names resolve by placeholder id, else the row user_name.
   memberName:(userId&&placeholderNameById.get(userId))||item.contributorName||item.contributor_name||item.memberName||item.member_name||item.memberDisplayName||item.member_display_name||item.userName||item.user_name||item.displayName||item.display_name,
   memberEmail:item.contributorEmail??item.contributor_email??item.memberEmail??item.member_email??item.userEmail??item.user_email??item.email??null,
   amount:number(item.amount??item.contributionAmount??item.contribution_amount)??0,
   status:String(item.status??item.payment_status??item.paymentStatus??""),
   date:resolved.date,weekKey:weekKey??(resolved.derivedFromWeek?resolved.date:null),dateDerivedFromWeek:resolved.derivedFromWeek,dateIsEntryDate:false,
   source:item.source??item.sourceType??item.source_type??item.paymentMethod??item.payment_method??(kind==="stripe"?"stripe":"manual"),notes:item.notes??item.memo??null,type:item.type??item.entryType??item.entry_type??item.contribution_type??kind,
   paymentStatus:item.paymentStatus??item.payment_status??item.stripePaymentStatus??item.stripe_payment_status??null,paymentReference:item.paymentReference??item.payment_reference??item.paymentIntentId??item.payment_intent_id??item.stripe_payment_intent_id??item.checkoutSessionId??item.checkout_session_id??item.stripe_checkout_session_id??null,
   referenceId:item.referenceId??item.reference_id??item.sourceId??item.source_id??item.relatedId??item.related_id??item.manualContributionId??item.manual_contribution_id??item.stripeContributionId??item.stripe_contribution_id??item.contribution_id??null,
   memberVerified:typeof (item.memberVerified??item.member_verified)==="boolean"?(item.memberVerified??item.member_verified):null,clubVerified:typeof (item.clubVerified??item.club_verified)==="boolean"?(item.clubVerified??item.club_verified):null,
   submittedAt:item.submittedAt??item.submitted_at??item.createdAt??item.created_date??null,approvedAt:item.approvedAt??item.approved_at??null,reviewedBy:item.reviewedBy??item.reviewed_by??null,
   approved:false,pending:true,
  };
  // A manual row referencing its week submission inherits that
  // submission's week_key when it carries no date/week of its own — an
  // exact linkage, never a guess by member+amount.
  if(!row.date&&row.weekSubmissionId&&submissionWeekById.has(String(row.weekSubmissionId))){
   row.weekKey=submissionWeekById.get(String(row.weekSubmissionId));
   row.date=row.weekKey;row.dateDerivedFromWeek=true;
  }
  row.approved=kind==="manual"&&isApprovedContribution(row,approvedSubmissionIds);
  row.pending=!row.approved;
  return row;
 };
 const dedupeById=(rows:any[])=>{const seen=new Set<string>();return rows.filter((item:any)=>{if(!item.id||seen.has(item.id))return false;seen.add(item.id);return true;});};
 const manualSource=root.manualContributions??contributionSource.manualContributions;
 const stripeSource=root.stripeContributions??contributionSource.stripeContributions;
 const legacySource=manualSource==null&&(resource==="contributions"||root.contributions)?(contributionSource.items??contributionSource.history??root.contributionHistory):undefined;
 const recordsLoaded=manualSource!=null||legacySource!=null;
 const manualRows=dedupeById(array(manualSource??legacySource)
  .filter((item:any)=>!isRejectedContribution({status:item.status??item.payment_status??item.paymentStatus}))
  .map((item:any)=>mapContribution(item,"manual")));
 const manualIds=new Set(manualRows.map((item:any)=>item.id));
 // Stripe display only while pending/processing and only until its
 // manual twin exists; settled/failed/canceled/refunded rows never show
 // as records and never count.
 const stripePendingRows=dedupeById(array(stripeSource)
  .filter((item:any)=>{const status=String(item.payment_status??item.paymentStatus??item.status??"").toLowerCase();return (status==="pending"||status==="processing")&&!isRejectedContribution({status});})
  .map((item:any)=>mapContribution(item,"stripe"))
  .filter((item:any)=>!manualIds.has(item.id)&&!(item.referenceId&&manualIds.has(String(item.referenceId)))));
 const contributions=sortContributionsByDate([...manualRows,...stripePendingRows]);
 // All-time totals from the approved manual set. The club total needs
 // only the records; my total needs the viewer id when the payload
 // carries it (screens also compute it from their own approved rows).
 const clubApprovedTotal=recordsLoaded?approvedContributionSum(manualRows,approvedSubmissionIds):null;
 const viewerId=root.myUserId??root.my_user_id??root.currentUserId??root.current_user_id??root.viewerId??root.viewer_id??contributionSource.myUserId??contributionSource.my_user_id??root.me?.id??root.currentUser?.id??root.viewer?.id??null;
 const viewerMembershipId=root.myMembershipId??root.my_membership_id??contributionSource.myMembershipId??null;
 const myApprovedTotal=recordsLoaded&&viewerId!=null
  ?approvedContributionSum(manualRows,approvedSubmissionIds,(item:any)=>item.userId===String(viewerId)||(viewerMembershipId!=null&&item.userId===String(viewerMembershipId)))
  :null;
 const myOwnershipPercent=myApprovedTotal!=null&&clubApprovedTotal?myApprovedTotal/clubApprovedTotal*100:null;
 const overviewContributionTotal=recordsLoaded?myApprovedTotal:number(overview.contributionTotal??overview.myTotalContributed??root.myTotalContributed);
 const overviewClubContributionTotal=recordsLoaded?clubApprovedTotal:number(overview.clubTotalContributed??root.clubTotalContributed);
 const overviewOwnershipPercent=recordsLoaded?myOwnershipPercent:number(overview.ownershipPercent??overview.myOwnershipPct??root.myOwnershipPct);
 // Pagination honesty: until the Base44 caps/per-list-cursor prompt
 // runs, a capped or still-paging history surfaces as incomplete
 // instead of flipping totals between reloads.
 const pageIncomplete=(source:any)=>Boolean(source&&typeof source==="object"&&!Array.isArray(source)&&(source.hasMore===true||source.capped===true||source.truncated===true||(typeof source.total==="number"&&Array.isArray(source.items)&&source.total>source.items.length)));
 const historyMayBeIncomplete=Boolean(
  root.__historyMayBeIncomplete||root.historyMayBeIncomplete||contributionSource.historyMayBeIncomplete||
  root.capped||root.truncated||pageIncomplete(manualSource)||pageIncomplete(stripeSource)||
  (manualSource==null&&root.ledgerEntries!=null&&resource==="contributions"));
 // Catch-up computed like web CatchUpTracker when the period config is
 // in the payload; honest empty when it is absent.
 const rawSettings=root.settings??contributionSource.settings??root.clubSettings??root.club_settings??{};
 const contributionSettings=(rawSettings&&typeof rawSettings==="object"&&!Array.isArray(rawSettings))?{...rawSettings}:{};
 if(contributionSettings.catch_up_periods_json===undefined){
  const configJson=root.catch_up_periods_json??contributionSource.catch_up_periods_json??root.clubSettings?.catch_up_periods_json;
  if(configJson!==undefined)contributionSettings.catch_up_periods_json=configJson;
 }
 const catchUpConfig=root.catchUpPeriods??root.catch_up_periods??contributionSource.catchUpPeriods??contributionSettings;
 const catchUp=parseCatchUpPeriods(catchUpConfig).length?computeCatchUp(manualRows,catchUpConfig):[];
 const reports=array((resource==="reports"&&rawArray)||(root.reports?.items??root.reports)).map((item:any)=>({id:String(item.id??item.reportId??""),title:String(item.title??item.reportName??"Club report"),period:item.period??item.reportingPeriod??null,status:item.status,generatedAt:item.generatedAt??item.generated_at??null,summary:item.summary??null,url:item.url??item.pdfFileUrl??item.pdf_file_url??null})).filter((item:any)=>item.id);
 const coach=resource==="ai"?{...root,...(root.ai??{}),...(root.coach??{})}:root.coach??root.ai??{};const more=root.more??root.management??{},capitalRows=array(root.capitalAccounts),memberSource=(resource==="members"&&rawArray)||(more.members??root.members??root.clubMembers??root.club_members)||(resource==="capital"?capitalRows:undefined),authoritativeBreakdown=array(root.contributionLedger?.member_breakdown??root.contributionLedger?.memberBreakdown??root.contribution_ledger?.member_breakdown),ownershipRows=[...array(root.ownership??root.ownershipSnapshots??root.ownership_snapshots??more.ownership),...authoritativeBreakdown],ownershipByMember=latestOwnershipByMember(ownershipRows),capitalByMember=latestOwnershipByMember(capitalRows.filter((item:any)=>String(item.entityType??item.entity_type).toLowerCase()==="member"));
 const bankSource=root.bank??root.banking??root.bankAccounts??overview.bank??{},bankRows=array(bankSource.accounts??bankSource.items??bankSource),bankValue=number(overview.bankValue??overview.bankAccountValue??overview.bank_account_value??overview.totalBankBalance??overview.total_bank_balance??root.bankValue??root.bankAccountValue??root.bank_account_value??root.totalBalance??bankSource.totalValue??bankSource.total_value??bankSource.totalBalance??bankSource.total_balance)??(bankRows.length?bankRows.reduce((sum,item)=>sum+(number(item.balance??item.currentBalance??item.current_balance??item.totalValue??item.total_value)??0),0):null),portfolioValue=number(overview.portfolioValue??overview.portfolio_value??root.portfolioValue??root.portfolio_value??overview.totalValue??root.totalValue),clubTotalValue=number(overview.clubTotalValue??overview.club_total_value??overview.clubTotal??overview.totalClubValue??overview.total_club_value??root.clubTotalValue??root.club_total_value);
 const members=array(memberSource).map((item:any)=>{
  const email=item.email??item.userEmail??item.user_email??null,userId=item.userId??item.user_id??item.memberId??item.member_id??null,ownership=memberRow(ownershipByMember,item)??{},capital=memberRow(capitalByMember,item)??{},ownershipPercent=number(item.ownershipPercent??item.ownership_percentage??item.ownershipPct??item.ownership_pct??ownership.ownershipPercent??ownership.ownership_percentage??ownership.ownershipPct??ownership.ownership_pct);
  return {id:String(item.id??item.memberId??item.member_id??userId??""),userId,name:String(item.name??item.displayName??item.display_name??item.memberName??item.member_name??item.userName??item.user_name??ownership.userName??ownership.user_name??capital.memberName??(typeof email==="string"?email.split("@")[0]:null)??"Club member"),role:String(item.role??item.roleInClub??item.role_in_club??"member"),ownershipPercent,contributionPercent:number(item.contributionPercent??item.contribution_percentage??item.contributionPct??item.contribution_pct??ownership.contributionPercent??ownership.contribution_percentage??ownership.contributionPct??ownership.ownershipPct??ownership.ownership_pct)??ownershipPercent,contributionTotal:number(item.contributionTotal??item.totalContributions??item.total_contributions??item.contributedAmount??item.contributed_amount??item.currentCapital??ownership.totalContributed??ownership.total_contributed??capital.currentCapital??capital.endingCapital),totalValue:number(item.totalValue??item.total_value??item.memberValue??item.member_value??item.currentValue??item.current_value??ownership.totalValue??ownership.total_value??ownership.memberValue??ownership.member_value??ownership.currentValue??ownership.current_value),email,status:item.status??item.membershipStatus??item.membership_status??null,memberVerified:(()=>{const v=memberVerificationFrom(item);return v?v.status==="Verified":null;})(),memberVerificationStatus:memberVerificationFrom(item)?.status??null};
 }).filter((item:any)=>item.id);
 const checklist=root.checklist??(resource==="checklist"?root:{}),coachCredits=root.credits??coach.credits??{};
 return ClubDataSchema.parse({apiVersion:root.apiVersion,generatedAt:root.generatedAt,club:{id:String(identity.id??identity.clubId??root.clubId??environmentId),name:String(identity.name??identity.displayName??root.clubName??root.name??"Club"),role:String(identity.role??identity.myRole??access.role??root.role??root.roleInClub??"member"),tier:identity.tier??access.tier,capabilities:array(identity.capabilities??access.capabilities).filter((item):item is string=>typeof item==="string"),memberCount:number(overview.memberCount??identity.memberCount??identity.activeMemberCount??root.memberCount)??undefined,description:identity.description??null,status:identity.status??null,stripeVerification:(()=>{const v=identity.stripeVerification??identity.stripe_verification??root.stripeVerification??root.stripe_verification;return typeof v==="string"?v:null;})()},overview:{totalValue:number(overview.totalValue??root.totalValue),portfolioValue,bankValue,clubTotalValue,contributionTotal:overviewContributionTotal,clubContributionTotal:overviewClubContributionTotal,ownershipPercent:overviewOwnershipPercent,memberValue:number(overview.memberValue??overview.myTotalValue??root.myTotalValue),recentActivity:array(overview.recentActivity??root.recentActivity).map((item:any,index)=>({id:String(item.id??index),title:String(item.title??item.symbol??item.type??"Activity"),detail:item.detail??item.description,value:item.value??null,date:item.date??item.createdAt??null})),onboarding:[]},brokerage:root.brokerage?{connected:Boolean(root.brokerage.connected),activeSource:root.brokerage.activeSource??null,brokerageName:root.brokerage.brokerageName??null,status:root.brokerage.status??null,lastSynced:root.brokerage.lastSynced??null,accountCount:number(root.brokerage.accountCount)??0}:undefined,portfolio:portfolio.success?portfolio.data:undefined,governance:{proposals},contributions:{
  total:clubApprovedTotal,myTotal:myApprovedTotal,ownershipPercent:myOwnershipPercent,historyMayBeIncomplete,recordsLoaded,items:contributions,weekSubmissions,pendingApprovals,catchUp,
  placeholders,
  payment:normalizeStripePayment(root),settings:contributionSettings
 },reports,coach:{available:resource==="ai",lockedReason:coach.lockedReason??coach.locked_reason??null,clubId:coach.clubId??root.coach?.clubId??environmentId,models:array(coach.models??root.coach?.models).map((item:any)=>({id:String(item.id),label:String(item.label??item.id),creditCostPer1kTokens:number(item.creditCostPer1kTokens??item.credit_cost_per_1k_tokens)??0,isDefault:Boolean(item.isDefault??item.is_default)})),useDataAllowed:Boolean(coach.useDataAllowed??root.coach?.useDataAllowed),allowMemberClubCredits:Boolean(coach.allowMemberClubCredits??root.coach?.allowMemberClubCredits),conversations:array(root.conversations??coach.conversations).map((item:any)=>({id:String(item.id),title:String(item.title??"Conversation"),preview:item.preview??item.lastPreview??null,updatedAt:item.updatedAt??item.updated_date??null})),conversation:(root.conversation??coach.conversation)?{id:String((root.conversation??coach.conversation).id),title:String((root.conversation??coach.conversation).title??"Club conversation")}:null,messages:array(root.messages??coach.messages??root.conversation?.messages).map((item:any,index)=>({id:String(item.id??index),role:["user","assistant","system"].includes(item.role)?item.role:"assistant",content:String(item.content??item.text??""),createdAt:item.createdAt??item.created_at??null})),memory:array(root.memory??coach.memory).map((item:any)=>({id:String(item.id),content:String(item.content??item.text??""),category:item.category??null,createdAt:item.createdAt??item.created_date??null})),credits:typeof coachCredits==="object"&&coachCredits?coachCredits:{}},checklist:{steps:array(checklist.steps).map((item:any)=>({key:String(item.key),title:String(item.title??"Checklist step"),description:String(item.description??""),icon:String(item.icon??""),completed:Boolean(item.completed)})),completedCount:number(checklist.completedCount)??0,totalCount:number(checklist.totalCount)??0,completedAt:checklist.completedAt??null},more:{members,documents:array(more.documents??root.documents).map((item:any)=>({id:String(item.id),title:String(item.title??item.name??"Document"),url:item.url??null,date:item.date??item.createdAt??null})),settings:more.settings??root.settings??{},adminActions:array(more.adminActions).filter((item):item is string=>typeof item==="string")}});
}
function reactionSummary(contentId:string,userId:string,records:any[]){const counts={insightful:0,interesting:0,moving_forward:0},mine=records.filter(record=>record.user_id===userId);for(const record of records){const type=record.reaction_type as keyof typeof counts;if(type in counts)counts[type]++;}const selected=mine.find(record=>record.reaction_type in counts)?.reaction_type??null;return SocialReactionSummarySchema.parse({contentId,selected,counts});}
function clubRead(environmentId:string,resource:string,options:Record<string,unknown>={}){return invoke("mobileGetClubData", {environmentId,clubId:environmentId,club_id:environmentId,resource,section:resource,operation:resource,...options}, value=>value);}
const CONTRIBUTION_PAGE_KEYS=["manualContributions","stripeContributions","ledgerEntries","contributions"];
function contributionPage(raw:any){for(const key of CONTRIBUTION_PAGE_KEYS){const page=raw?.[key];if(page&&typeof page==="object"&&Array.isArray(page.items))return {key,page};}return null;}
export function mergeClubContributionPages(first:any,pages:any[]){
 const merged={...first};let mergedAny=false;let incomplete=Boolean(first?.__historyMayBeIncomplete);
 for(const key of CONTRIBUTION_PAGE_KEYS){
  const firstPage=first?.[key];
  if(!firstPage||typeof firstPage!=="object"||!Array.isArray(firstPage.items))continue;
  mergedAny=true;
  const seen=new Set<string>(),items:any[]=[];let lastPage=firstPage;
  for(const raw of [first,...pages]){const page=raw?.[key];if(!page||!Array.isArray(page.items))continue;lastPage=page;for(const item of page.items){const id=String(item?.id??item?.entryId??item?.entry_id??"");if(id&&seen.has(id))continue;if(id)seen.add(id);items.push(item);}}
  // Batch 18: dedupe by id across pages (shared-cursor paging repeats
  // rows), and keep the final page's hasMore/cursor instead of claiming
  // completeness — a still-paging list is incomplete history, surfaced
  // honestly rather than flipping totals on the next reload.
  const stillPaging=lastPage.hasMore===true;
  if(stillPaging)incomplete=true;
  merged[key]={...firstPage,items,total:typeof lastPage.total==="number"?lastPage.total:items.length,hasMore:stillPaging,nextCursor:stillPaging?(lastPage.nextCursor??lastPage.next_cursor??null):null,next_cursor:stillPaging?(lastPage.next_cursor??lastPage.nextCursor??null):null};
 }
 if(incomplete)merged.__historyMayBeIncomplete=true;
 return mergedAny||incomplete?merged:first;
}
// Batch 15/18: page through EVERY contributions cursor until no list
// reports hasMore, so full history loads instead of stopping at the
// first page. Per-list cursors are sent alongside the shared cursor
// (existing fetch shape, compatible until the Base44 per-list-cursor
// prompt runs). A repeated cursor set, a page that adds no new row ids
// (shared-cursor corruption repeating a page), or the page cap stops
// the loop and marks history incomplete instead of spinning or
// silently presenting a partial history as complete.
export async function fetchAllClubContributionPages(first:any,fetchNext:(body:Record<string,unknown>)=>Promise<any>){
 const pages:any[]=[];let current=first;const seenCursorSets=new Set<string>();let incomplete=false;
 const seenIds=new Set<string>();
 const collectIds=(raw:any)=>{let added=0;for(const key of CONTRIBUTION_PAGE_KEYS){const page=raw?.[key];if(!page||!Array.isArray(page.items))continue;for(const item of page.items){const id=String(item?.id??item?.entryId??item?.entry_id??"");if(id&&!seenIds.has(`${key}:${id}`)){seenIds.add(`${key}:${id}`);added++;}}}return added;};
 collectIds(first);
 for(let count=0;count<50;count++){
  const cursors:Record<string,string>={};
  for(const key of CONTRIBUTION_PAGE_KEYS){const page=current?.[key];const cursor=page&&Array.isArray(page.items)&&page.hasMore?(page.nextCursor??page.next_cursor):null;if(cursor)cursors[key]=String(cursor);}
  const entries=Object.entries(cursors);
  if(!entries.length)break;
  const signature=entries.map(([key,cursor])=>`${key}:${cursor}`).sort().join("|");
  if(seenCursorSets.has(signature)){incomplete=true;break;}
  seenCursorSets.add(signature);
  const body:Record<string,unknown>={cursor:entries[0][1]};
  for(const [key,cursor] of entries)body[`${key}Cursor`]=cursor;
  current=await fetchNext(body);pages.push(current);
  if(collectIds(current)===0){
   const stillPaging=CONTRIBUTION_PAGE_KEYS.some(key=>current?.[key]?.hasMore===true);
   if(stillPaging)incomplete=true;
   break;
  }
  if(count===49&&CONTRIBUTION_PAGE_KEYS.some(key=>current?.[key]?.hasMore===true))incomplete=true;
 }
 const merged=mergeClubContributionPages(first,pages);
 return incomplete?{...merged,__historyMayBeIncomplete:true}:merged;
}
async function clubData(environmentId:string,resource="overview",options:{conversationId?:string}={}){
 const request={limit:200,...options,...(options.conversationId?{conversation_id:options.conversationId}:{})};
 const first:any=await clubRead(environmentId,resource,request);
 if(resource!=="contributions")return normalizeClubData(first,environmentId,resource);
 const merged=await fetchAllClubContributionPages(first,body=>clubRead(environmentId,resource,{...request,...body}));
 return normalizeClubData(merged,environmentId,resource);
}

function circlePage(raw:any,section:string){
 const key=section==="portfolio"?"holdings":section==="transactions"?"transactions":null;
 if(key&&raw?.[key]?.items)return {key,page:raw[key]};
 if(["ideas","activity","reports"].includes(section)&&Array.isArray(raw?.[section]))return {key:section,page:{items:raw[section],hasMore:raw.hasMore,nextCursor:raw.nextCursor,total:raw.total}};
 return null;
}
async function circleData(environmentId:string,section="overview",options:{cursor?:string;limit?:number;conversationId?:string}={}){
 const request={limit:options.limit??200,...(options.cursor?{cursor:options.cursor}:{}),...(options.conversationId?{conversationId:options.conversationId,conversation_id:options.conversationId}:{})};
 const first:any=await invoke("mobileGetCircleData",{circle_id:environmentId,section,...request},value=>value);
 const initial=circlePage(first,section);if(!initial){const normalized={...first,section:first?.section??section};return CircleDataSchema.parse(sanitizeCircleDataPayload(normalized));}
 const items=[...initial.page.items];let current=first;
 for(let count=0;count<19;count++){
  const candidate=circlePage(current,section),cursor=candidate?.page?.nextCursor;
  if(!candidate?.page?.hasMore||!cursor)break;
  current=await invoke("mobileGetCircleData",{circle_id:environmentId,section,...request,cursor},value=>value);
  const next=circlePage(current,section);if(!next)break;
  const seen=new Set(items.map((item:any)=>String(item?.id??"")));for(const item of next.page.items)if(!seen.has(String(item?.id??"")))items.push(item);
 }
 const merged=initial.key==="holdings"||initial.key==="transactions"?{...first,[initial.key]:{...initial.page,items,total:items.length,hasMore:false,nextCursor:null}}:{...first,[initial.key]:items,total:items.length,hasMore:false,nextCursor:null};
 return CircleDataSchema.parse(sanitizeCircleDataPayload(merged));
}
// Batch 7: Circle member financials come from the existing deployed web
// function getCircleSharedData (the Portfolio Hub/Coach loader). The
// mobileGetCircleData sections carry identity/mode/switches only, and the
// shared portfolio section it never had is abandoned — no new Base44
// section. The normalizer is the on-device privacy gate over the loader
// payload (raw privacies/selections/account ids never enter state).
async function circleSharedData(environmentId:string,viewer:{id?:string;email?:string}={}){
 return invoke("getCircleSharedData",{circle_id:environmentId},value=>CircleSharedDataResponseSchema.parse(normalizeCircleSharedData(value,viewer)));
}
function interactionFunction(ref:EnvironmentRef){if(ref.environment!=="circle"&&ref.environment!=="club")throw new Error("Interactions are only available in Circle and Club environments.");return ref.environment==="circle"?{read:"mobileGetCircleData",manage:"mobileManageCircle",id:"circle_id"}:{read:"mobileGetClubData",manage:"mobileManageClub",id:"club_id"};}
function interactionRead<T>(ref:EnvironmentRef,section:"feed"|"tasks"|"meetings",extra:Record<string,unknown>,parse:(value:unknown)=>T){const fn=interactionFunction(ref);return invoke(fn.read,{[fn.id]:ref.environmentId,section,...extra},parse);}
function brokerageAction(value:any){return SoloBrokerageActionSchema.parse({...value,success:value?.success??!value?.error,redirectUrl:value?.redirectUrl??value?.redirect_url??null,lastSynced:value?.lastSynced??value?.last_synced??null,error:value?.error??null,message:value?.message??null});}
async function socialClient<T>(operation:(client:Awaited<ReturnType<typeof createAuthenticatedBase44Client>>) => Promise<T>):Promise<T>{
 let client:Awaited<ReturnType<typeof createAuthenticatedBase44Client>>|undefined;
 try{client=await createAuthenticatedBase44Client();return await operation(client);}catch(error){throw normalizeServiceError(error);}finally{client?.cleanup();}
}
async function uploadInteractionPhoto(file:{uri:string;name:string;type:string}){
 const [{loadAccessToken},{base44Configuration}]=await Promise.all([import("./auth"),import("./client")]);
 const token=await loadAccessToken();
 if(!token)throw new Error("AUTHENTICATION_REQUIRED");
 const {appId,serverUrl}=base44Configuration();
 const form=new FormData();
 form.append("file",{uri:file.uri,name:file.name,type:file.type} as unknown as Blob);
 try{
  const response=await fetch(`${serverUrl??"https://base44.app"}/api/apps/${appId}/integration-endpoints/Core/UploadPrivateFile`,{method:"POST",headers:{Authorization:`Bearer ${token}`,Accept:"application/json","X-App-Id":appId},body:form});
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(typeof value?.message==="string"?value.message:"The photo could not be uploaded.");
  const file_uri=String(value?.file_uri??value?.data?.file_uri??"");
  if(!file_uri)throw new Error("Base44 did not return a private photo reference.");
  return {file_uri,name:file.name};
 }catch(error){throw normalizeServiceError(error);}
}

// Feed photos live in Base44 private storage: file_uri alone is not a
// loadable URL (that was the blank pale box). Web resolves each private
// file through Core.CreateFileSignedUrl; mobile does the same, cached
// until shortly before the signed URL expires.
const signedPhotoCache=new Map<string,{url:string;expiresAt:number}>();let signedPhotoCacheToken="";
async function resolveInteractionPhoto(fileUri:string){
 const uri=String(fileUri||"").trim();if(!uri)throw new Error("Photo reference is missing.");
 const [{loadAccessToken},{base44Configuration}]=await Promise.all([import("./auth"),import("./client")]);
 const token=await loadAccessToken();if(!token)throw new Error("AUTHENTICATION_REQUIRED");
 // User-scoped: an account switch clears signed URLs minted for the prior user.
 if(token!==signedPhotoCacheToken){signedPhotoCache.clear();signedPhotoCacheToken=token;}
 const cached=signedPhotoCache.get(uri);if(cached&&cached.expiresAt>Date.now()+30_000)return cached.url;
 const {appId,serverUrl}=base44Configuration(),expiresIn=3600;
 try{
  const response=await fetch(`${serverUrl??"https://base44.app"}/api/apps/${appId}/integration-endpoints/Core/CreateFileSignedUrl`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json",Accept:"application/json","X-App-Id":appId},body:JSON.stringify({file_uri:uri,expires_in:expiresIn})});
  const value=await response.json().catch(()=>({}));
  const signed=String(value?.signed_url??value?.data?.signed_url??"");
  if(response.ok&&signed){signedPhotoCache.set(uri,{url:signed,expiresAt:Date.now()+expiresIn*1000});return signed;}
  if(/^https?:\/\//i.test(uri))return uri;
  throw new Error(typeof value?.message==="string"?value.message:"The photo could not be loaded.");
 }catch(error){if(/^https?:\/\//i.test(uri))return uri;throw normalizeServiceError(error);}
}
export const base44Api: CoSharesApi = {
  bootstrap: () => invoke("mobileBootstrap", { apiVersion: "v1" }, v => BootstrapResponseSchema.parse(v)),
  dashboard: () => invoke("getDashboardMetrics", {}, v => DashboardResponseSchema.parse(v)),
  platformAccess: () => invoke("rbacService", { action: "check_permission", permission: "platform_admin" }, v => PlatformAccessResponseSchema.parse(v)),
  billingStatus: () => invoke("mobileGetBilling", {apiVersion:"v1"}, v => BillingStatusSchema.parse(v)),
  verifyAppleTransaction: input => invoke("mobileManageBilling", {apiVersion:"v1",action:"verifyAppleTransaction",transaction:input,recordType:input.recordType??"purchase",product:input.product??null,contextId:input.contextId??null,circleId:input.circleId??null,clubId:input.clubId??null,creditContext:input.creditContext??null,credits:input.credits??null,idempotencyKey:input.idempotencyKey}, v => AppleTransactionSyncSchema.parse(v)),
  accountDeletionStatus: () => invoke("mobileManageAccountDeletion", {apiVersion:"v1",action:"status"}, v => AccountDeletionStatusSchema.parse(v)),
  manageAccountDeletion: input => withActivity(invoke("mobileManageAccountDeletion", {apiVersion:"v1",...input}, v => AccountDeletionActionSchema.parse(v)),input.action==="confirmDeletion"?"account_deletion_requested":undefined,"account"),
  portfolio: (ref: EnvironmentRef) => invoke("mobileEnvironmentRead", { apiVersion: "v1", operation: "portfolio", ref }, v => PortfolioDtoSchema.parse(v)),
  clubData,
  // Web parity: the same stripeContribution create_checkout the web
  // StripeContributionModal calls, with the contribution date + week_key
  // so the ledger row lands on the right day/week. The idempotency key
  // makes a double tap one checkout, never two contributions.
  // Batch 16: native Payment Sheet session. The Base44 endpoint creates
  // the pending Club Ledger contribution + PaymentIntent and returns the
  // client secret; until it exists this resolves null and the screen
  // falls back to hosted checkout. Never client-confirms money.
  createClubStripePaymentSheet: async (environmentId:string,input:{amount:number;date:string;weekKey:string;idempotencyKey:string}) => { try { return await withActivity(invoke("stripeContribution",{action:"create_payment_sheet",club_id:environmentId,clubId:environmentId,amount_usd:input.amount,amount:input.amount,date:input.date,contribution_date:input.date,week_key:input.weekKey,weekKey:input.weekKey,idempotency_key:input.idempotencyKey,idempotencyKey:input.idempotencyKey},(v:any)=>parsePaymentSheetSession(v)),"contribution_started","club",environmentId); } catch { return null; } },
  createClubStripeCheckout: (environmentId:string,input:{amount:number;date:string;weekKey:string;idempotencyKey:string}) => withActivity(invoke("stripeContribution",{action:"create_checkout",club_id:environmentId,clubId:environmentId,amount_usd:input.amount,amount:input.amount,date:input.date,contribution_date:input.date,week_key:input.weekKey,weekKey:input.weekKey,idempotency_key:input.idempotencyKey,idempotencyKey:input.idempotencyKey,returnUrl:"coshares://flow/callback",redirect_url:"coshares://flow/callback"},(v:any)=>{const url=v?.url??v?.checkoutUrl??v?.checkout_url;if(!url)throw new Error(v?.error||v?.message||"Stripe checkout could not be started.");return{url:String(url)};}),"contribution_started","club",environmentId),
  manageClub: (environmentId:string,body) => withActivity(invoke("mobileManageClub", {environmentId,clubId:environmentId,club_id:environmentId,...body}, v => ClubMutationSchema.parse(v)),body.action==="inviteMember"?"member_invited":body.action==="updateChecklistStep"?"settings_changed":undefined,"club",environmentId),
  circleData,
  circleSharedData,
  manageCircle: (environmentId:string,body) => withActivity(invoke("mobileManageCircle", {circle_id:environmentId,...body}, v => CircleMutationSchema.parse(v)),CIRCLE_ACTIVITY[body.action],"circle",environmentId),
  interactionFeed: (ref,channel) => interactionRead(ref,"feed",{channel},v=>InteractionFeedSchema.parse(v)),
  interactionTasks: ref => interactionRead(ref,"tasks",{},v=>InteractionTasksSchema.parse(v)),
  interactionMeetings: ref => interactionRead(ref,"meetings",{},v=>InteractionMeetingsSchema.parse(v)),
  manageInteraction: (ref,body) => {const fn=interactionFunction(ref);return withActivity(invoke(fn.manage,{[fn.id]:ref.environmentId,...body},v=>InteractionMutationSchema.parse(v)),INTERACTION_ACTIVITY[body.action],ref.environment,ref.environmentId,typeof body.channel==="string"?{channel:body.channel}:undefined);},
  uploadInteractionPhoto,
  resolveInteractionPhoto,
  // Batch 9 API audit: Solo goes through mobileStartSoloBrokerage, which
  // supplies the HTTPS /mobile/brokerage-callback route to SnapTrade and
  // ConnectTrade and keeps coshares://flow/callback as the allowlisted
  // native return. Club still calls the web brokerageConnect directly;
  // send the same returnUrl field so the server can apply that pattern.
  // Until Base44 confirms brokerageConnect translates it, Club connect
  // remains unverified (see audit prompt for a mobileStartClubBrokerage).
  startClubBrokerage: (environmentId:string,brokerageId:string,idempotencyKey?:string) => withActivity(invoke("brokerageConnect", {club_id:environmentId,broker_id:brokerageId,returnUrl:"coshares://flow/callback",redirect_url:"coshares://flow/callback",idempotencyKey,idempotency_key:idempotencyKey}, brokerageAction),"brokerage_connect_started","club",environmentId),
  syncClubBrokerage: async (environmentId:string) => {
    const raw=await clubRead(environmentId,"overview",{limit:1}) as any;
    const source=String(raw?.brokerage?.activeSource??"").toLowerCase();
    const route=source==="snaptrade"?"snaptradeSyncPortfolio":source==="connecttrade"?"connecttradeSync":null;
    if(!route)throw new Error("Connect a Club brokerage before syncing.");
    return invoke(route,{club_id:environmentId},brokerageAction);
  },
  soloOverview: () => invoke("mobileGetSoloOverview", {}, v => SoloOverviewSchema.parse(v)),
  // Batch 24: Tier/Status from the Solo ledger itself (live, signed-in
  // member only). No soloProfileId sent: server picks the caller profile.
  soloSubscription: () => resolveSoloSubscriptionRead(
    () => invoke("mobileGetSoloData", {action:"subscription"}, v => SoloSubscriptionSchema.parse(v)),
    async () => {
      const soloProfileId = await soloEnvironmentId();
      return socialClient(async client => {
        const record:any = await client.entities.SoloProfile.get(soloProfileId);
        if (!record || String(record.id) !== String(soloProfileId)) throw new ServiceError("not_found","Solo profile not found.");
        return SoloSubscriptionSchema.parse(record);
      });
    },
  ),
  soloPortfolio: (body:Record<string,unknown>={}) => invoke("mobileGetSoloPortfolio", body, v => SoloPortfolioSchema.parse(v)),
  soloBrokerage: () => invoke("mobileGetSoloBrokerage", {}, v => SoloBrokerageDetailSchema.parse(v)),
  startSoloBrokerage: (brokerageId:string,idempotencyKey?:string) => withActivity(invoke("mobileStartSoloBrokerage", {brokerageId,returnUrl:"coshares://flow/callback",idempotencyKey,idempotency_key:idempotencyKey}, v => SoloBrokerageActionSchema.parse(v)),"brokerage_connect_started","solo"),
  // Discover the providers from shared connection state, then invoke the same
  // provider sync functions used by web. Native performs no provider work.
  syncSoloBrokerage: async () => {
    const [detail,club_id]=await Promise.all([invoke("mobileGetSoloBrokerage",{},v=>SoloBrokerageDetailSchema.parse(v)),soloEnvironmentId()]);
    const providers=new Set(detail.brokerages.map(item=>item.provider?.toLowerCase()).filter((value):value is string=>!!value));
    if(!providers.size&&detail.eligibility.activeSource)providers.add(detail.eligibility.activeSource.toLowerCase());
    const routes=[...(providers.has("snaptrade")?["snaptradeSyncPortfolio"]:[]),...(providers.has("connecttrade")?["connecttradeSync"]:[])];
    if(!routes.length)throw new Error("No connected brokerage is available to sync.");
// Batch 9 API audit: one provider failing must not hide that the
    // other synced (Promise.all rejected and reported only the error).
    const settled=await Promise.allSettled(routes.map(name=>invoke(name,{club_id},v=>SoloBrokerageActionSchema.parse(v))));
    const results=settled.flatMap(item=>item.status==="fulfilled"?[item.value]:[]),failures=settled.filter(item=>item.status==="rejected"||!item.value.success);
    const lastSynced=results.map(result=>result.lastSynced).filter((value):value is string=>!!value).sort().at(-1)||null;
    if(failures.length)return {success:false,status:"partial",message:results.length?`Sync finished for ${results.length} of ${routes.length} providers. Retry to finish the rest.`:"Brokerage sync failed. Please retry.",lastSynced};
    return {success:true,status:"completed",message:"Brokerage sync completed successfully.",lastSynced};
  },
  updateSoloBrokerageAccounts: (brokerageId:string,accountIds:string[]) => withActivity(invoke("mobileUpdateSoloBrokerageAccounts", {brokerageId,accountIds}, v => SoloBrokerageActionSchema.parse(v)),"participating_accounts_changed","solo"),
  manageSoloBrokerage: (brokerageId:string,action:"reconnect"|"disconnect") => withActivity(invoke("mobileManageSoloBrokerage", {brokerageId,action}, v => SoloBrokerageActionSchema.parse(v)),action==="disconnect"?"brokerage_disconnect_requested":"brokerage_connect_started","solo"),
  soloActivity: (body:Record<string,unknown>={}) => invoke("mobileGetSoloActivity", body, v => SoloActivitySchema.parse(v)),
  soloInvest: (body:Record<string,unknown>={}) => invoke("mobileGetSoloInvest", body, v => SoloInvestSchema.parse(v)),
  soloReports: (body:Record<string,unknown>={}) => invoke("mobileGetSoloReports", body, v => SoloReportsSchema.parse(v)),
  soloAI: (body:Record<string,unknown>={}) => invoke("mobileGetSoloAI", body, v => SoloAISchema.parse(v)),
  soloConversation: (conversationId:string) => invoke("mobileGetSoloAI", {conversationId}, v => SoloConversationDetailSchema.parse(v)),
  runSoloCoach: input => invoke("aiCoachRun", coachRequestBody(input), normalizeCoachReply),
  createSoloConversation: (soloProfileId:string,title:string) => invoke("mobileManageAIConversation", {action:"create",soloProfileId,title}, v => SoloConversationDetailSchema.parse(v)),
  appendSoloMessage: (soloProfileId:string,conversationId:string,content:string) => invoke("mobileManageAIConversation", {action:"addMessage",soloProfileId,conversationId,message:{role:"user",content}}, v => SoloConversationDetailSchema.parse(v)),
  soloBankStatements: (body:Record<string,unknown>={}) => invoke("mobileGetSoloBankStatements", body, v => SoloBankStatementsSchema.parse(v)),
  soloReportLedger:()=>socialClient(async client=>{
    const solo_profile_id=await soloEnvironmentId();
    const [activities,holdings,balances,documents,settings,snapshots]=await Promise.all([
      client.entities.PortfolioActivity.filter({club_id:solo_profile_id},"-trade_date",5000),
      client.entities.PortfolioHolding.filter({club_id:solo_profile_id},"-snapshot_date",5000),
      client.entities.PortfolioBalance.filter({club_id:solo_profile_id},"-snapshot_date",5000),
      client.entities.ClubDocument.filter({club_id:solo_profile_id},"-created_date",500).catch(()=>[]),
      // No silent catch: settings carry active_brokerage_source, and
      // swallowing its failure would mix both providers' rows.
      client.entities.ClubSettings.filter({club_id:solo_profile_id},"-created_date",10),
      client.entities.PortfolioSnapshot.filter({owner_ref:solo_profile_id},"-snapshot_date",5000).catch(()=>[]),
    ]);
    const sourceMap:Record<string,string>={snaptrade:"snaptrade_sync",statement_upload:"statement_upload",connecttrade:"connecttrade_sync"};
    const activeSource=sourceMap[String(settings[0]?.active_brokerage_source??"")];
    const active=<T extends Record<string,unknown>>(rows:T[])=>activeSource?rows.filter(row=>row.data_source===activeSource):rows;
    return {snapshots:active(snapshots),activities:active(activities),holdings:active(holdings),balances:active(balances),documents};
  }),
  updateSoloProfile: (body:Record<string,unknown>) => withActivity(invoke("mobileUpdateSoloProfile", body, v => SoloMutationResponseSchema.parse(v)),"settings_changed","account"),
  saveSoloOpportunity: (body:Record<string,unknown>) => invoke("mobileSaveSoloOpportunity", body, v => SoloMutationResponseSchema.parse(v)),
  saveSoloThesis: (body:Record<string,unknown>) => invoke("mobileSaveSoloThesis", body, v => SoloMutationResponseSchema.parse(v)),
  archiveSoloOpportunity: (soloProfileId:string,opportunityId:string) => invoke("mobileSaveSoloOpportunity", {soloProfileId,opportunityId,action:"delete"}, v => SoloMutationResponseSchema.parse(v)),
  addSoloMemory: (soloProfileId:string,content:string,category:string) => invoke("mobileManageAIMemory", {soloProfileId,content,category,action:"add"}, v => SoloMutationResponseSchema.parse(v)),
  updateSoloPermissions: (body:Record<string,unknown>) => invoke("mobileUpdateSoloPermissions", body, v => SoloMutationResponseSchema.parse(v)),
  listPublishedSocialContent:()=>socialClient(async client=>{
    const records=await client.entities.SocialContentItem.filter({status:"published"},"-actual_publish_date",50);
    return records.map(socialContent).sort((a,b)=>new Date(b.publishedAt).getTime()-new Date(a.publishedAt).getTime());
  }),
  getPublishedSocialContent:(id:string)=>socialClient(async client=>{
    const record=await client.entities.SocialContentItem.get(id);
    if(record?.status!=="published")throw new ServiceError("not_found","This article is no longer available.");
    return socialContent(record);
  }),
  listSavedSocialContent:()=>socialClient(async client=>{
    const user=await client.auth.me();
    const records=await client.entities.SocialSavedItem.filter({user_id:user.id},"-saved_at",500);
    return records.map(savedItem);
  }),
  saveSocialContent:(contentId:string)=>withActivity(socialClient(async client=>{
    const user=await client.auth.me();
    const existing=await client.entities.SocialSavedItem.filter({user_id:user.id,content_id:contentId},"-saved_at",50);
    if(existing.length)return savedItem(existing[0]);
    return savedItem(await client.entities.SocialSavedItem.create({user_id:user.id,content_id:contentId,saved_at:new Date().toISOString()}));
  }),"article_saved","social"),

  unsaveSocialContent:(contentId:string)=>withActivity(socialClient(async client=>{
    const user=await client.auth.me();
    const existing=await client.entities.SocialSavedItem.filter({user_id:user.id,content_id:contentId},"-saved_at",50);
    await Promise.all(existing.map(record=>client.entities.SocialSavedItem.delete(record.id)));
    return SocialSavedItemSchema.parse({id:`deleted-${contentId}`,contentId,savedAt:new Date().toISOString()});
  }),"article_unsaved","social"),
  socialReactions:(contentId:string)=>socialClient(async client=>{const user=await client.auth.me();const records=await client.entities.SocialContentReaction.filter({content_id:contentId},"-reacted_at",500);return reactionSummary(contentId,user.id,records);}),
  setSocialReaction:(contentId,reaction)=>withActivity(socialClient(async client=>{const user=await client.auth.me();const current=await client.entities.SocialContentReaction.filter({content_id:contentId},"-reacted_at",500);const mine=current.filter(record=>record.user_id===user.id);await Promise.all(mine.map(record=>client.entities.SocialContentReaction.delete(record.id)));if(reaction)await client.entities.SocialContentReaction.create({content_id:contentId,user_id:user.id,reaction_type:reaction,reacted_at:new Date().toISOString()});const updated=await client.entities.SocialContentReaction.filter({content_id:contentId},"-reacted_at",500);return reactionSummary(contentId,user.id,updated);}),reaction?"article_reaction_added":undefined,"social"),
};
