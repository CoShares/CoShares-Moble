import {useMemo,useState} from "react";
import { keyboardDoneProps } from "@/components/sheet/CoSharesSheet";
import { CoSharesSheet } from "@/components/sheet/CoSharesSheet";
import {FlatList,Pressable,StyleSheet,Text,TextInput,View, Keyboard} from "react-native";
import {SafeAreaView,useSafeAreaInsets} from "react-native-safe-area-context";
import {useActivityView} from "@/services/useActivityView";
import {CLOSED_DATE_PRESETS,CLOSED_FILTER_LADDER,CLOSED_SORTS,closedFiltersActive,closedPositionCounts,closedPositionMembers,filterClosedPositions,resetClosedFilters,type CircleClosedPosition,type ClosedFilterSection,type ClosedFilterState} from "@/features/circle/closed-positions";
import {colors,spacing} from "@/theme/tokens";

const money=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);
const signedMoney=(value:number)=>`${value>0?"+":""}${money(value)}`;
const dateLabel=(value:string|null|undefined)=>{if(!value)return "";const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleDateString();};

// Batch 8: expand target for Shared closed positions (240 rows inline was a
// nested scroll trap). Full-screen modal over the already privacy-gated
// rows the hub passes in; FlatList virtualizes, counts track the filters.
// Batch 9 fix 3: luxury restyle to match Circle Home (ivory ground, forest
// accents, soft white cards) and a fixed filter ladder — Member, Result,
// Date range, Sort by — rendered from CLOSED_FILTER_LADDER. Chip rows wrap
// inside the filter card instead of scrolling sideways, so no chip is ever
// clipped or overlapped at the screen edge. The card rides in the list
// header so it scrolls away while browsing; title counts and search stay
// pinned above the list.
export function ClosedPositionsModal({visible,rows,close}:{visible:boolean;rows:CircleClosedPosition[];close:()=>void}){
 // Batch 10 fix 1: a fullScreen Modal can report zero top inset on its
 // first presentation, which put the exit button behind the battery icon
 // (Derrick, Dec 21). Read insets from the provider (outside the modal,
 // always correct) and floor the top padding so the header clears the
 // status bar on every open, inset or not.
 const insets=useSafeAreaInsets();
 useActivityView(visible?{action:"closed_positions_viewed",environmentType:"circle"}:null);
 const [filters,setFilters]=useState<ClosedFilterState>(resetClosedFilters);
 const patch=(next:Partial<ClosedFilterState>)=>setFilters(current=>({...current,...next}));
 const reset=()=>setFilters(resetClosedFilters());
 const active=closedFiltersActive(filters);
 const members=useMemo(()=>closedPositionMembers(rows),[rows]);
 const filtered=useMemo(()=>filterClosedPositions(rows,filters),[rows,filters]);
 const counts=useMemo(()=>closedPositionCounts(filtered),[filtered]),allCounts=useMemo(()=>closedPositionCounts(rows),[rows]);
 const customInvalid=filters.preset==="custom"&&(!filters.customStart||!filters.customEnd||filters.customStart>filters.customEnd);
 const chip=(label:string,selected:boolean,onPress:()=>void)=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}} onPress={onPress} style={[s.chip,selected&&s.chipOn]}><Text style={[s.chipText,selected&&s.chipTextOn]}>{label}</Text></Pressable>;
 const chipsFor=(section:ClosedFilterSection)=>{
  if(section==="member")return [chip("All members",filters.memberId==="all",()=>patch({memberId:"all"})),...members.map(member=>chip(member.name,filters.memberId===member.id,()=>patch({memberId:member.id})))];
  if(section==="outcome")return [chip(`All · ${allCounts.total}`,filters.outcome==="all",()=>patch({outcome:"all"})),chip(`Winners · ${allCounts.winners}`,filters.outcome==="winners",()=>patch({outcome:"winners"})),chip(`Losers · ${allCounts.losers}`,filters.outcome==="losers",()=>patch({outcome:"losers"}))];
  if(section==="date")return CLOSED_DATE_PRESETS.map(item=>chip(item.label,filters.preset===item.id,()=>patch({preset:item.id})));
  return CLOSED_SORTS.map(item=>chip(item.label,filters.sort===item.id,()=>patch({sort:item.id})));
 };
 return <CoSharesSheet visible={visible} onClose={close} height="100%" maxHeight="100%" sheetStyle={{paddingHorizontal:0,paddingTop:0,borderTopLeftRadius:0,borderTopRightRadius:0}} contentStyle={{flex:1}}><SafeAreaView edges={["left","right","bottom"]} style={[s.safe,{paddingTop:Math.max(insets.top,54)}]}>
  <View style={s.header}><View style={{flex:1}}><Text style={s.eye}>SHARED CLOSED POSITIONS</Text><Text style={s.title}>{counts.total} of {allCounts.total} positions</Text><Text style={s.sub}>{counts.winners} winners · {counts.losers} losers{counts.unclassified?` · ${counts.unclassified} without shared gain/loss`:""}</Text><View style={s.rule}/></View><Pressable accessibilityLabel="Close closed positions" onPress={close} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
  <TextInput returnKeyType="search" onSubmitEditing={()=>Keyboard.dismiss()} accessibilityLabel="Search closed positions by ticker" value={filters.query} onChangeText={query=>patch({query})} autoCapitalize="characters" placeholder="Search ticker or member" placeholderTextColor={colors.muted} style={s.search}/>
  <FlatList data={filtered} keyExtractor={(item,index)=>`${item.member_id}-${item.position_key}-${index}`} initialNumToRender={15} maxToRenderPerBatch={20} windowSize={9} removeClippedSubviews contentContainerStyle={s.list}
   ListHeaderComponent={<View style={s.card}>
   <View style={s.cardHead}><Text style={s.cardTitle}>Refine</Text>{active?<Pressable accessibilityRole="button" accessibilityLabel="Reset closed position filters" onPress={reset} style={s.reset}><Text style={s.resetText}>Reset filters</Text></Pressable>:null}</View>
   {CLOSED_FILTER_LADDER.map((section,index)=><View key={section.id} style={[s.section,index>0&&s.sectionRule]}>
    <Text accessibilityRole="header" style={s.sectionLabel}>{section.label}</Text>
    <View style={s.wrap}>{chipsFor(section.id)}</View>
    {section.id==="date"&&filters.preset==="custom"?<View style={s.custom}><TextInput keyboardType="numbers-and-punctuation" returnKeyType="done" {...keyboardDoneProps} accessibilityLabel="Closed positions start date" value={filters.customStart} onChangeText={customStart=>patch({customStart})} placeholder="Start · YYYY-MM-DD" placeholderTextColor={colors.muted} style={s.dateInput}/><TextInput keyboardType="numbers-and-punctuation" returnKeyType="done" {...keyboardDoneProps} accessibilityLabel="Closed positions end date" value={filters.customEnd} onChangeText={customEnd=>patch({customEnd})} placeholder="End · YYYY-MM-DD" placeholderTextColor={colors.muted} style={s.dateInput}/></View>:null}
    {section.id==="date"&&customInvalid?<Text style={s.note}>Enter a valid start and end date to filter by close date.</Text>:null}
   </View>)}
  </View>}
   ListEmptyComponent={<View style={s.emptyCard}><Text style={s.empty}>No shared closed positions match these filters. Only positions members share under Closed Positions appear here.</Text>{active?<Pressable accessibilityRole="button" accessibilityLabel="Reset closed position filters" onPress={reset} style={s.emptyReset}><Text style={s.emptyResetText}>Reset filters</Text></Pressable>:null}</View>}
   renderItem={({item})=><View style={s.item}><View style={{flex:1}}><Text style={s.symbol}>{item.symbol||"Closed position"}</Text>{item.member_name?<Text style={s.member}>{item.member_name}</Text>:null}<Text style={s.meta}>{[item.asset_type,item.close_date?`Closed ${dateLabel(item.close_date)}`:"",item.quantity!=null?`${item.quantity.toLocaleString()} shares`:"",item.cost_basis!=null?`Cost ${money(item.cost_basis)}`:"",item.proceeds!=null?`Proceeds ${money(item.proceeds)}`:""].filter(Boolean).join(" · ")}</Text></View><View style={s.values}>{item.total_gain_loss!=null?<Text style={[s.gain,item.total_gain_loss<0&&s.loss]}>{signedMoney(item.total_gain_loss)}</Text>:null}{item.return_pct!=null?<Text style={[s.returnPct,item.return_pct<0&&s.loss]}>{item.return_pct>0?"+":""}{item.return_pct.toFixed(2)}%</Text>:null}{item.total_gain_loss==null&&item.return_pct==null?<Text style={s.notShared}>Gain not shared</Text>:null}</View></View>}/>
 </SafeAreaView></CoSharesSheet>;
}

