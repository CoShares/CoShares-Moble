import { Redirect, useLocalSearchParams } from "expo-router";

// Keep older links working without a second chat presentation.
export default function ConversationRedirect(){
 const {conversationId,prompt}=useLocalSearchParams<{conversationId?:string;prompt?:string}>();
 return <Redirect href={{pathname:"/solo/coach",params:{...(conversationId?{conversationId}:{}),...(prompt?{prompt}:{})}}}/>;
}
