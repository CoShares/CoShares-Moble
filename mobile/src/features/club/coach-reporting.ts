import {CLUB_REPORTS,isPremiumClub,type ClubReportId} from "./reporting";

/** Client hint only. The shared Coach route remains the authorization boundary. */
export function authorizedClubCoachReportIds(tier:unknown):ClubReportId[]{
 const premium=isPremiumClub(tier);
 return CLUB_REPORTS.filter(report=>premium||!report.premium).map(report=>report.id);
}

export function isClubReportQuestion(value:string){
 return /\b(report|club|members?|capital|allocation|ownership|contributions?|withdrawals?|holdings?|realized|performance|returns?|gains?|losses?|annual statements?|cpa|portfolio|activity|trends?|comparisons?)\b/i.test(value);
}

export const CLUB_COACH_EXAMPLES=[
 "How has the Club performed this quarter compared with last quarter?",
 "Compare member contributions and ownership allocations this year.",
 "Summarize realized results and the largest authorized holdings.",
];
