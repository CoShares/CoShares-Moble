import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import * as adapter from "../adapters/base44/auth";
import {queryClient} from "../query/client";
import {publicHttpsUrl} from "./config";
import type {AuthService} from "./ports";
import {normalizeServiceError} from "./errors";

async function discardCachedSession(){await queryClient.cancelQueries();queryClient.clear();}
const PRIVATE_KEYS_KEY="coshares.privateStorage.keys";
let privateStorageWrite=Promise.resolve();
async function privateKeys(){const raw=await SecureStore.getItemAsync(PRIVATE_KEYS_KEY);if(!raw)return [] as string[];try{const value=JSON.parse(raw);return Array.isArray(value)?value.filter((key):key is string=>typeof key==="string"):[];}catch{return [];}}
async function clearPrivateStorage(){const keys=await privateKeys();await Promise.all([...keys.map(key=>SecureStore.deleteItemAsync(key)),SecureStore.deleteItemAsync(PRIVATE_KEYS_KEY)]);}
// Centralized invalidation applies to sign-out, account switching, and expiry,
// not only the settings button. Storage remains inside the auth adapter.
adapter.subscribeToSession(authenticated=>{if(!authenticated){queryClient.clear();void clearPrivateStorage();}});
export const authService:AuthService={
 async signIn(){
  const url=publicHttpsUrl(Constants.expoConfig?.extra?.hostedLoginUrl);
  if(!url)throw new Error("Secure sign in is not configured.");
  return beginHostedLogin(url);
 },
 restoreSession:()=>adapter.restoreSession(),
 async clearSession(){await discardCachedSession();await clearPrivateStorage();await adapter.clearSession();},
 subscribeToSession:listener=>adapter.subscribeToSession(listener),
};
// Compatibility for prior tools/tests; UI uses signIn() with configured URL.
export async function beginHostedLogin(url:string){
 await discardCachedSession();
 await clearPrivateStorage();
 try{return await adapter.beginHostedLogin(publicHttpsUrl(url)!);}catch(error){throw normalizeServiceError(error);}
}
export const restoreSession=()=>authService.restoreSession();
export const clearSession=()=>authService.clearSession();
export const subscribeToSession:AuthService["subscribeToSession"]=listener=>authService.subscribeToSession(listener);
export const privateStorage={
 get:(key:string)=>SecureStore.getItemAsync(key),
 set:(key:string,value:string)=>{privateStorageWrite=privateStorageWrite.catch(()=>undefined).then(async()=>{await SecureStore.setItemAsync(key,value,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});const keys=await privateKeys();if(!keys.includes(key))await SecureStore.setItemAsync(PRIVATE_KEYS_KEY,JSON.stringify([...keys,key]),{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});});return privateStorageWrite;},
};
