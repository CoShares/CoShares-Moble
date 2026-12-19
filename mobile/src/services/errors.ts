export type ServiceErrorCode="unauthenticated"|"forbidden"|"not_found"|"invalid_response"|"unavailable"|"insufficient_credits"|"invalid_model"|"no_data";
export class ServiceError extends Error{
 constructor(public readonly code:ServiceErrorCode,message:string){super(message);this.name="ServiceError";}
}
// Never expose provider response/config, tokens, stack traces or raw payloads.
export function normalizeServiceError(error:unknown):ServiceError{
 if(error instanceof ServiceError)return error;
 const value=error as {status?:number;response?:{status?:number;data?:{error?:unknown}};name?:string;message?:string;code?:string}|null;
 const status=value?.status??value?.response?.status;
 const nested=value?.response?.data?.error;
 const code=typeof error==="string"?error:typeof nested==="string"?nested:(nested as {code?:string}|undefined)?.code??value?.code;
 if(status===402||code==="insufficient_credits")return new ServiceError("insufficient_credits","Not enough credits in the selected source. Choose another source or review your balances.");
 if(code==="invalid_model")return new ServiceError("invalid_model","This model is unavailable. Refresh Coach and choose an available model.");
 if(code==="NO_DATA")return new ServiceError("no_data","No records are available for this report and period.");
 if(status===401||value?.message==="AUTHENTICATION_REQUIRED"||code==="UNAUTHORIZED")return new ServiceError("unauthenticated","Please sign in again.");
 if(code==="ELITE_REQUIRED")return new ServiceError("forbidden","This report requires an active Elite Solo membership.");
 if(status===403||code==="FORBIDDEN")return new ServiceError("forbidden","You do not have access to this information.");
 if(status===404||code==="NOT_FOUND")return new ServiceError("not_found","This record is no longer available.");
 if(value?.name==="ZodError")return new ServiceError("invalid_response","We could not read the response. Please retry.");
 return new ServiceError("unavailable","CoShares could not complete the request. Please retry.");
}
export function unwrapResponse(response:unknown):unknown{
 const envelope=response as {data?:unknown}|null;
 const data=envelope?.data??response;
 if(data&&typeof data==="object"&&"error" in data&&data.error)throw normalizeServiceError(data.error);
 if(data&&typeof data==="object"&&"success" in data&&data.success===false)throw new ServiceError("unavailable","CoShares did not confirm this change. Please retry.");
 return data;
}
