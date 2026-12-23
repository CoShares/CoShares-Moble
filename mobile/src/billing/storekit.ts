import {requireOptionalNativeModule} from "expo-modules-core";
import {Platform} from "react-native";
import type {ProductSubscription,Purchase} from "expo-iap";

export type StoreProduct={id:string;title:string;description:string;displayPrice:string;trialLabel:string|null;raw:ProductSubscription};
type IapModule=typeof import("expo-iap");

export function nativeStoreKitAvailable(){
 if(Platform.OS!=="ios")return false;
 return Boolean(requireOptionalNativeModule("ExpoIap")||requireOptionalNativeModule("ExpoIapOnside"));
}
export async function loadStoreKit():Promise<IapModule|undefined>{
 if(!nativeStoreKitAvailable())return undefined;
 return import("expo-iap");
}
function trialLabel(product:ProductSubscription){
 const info="subscriptionInfoIOS" in product?product.subscriptionInfoIOS:null,offer=info?.introductoryOffer;
 if(!offer)return null;
 const period=`${offer.periodCount} ${offer.period.unit.toLowerCase()}${offer.periodCount===1?"":"s"}`;
 return offer.paymentMode==="free-trial"?`${period} free`:offer.paymentMode==="pay-as-you-go"?`${offer.displayPrice} for ${period}`:`${offer.displayPrice} introductory price`;
}
export async function loadStoreProducts(productIds:string[],type:"subs"|"in-app"):Promise<StoreProduct[]>{
 const iap=await loadStoreKit();if(!iap||!productIds.length)return [];
 await iap.initConnection();
 const products=await iap.fetchProducts({skus:productIds,type});
 return (products??[]).map(product=>({id:product.id,title:product.title,description:product.description,displayPrice:product.displayPrice,trialLabel:type==="subs"?trialLabel(product as ProductSubscription):null,raw:product as ProductSubscription}));
}
export async function loadSubscriptionProducts(productIds:string[]):Promise<StoreProduct[]>{return loadStoreProducts(productIds,"subs");}
export async function startStorePurchase(productId:string,appAccountToken:string,type:"subs"|"in-app"){
 const iap=await loadStoreKit();if(!iap)throw new Error("Install the latest CoShares TestFlight build to pay with Apple.");
 await iap.requestPurchase({request:{apple:{sku:productId,appAccountToken},google:{skus:[productId]}},type});
}
export async function startSubscriptionPurchase(productId:string,appAccountToken:string){return startStorePurchase(productId,appAccountToken,"subs");}
export async function restoreStorePurchases(){
 const iap=await loadStoreKit();if(!iap)throw new Error("Install the latest CoShares TestFlight build to restore Apple purchases.");
 await iap.syncIOS();
 return iap.getAvailablePurchases({onlyIncludeActiveItemsIOS:true});
}
export async function manageAppleSubscriptions(){const iap=await loadStoreKit();if(!iap)throw new Error("Apple subscription management requires the latest native build.");await iap.deepLinkToSubscriptions({});}
export async function finishVerifiedTransaction(purchase:Purchase,isConsumable=false){const iap=await loadStoreKit();if(!iap)throw new Error("StoreKit is unavailable.");await iap.finishTransaction({purchase,isConsumable});}
export async function subscribeToStorePurchases(onPurchase:(purchase:Purchase)=>void,onError:(message:string)=>void){
 const iap=await loadStoreKit();if(!iap)return()=>{};
 await iap.initConnection();
 const purchase=iap.purchaseUpdatedListener(onPurchase),error=iap.purchaseErrorListener(value=>onError(value.message||"The App Store could not complete this purchase."));
 return()=>{purchase.remove();error.remove();void iap.endConnection();};
}
export function transactionInput(purchase:Purchase,restored:boolean){
 const ios=purchase as Purchase&{originalTransactionIdentifierIOS?:string|null;environmentIOS?:string|null;appAccountToken?:string|null};
 return {productId:purchase.productId,transactionId:purchase.id,originalTransactionId:ios.originalTransactionIdentifierIOS??null,purchaseToken:purchase.purchaseToken??"",environment:ios.environmentIOS??null,appAccountToken:ios.appAccountToken??null,restored};
}
