import {focusManager} from "@tanstack/react-query";
import {useEffect} from "react";
import {AppState} from "react-native";
import {queryClient} from "./client";
import {lifecycleDecision, type AppPhase} from "./lifecycle";

export function QueryLifecycle(){
 useEffect(()=>{
  let previous=AppState.currentState as AppPhase;
  let backgroundedAt:number|null=previous==="background"?Date.now():null;
  focusManager.setFocused(previous!=="background");
  const subscription=AppState.addEventListener("change",state=>{
   const next=state as AppPhase;
   const decision=lifecycleDecision(previous,next,backgroundedAt,Date.now());
   if(next==="background"&&previous!=="background")backgroundedAt=Date.now();
   if(decision.returnedFromBackground){
    backgroundedAt=null;
    void queryClient.resumePausedMutations();
   }
   // inactive (screenshot, call banner, Control Center) never touches
   // focus, so returning from it cannot refetch or remount anything.
   if(next!=="inactive")focusManager.setFocused(decision.focused);
   previous=next;
  });
  return()=>subscription.remove();
 },[]);
 return null;
}
