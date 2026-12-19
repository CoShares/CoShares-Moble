export function formatDashboardCurrency(value: number | undefined) {
  if (value === undefined) return "…";
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function combineDashboardValues(soloValue:number|undefined,clubValue:number|undefined){
  if(soloValue===undefined||clubValue===undefined)return undefined;
  return soloValue+clubValue;
}

export function dashboardCount(apiValue:number|undefined,knownItems:number,sourceLoaded:boolean){
  if(apiValue!==undefined)return Math.max(apiValue,knownItems);
  return sourceLoaded?knownItems:undefined;
}

export function dashboardGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
