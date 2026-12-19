import {beforeEach,describe,expect,it,vi} from "vitest";
const state=vi.hoisted(()=>({invalidate:vi.fn(),remove:vi.fn(),effect:null as null|(()=>undefined|(()=>void)),listener:null as null|((value:string)=>void)}));
vi.mock("react",()=>({useCallback:(fn:unknown)=>fn}));
vi.mock("expo-router",()=>({useFocusEffect:(fn:()=>undefined|(()=>void))=>{state.effect=fn;}}));
vi.mock("@tanstack/react-query",()=>({useQueryClient:()=>({invalidateQueries:state.invalidate})}));
vi.mock("react-native",()=>({AppState:{addEventListener:(_event:string,fn:(value:string)=>void)=>{state.listener=fn;return{remove:state.remove};}}}));
import {useSoloCoachRefresh} from "../src/features/solo/useSoloCoachRefresh";
describe("Solo Coach authoritative refresh",()=>{
 beforeEach(()=>{vi.clearAllMocks();state.effect=null;state.listener=null;});
 it("refreshes on screen focus and foreground, not background",()=>{
  useSoloCoachRefresh();const cleanup=state.effect?.();
  expect(state.invalidate).toHaveBeenCalledWith({queryKey:["v1","solo","ai"]});
  state.listener?.("background");expect(state.invalidate).toHaveBeenCalledTimes(1);
  state.listener?.("active");expect(state.invalidate).toHaveBeenCalledTimes(2);
  cleanup?.();expect(state.remove).toHaveBeenCalledOnce();
 });
 it("does not subscribe on unrelated Solo screens",()=>{
  useSoloCoachRefresh(false);state.effect?.();
  expect(state.invalidate).not.toHaveBeenCalled();expect(state.listener).toBeNull();
 });
 it("supports explicit refresh of the same server-backed queries",()=>{
  const refresh=useSoloCoachRefresh();refresh();
  expect(state.invalidate).toHaveBeenCalledWith({queryKey:["v1","solo","ai"]});
 });
});
