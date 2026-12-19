import {router} from "expo-router";
import {Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import {AppHeader} from "@/components/navigation/AppHeader";
import {colors,spacing} from "@/theme/tokens";

// Honest state screen: report/block need a Base44 moderation service that
// does not exist yet (Base44 Prompt 6). Nothing here pretends to work.
export default function SocialSafety(){
 return <View style={s.root}><AppHeader/><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
  <Pressable accessibilityRole="button" onPress={()=>router.back()}><Text style={s.back}>‹ Settings</Text></Pressable>
  <Text style={s.eyebrow}>SOCIAL SAFETY</Text><Text style={s.title}>Report and block are not live yet.</Text>
  <Text style={s.copy}>CoShares still needs to add the server service that receives reports, blocks members, and hides blocked members' posts. Until that service exists, the app will not show buttons that look like they work but do nothing.</Text>
  <Text style={s.section}>What works today</Text>
  <View style={s.card}><Text style={s.cardTitle}>Read, react, and save</Text><Text style={s.cardCopy}>Published Social content can be read, reacted to, and saved from the Social tab. Saved articles stay in your Saved tab.</Text><Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/social")} style={s.action}><Text style={s.actionText}>Open Social</Text></Pressable></View>
  <View style={s.card}><Text style={s.cardTitle}>Your financial privacy</Text><Text style={s.cardCopy}>What Circles can see about your accounts and performance is controlled by your sharing settings, and those controls are live now.</Text><Pressable accessibilityRole="button" onPress={()=>router.push("/privacy")} style={s.action}><Text style={s.actionText}>Manage sharing</Text></Pressable></View>
  <View style={s.info}><Text style={s.infoTitle}>Coming with the safety service</Text><Text style={s.infoCopy}>Report a post, block a member, and have blocked members' posts stop showing for you. This screen will gain those controls when the service is ready — no app update trickery, and no fake success messages in the meantime.</Text></View>
  <View style={{height:32}}/></ScrollView></View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:colors.cream},content:{paddingHorizontal:spacing.lg,paddingTop:18},back:{color:colors.olive,fontSize:14,fontWeight:"800"},eyebrow:{color:colors.leaf,fontSize:10,fontWeight:"800",letterSpacing:1.8,marginTop:22},title:{marginTop:9,fontSize:32,lineHeight:39,fontWeight:"700",letterSpacing:-1,color:colors.deepForest},copy:{color:colors.muted,fontSize:14,lineHeight:21,marginTop:10},section:{color:colors.deepForest,fontSize:21,fontWeight:"800",marginTop:28,marginBottom:12},card:{borderRadius:24,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,padding:18,marginBottom:12},cardTitle:{color:colors.deepForest,fontSize:16,fontWeight:"800"},cardCopy:{color:colors.muted,fontSize:12,lineHeight:18,marginTop:6},action:{minHeight:47,borderRadius:15,backgroundColor:colors.olive,alignItems:"center",justifyContent:"center",marginTop:14},actionText:{color:colors.white,fontSize:13,fontWeight:"800"},info:{marginTop:14,borderRadius:24,backgroundColor:colors.deepForest,padding:20},infoTitle:{color:colors.cream,fontSize:16,fontWeight:"800"},infoCopy:{color:"#C2CABB",fontSize:12,lineHeight:19,marginTop:7}});
