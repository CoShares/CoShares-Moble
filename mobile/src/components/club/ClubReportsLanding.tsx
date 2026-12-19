import {router} from "expo-router";
import {Pressable,StyleSheet,Text,View} from "react-native";
import {colors} from "@/theme/tokens";
import {useClubEnvironment} from "@/features/club/useClubEnvironment";

export function ClubReportsLanding({club}:{club:ReturnType<typeof useClubEnvironment>}){
 const environmentId=club.membership!.environmentId,availableCount=club.data.data?.reports.length??0;
 const openStudio=()=>router.push(`/environment/club/${encodeURIComponent(environmentId)}/reports/generate` as never);
 const openLibrary=()=>router.push(`/environment/club/${encodeURIComponent(environmentId)}/reports/library` as never);
 return <>
  <Pressable accessibilityRole="button" onPress={openStudio} style={({pressed})=>[s.hero,pressed&&s.pressed]}>
   <View style={s.spark}><Text style={s.sparkText}>✦</Text></View>
   <Text style={s.heroEye}>ON-DEMAND REPORTING</Text>
   <Text style={s.heroTitle}>Generate a fresh report</Text>
   <Text style={s.heroCopy}>Choose a Club report, period, members, and comparison. Every preview is rebuilt from the authorized Club reporting service.</Text>
  </Pressable>
  <Text style={s.heading}>Report access</Text>
  <ReportCard title="General Reports" copy="Club Summary · Contributions & Withdrawals · Member Capital & Allocation" tone="green" press={openStudio}/>
  <ReportCard title="Premium Advanced Reports" copy="Holdings & Realized Results · Member Annual Statements · CPA Prep Package" tone="gold" press={openStudio}/>
  {availableCount>0?<ReportCard title={`Available reports · ${availableCount}`} copy="Open completed report files returned by the Club reporting service." tone="teal" press={openLibrary}/>:null}
  <View style={s.current}><Text style={s.currentTitle}>Always current</Text><Text style={s.currentCopy}>Every preview is rebuilt from authorized Club Ledger reporting data. Missing or unreliable fields remain unavailable rather than being estimated.</Text></View>
 </>;
}

function ReportCard({title,copy,tone,press}:{title:string;copy:string;tone:"green"|"gold"|"teal";press:()=>void}){const color=tone==="gold"?"#D8BD7E":tone==="teal"?colors.teal:colors.leaf,background=tone==="gold"?"#F6F0DF":tone==="teal"?"#E7F3F0":"#EAF3E8";return <Pressable accessibilityRole="button" onPress={press} style={({pressed})=>[s.card,pressed&&s.pressed]}><View style={[s.icon,{backgroundColor:background}]}><View style={[s.dot,{backgroundColor:color}]}/></View><View style={s.cardBody}><Text style={s.cardTitle}>{title}</Text><Text style={s.cardCopy}>{copy}</Text></View><Text style={s.chevron}>›</Text></Pressable>}

const s=StyleSheet.create({hero:{minHeight:206,borderRadius:31,backgroundColor:colors.deepForest,padding:22,justifyContent:"flex-end",overflow:"hidden",marginBottom:30},pressed:{opacity:.76,transform:[{scale:.99}]},spark:{position:"absolute",right:22,top:20},sparkText:{color:colors.lime,fontSize:26},heroEye:{color:colors.sage,fontSize:9,fontWeight:"900",letterSpacing:1.7},heroTitle:{color:colors.cream,fontSize:27,lineHeight:34,fontWeight:"800",marginTop:9},heroCopy:{color:"#BFC8B8",fontSize:12,lineHeight:19,marginTop:8,maxWidth:315},heading:{color:colors.deepForest,fontSize:21,fontWeight:"800",marginBottom:14},card:{minHeight:92,borderRadius:24,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,flexDirection:"row",alignItems:"center",padding:14,marginBottom:12},icon:{width:52,height:52,borderRadius:17,alignItems:"center",justifyContent:"center"},dot:{width:14,height:14,borderRadius:7},cardBody:{flex:1,paddingHorizontal:14},cardTitle:{color:colors.deepForest,fontSize:15,fontWeight:"800"},cardCopy:{color:colors.muted,fontSize:10,lineHeight:15,marginTop:4},chevron:{color:colors.olive,fontSize:28,fontWeight:"300"},current:{borderRadius:27,backgroundColor:"#F1EFE5",padding:20,marginTop:10,marginBottom:10},currentTitle:{color:colors.deepForest,fontSize:16,fontWeight:"800"},currentCopy:{color:colors.muted,fontSize:11,lineHeight:18,marginTop:7}});
