import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SoloShell } from "@/components/solo/SoloShell";
import { CoachMarkdown } from "@/components/solo/CoachMarkdown";
import { colors } from "@/theme/tokens";
import { cosharesApi as mobileApi } from "@/services/api";
import { coachModelLabel } from "@/features/solo/coach-models";
import { aiService } from "@/services/ai";
import type { CoachReply, CoachRequest } from "@/models/coach";
import { useSoloCoachRefresh } from "@/features/solo/useSoloCoachRefresh";
import {privateStorage, restoreSession} from "@/services/auth";
import { soloConversationQuery } from "@/features/solo/conversation-query";
import { UpsellCard } from "@/components/upsell/UpsellCard";
import { aiCreditsOffer, eliteOffer } from "@/features/upsell/catalog";

const packs=[{price:5,credits:150},{price:10,credits:350},{price:20,credits:800}];
export default function SoloCoach(){
 const refreshCoach=useSoloCoachRefresh();
 const params=useLocalSearchParams<{conversationId?:string;prompt?:string;reportContextId?:string}>();
 const openedFromRoute=useRef(!!params.conversationId||!!params.prompt||!!params.reportContextId);
 const [conversationId,setConversationId]=useState<string|null>(params.conversationId||null);
 const [expanded,setExpanded]=useState(!!params.conversationId||!!params.prompt);
 const transcript=useRef<ScrollView>(null);
 useEffect(()=>{if(params.conversationId){setConversationId(params.conversationId);setExpanded(true);setMessage("");}else if(params.prompt){setMessage(params.prompt);setExpanded(true);}},[params.conversationId,params.prompt]);
 useEffect(()=>{if(!params.reportContextId)return;let active=true;void privateStorage.get(`coshares.solo.report-context.${params.reportContextId}`).then(prompt=>{if(active&&prompt){setMessage(prompt);setExpanded(true);}});return()=>{active=false};},[params.reportContextId]);
 const [message,setMessage]=useState("");
 const [model,setModel]=useState("claude-sonnet");
 const [source,setSource]=useState<CoachRequest["creditSource"]>("auto");
 const [useData,setUseData]=useState(true);
 const sending=useRef(false);
 const [lastReply,setLastReply]=useState<(CoachReply&{prompt:string})|null>(null);
 useEffect(()=>setLastReply(null),[params.conversationId]);
 const [controls,setControls]=useState(false);
 const client=useQueryClient();
 const session=useQuery({queryKey:["session","current-user"],queryFn:restoreSession,staleTime:60_000});
 const activeUser=useRef(session.data?.id);
 const previousUser=useRef(session.data?.id);
 activeUser.current=session.data?.id;
 useEffect(()=>{
   if(previousUser.current&&previousUser.current!==session.data?.id){setLastReply(null);setConversationId(null);setMessage("");setModel("claude-sonnet");setUseData(true);}
   previousUser.current=session.data?.id;
 },[session.data?.id]);
 const ai=useQuery({queryKey:["v1","solo","ai",session.data?.id,"configuration"],queryFn:()=>mobileApi.soloAI(),enabled:!!session.data?.id});
 const conversation=useQuery(soloConversationQuery(session.data?.id,conversationId));
 const configuration=ai.data?.coach;
 const availableModels=configuration?.models??[];
 const selectedModel=availableModels.find(item=>item.id===model)??availableModels.find(item=>item.isDefault)??availableModels[0];
 const credits=ai.data?.credits;
 const create=useMutation({mutationFn:async(prompt:string)=>{
   if(!configuration||!selectedModel)throw new Error("Coach is not ready. Refresh to load available models.");
   return aiService.submitSoloPrompt({soloProfileId:configuration.soloProfileId,conversationId:conversationId??undefined,history:conversation.data?.messages.map(item=>({role:item.role as "user"|"assistant",content:item.content})).filter(item=>item.role==="user"||item.role==="assistant"),prompt,modelId:selectedModel.id,creditSource:source,useData:useData&&configuration.useDataAllowed});
 },retry:false,onMutate:()=>({userId:session.data?.id}),onSuccess:async(reply,prompt,context)=>{
   if(!context?.userId||context.userId!==activeUser.current)return;
   setLastReply({...reply,prompt});
   if(reply.conversationId){
     setConversationId(reply.conversationId);
     router.setParams({conversationId:reply.conversationId,prompt:""});
     await client.invalidateQueries({queryKey:["v1","solo","ai"]});
     await client.fetchQuery(soloConversationQuery(context.userId,reply.conversationId));
   }
   setMessage("");
 },onSettled:()=>{
   sending.current=false;
   // Refresh even after failure: the server may have reserved/refunded credits.
   void client.invalidateQueries({queryKey:["v1","solo","ai"]});
 }});
 const canSend=!!message.trim()&&!!selectedModel&&(!conversationId||conversation.isSuccess)&&!ai.isError&&!create.isPending&&!create.isError&&lastReply?.persistence!=="failed"&&lastReply?.persistence!=="unconfirmed";
 const start=()=>{if(canSend&&!sending.current){sending.current=true;setExpanded(true);setControls(false);create.mutate(message.trim());}};
 const newConversation=()=>{if(create.isPending)return;router.setParams({conversationId:"",prompt:""});setConversationId(null);setMessage("");setLastReply(null);create.reset();setExpanded(true);};
 const backFromConversation=()=>{
   Keyboard.dismiss();
   setControls(false);
   if(openedFromRoute.current&&router.canGoBack()){router.back();return;}
   router.setParams({conversationId:"",prompt:"",reportContextId:""});
   setConversationId(null);
   setLastReply(null);
   create.reset();
   setExpanded(false);
 };
 const replyIsSaved=lastReply?.persistence==="saved"&&conversation.data?.messages.some(item=>item.role==="assistant"&&item.content===lastReply.content);
 const composer=<View style={s.dock}>
   <Pressable accessibilityRole="button" accessibilityLabel="Model and credit preferences" accessibilityState={{expanded:controls}} onPress={()=>setControls(!controls)} style={s.controlSummary}><Text numberOfLines={1} style={s.controlText}>{selectedModel?coachModelLabel(selectedModel.id,selectedModel.label):"Models unavailable"} · {source} credits · Data {useData&&configuration?.useDataAllowed?"on":"off"}</Text><Text style={s.controlText}>{controls?"−":"⌄"}</Text></Pressable>
   {controls?<View style={s.controls}><Text style={s.caption}>COACH MODEL</Text><View style={s.chips}>{availableModels.map(item=><Choice key={item.id} label={`${coachModelLabel(item.id,item.label)} · ${item.creditCostPer1kTokens}/1k`} selected={selectedModel?.id===item.id} press={()=>setModel(item.id)}/>)}</View><Text style={s.caption}>CREDIT SOURCE</Text><View style={s.chips}>{(["auto","elite","personal"] as const).map(item=><Choice key={item} label={item[0].toUpperCase()+item.slice(1)} selected={source===item} press={()=>setSource(item)}/>)}</View><Text style={s.note}>Rates are credits per 1,000 tokens. CoShares reserves credits, charges actual usage, and releases the remainder. Auto uses eligible Elite credits, then Personal.</Text><Pressable accessibilityRole="switch" accessibilityState={{checked:useData&&!!configuration?.useDataAllowed,disabled:!configuration?.useDataAllowed}} disabled={!configuration?.useDataAllowed} onPress={()=>setUseData(!useData)} style={s.controlSummary}><Text style={s.controlText}>Use Data</Text><Text style={s.controlText}>{useData&&configuration?.useDataAllowed?"On":"Off"}</Text></Pressable><Text style={s.note}>{configuration?.useDataAllowed?"Uses permitted current reports first, then relevant Solo records. Turn off for research without financial data.":"Financial context is unavailable under your current data permissions."}</Text></View>:null}
   <View style={s.composer}><TextInput accessibilityLabel="Message Solo Coach" value={message} onChangeText={setMessage} editable={!create.isPending} multiline placeholder="Ask Coach about your portfolio" placeholderTextColor={colors.muted} style={s.input}/><Pressable accessibilityRole="button" accessibilityLabel="Send to Solo Coach" disabled={!canSend} onPress={start} style={[s.send,!canSend&&s.disabled]}><Text style={s.sendText}>{create.isPending?"…":"↑"}</Text></Pressable></View>
   {create.isError?<Text accessibilityRole="alert" style={s.error}>{create.error.message}</Text>:null}
   {create.isError?<Pressable accessibilityRole="button" onPress={async()=>{await refreshCoach();create.reset();}}><Text style={s.note}>Check history and balances before sending again. Tap to refresh and unlock the composer; your prompt will not be resent.</Text></Pressable>:null}
   {!configuration||!selectedModel?<Pressable accessibilityRole="button" onPress={()=>ai.refetch()}><Text style={s.note}>{ai.isPending?"Loading Coach…":"Live Coach configuration unavailable. Tap to refresh."}</Text></Pressable>:null}
   <Text style={s.disclaimer}>AI can make mistakes. Review research before making investing decisions.</Text>
 </View>;
 return <SoloShell active="coach" eyebrow="SOLO COACH" title="Your research space" composer={composer} focused={expanded} onBack={expanded?backFromConversation:undefined} backLabel={expanded?"Back to previous Coach screen":"Return to Dashboard"}>
   <View style={expanded?{flex:1}:{height:240}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",minHeight:44}}>
     <Pressable accessibilityRole="button" disabled={create.isPending} onPress={newConversation} style={{paddingVertical:12,paddingRight:16}}><Text style={s.view}>＋ New</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel="Refresh Solo Coach" onPress={()=>void refreshCoach()} style={{padding:12}}><Text style={s.view}>{ai.isFetching||conversation.isFetching?"Refreshing…":"Refresh"}</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={expanded?"Minimize conversation":"Expand conversation"} onPress={()=>{Keyboard.dismiss();setControls(false);setExpanded(!expanded);}} style={{paddingVertical:12,paddingLeft:16}}><Text style={s.view}>{expanded?"Minimize ↙":"Expand ↗"}</Text></Pressable>
    </View>
    <ScrollView ref={transcript} nestedScrollEnabled style={{flex:1}} contentContainerStyle={{flexGrow:1,paddingBottom:20}} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" onContentSizeChange={()=>transcript.current?.scrollToEnd({animated:true})}>
     {!conversationId&&!lastReply&&!create.isPending?<View style={[s.welcome,{minHeight:0,flex:1,paddingVertical:20}]}><Image accessibilityLabel="CoShares" source={require("../../assets/coshares-mark.png")} style={s.logo}/><Text style={s.title}>Space to think.</Text><Text style={s.subtitle}>Your portfolio. Your perspective.</Text></View>:null}
     {conversationId&&(session.isError||(!session.isPending&&!session.data))?<Pressable accessibilityRole="button" onPress={()=>session.refetch()}><Text style={s.error}>Unable to verify your sign-in. Tap to retry, or sign in again.</Text></Pressable>:null}
     {conversationId&&(session.isPending||(!!session.data&&conversation.isPending))?<Text style={s.note}>Loading conversation…</Text>:null}
     {conversationId&&conversation.isError&&!conversation.data?<Pressable accessibilityRole="button" onPress={()=>conversation.refetch()}><Text style={s.error}>Unable to load this conversation. Tap to retry.</Text></Pressable>:null}
     {conversationId&&conversation.data?<><Text style={[s.caption,{marginVertical:12}]}>{conversation.data.conversation?.title||"Your conversation"}</Text>{conversation.data.messages?.length?conversation.data.messages.map((item,index)=><View key={index} style={{alignSelf:item.role==="user"?"flex-end":"stretch",maxWidth:item.role==="user"?"90%":"100%",backgroundColor:item.role==="user"?"#EDF2E6":"transparent",borderRadius:20,padding:item.role==="user"?16:4,marginBottom:20}}>{item.role==="assistant"?<CoachMarkdown content={item.content}/>:<Text selectable style={{color:colors.deepForest,fontSize:15,lineHeight:23}}>{item.content}</Text>}</View>):<Text style={s.note}>This conversation has no saved messages yet.</Text>}</>:null}
     {lastReply&&!replyIsSaved?<View style={{paddingVertical:16}}><Text selectable style={{color:colors.deepForest,marginBottom:16}}>{lastReply.prompt}</Text><CoachMarkdown content={lastReply.content}/></View>:null}
     {lastReply?<><Text accessibilityLiveRegion="polite" style={lastReply.persistence==="saved"?s.note:s.error}>{lastReply.creditsUsed} credits used · {lastReply.creditSource}{lastReply.persistence!=="saved"?". Conversation saving was not confirmed. This response remains here; do not resend to save it.":""}</Text>{lastReply.dataUsed.length?<Text style={s.note}>Used authorized data: {lastReply.dataUsed.join(", ")}</Text>:null}{lastReply.completenessNote?<Text style={s.note}>{lastReply.completenessNote}</Text>:null}</>:null}
     {create.isPending?<Text accessibilityLiveRegion="polite" style={s.note}>{reportQuestion(message)?"Generating the authorized report context and answer…":"Researching…"}</Text>:null}
    </ScrollView>
   </View>
   {!expanded?<>
   <Pressable accessibilityRole="button" onPress={()=>router.push("/solo/coach-history")} style={s.row}><View><Text style={s.rowTitle}>Recent conversations</Text><Text style={s.note}>{ai.data?`${ai.data.conversations.total} saved conversations`:"Your private research history"}</Text></View><Text style={s.view}>View →</Text></Pressable>
   {ai.isError&&!ai.data?<Pressable onPress={()=>ai.refetch()}><Text style={s.error}>Credit balances unavailable. Tap to retry.</Text></Pressable>:null}
   <View style={s.balances}><View style={s.balance}><Text style={s.caption}>ELITE CREDITS</Text><Text style={s.amount}>{credits?.eliteAvailable.toLocaleString()??"—"}</Text></View><View style={s.divider}/><View style={s.balance}><Text style={s.caption}>PERSONAL CREDITS</Text><Text style={s.amount}>{credits?.purchasedAvailable.toLocaleString()??"—"}</Text></View></View>
   {(()=>{const total=credits?credits.eliteAvailable+credits.purchasedAvailable:null;const offer=aiCreditsOffer(total);return offer?<UpsellCard offer={offer}/>:null;})()}{credits&&credits.eliteAvailable===0?<UpsellCard offer={eliteOffer({context:"coach"})}/>:null}<View style={s.section}><Text style={s.rowTitle}>Buy credits</Text></View>
   <View style={s.packs}>{packs.map(pack=><Pressable key={pack.price} accessibilityRole="button" accessibilityLabel={`See ${pack.credits} credit pack for $${pack.price} in billing`} onPress={()=>router.push("/billing" as never)} style={s.pack}><Text style={s.packPrice}>${pack.price}</Text><Text style={s.packCredits}>{pack.credits} credits</Text><Text style={s.packAction}>See in billing</Text></Pressable>)}</View>
   <Text accessibilityLiveRegion="polite" style={s.note}>{"Credit packs and Elite options live in Membership & billing. No payment or credits change until a purchase is verified."}</Text>
   <Pressable accessibilityRole="button" onPress={()=>router.push("/solo/coach-memory")} style={s.memory}><Text style={s.view}>Memory & preferences →</Text></Pressable>
   </>:null}
 </SoloShell>;
}
function reportQuestion(value:string){return /\b(report|portfolio|performance|return|gain|loss|holdings?|transactions?|cash\s*flow|risk|drawdown|volatility|income|closed positions?|accounts?)\b/i.test(value)&&/\b(last|past|over|since|between|days?|weeks?|months?|years?|today|quarter|annual|monthly|perform)/i.test(value);}
function Choice({label,selected,press}:{label:string;selected:boolean;press:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={press} style={[s.chip,selected&&s.chipOn]}><Text style={[s.chipText,selected&&s.chipTextOn]}>{label}</Text></Pressable>}
const s=StyleSheet.create({
 welcome:{minHeight:240,alignItems:"center",justifyContent:"center",paddingVertical:40},logo:{width:54,height:54,marginBottom:18},title:{color:colors.deepForest,fontSize:29,fontWeight:"500",letterSpacing:-.7},subtitle:{color:colors.muted,fontSize:12,marginTop:8},row:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingVertical:18,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border},rowTitle:{color:colors.deepForest,fontSize:13,fontWeight:"700"},view:{color:colors.olive,fontSize:11,fontWeight:"700"},note:{color:colors.muted,fontSize:10,lineHeight:16,marginTop:5},balances:{flexDirection:"row",paddingVertical:24},balance:{flex:1},divider:{width:1,backgroundColor:colors.border,marginRight:24},caption:{color:colors.muted,fontSize:8,fontWeight:"800",letterSpacing:1,marginBottom:6},amount:{color:colors.deepForest,fontSize:25,fontWeight:"600"},section:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:12},preview:{color:colors.muted,fontSize:8,letterSpacing:1},packs:{flexDirection:"row",gap:8},pack:{flex:1,paddingVertical:15,paddingHorizontal:8,borderRadius:19,borderWidth:1,borderColor:colors.border,backgroundColor:colors.white,alignItems:"center"},packSelected:{borderColor:colors.olive,backgroundColor:"#F0F5E9"},packPrice:{color:colors.deepForest,fontSize:20,fontWeight:"600"},packCredits:{color:colors.muted,fontSize:10,marginTop:5},packAction:{color:colors.olive,fontSize:10,fontWeight:"700",marginTop:15},memory:{paddingVertical:22,alignItems:"center"},dock:{backgroundColor:colors.cream,paddingHorizontal:20,paddingTop:8,paddingBottom:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},controlSummary:{flexDirection:"row",justifyContent:"space-between",paddingVertical:8},controlText:{color:colors.olive,fontSize:11,fontWeight:"600",flexShrink:1},controls:{paddingVertical:8},chips:{flexDirection:"row",flexWrap:"wrap",gap:7,marginBottom:12},chip:{paddingHorizontal:12,paddingVertical:9,borderRadius:14,borderWidth:1,borderColor:colors.border},chipOn:{backgroundColor:colors.deepForest},chipText:{color:colors.olive,fontSize:10},chipTextOn:{color:colors.cream},composer:{minHeight:58,borderRadius:25,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,flexDirection:"row",alignItems:"flex-end",padding:7},input:{flex:1,maxHeight:120,minHeight:42,paddingHorizontal:10,paddingTop:12,paddingBottom:10,color:colors.deepForest,fontSize:13},send:{width:42,height:42,borderRadius:21,alignItems:"center",justifyContent:"center",backgroundColor:colors.deepForest},sendText:{color:colors.cream,fontSize:22},disabled:{opacity:.4},disclaimer:{color:colors.muted,fontSize:8,textAlign:"center",marginTop:6},error:{color:colors.danger,fontSize:11,lineHeight:16,marginTop:8}
});
