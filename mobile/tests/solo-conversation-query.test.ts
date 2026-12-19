import {describe,it,expect,vi} from "vitest";
import {QueryClient} from "@tanstack/react-query";
vi.mock("../src/services/api",()=>({cosharesApi:{soloConversation:vi.fn()}}));
import {cosharesApi as mobileApi} from "../src/services/api";
import {soloConversationQuery} from "../src/features/solo/conversation-query";

describe("saved Coach conversations",()=>{
 it("loads messages even when the portfolio overview failed",async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  await client.fetchQuery({queryKey:["v1","solo","overview"],queryFn:()=>Promise.reject(new Error("Summary unavailable"))}).catch(()=>{});
  const transcript={conversation:{id:"saved"},messages:[{role:"user",content:"Saved question"},{role:"assistant",content:"Saved answer"}]};
  vi.mocked(mobileApi.soloConversation).mockResolvedValue(transcript as never);
  const options=soloConversationQuery("owner","saved");
  expect(options.enabled).toBe(true);
  expect(await client.fetchQuery(options)).toEqual(transcript);
  expect(mobileApi.soloConversation).toHaveBeenCalledWith("saved");
  client.clear();
 });
 it("isolates account and conversation caches",()=>{
  expect(soloConversationQuery("a","one").queryKey).not.toEqual(soloConversationQuery("b","one").queryKey);
  expect(soloConversationQuery("a","one").queryKey).not.toEqual(soloConversationQuery("a","two").queryKey);
 });
 it("requires sign-in and a selected conversation",()=>{
  expect(soloConversationQuery(undefined,"saved").enabled).toBe(false);
  expect(soloConversationQuery("owner",null).enabled).toBe(false);
 });
});
