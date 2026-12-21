import { router } from "expo-router";
import { ReactNode, useEffect, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SoloArea, soloAreas, soloAreaRoutes } from "@/features/solo/placeholder";
import { colors, spacing } from "@/theme/tokens";
import { useActivityView } from "@/services/useActivityView";

export function SoloShell({ active, eyebrow, title, copy, children, composer, focused=false, onBack, backLabel="Return to Dashboard" }: { active: SoloArea; eyebrow: string; title: string; copy?: string; children: ReactNode; composer?: ReactNode; focused?: boolean; onBack?:()=>void; backLabel?:string }) {
  useActivityView({action:"solo_viewed",environmentType:"solo",details:{area:active}});
  const [keyboardOpen,setKeyboardOpen]=useState(false);
  useEffect(()=>{if(!composer)return;const show=Keyboard.addListener("keyboardDidShow",()=>setKeyboardOpen(true));const hide=Keyboard.addListener("keyboardDidHide",()=>setKeyboardOpen(false));return()=>{show.remove();hide.remove();};},[!!composer]);
  return <View style={styles.root}><SafeAreaView edges={["top"]} style={styles.safe}><View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack??(() => router.replace("/(tabs)"))} style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}><Text style={styles.back}>‹</Text></Pressable>
    <View style={styles.headerCenter}><Text style={styles.headerTitle}>My Portfolio</Text><Text style={styles.private}>PRIVATE SOLO SPACE</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Open portfolio settings" onPress={() => router.push("/solo/portfolio-settings")} style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}><Text style={styles.settings}>••</Text></Pressable>
  </View></SafeAreaView>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":"height"} enabled={!!composer}>
  {focused?<View style={{flex:1,paddingHorizontal:spacing.lg,paddingTop:12}}>{children}</View>:<ScrollView style={{flex:1}} contentContainerStyle={[styles.content,composer?{paddingTop:12,paddingBottom:20,flexGrow:1}:null]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>{!composer?<><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.title}>{title}</Text>{copy ? <Text style={styles.copy}>{copy}</Text> : null}</>:null}{children}</ScrollView>}
  <SafeAreaView edges={focused&&!keyboardOpen?["bottom"]:[]}>{composer}</SafeAreaView>
  {!focused&&(!composer||!keyboardOpen)?<SafeAreaView edges={["bottom"]} style={[styles.navSafe,composer?{position:"relative"}:null]}><View style={styles.nav}>{soloAreas.map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: item.key === active }} onPress={() => router.replace(soloAreaRoutes[item.key])} style={({ pressed }) => [styles.navItem, item.key === active && styles.navItemActive, pressed && styles.pressed]}><Text style={[styles.navGlyph, item.key === active && styles.navTextActive]}>{item.glyph}</Text><Text style={[styles.navLabel, item.key === active && styles.navTextActive]}>{item.label}</Text></Pressable>)}</View></SafeAreaView>:null}
  </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:colors.cream},safe:{backgroundColor:colors.cream,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:"rgba(40,54,24,0.08)"},header:{height:68,paddingHorizontal:spacing.lg,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},roundButton:{width:42,height:42,borderRadius:21,alignItems:"center",justifyContent:"center",backgroundColor:colors.white,borderWidth:1,borderColor:colors.border},pressed:{opacity:.7,transform:[{scale:.98}]},back:{color:colors.deepForest,fontSize:32,lineHeight:34,fontWeight:"300",marginTop:-3},settings:{color:colors.deepForest,fontSize:15,fontWeight:"900",letterSpacing:1},headerCenter:{alignItems:"center"},headerTitle:{color:colors.deepForest,fontSize:16,fontWeight:"800"},private:{color:colors.leaf,fontSize:7,fontWeight:"900",letterSpacing:1.25,marginTop:3},content:{paddingHorizontal:spacing.lg,paddingTop:28,paddingBottom:124},eyebrow:{color:colors.leaf,fontSize:10,fontWeight:"900",letterSpacing:1.7},title:{color:colors.deepForest,fontSize:36,lineHeight:42,fontWeight:"700",letterSpacing:-1.1,marginTop:8},copy:{color:colors.muted,fontSize:14,lineHeight:22,marginTop:9,maxWidth:350},navSafe:{position:"absolute",left:0,right:0,bottom:0,backgroundColor:"rgba(255,255,255,0.98)",borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},nav:{height:72,flexDirection:"row",paddingHorizontal:10,paddingTop:8},navItem:{flex:1,borderRadius:18,alignItems:"center",justifyContent:"center",gap:3},navItemActive:{backgroundColor:"#F0F5E9"},navGlyph:{color:"#92978E",fontSize:18,fontWeight:"700"},navLabel:{color:"#92978E",fontSize:10,fontWeight:"700"},navTextActive:{color:colors.forest}
});
