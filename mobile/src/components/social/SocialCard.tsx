import {Image,Pressable,StyleSheet,Text,View} from "react-native";
import {useEffect,useState} from "react";
import type {SocialContentItem} from "../../models";
import {contentLabels,formatSocialDate} from "../../features/social/presentation";
import {colors} from "../../theme/tokens";
import {ReactionBar} from "./ReactionBar";
import {useQuery} from "@tanstack/react-query";
import {restoreSession} from "../../services/auth";
import {PhotoViewer} from "../feed/PhotoViewer";
import {closePhoto,openPhoto,type ViewerState} from "../../features/feed/feed-interactions";

export function SocialCard({item,saved,busy,onOpen,onToggleSave}:{item:SocialContentItem;saved:boolean;busy:boolean;onOpen:()=>void;onToggleSave:()=>void}){
 const identity=useQuery({queryKey:["session","current-user"],queryFn:restoreSession,staleTime:60_000});
 const poll=item.contentType==="community_poll";
 const [imageFailed,setImageFailed]=useState(false),[viewer,setViewer]=useState<ViewerState>(closePhoto());
 useEffect(()=>{if(item.imageUrl)void Image.prefetch(item.imageUrl).catch(()=>undefined);},[item.imageUrl]);
 return <><Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.title}`} onPress={onOpen} style={({pressed})=>[s.card,pressed&&s.pressed]}>
  <View style={s.top}><View style={s.badge}><Text style={s.badgeText}>{contentLabels[item.contentType].toUpperCase()}</Text></View>{item.ticker?<Text style={s.ticker}>{item.ticker}</Text>:null}<Text style={s.date}>{formatSocialDate(item.publishedAt)}</Text></View>
  {item.imageUrl&&!imageFailed?<Pressable accessibilityRole="imagebutton" accessibilityLabel={`Image for ${item.title}. Tap to view full screen`} hitSlop={8} pressRetentionOffset={28} onPress={event=>{event.stopPropagation();setViewer(openPhoto(item.imageUrl!,`Image for ${item.title}`));}}><Image source={{uri:item.imageUrl,cache:"force-cache"}} onError={()=>setImageFailed(true)} resizeMode="cover" accessibilityLabel={`Image for ${item.title}`} style={s.image}/></Pressable>:null}
  <Text style={s.title}>{item.title}</Text><Text numberOfLines={3} style={s.preview}>{item.feedPreview}</Text>
  {poll&&item.pollOptions.length?<View style={s.poll}>{item.pollOptions.slice(0,4).map(option=><View key={option} style={s.option}><Text numberOfLines={1} style={s.optionText}>{option}</Text></View>)}<Text style={s.pollNote}>Open to view this community poll</Text></View>:null}{identity.data?<ReactionBar contentId={item.id} userId={identity.data.id}/>:null}
  <View style={s.actions}><Text style={s.read}>Read article  →</Text><Pressable accessibilityRole="button" accessibilityLabel={saved?"Remove from saved":"Save article"} disabled={busy} hitSlop={12} onPress={event=>{event.stopPropagation();onToggleSave();}} style={s.save}><Text style={[s.saveText,saved&&s.saved]}>{busy?"…":saved?"Saved  ◆":"Save  ◇"}</Text></Pressable></View>
 </Pressable><PhotoViewer photo={viewer.photo} onClose={()=>setViewer(closePhoto())}/></>;
}
const s=StyleSheet.create({card:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,borderRadius:26,padding:20,shadowColor:colors.deepForest,shadowOffset:{width:0,height:10},shadowOpacity:.06,shadowRadius:20,elevation:2},pressed:{opacity:.82,transform:[{scale:.995}]},top:{flexDirection:"row",alignItems:"center",gap:8},badge:{backgroundColor:"#EDF4E8",borderRadius:999,paddingHorizontal:9,paddingVertical:6},badgeText:{color:colors.olive,fontSize:8,fontWeight:"900",letterSpacing:1.1},ticker:{color:colors.teal,fontSize:10,fontWeight:"900"},date:{marginLeft:"auto",color:colors.muted,fontSize:10},image:{width:"100%",height:180,borderRadius:18,marginTop:15,backgroundColor:colors.cream},title:{color:colors.deepForest,fontSize:22,lineHeight:27,fontWeight:"800",letterSpacing:-.45,marginTop:17},preview:{color:colors.muted,fontSize:14,lineHeight:21,marginTop:9},poll:{gap:7,marginTop:15},option:{borderWidth:1,borderColor:colors.border,borderRadius:13,paddingHorizontal:12,paddingVertical:9,backgroundColor:colors.cream},optionText:{color:colors.deepForest,fontSize:12,fontWeight:"600"},pollNote:{color:colors.muted,fontSize:9,marginTop:2},actions:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border,marginTop:18,paddingTop:15,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},read:{color:colors.olive,fontSize:12,fontWeight:"800"},save:{padding:5},saveText:{color:colors.muted,fontSize:12,fontWeight:"700"},saved:{color:colors.teal}});
