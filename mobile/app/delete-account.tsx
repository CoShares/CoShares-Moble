import {router} from "expo-router";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useState} from "react";
import {ActivityIndicator,Alert,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {AppHeader} from "@/components/navigation/AppHeader";
import {cosharesApi} from "@/services/api";
import {clearSession} from "@/services/auth";
import {colors,spacing} from "@/theme/tokens";

// Native account deletion, wired to the same server workflow as the web
// Platform Ops Deletions tab (mobileManageAccountDeletion). The server
// checks every Club/Circle/Community/Organization role, blocks on sole
// admins until a nominee accepts, transfers creator/billing ownership,
// closes empty groups, cancels Elite, ends sponsorships, holds pending
// withdrawals or past-due billing, then revokes access and marks the Solo
// Ledger Deleted. Nothing is deleted or simulated on the device.
export default function DeleteAccount(){
 const client=useQueryClient();
 const status=useQuery({queryKey:["v1","account-deletion"],queryFn:cosharesApi.accountDeletionStatus,retry:false});
 const [confirmation,setConfirmation]=useState(""),[notice,setNotice]=useState("");
 const data=status.data;
 const act=useMutation({mutationFn:(input:Parameters<typeof cosharesApi.manageAccountDeletion>[0])=>cosharesApi.manageAccountDeletion(input),onSuccess:async result=>{
  if(result.error){setNotice(result.error.message);return;}
  if(result.state==="deleted"||result.status?.state==="deleted"){await clearSession();return;}
  setNotice(result.message||"Updated. CoShares will keep this screen current as each step completes.");
  await client.invalidateQueries({queryKey:["v1","account-deletion"]});
 },onError:(error:Error)=>setNotice(error.message)});
 const soleAdminGroups=(data?.groups??[]).filter(group=>group.soleAdmin);
 const canConfirm=Boolean(data?.supported&&data.state==="eligible"&&confirmation.trim().toUpperCase()==="DELETE"&&!act.isPending);
 const confirm=()=>Alert.alert("Delete your CoShares account?","This starts the final server workflow: ownership transfers, Elite cancellation, access revocation, and personal-data removal. Contributions, ledger entries, ownership snapshots, and purchases stay in the records as required. This cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Delete account",style:"destructive",onPress:()=>act.mutate({action:"confirmDeletion",confirmation:"DELETE"})}]);
 return <View style={s.root}><AppHeader/><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
  <Pressable accessibilityRole="button" accessibilityLabel="Back to Profile and Settings" onPress={()=>router.back()}><Text style={s.back}>‹ Settings</Text></Pressable>
  <Text style={s.eyebrow}>DELETE ACCOUNT</Text><Text style={s.title}>Close your account, in the app.</Text>
  <Text style={s.copy}>Deletion runs through the same audited CoShares workflow as the web. We check every group you lead, transfer ownership where needed, cancel Elite, and only then revoke access and remove personal data. Financial ledger records that must be kept stay untouched.</Text>
  {status.isLoading?<View style={s.card}><ActivityIndicator color={colors.teal}/><Text style={s.cardCopy}>Checking your account…</Text></View>
  :status.isError||!data?.supported?<View style={s.card}><Text style={s.cardTitle}>Deletion service is connecting</Text><Text style={s.cardCopy}>{data?.unavailableReason||"The mobile deletion service has not answered yet. Your account has not been changed. Try again in a moment — deletion stays available here, in the app, once the service responds."}</Text><Pressable accessibilityRole="button" onPress={()=>void status.refetch()} style={s.action}><Text style={s.actionText}>Check again</Text></Pressable></View>
  :<>
   {data.blockers.length?<><Text style={s.section}>Before you can delete</Text>{data.blockers.map((blocker,index)=><View key={`${blocker.code}-${index}`} style={s.card}><Text style={s.cardTitle}>{blocker.groupName||"Action needed"}</Text><Text style={s.cardCopy}>{blocker.message}</Text></View>)}</>:null}
   {soleAdminGroups.map(group=><View key={group.id} style={s.card}><Text style={s.cardTitle}>Choose who takes over {group.name||"your group"}</Text><Text style={s.cardCopy}>You are the only admin. Pick a member to invite as the new owner; deletion stays blocked until they accept.</Text>{group.nominees.length?group.nominees.map(nominee=><Pressable key={nominee.userId} accessibilityRole="button" disabled={act.isPending} onPress={()=>act.mutate({action:"nominate",groupId:group.id,nomineeUserId:nominee.userId})} style={s.nominee}><Text style={s.nomineeName}>{nominee.name}</Text>{nominee.email?<Text style={s.cardCopy}>{nominee.email}</Text>:null}<Text style={s.nomineeAction}>Invite to take over</Text></Pressable>):<Text style={s.cardCopy}>No eligible members were returned for this group yet.</Text>}</View>)}
   {data.state==="awaiting_nominee"?<View style={s.card}><Text style={s.cardTitle}>Waiting on your nominee</Text><Text style={s.cardCopy}>We emailed your chosen member an invite to accept ownership. Deletion continues automatically once they accept; you can cancel below any time before then.</Text></View>:null}
   {data.holds.map((hold,index)=><View key={`${hold.code}-${index}`} style={s.card}><Text style={s.cardTitle}>On hold</Text><Text style={s.cardCopy}>{hold.message}</Text></View>)}
   {data.identityVerification.required&&!data.identityVerification.verified?<View style={s.card}><Text style={s.cardTitle}>Verify it's you</Text><Text style={s.cardCopy}>For your protection, confirm your identity before the final step.</Text><Pressable accessibilityRole="button" disabled={act.isPending} onPress={()=>act.mutate({action:"verifyIdentity"})} style={s.action}><Text style={s.actionText}>Verify identity</Text></Pressable></View>:null}
   <Text style={s.section}>Final step</Text>
   <View style={s.card}><Text style={s.cardCopy}>Type DELETE to enable the button. {data.state!=="eligible"?"It unlocks once every blocker above is resolved.":""}</Text>
   <TextInput accessibilityLabel="Type DELETE to confirm" autoCapitalize="characters" autoCorrect={false} value={confirmation} onChangeText={setConfirmation} placeholder="DELETE" placeholderTextColor={colors.muted} style={s.input}/>
   <Pressable accessibilityRole="button" accessibilityState={{disabled:!canConfirm}} disabled={!canConfirm} onPress={confirm} style={[s.danger,!canConfirm&&s.disabled]}><Text style={s.dangerText}>{act.isPending?"Working…":"Delete my account"}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={act.isPending} onPress={()=>act.mutate({action:"cancelDeletion"})} style={s.action}><Text style={s.actionText}>Cancel deletion request</Text></Pressable></View>
  </>}
  {notice?<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>:null}
  <View style={{height:32}}/></ScrollView></View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:colors.cream},content:{paddingHorizontal:spacing.lg,paddingTop:18},back:{color:colors.olive,fontSize:14,fontWeight:"800"},eyebrow:{color:colors.leaf,fontSize:10,fontWeight:"800",letterSpacing:1.8,marginTop:22},title:{marginTop:9,fontSize:32,lineHeight:39,fontWeight:"700",letterSpacing:-1,color:colors.deepForest},copy:{color:colors.muted,fontSize:14,lineHeight:21,marginTop:10},section:{color:colors.deepForest,fontSize:21,fontWeight:"800",marginTop:28,marginBottom:12},card:{borderRadius:24,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,padding:18,marginBottom:12,marginTop:12},cardTitle:{color:colors.deepForest,fontSize:16,fontWeight:"800"},cardCopy:{color:colors.muted,fontSize:12,lineHeight:18,marginTop:6},action:{minHeight:47,borderRadius:15,backgroundColor:colors.olive,alignItems:"center",justifyContent:"center",marginTop:14},actionText:{color:colors.white,fontSize:13,fontWeight:"800"},danger:{minHeight:50,borderRadius:15,backgroundColor:"#8C2D23",alignItems:"center",justifyContent:"center",marginTop:14},dangerText:{color:colors.white,fontSize:13,fontWeight:"800"},disabled:{opacity:.45},input:{minHeight:48,borderRadius:14,borderWidth:1,borderColor:colors.border,paddingHorizontal:14,color:colors.deepForest,backgroundColor:"#FCFCF8",marginTop:12,fontWeight:"800",letterSpacing:2},nominee:{borderWidth:1,borderColor:colors.border,borderRadius:16,padding:14,marginTop:10},nomineeName:{color:colors.deepForest,fontSize:14,fontWeight:"800"},nomineeAction:{color:colors.teal,fontSize:11,fontWeight:"800",marginTop:6},notice:{color:colors.olive,fontSize:12,lineHeight:18,textAlign:"center",marginTop:16}});
