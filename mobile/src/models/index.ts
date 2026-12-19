import type {z} from "zod";
import type * as contracts from "../../contracts/v1";

// CoShares owns these versioned domain models. Adapters validate/translate into
// them; no SDK records, access tokens, or provider responses cross this boundary.
export type CoSharesUser={id:string;email:string;role:string};
export type EnvironmentRef=contracts.EnvironmentRef;
export {EnvironmentRefSchema} from "../../contracts/v1";
export type SoloActivity=CoSharesModels["soloActivity"];
export type SoloGeneratedReport=CoSharesModels["generatedReport"];
export type SoloPortfolio=CoSharesModels["soloPortfolio"];
export type SoloBrokerageDetail=CoSharesModels["soloBrokerage"];
export type SoloInvest=CoSharesModels["soloInvest"];
export type SoloReports=CoSharesModels["soloReports"];
export type SocialContentItem=CoSharesModels["socialContentItem"];
export type SocialSavedItem=CoSharesModels["socialSavedItem"];
export type SocialReactionSummary=CoSharesModels["socialReactionSummary"];
export type SocialReactionType=contracts.SocialReactionType;
export type CoSharesModels={
 bootstrap:z.output<typeof contracts.BootstrapResponseSchema>;
 dashboard:z.output<typeof contracts.DashboardResponseSchema>;
 platformAccess:z.output<typeof contracts.PlatformAccessResponseSchema>;
 billingStatus:z.output<typeof contracts.BillingStatusSchema>;
 appleTransactionSync:z.output<typeof contracts.AppleTransactionSyncSchema>;
 portfolio:z.output<typeof contracts.PortfolioDtoSchema>;
 clubData:z.output<typeof contracts.ClubDataSchema>;
 clubMutation:z.output<typeof contracts.ClubMutationSchema>;
 circleData:z.output<typeof contracts.CircleDataSchema>;
 circleMutation:z.output<typeof contracts.CircleMutationSchema>;
 interactionFeed:z.output<typeof contracts.InteractionFeedSchema>;
 interactionTasks:z.output<typeof contracts.InteractionTasksSchema>;
 interactionMeetings:z.output<typeof contracts.InteractionMeetingsSchema>;
 interactionMutation:z.output<typeof contracts.InteractionMutationSchema>;
 soloOverview:z.output<typeof contracts.SoloOverviewSchema>;
 soloPortfolio:z.output<typeof contracts.SoloPortfolioSchema>;
 soloBrokerage:z.output<typeof contracts.SoloBrokerageDetailSchema>;
 soloBrokerageAction:z.output<typeof contracts.SoloBrokerageActionSchema>;
 soloActivity:z.output<typeof contracts.SoloActivitySchema>;
 soloInvest:z.output<typeof contracts.SoloInvestSchema>;
 soloReports:z.output<typeof contracts.SoloReportsSchema>;
 soloAI:z.output<typeof contracts.SoloAISchema>;
 soloConversation:z.output<typeof contracts.SoloConversationDetailSchema>;
 soloBankStatements:z.output<typeof contracts.SoloBankStatementsSchema>;
 generatedReport:z.output<typeof contracts.SoloGeneratedReportSchema>;
 mutation:z.output<typeof contracts.SoloMutationResponseSchema>;
 socialContentItem:z.output<typeof contracts.SocialContentItemSchema>;
 socialSavedItem:z.output<typeof contracts.SocialSavedItemSchema>;
 socialReactionSummary:z.output<typeof contracts.SocialReactionSummarySchema>;
};
