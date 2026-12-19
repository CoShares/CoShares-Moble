import { cosharesApi as mobileApi } from "../../services/api";

// A transcript does not depend on balances, brokerage state, or credit reads.
// Base44 resolves the SoloProfile and validates ownership of the requested ID.
export function soloConversationQuery(userId:string|undefined, conversationId:string|null){
 return {
  queryKey:["v1","solo","ai",userId,"conversation",conversationId] as const,
  enabled:!!userId&&!!conversationId,
  queryFn:()=>{
   if(!userId||!conversationId)throw new Error("Sign in and select a conversation.");
   return mobileApi.soloConversation(conversationId);
  },
 };
}
