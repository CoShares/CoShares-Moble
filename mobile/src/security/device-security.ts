import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type {AuthenticationType} from "expo-local-authentication";
import {requireOptionalNativeModule} from "expo-modules-core";

// Batch 10 fix 3: a dev build compiled before expo-local-authentication
// was added throws on import and red-screens Profile & Settings
// (Derrick, Dec 21). Check the native module first; degrade to
// unavailable instead of importing blind.
async function loadLocalAuthentication(){
  if(!requireOptionalNativeModule("ExpoLocalAuthentication"))return undefined;
  try{return await import("expo-local-authentication");}catch{return undefined;}
}

const ENABLED_KEY="coshares.security.biometricEnabled";
const BINDING_KEY="coshares.security.biometricBinding";

export type BiometricAvailability={available:boolean;enrolled:boolean;label:string;types:AuthenticationType[]};

export async function biometricAvailability():Promise<BiometricAvailability>{
  try{
    const LocalAuthentication=await loadLocalAuthentication();
    if(!LocalAuthentication)return {available:false,enrolled:false,label:"Biometrics",types:[]};
    const [available,enrolled,types]=await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const label=types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)?"Face ID":types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)?"Touch ID":"Biometrics";
    return {available,enrolled,label,types};
  }catch{return {available:false,enrolled:false,label:"Biometrics",types:[]};}
}

export async function biometricUnlockEnabled(){return (await SecureStore.getItemAsync(ENABLED_KEY))==="true";}

export async function enableBiometricUnlock(){
  const LocalAuthentication=await loadLocalAuthentication();
  if(!LocalAuthentication)throw new Error("Biometrics need a newly compiled CoShares development or TestFlight build.");
  const availability=await biometricAvailability();
  if(!availability.available)throw new Error("Biometric authentication is not available on this device.");
  if(!availability.enrolled)throw new Error(`Set up ${availability.label} in iPhone Settings before enabling CoShares unlock.`);
  const result=await LocalAuthentication.authenticateAsync({promptMessage:`Enable ${availability.label} for CoShares`,cancelLabel:"Not now",disableDeviceFallback:false});
  if(!result.success)throw new Error(result.error==="user_cancel"?"Biometric enrollment was canceled.":`${availability.label} could not be verified.`);
  const binding=Crypto.randomUUID();
  await SecureStore.setItemAsync(BINDING_KEY,binding,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,requireAuthentication:true,authenticationPrompt:`Confirm ${availability.label} for CoShares`});
  await SecureStore.setItemAsync(ENABLED_KEY,"true",{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
  return availability;
}

export async function disableBiometricUnlock(){
  await Promise.all([SecureStore.deleteItemAsync(ENABLED_KEY),SecureStore.deleteItemAsync(BINDING_KEY)]);
}

export type UnlockResult={success:true}|{success:false;invalidated:boolean;message:string};
export async function verifyBiometricBinding():Promise<UnlockResult>{
  const availability=await biometricAvailability();
  if(!availability.available||!availability.enrolled)return {success:false,invalidated:true,message:"Biometric enrollment changed. Sign in again to protect this device."};
  try{
    const binding=await SecureStore.getItemAsync(BINDING_KEY,{requireAuthentication:true,authenticationPrompt:`Unlock CoShares with ${availability.label}`});
    if(!binding)return {success:false,invalidated:true,message:"This device's biometric authorization is no longer valid. Sign in again."};
    return {success:true};
  }catch(error){
    const message=error instanceof Error&&/cancel/i.test(error.message)?"Unlock canceled.":`${availability.label} could not unlock CoShares. Try again or sign out.`;
    return {success:false,invalidated:false,message};
  }
}
