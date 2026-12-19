import {router} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {useState} from "react";
import {Alert,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import {AppHeader} from "@/components/navigation/AppHeader";
import {cosharesApi} from "@/services/api";
import {hostedFlowService} from "@/services/hosted-flows";
import {restoreSession} from "@/services/auth";
import {colors,spacing} from "@/theme/tokens";

// Financial privacy entry point. Circle sharing is controlled per Circle by
// the server-authorized privacy settings; each Circle opens the same hosted
// personal-settings workflow the web uses, so mobile and web stay in sync.
export default function Privacy(){
 const identity=useQuery({queryKey:["session","current-user"],queryFn:restoreSession,staleTime:60_000});
 const dashboard=useQuery({queryKey:["v1",identity.data?.id,"dashboard"],queryFn:cosharesApi.dashboard,enabled:!!identity.data?.id});
 const [opening,setOpening]=useState("");
 const circles=dashboard.data?.dashboard.circles??[];
 const open=async(id:string)=>{if(opening)return;setOpening(id);try{await hostedFlowService.openCircleSettings(id,"personal");await dashboard.refetch();}catch(error){Alert.alert("Privacy settings unavailable",error instanceof Error?error.message:"CoShares could not open Circle privacy settings.");}finally{setOpening("");}};
 return <View style={s.root}><AppHeader/><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
  <Pressable accessibilityRole="button" onPress={()=>router.back()}><Text style={s.back}>‹ Settings</Text></Pressable>
  <Text style={s.eyebrow}>FINANCIAL PRIVACY</Text><Text style={s.title}>You choose what each Circle sees.</Text>
  <Text style={s.copy}>Sharing is set Circle by Circle: open holdings, position details, closed positions, cash balance, gain/loss, and performance. Changes save to the same CoShares record the web uses, so both stay in sync. Nothing is shared with a Circle unless its settings allow it.</Text>
  <Text style={s.section}>Your Circles</Text>
  {dashboard.isLoading?<View style={s.card}><Text style={s.cardCopy}>Loading your Circles…</Text></View>:dashboard.isError?<View style={s.card}><Text style={s.cardTitle}>Circles unavailable</Text><Text style={s.cardCopy}>Your Circles could not load. Pull back and try again.</Text><Pressable accessibilityRole="button" onPress={()=>void dashboard.refetch()} style={s.action}><Text style={s.actionText}>Try again</Text></Pressable></View>:circles.length?circles.map(circle=><View key={circle.id} style={s.card}><Text style={s.cardTitle}>{circle.displayName}</Text><Text style={s.cardCopy}>Role: {circle.roleInCircle}. Manage participating accounts and the six sharing categories for this Circle.</Text><Pressable accessibilityRole="button" disabled={!!opening} onPress={()=>void open(circle.id)} style={[s.action,!!opening&&s.disabled]}><Text style={s.actionText}>{opening===circle.id?"Opening…":"Manage sharing"}</Text></Pressable></View>):<View style={s.card}><Text style={s.cardTitle}>No Circles yet</Text><Text style={s.cardCopy}>When you join or create a Circle, its sharing controls will appear here. Until then, no Circle can see your financial information.</Text></View>}
  <View style={s.info}><Text style={s.infoTitle}>Clubs and Solo</Text><Text style={s.infoCopy}>Club records are visible to Club members under Club rules, and brokerage management is limited to Club admins. Your Solo portfolio is private to you unless you share it through a Circle's settings above.</Text></View>
  <View style={{height:32}}/></ScrollView></View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:colors.cream},content:{paddingHorizontal:spacing.lg,paddingTop:18},back:{color:colors.olive,fontSize:14,fontWeight:"800"},eyebrow:{color:colors.leaf,fontSize:10,fontWeight:"800",letterSpacing:1.8,marginTop:22},title:{marginTop:9,fontSize:32,lineHeight:39,fontWeight:"700",letterSpacing:-1,color:colors.deepForest},copy:{color:colors.muted,fontSize:14,lineHeight:21,marginTop:10},section:{color:colors.deepForest,fontSize:21,fontWeight:"800",marginTop:28,marginBottom:12},card:{borderRadius:24,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,padding:18,marginBottom:12},cardTitle:{color:colors.deepForest,fontSize:16,fontWeight:"800"},cardCopy:{color:colors.muted,fontSize:12,lineHeight:18,marginTop:6},action:{minHeight:47,borderRadius:15,backgroundColor:colors.olive,alignItems:"center",justifyContent:"center",marginTop:14},actionText:{color:colors.white,fontSize:13,fontWeight:"800"},disabled:{opacity:.6},info:{marginTop:14,borderRadius:24,backgroundColor:colors.deepForest,padding:20},infoTitle:{color:colors.cream,fontSize:16,fontWeight:"800"},infoCopy:{color:"#C2CABB",fontSize:12,lineHeight:19,marginTop:7}});
