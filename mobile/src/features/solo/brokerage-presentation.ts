import type {SoloPortfolio} from "../../models";
export type BrokerGroup={name:string;accounts:SoloPortfolio["balances"]};
export type PresentedBrokerage={id:string;name:string;status:string;lastSynced:string|null;accounts:{id:string;name:string;maskedLast4:string|null;selected:boolean;lastSynced:string|null}[];sharedOnly?:boolean};
export type ReportAccountOption={key:string;accountId:string;label:string};
export function brokerageGroups(portfolio?:SoloPortfolio):BrokerGroup[]{
 const groups=new Map<string,SoloPortfolio["balances"]>();
 for(const account of portfolio?.balances??[]){const name=account.brokerageName?.trim()||"Connected brokerage";groups.set(name,[...(groups.get(name)??[]),account]);}
 return [...groups].map(([name,accounts])=>({name,accounts}));
}
export function sharedAccountCount(portfolio?:SoloPortfolio){return new Set((portfolio?.balances??[]).map((account,index)=>account.accountId||account.id||`${account.brokerageName||"brokerage"}:${account.accountName||index}`)).size;}
const key=(value:string)=>value.trim().toLowerCase().replace(/[^a-z0-9]/g,"");
export function mergeBrokerages(authoritative:PresentedBrokerage[]|undefined,portfolio?:SoloPortfolio):PresentedBrokerage[]{
 const derivedGroups=brokerageGroups(portfolio),derivedNames=new Set(derivedGroups.map(group=>key(group.name)));
 // A zero-account server row can describe the catalog entry used to launch a
 // provider rather than the institution the user ultimately chose there.
 const result=(authoritative??[]).filter(group=>group.accounts.length>0||derivedNames.has(key(group.name))).map(group=>({...group,accounts:[...group.accounts]}));
 for(const derived of derivedGroups){
  const found=result.find(group=>key(group.name)===key(derived.name));
  const accounts=derived.accounts.map((account,index)=>({id:account.accountId||account.id||`${key(derived.name)}-${index}`,name:account.accountName||"Brokerage account",maskedLast4:null,selected:true,lastSynced:account.lastSynced??null}));
  if(found){for(const account of accounts)if(!found.accounts.some(existing=>existing.id===account.id))found.accounts.push(account);continue;}
  result.push({id:`shared-${key(derived.name)}`,name:derived.name,status:"connected",lastSynced:accounts.map(x=>x.lastSynced).filter((x):x is string=>!!x).sort().at(-1)||null,accounts,sharedOnly:true});
 }
 return result;
}
export function reportAccountOptions(portfolio?:SoloPortfolio,authoritative?:PresentedBrokerage[]):ReportAccountOption[]{
 const options:ReportAccountOption[]=[],seen=new Set<string>();
 const add=(brokerage:string|undefined|null,id:string|undefined|null,name:string|undefined|null)=>{
  const accountId=id?.trim(); if(!accountId)return;
  const broker=brokerage?.trim()||"Connected brokerage",account=name?.trim()||"Brokerage account",identity=`${key(broker)}:${accountId}`;
  if(seen.has(identity))return; seen.add(identity);
  options.push({key:identity,accountId,label:`${broker} · ${account}`});
 };
 // The portfolio response is the authoritative set of accounts currently
 // represented in the Solo ledger, including accounts from every provider.
 for(const account of portfolio?.balances??[])add(account.brokerageName,account.accountId||account.id,account.accountName);
 if(options.length)return options;
 for(const group of authoritative??[])for(const account of group.accounts)if(account.selected)add(group.name,account.id,account.name);
 return options;
}
