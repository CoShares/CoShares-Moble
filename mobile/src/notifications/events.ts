import type {NotificationPreferenceKey} from "./catalog";
import {PRIVACY_SAFE_TEMPLATES} from "./catalog";

export type NotificationEnvironment="solo"|"club"|"circle"|"social"|"general";
export type NotificationEventType="solo_brokerage"|"solo_performance"|"club_contribution"|"club_nudge"|"club_feed"|"club_task"|"club_meeting"|"club_performance"|"club_approval"|"club_membership_request"|"circle_feed"|"circle_task"|"circle_meeting"|"circle_performance"|"circle_membership_request"|"social_reply"|"social_reaction"|"invitation"|"announcement"|"security";
export type NotificationEventDefinition={preference:NotificationPreferenceKey;environment:NotificationEnvironment;audience:"subject"|"active_members"|"admins";template:keyof typeof PRIVACY_SAFE_TEMPLATES};
export const NOTIFICATION_EVENTS:Record<NotificationEventType,NotificationEventDefinition>={
 solo_brokerage:{preference:"solo.brokerage",environment:"solo",audience:"subject",template:"security"},solo_performance:{preference:"solo.performance",environment:"solo",audience:"subject",template:"security"},
 club_contribution:{preference:"club.contributions",environment:"club",audience:"subject",template:"contribution_status"},club_nudge:{preference:"club.nudges",environment:"club",audience:"subject",template:"contribution_status"},club_feed:{preference:"club.feed",environment:"club",audience:"subject",template:"social_reply"},club_task:{preference:"club.tasks",environment:"club",audience:"subject",template:"assigned_task"},club_meeting:{preference:"club.meetings",environment:"club",audience:"active_members",template:"meeting"},club_performance:{preference:"club.performance",environment:"club",audience:"active_members",template:"security"},club_approval:{preference:"club.approvals",environment:"club",audience:"admins",template:"contribution_status"},club_membership_request:{preference:"club.membershipRequests",environment:"club",audience:"admins",template:"membership_request"},
 circle_feed:{preference:"circle.feed",environment:"circle",audience:"subject",template:"social_reply"},circle_task:{preference:"circle.tasks",environment:"circle",audience:"subject",template:"assigned_task"},circle_meeting:{preference:"circle.meetings",environment:"circle",audience:"active_members",template:"meeting"},circle_performance:{preference:"circle.performance",environment:"circle",audience:"active_members",template:"security"},circle_membership_request:{preference:"circle.membershipRequests",environment:"circle",audience:"admins",template:"membership_request"},
 social_reply:{preference:"social.replies",environment:"social",audience:"subject",template:"social_reply"},social_reaction:{preference:"social.reactions",environment:"social",audience:"subject",template:"social_reply"},invitation:{preference:"general.invitations",environment:"general",audience:"subject",template:"membership_request"},announcement:{preference:"general.announcements",environment:"general",audience:"active_members",template:"security"},security:{preference:"general.accountSecurity",environment:"general",audience:"subject",template:"security"},
};
export type RecipientSnapshot={userId:string;active:boolean;environmentId?:string;role?:string;preferences:Partial<Record<NotificationPreferenceKey,boolean>>};
const isAdmin=(role="")=>/admin|owner|leader|manager|co[ _-]?leader/i.test(role);
export function canReceiveEvent(type:NotificationEventType,candidate:RecipientSnapshot,input:{environmentId?:string;subjectUserId?:string}){
 const definition=NOTIFICATION_EVENTS[type];if(!candidate.active)return false;
 if(definition.environment==="club"||definition.environment==="circle")if(candidate.environmentId!==input.environmentId)return false;
 if(definition.audience==="subject"&&candidate.userId!==input.subjectUserId)return false;
 if(definition.audience==="admins"&&!isAdmin(candidate.role))return false;
 return definition.preference==="general.accountSecurity"||candidate.preferences[definition.preference]===true;
}
