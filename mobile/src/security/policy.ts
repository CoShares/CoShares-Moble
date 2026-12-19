export const AUTO_LOCK_MS = 5 * 60 * 1000;

export function shouldAutoLock(enabled:boolean, backgroundedAt:number|null, now=Date.now()){
  return enabled && backgroundedAt !== null && now-backgroundedAt >= AUTO_LOCK_MS;
}
