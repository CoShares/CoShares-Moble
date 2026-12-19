import * as FileSystem from "expo-file-system";
import {Platform,Share} from "react-native";
import type {SocialContentItem} from "../../models";
import {socialShareUrl} from "./presentation";
import {socialShareCardSvg} from "./share-card";

export async function shareArticle(item:SocialContentItem){const url=socialShareUrl(item.id);await Share.share({title:item.title,message:`${item.title}\n\n${url}`,url});}
export async function shareArticleCard(item:SocialContentItem){const url=socialShareUrl(item.id);try{if(!FileSystem.cacheDirectory)throw new Error("No cache directory");const file=`${FileSystem.cacheDirectory}coshares-social-${item.id}.svg`;await FileSystem.writeAsStringAsync(file,socialShareCardSvg(item),{encoding:FileSystem.EncodingType.UTF8});await Share.share({title:item.title,message:Platform.OS==="android"?`${item.title}\n\n${url}`:url,url:file});}catch{await shareArticle(item);}}
