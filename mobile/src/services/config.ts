// Public URLs are configuration, not credentials. Explicitly reject URL secrets.
export function publicHttpsUrl(value:unknown):string|undefined{
 if(value==null||value==="")return undefined;
 if(typeof value!=="string")throw new Error("Invalid service URL configuration.");
 let parsed:URL;
 try{parsed=new URL(value.trim());}catch{throw new Error("Invalid service URL configuration.");}
 if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.hash||parsed.search)throw new Error("Service URLs must use HTTPS without credentials or query parameters.");
 return parsed.toString().replace(/\/$/,"");
}
