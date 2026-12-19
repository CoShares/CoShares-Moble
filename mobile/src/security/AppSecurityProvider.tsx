import {router} from "expo-router";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {ActivityIndicator,AppState,Image,Pressable,StyleSheet,Text,View} from "react-native";
import {clearSession,subscribeToSession} from "@/services/auth";
import {loadAccessToken} from "@/adapters/base44/auth";
import {biometricUnlockEnabled,disableBiometricUnlock,verifyBiometricBinding} from "./device-security";
import {shouldAutoLock} from "./policy";
import {colors,spacing} from "@/theme/tokens";

type SecurityContextValue={enabled:boolean;locked:boolean;refresh:()=>Promise<void>;lock:()=>void;setEnabledState:(enabled:boolean)=>void};
const SecurityContext=createContext<SecurityContextValue|null>(null);
export function useAppSecurity(){const value=useContext(SecurityContext);if(!value)throw new Error("useAppSecurity must be used inside AppSecurityProvider");return value;}

export function AppSecurityProvider({children}:{children:ReactNode}){
  const [initializing,setInitializing]=useState(true),[enabled,setEnabled]=useState(false),[locked,setLocked]=useState(false),[covered,setCovered]=useState(AppState.currentState!=="active"),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const backgroundedAt=useRef<number|null>(null),autoUnlock=useRef(false),unlockAttempted=useRef(false);
  const refresh=useCallback(async()=>{const [preference,token]=await Promise.all([biometricUnlockEnabled(),loadAccessToken()]);setEnabled(preference);if(preference&&!!token){setLocked(true);autoUnlock.current=true;unlockAttempted.current=false;}else setLocked(false);setInitializing(false);},[]);
  useEffect(()=>{void refresh();return subscribeToSession(authenticated=>{if(!authenticated){setLocked(false);setEnabled(false);setError("");void disableBiometricUnlock();}});},[refresh]);
  useEffect(()=>{let previous=AppState.currentState;const subscription=AppState.addEventListener("change",state=>{if(state==="inactive"||state==="background"){setCovered(true);if(previous==="active")backgroundedAt.current=Date.now();}if(state==="active"){if(shouldAutoLock(enabled,backgroundedAt.current)){setLocked(true);autoUnlock.current=true;unlockAttempted.current=false;}backgroundedAt.current=null;setCovered(false);}previous=state;});return()=>subscription.remove();},[enabled]);
  const unlock=useCallback(async()=>{if(busy)return;setBusy(true);setError("");const result=await verifyBiometricBinding();if(result.success)setLocked(false);else if(result.invalidated){await disableBiometricUnlock();await clearSession();setEnabled(false);setLocked(false);router.replace("/welcome");}else setError(result.message);setBusy(false);},[busy]);
  useEffect(()=>{if(locked&&autoUnlock.current&&!unlockAttempted.current){unlockAttempted.current=true;autoUnlock.current=false;void unlock();}},[locked,unlock]);
  const lock=useCallback(()=>{if(!enabled)return;setError("");autoUnlock.current=false;unlockAttempted.current=true;setLocked(true);},[enabled]);
  const signOut=async()=>{setBusy(true);await disableBiometricUnlock();await clearSession();setEnabled(false);setLocked(false);setBusy(false);router.replace("/welcome");};
  const context={enabled,locked,refresh,lock,setEnabledState:setEnabled};
  return <SecurityContext.Provider value={context}><View style={styles.root}>{children}{initializing?<View style={styles.cover}><ActivityIndicator color={colors.leaf}/></View>:null}{covered&&!locked?<PrivacyCover/>:null}{locked?<View accessibilityViewIsModal style={styles.cover}><Image source={require("../../assets/coshares-mark.png")} style={styles.logo}/><Text style={styles.eyebrow}>PRIVATE BY DESIGN</Text><Text style={styles.title}>CoShares is locked.</Text><Text style={styles.copy}>Unlock to return to your investments and communities.</Text>{error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}<Pressable disabled={busy} accessibilityRole="button" onPress={()=>void unlock()} style={[styles.primary,busy&&styles.disabled]}><Text style={styles.primaryText}>{busy?"Verifying…":"Unlock CoShares"}</Text></Pressable><Pressable disabled={busy} accessibilityRole="button" onPress={()=>void signOut()} style={styles.secondary}><Text style={styles.secondaryText}>Sign out securely</Text></Pressable></View>:null}</View></SecurityContext.Provider>;
}
function PrivacyCover(){return <View accessibilityLabel="CoShares content hidden" style={styles.cover}><Image source={require("../../assets/coshares-mark.png")} style={styles.logo}/><Text style={styles.title}>CoShares</Text><Text style={styles.copy}>Your private information is hidden.</Text></View>}
const styles=StyleSheet.create({root:{flex:1},cover:{...StyleSheet.absoluteFillObject,zIndex:9999,elevation:9999,backgroundColor:colors.cream,alignItems:"center",justifyContent:"center",padding:spacing.xl},logo:{width:68,height:68,marginBottom:24},eyebrow:{color:colors.leaf,fontSize:10,fontWeight:"900",letterSpacing:1.8},title:{color:colors.deepForest,fontSize:32,fontWeight:"700",letterSpacing:-.8,textAlign:"center",marginTop:8},copy:{color:colors.muted,fontSize:14,lineHeight:21,textAlign:"center",maxWidth:310,marginTop:10,marginBottom:24},error:{color:colors.danger,fontSize:12,lineHeight:18,textAlign:"center",maxWidth:310,marginBottom:14},primary:{minWidth:250,minHeight:55,borderRadius:20,backgroundColor:colors.deepForest,alignItems:"center",justifyContent:"center",paddingHorizontal:24},primaryText:{color:colors.cream,fontSize:15,fontWeight:"800"},secondary:{padding:18},secondaryText:{color:colors.olive,fontSize:13,fontWeight:"800"},disabled:{opacity:.6}});
