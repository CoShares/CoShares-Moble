import {focusManager} from "@tanstack/react-query";
import {useEffect} from "react";
import {AppState} from "react-native";
import {queryClient} from "./client";

export function QueryLifecycle(){
 useEffect(()=>{
  let previous=AppState.currentState;
  focusManager.setFocused(previous==="active");
  const subscription=AppState.addEventListener("change",state=>{
   const becameActive=state==="active"&&previous!=="active";
   previous=state;
   focusManager.setFocused(state==="active");
   if(becameActive){
    void queryClient.resumePausedMutations();
   }
  });
  return()=>subscription.remove();
 },[]);
 return null;
}