const shadow={shadowColor:colors.deepForest,shadowOpacity:.04,shadowRadius:12,shadowOffset:{width:0,height:6}} as const;
const s=StyleSheet.create({safe:{flex:1,backgroundColor:colors.cream,paddingHorizontal:22},header:{flexDirection:"row",alignItems:"flex-start",paddingTop:18,gap:12},eye:{color:colors.teal,fontSize:9,fontWeight:"900",letterSpacing:1.5},title:{color:colors.deepForest,fontSize:30,fontWeight:"700",letterSpacing:-.3,marginTop:6},sub:{color:colors.muted,fontSize:12,lineHeight:18,marginTop:6},rule:{width:44,height:3,borderRadius:2,backgroundColor:colors.champagne,marginTop:14},close:{width:44,height:44,borderRadius:22,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,alignItems:"center",justifyContent:"center",...shadow},closeText:{color:colors.deepForest,fontSize:22},search:{minHeight:52,borderRadius:17,borderWidth:1,borderColor:colors.border,paddingHorizontal:spacing.md,color:colors.deepForest,fontSize:14,backgroundColor:colors.white,marginTop:spacing.md,...shadow},card:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,borderRadius:26,paddingHorizontal:18,paddingBottom:18,marginBottom:14,...shadow},cardHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",minHeight:34,marginTop:14},cardTitle:{color:colors.deepForest,fontSize:15,fontWeight:"800"},reset:{minHeight:34,borderRadius:17,borderWidth:1,borderColor:colors.border,backgroundColor:colors.cream,paddingHorizontal:14,alignItems:"center",justifyContent:"center"},resetText:{color:colors.olive,fontSize:11,fontWeight:"800"},section:{marginTop:spacing.md},sectionRule:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border,paddingTop:spacing.md},sectionLabel:{color:colors.olive,fontSize:9,fontWeight:"900",letterSpacing:1.4,textTransform:"uppercase"},wrap:{flexDirection:"row",flexWrap:"wrap",gap:spacing.sm,marginTop:10},chip:{minHeight:38,borderRadius:19,borderWidth:1,borderColor:colors.border,backgroundColor:colors.cream,paddingHorizontal:15,alignItems:"center",justifyContent:"center"},chipOn:{backgroundColor:colors.forest,borderColor:colors.forest},chipText:{color:colors.olive,fontSize:12,fontWeight:"700"},chipTextOn:{color:colors.cream},custom:{flexDirection:"row",gap:spacing.sm,marginTop:10},dateInput:{flex:1,minHeight:48,borderRadius:15,borderWidth:1,borderColor:colors.border,paddingHorizontal:13,color:colors.deepForest,fontSize:13,backgroundColor:colors.cream},note:{color:colors.muted,fontSize:11,lineHeight:16,marginTop:spacing.sm},list:{paddingTop:spacing.md,paddingBottom:34},emptyCard:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,borderRadius:22,padding:22,alignItems:"center",...shadow},empty:{color:colors.muted,fontSize:12,lineHeight:19,textAlign:"center"},emptyReset:{minHeight:42,borderRadius:21,backgroundColor:colors.forest,paddingHorizontal:18,alignItems:"center",justifyContent:"center",marginTop:14},emptyResetText:{color:colors.cream,fontSize:12,fontWeight:"800"},item:{flexDirection:"row",alignItems:"center",gap:14,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,borderRadius:22,padding:17,marginBottom:11,...shadow},symbol:{color:colors.deepForest,fontSize:16,fontWeight:"800"},member:{color:colors.olive,fontSize:11,fontWeight:"800",marginTop:4},meta:{color:colors.muted,fontSize:11,lineHeight:16,marginTop:3},values:{alignItems:"flex-end"},gain:{color:colors.teal,fontSize:15,fontWeight:"900"},returnPct:{color:colors.olive,fontSize:11,fontWeight:"800",marginTop:4},loss:{color:colors.danger},notShared:{color:colors.sage,fontSize:10,fontWeight:"700"}});
