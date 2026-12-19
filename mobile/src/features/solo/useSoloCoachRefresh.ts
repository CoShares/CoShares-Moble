import {useCallback} from "react";
import {AppState} from "react-native";
import {useFocusEffect} from "expo-router";
import {useQueryClient} from "@tanstack/react-query";

// Web changes are authoritative: refresh active Solo Coach reads when returning
// to a screen or foregrounding the app. No separate local conversation store.
export function useSoloCoachRefresh(enabled=true){
 const client=useQueryClient();
 const refresh=useCallback(()=>client.invalidateQueries({queryKey:["v1","solo","ai"]}),[client]);
 useFocusEffect(useCallback(()=>{
  if(!enabled)return;
  void refresh();
  const subscription=AppState.addEventListener("change",state=>{if(state==="active")void refresh();});
  return()=>subscription.remove();
 },[enabled,refresh]));
 return refresh;
}
