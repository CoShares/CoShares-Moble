import {memo,useMemo} from "react";
import {Alert,Linking,Platform,ScrollView,StyleSheet,Text,View} from "react-native";
import {parseCoachMarkdown,parseInline,safeMarkdownUrl,type Inline} from "../../features/solo/coach-markdown";
import {colors} from "../../theme/tokens";

function openLink(value:string){
 const url=safeMarkdownUrl(value);if(!url)return;
 Alert.alert("Open external link?",url,[{text:"Cancel",style:"cancel"},{text:"Open",onPress:()=>{void Linking.openURL(url).catch(()=>Alert.alert("Link unavailable","This link could not be opened."));}}]);
}
function inline(nodes:Inline[]):React.ReactNode[]{return nodes.map((node,i)=>{
 if(node.kind==="text")return node.text;
 if(node.kind==="code")return <Text key={i} style={s.inlineCode}>{node.text}</Text>;
 if(node.kind==="link")return <Text key={i} accessibilityRole="link" style={s.link} onPress={()=>openLink(node.url)}>{inline(node.children)}</Text>;
 return <Text key={i} style={node.kind==="bold"?s.bold:node.kind==="italic"?s.italic:s.strike}>{inline(node.children)}</Text>;
});}
const Rich=({text}:{text:string})=><>{inline(parseInline(text))}</>;

export const CoachMarkdown=memo(function CoachMarkdown({content}:{content:string}){
 const blocks=useMemo(()=>parseCoachMarkdown(content),[content]);
 return <View style={s.body}>{blocks.map((block,i)=>{
  if(block.kind==="rule")return <View key={i} style={s.rule}/>;
  if(block.kind==="table"){
   const columns=Math.max(block.headers.length,...block.rows.map(row=>row.length));
   return <View key={i} style={s.tableFrame}><Text style={s.hint}>Swipe table to see all columns →</Text><ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator accessibilityLabel="Conversation table. Scroll horizontally for more columns."><View>
    <View style={[s.tableRow,s.tableHeader]}>{Array.from({length:columns},(_,c)=><Text key={c} selectable accessibilityRole="header" style={[s.cell,s.bold,{textAlign:block.align[c]||"left"}]}><Rich text={block.headers[c]||""}/></Text>)}</View>
    {block.rows.map((row,r)=><View key={r} style={[s.tableRow,r%2===1&&s.alternate]}>{Array.from({length:columns},(_,c)=><Text key={c} selectable style={[s.cell,{textAlign:block.align[c]||"left"}]}><Rich text={row[c]||""}/></Text>)}</View>)}
   </View></ScrollView></View>;
  }
  if(block.kind==="code")return <View key={i} style={s.codeFrame}>{block.language?<Text style={s.hint}>{block.language}</Text>:null}<ScrollView horizontal nestedScrollEnabled><Text selectable style={s.code}>{block.text}</Text></ScrollView></View>;
  if(block.kind==="list")return <View key={i} style={[s.list,{paddingLeft:block.indent*5}]}><Text style={[s.text,s.marker]}>{block.marker}</Text><Text selectable style={[s.text,s.listText]}><Rich text={block.text}/></Text></View>;
  return <Text key={i} selectable accessibilityRole={block.kind==="heading"?"header":undefined} style={[s.text,block.kind==="heading"&&[s.heading,{fontSize:block.level===1?23:block.level===2?20:17}],block.kind==="quote"&&s.quote]}><Rich text={block.text}/></Text>;
 })}</View>;
});
const mono=Platform.OS==="ios"?"Menlo":"monospace";
const s=StyleSheet.create({
 body:{alignSelf:"stretch",gap:12,minWidth:0},text:{color:colors.deepForest,fontSize:15,lineHeight:24},heading:{fontWeight:"700",lineHeight:29,marginTop:8},bold:{fontWeight:"700"},italic:{fontStyle:"italic"},strike:{textDecorationLine:"line-through"},inlineCode:{fontFamily:mono,backgroundColor:"#EDF2E6",fontSize:13},link:{color:colors.olive,textDecorationLine:"underline"},rule:{height:1,backgroundColor:colors.border,marginVertical:8},quote:{borderLeftWidth:3,borderLeftColor:colors.sage,paddingLeft:14,color:colors.muted},list:{flexDirection:"row",gap:8},marker:{minWidth:20},listText:{flex:1},tableFrame:{borderWidth:1,borderColor:colors.border,borderRadius:14,overflow:"hidden",backgroundColor:colors.white},hint:{fontSize:10,lineHeight:16,color:colors.muted,paddingHorizontal:12,paddingVertical:8},tableRow:{flexDirection:"row",borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border},tableHeader:{backgroundColor:"#EDF2E6"},alternate:{backgroundColor:colors.cream},cell:{width:156,padding:12,fontSize:13,lineHeight:21,color:colors.deepForest,fontVariant:["tabular-nums"]},codeFrame:{backgroundColor:"#EDF2E6",borderRadius:12,paddingBottom:12},code:{fontFamily:mono,fontSize:12,lineHeight:20,color:colors.deepForest,padding:12}
});
