import type {CoSharesModels} from "@/models";

export type NotificationCategory="solo"|"club"|"circle"|"social"|"general";
export type NotificationPreferenceKey=
  |"solo.brokerage"|"solo.performance"
  |"club.contributions"|"club.nudges"|"club.feed"|"club.tasks"|"club.meetings"|"club.performance"|"club.approvals"|"club.membershipRequests"
  |"circle.feed"|"circle.tasks"|"circle.meetings"|"circle.performance"|"circle.membershipRequests"
  |"social.replies"|"social.reactions"
  |"general.invitations"|"general.announcements"|"general.accountSecurity";

export type NotificationPreferenceDefinition={key:NotificationPreferenceKey;category:NotificationCategory;title:string;description:string;defaultEnabled:boolean;adminOnly?:boolean;required?:boolean};
export const NOTIFICATION_CATEGORIES:Record<NotificationCategory,{title:string;description:string}>={
 solo:{title:"Solo",description:"Your private portfolio and brokerage connection."},
 club:{title:"Club",description:"Contributions, collaboration, and Club administration."},
 circle:{title:"Circle",description:"Circle collaboration and member activity."},
 social:{title:"Social",description:"Replies and reactions to your CoShares activity."},
 general:{title:"General",description:"Invitations, announcements, and account protection."},
};

// Report-ready alerts are intentionally absent. Performance alerts are opt-in.
export const NOTIFICATION_PREFERENCES:NotificationPreferenceDefinition[]=[
 {key:"solo.brokerage",category:"solo",title:"Brokerage alerts",description:"Connection, synchronization, and attention-required updates.",defaultEnabled:true},
 {key:"solo.performance",category:"solo",title:"Performance updates",description:"Optional private portfolio performance summaries.",defaultEnabled:false},
 {key:"club.contributions",category:"club",title:"Contribution updates",description:"Submission, approval, rejection, and payment status changes for your contributions.",defaultEnabled:true},
 {key:"club.nudges",category:"club",title:"Contribution nudges",description:"Reminders tied to your Club contribution schedule.",defaultEnabled:true},
 {key:"club.feed",category:"club",title:"Feed interactions",description:"Replies and reactions to your Club posts and comments.",defaultEnabled:true},
 {key:"club.tasks",category:"club",title:"Assigned tasks",description:"Assignments, due dates, and task messages involving you.",defaultEnabled:true},
 {key:"club.meetings",category:"club",title:"Meetings",description:"New and updated Club meetings relevant to you.",defaultEnabled:true},
 {key:"club.performance",category:"club",title:"Performance updates",description:"Optional authorized Club performance summaries.",defaultEnabled:false},
 {key:"club.approvals",category:"club",title:"Pending contribution approvals",description:"Manual contributions awaiting an authorized decision.",defaultEnabled:true,adminOnly:true},
 {key:"club.membershipRequests",category:"club",title:"Membership requests",description:"New Club membership requests requiring administrator review.",defaultEnabled:true,adminOnly:true},
 {key:"circle.feed",category:"circle",title:"Feed interactions",description:"Replies and reactions to your Circle posts and comments.",defaultEnabled:true},
 {key:"circle.tasks",category:"circle",title:"Assigned tasks",description:"Assignments, due dates, and task messages involving you.",defaultEnabled:true},
 {key:"circle.meetings",category:"circle",title:"Meetings",description:"New and updated Circle meetings relevant to you.",defaultEnabled:true},
 {key:"circle.performance",category:"circle",title:"Performance updates",description:"Optional privacy-authorized Circle performance summaries.",defaultEnabled:false},
 {key:"circle.membershipRequests",category:"circle",title:"Membership requests",description:"New Circle membership requests requiring leader review.",defaultEnabled:true,adminOnly:true},
 {key:"social.replies",category:"social",title:"Replies",description:"Replies to your posts and comments in CoShares Social.",defaultEnabled:true},
 {key:"social.reactions",category:"social",title:"Reactions",description:"Reactions to content you shared.",defaultEnabled:true},
 {key:"general.invitations",category:"general",title:"Invitations",description:"Club, Circle, and community invitations sent to you.",defaultEnabled:true},
 {key:"general.announcements",category:"general",title:"Announcements",description:"Important CoShares product and service announcements.",defaultEnabled:true},
 {key:"general.accountSecurity",category:"general",title:"Account security",description:"Essential sign-in and security notices continue through required channels.",defaultEnabled:true,required:true},
];

const adminRole=(role:string)=>/admin|owner|leader|manager/i.test(role);
const circleLeader=(role:string)=>/admin|owner|co[ _-]?leader|leader/i.test(role);
export type NotificationEligibility={hasSolo:boolean;hasClubs:boolean;hasCircles:boolean;clubAdmin:boolean;circleAdmin:boolean};
export function notificationEligibility(dashboard?:CoSharesModels["dashboard"],bootstrap?:CoSharesModels["bootstrap"]):NotificationEligibility{
 const clubs=[...(dashboard?.dashboard.clubs.map(item=>item.roleInClub)??[]),...(bootstrap?.environments.filter(item=>item.environment==="club").map(item=>item.role)??[])];
 const circles=[...(dashboard?.dashboard.circles.map(item=>item.roleInCircle)??[]),...(bootstrap?.environments.filter(item=>item.environment==="circle").map(item=>item.role)??[])];
 return {hasSolo:Boolean(dashboard?.soloProfileId||bootstrap?.environments.some(item=>item.environment==="solo")),hasClubs:clubs.length>0,hasCircles:circles.length>0,clubAdmin:clubs.some(adminRole),circleAdmin:circles.some(circleLeader)};
}
export function eligibleNotificationPreferences(eligibility:NotificationEligibility){
 return NOTIFICATION_PREFERENCES.filter(item=>{
  if(item.category==="solo"&&!eligibility.hasSolo)return false;
  if(item.category==="club"&&(!eligibility.hasClubs||(item.adminOnly&&!eligibility.clubAdmin)))return false;
  if(item.category==="circle"&&(!eligibility.hasCircles||(item.adminOnly&&!eligibility.circleAdmin)))return false;
  return true;
 });
}

export const PRIVACY_SAFE_TEMPLATES={
 contribution_status:{title:"Club contribution updated",body:"Open CoShares to review the latest authorized status."},
 assigned_task:{title:"You have a CoShares task",body:"Open the app to view the assignment securely."},
 meeting:{title:"Meeting update",body:"A meeting involving you was updated in CoShares."},
 membership_request:{title:"Membership request",body:"A request is ready for authorized review."},
 social_reply:{title:"New reply",body:"Someone replied to your CoShares activity."},
 security:{title:"CoShares security notice",body:"Open CoShares to review this account notice."},
} as const;
