import {readFileSync} from "node:fs";
import {URL} from "node:url";
import {describe,it,expect} from "vitest";
const coach=readFileSync(new URL("../app/solo/coach.tsx",import.meta.url),"utf8");
const shell=readFileSync(new URL("../src/components/solo/SoloShell.tsx",import.meta.url),"utf8");
describe("Coach research layout",()=>{
 it("defaults to Sonnet and permitted data without resetting choices on refresh or new chat",()=>{
  expect(coach).toContain('const [model,setModel]=useState("claude-sonnet")');
  expect(coach).toContain('const [useData,setUseData]=useState(true)');
  expect(coach).toContain('useData:useData&&configuration.useDataAllowed');
  expect(coach).toContain('press={()=>setModel(item.id)}');
  expect(coach).toContain('onPress={()=>setUseData(!useData)}');
  const newChat=coach.split('const newConversation=')[1].split('const replyIsSaved=')[0];
  expect(newChat).not.toMatch(/setModel|setUseData/);
 });
 it("opens saved chats independently of the financial overview",()=>{expect(coach).toContain("useQuery(soloConversationQuery(session.data?.id,conversationId))");expect(coach).not.toContain("Unable to verify your portfolio");expect(coach).not.toContain("conversationId&&overview.isError");});
 it("keeps expanded and minimized chats on the Coach surface",()=>{expect(coach).toContain("focused={expanded}");expect(coach).toContain('setExpanded(true)');expect(coach).toContain('setExpanded(!expanded)');expect(coach).toContain('conversation.data.messages.map');expect(coach).toContain('aiService.submitSoloPrompt');expect(coach).not.toContain('mobileApi.appendSoloMessage');expect(coach).not.toContain('pathname:"/solo/coach-conversation"');expect(shell).toContain('!focused&&');});
 it("returns open conversations to their prior Coach screen",()=>{expect(shell).toContain("onPress={onBack??");expect(coach).toContain("openedFromRoute");expect(coach).toContain("router.canGoBack()");expect(coach).toContain("router.back()");expect(coach).toContain("onBack={expanded?backFromConversation:undefined}");expect(coach).toContain('backLabel={expanded?"Back to previous Coach screen"');});
 it("opens history and legacy conversation links on Coach",()=>{const detail=readFileSync(new URL("../app/solo/[detail].tsx",import.meta.url),"utf8");const redirect=readFileSync(new URL("../app/solo/coach-conversation.tsx",import.meta.url),"utf8");expect(detail).toContain('router.replace({pathname:"/solo/coach",params:{conversationId:x.id}})');expect(redirect).toContain('<Redirect href={{pathname:"/solo/coach"');});
 it("reloads the authoritative generated title after creating a conversation",()=>{expect(coach).toContain('router.setParams({conversationId:reply.conversationId,prompt:""})');expect(coach).toContain('client.fetchQuery(soloConversationQuery(context.userId,reply.conversationId))');expect(coach).toContain('client.invalidateQueries({queryKey:["v1","solo","ai"]})');});
 it("uses a keyboard-aware dock without preloaded prompt cards",()=>{expect(shell).toContain("KeyboardAvoidingView");expect(shell).toContain("!keyboardOpen");expect(coach).toContain("composer={composer}");expect(coach).not.toContain("const prompts=");});
 it("shows authoritative separate balances and direct Review & pay credit packs",()=>{expect(coach).toContain("credits?.eliteAvailable");expect(coach).toContain("credits?.purchasedAvailable");expect(coach).toContain("View →");expect(coach).not.toContain("latest?.title");expect(coach).toContain("creditCostPer1kTokens");expect(coach).toContain('<CreditPacks context="Solo"/>');expect(coach).not.toContain("See in billing");expect(coach).toContain("aiCreditsOffer");expect(coach).not.toMatch(/stripe/i);});
 it("fails closed for missing config and data permission, without automatic paid retries",()=>{expect(coach).toContain("retry:false");expect(coach).toContain("useData&&configuration.useDataAllowed");expect(coach).toContain("sending.current");expect(coach).toContain('!configuration||!selectedModel');expect(coach).toContain('create.isError');expect(coach).not.toContain('createSoloConversation(');});
});
