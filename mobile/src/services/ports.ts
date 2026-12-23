import type {CoSharesModels as M,CoSharesUser,EnvironmentRef} from "../models";
import type {CoachRequest,CoachReply} from "../models/coach";
import type {SoloReportLedger} from "../models/soloReports";
export type PageRequest={cursor?:string|null;limit?:number};
export type SoloSettingsChange={soloProfileId:string;displayName:string;investmentStrategy:string|null;strategyNotes:string};
export type OpportunityChange={soloProfileId:string;opportunityId?:string;title:string;notes:string;status:string};
export type ThesisChange={soloProfileId:string;ticker:string;companyName:string;summary:string;status:string};
export type PermissionChange={soloProfileId:string;connecttradeAiEnabled:boolean;connecttradeAiRoles:string[]};
export type AppleTransactionInput={productId:string;transactionId:string;originalTransactionId:string|null;purchaseToken:string;environment:string|null;appAccountToken:string|null;restored:boolean;recordType?:string;product?:string|null;contextId?:string|null;circleId?:string|null;clubId?:string|null;creditContext?:string|null;credits?:number|null;idempotencyKey?:string};
export type HostedFlowResult={status:"returned"|"cancelled"};
export interface CoSharesApi {
 bootstrap():Promise<M["bootstrap"]>;
 dashboard():Promise<M["dashboard"]>;
 platformAccess():Promise<M["platformAccess"]>;
 billingStatus():Promise<M["billingStatus"]>;
 verifyAppleTransaction(input:AppleTransactionInput):Promise<M["appleTransactionSync"]>;
 accountDeletionStatus():Promise<M["accountDeletionStatus"]>;
 manageAccountDeletion(input:{action:"nominate"|"verifyIdentity"|"confirmDeletion"|"cancelDeletion";groupId?:string;nomineeUserId?:string;confirmation?:string}):Promise<M["accountDeletionAction"]>;
 portfolio(ref:EnvironmentRef):Promise<M["portfolio"]>;
 clubData(environmentId:string,resource?:string,options?:{conversationId?:string}):Promise<M["clubData"]>;
 manageClub(environmentId:string,input:{action:string;[key:string]:unknown}):Promise<M["clubMutation"]>;
 circleData(environmentId:string,section?:string,options?:{cursor?:string;limit?:number;conversationId?:string}):Promise<M["circleData"]>;
 // Existing web loader (getCircleSharedData), not a mobileGetCircleData
 // section: its sections carry no member financials. Viewer identity lets
 // the on-device privacy gate keep the viewer's own rows.
 circleSharedData(environmentId:string,viewer?:{id?:string;email?:string}):Promise<M["circleSharedData"]>;
 manageCircle(environmentId:string,input:{action:string;[key:string]:unknown}):Promise<M["circleMutation"]>;
 interactionFeed(ref:EnvironmentRef,channel:"everyone"|"co_leader"|"admin"):Promise<M["interactionFeed"]>;
 interactionTasks(ref:EnvironmentRef):Promise<M["interactionTasks"]>;
 interactionMeetings(ref:EnvironmentRef):Promise<M["interactionMeetings"]>;
 manageInteraction(ref:EnvironmentRef,input:{action:string;[key:string]:unknown}):Promise<M["interactionMutation"]>;
 uploadInteractionPhoto(file:{uri:string;name:string;type:string}):Promise<{file_uri:string;name:string}>;
 resolveInteractionPhoto(fileUri:string):Promise<string>;
 startClubBrokerage(environmentId:string,brokerageId:string,idempotencyKey?:string):Promise<M["soloBrokerageAction"]>;
 syncClubBrokerage(environmentId:string):Promise<M["soloBrokerageAction"]>;
 createClubStripeCheckout(environmentId:string,input:{amount:number;date:string;weekKey:string;idempotencyKey:string}):Promise<{url:string}>;
 createClubStripePaymentSheet(environmentId:string,input:{amount:number;date:string;weekKey:string;idempotencyKey:string}):Promise<import("../payments/review").PaymentSheetSession|null>;
 soloOverview():Promise<M["soloOverview"]>;
 soloSubscription():Promise<M["soloSubscription"]>;
 soloPortfolio(query?:PageRequest):Promise<M["soloPortfolio"]>;
 soloBrokerage():Promise<M["soloBrokerage"]>;
 startSoloBrokerage(brokerageId:string,idempotencyKey?:string):Promise<M["soloBrokerageAction"]>;
 syncSoloBrokerage():Promise<M["soloBrokerageAction"]>;
 updateSoloBrokerageAccounts(brokerageId:string,accountIds:string[]):Promise<M["soloBrokerageAction"]>;
 manageSoloBrokerage(brokerageId:string,action:"reconnect"|"disconnect"):Promise<M["soloBrokerageAction"]>;
 soloActivity(query?:PageRequest):Promise<M["soloActivity"]>;
 soloInvest(query?:PageRequest):Promise<M["soloInvest"]>;
 soloReports(query?:PageRequest):Promise<M["soloReports"]>;
 soloAI(query?:PageRequest&{conversationId?:string}):Promise<M["soloAI"]>;
 soloConversation(id:string):Promise<M["soloConversation"]>;
 runSoloCoach(input:CoachRequest):Promise<CoachReply>;
 createSoloConversation(soloProfileId:string,title:string):Promise<M["soloConversation"]>;
 appendSoloMessage(soloProfileId:string,conversationId:string,content:string):Promise<M["soloConversation"]>;
 soloBankStatements(query?:PageRequest):Promise<M["soloBankStatements"]>;
 soloReportLedger():Promise<SoloReportLedger>;
 updateSoloProfile(input:SoloSettingsChange):Promise<M["mutation"]>;
 saveSoloOpportunity(input:OpportunityChange):Promise<M["mutation"]>;
 archiveSoloOpportunity(soloProfileId:string,opportunityId:string):Promise<M["mutation"]>;
 saveSoloThesis(input:ThesisChange):Promise<M["mutation"]>;
 addSoloMemory(soloProfileId:string,content:string,category:string):Promise<M["mutation"]>;
 updateSoloPermissions(input:PermissionChange):Promise<M["mutation"]>;
 listPublishedSocialContent():Promise<M["socialContentItem"][]>;
 getPublishedSocialContent(id:string):Promise<M["socialContentItem"]>;
 listSavedSocialContent():Promise<M["socialSavedItem"][]>;
 saveSocialContent(contentId:string):Promise<M["socialSavedItem"]>;
 unsaveSocialContent(contentId:string):Promise<M["socialSavedItem"]>;
 socialReactions(contentId:string):Promise<M["socialReactionSummary"]>;
 setSocialReaction(contentId:string,reaction:M["socialReactionSummary"]["selected"]):Promise<M["socialReactionSummary"]>;
}
export type SignInResult={status:"success";user:CoSharesUser}|{status:"cancel"|"dismiss"};
export interface AuthService {
 signIn():Promise<SignInResult>;
 restoreSession():Promise<CoSharesUser|null>;
 clearSession():Promise<void>;
 subscribeToSession(listener:(authenticated:boolean)=>void):()=>void;
}
export interface HostedFlowService {
 openSoloBrokerage(soloProfileId:string):Promise<HostedFlowResult>;
 openBrokerageRedirect(url:string):Promise<HostedFlowResult>;
 openSoloBilling(soloProfileId:string):Promise<HostedFlowResult>;
 openCircleSettings(circleId:string,section:"personal"|"members"|"admin"|"payments"):Promise<HostedFlowResult>;
 openContributionCheckout(url:string):Promise<HostedFlowResult>;
}
