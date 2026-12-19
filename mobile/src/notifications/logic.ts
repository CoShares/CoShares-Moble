export function safeNotificationRoute(value:unknown):string|undefined{
 if(typeof value!=="string"||!value.startsWith("/")||value.startsWith("//"))return undefined;
 return /^\/(?:\(tabs\)(?:\/social)?|notifications|solo(?:\/.*)?|environment\/(?:club|circle)\/[^/?#]+(?:\/.*)?)$/.test(value)?value:undefined;
}
export function inQuietHours(hour:number,start:number,end:number){return start===end?true:start<end?hour>=start&&hour<end:hour>=start||hour<end;}
