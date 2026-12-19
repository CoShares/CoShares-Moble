import {beforeEach,describe,expect,it,vi} from "vitest";
const state=vi.hoisted(()=>({filter:vi.fn(),create:vi.fn(),remove:vi.fn(),cleanup:vi.fn()}));
vi.mock("../src/adapters/base44/transport",()=>({createAuthenticatedBase44Client:async()=>({auth:{me:async()=>({id:"user-1"})},entities:{SocialContentReaction:{filter:state.filter,create:state.create,delete:state.remove}},cleanup:state.cleanup})}));
vi.mock("@contracts/v1",()=>import("../contracts/v1"));
import {mobileApi} from "../src/api/mobile";

describe("Social reactions",()=>{
 beforeEach(()=>vi.clearAllMocks());
 it("returns public counts with only the authenticated member's selection",async()=>{state.filter.mockResolvedValue([{id:"r1",user_id:"user-1",reaction_type:"insightful"},{id:"r2",user_id:"user-2",reaction_type:"interesting"},{id:"r3",user_id:"user-3",reaction_type:"interesting"}]);await expect(mobileApi.socialReactions("post-1")).resolves.toEqual({contentId:"post-1",selected:"insightful",counts:{insightful:1,interesting:2,moving_forward:0}});expect(state.filter).toHaveBeenCalledWith({content_id:"post-1"},"-reacted_at",500);});
 it("replaces the member's prior reaction without deleting another member's reaction",async()=>{state.filter.mockResolvedValueOnce([{id:"mine",user_id:"user-1",reaction_type:"insightful"},{id:"theirs",user_id:"user-2",reaction_type:"interesting"}]).mockResolvedValueOnce([{id:"theirs",user_id:"user-2",reaction_type:"interesting"},{id:"new",user_id:"user-1",reaction_type:"moving_forward"}]);state.create.mockResolvedValue({id:"new"});await expect(mobileApi.setSocialReaction("post-1","moving_forward")).resolves.toEqual({contentId:"post-1",selected:"moving_forward",counts:{insightful:0,interesting:1,moving_forward:1}});expect(state.remove).toHaveBeenCalledTimes(1);expect(state.remove).toHaveBeenCalledWith("mine");expect(state.create).toHaveBeenCalledWith(expect.objectContaining({content_id:"post-1",user_id:"user-1",reaction_type:"moving_forward"}));});
 it("supports deselecting the active reaction",async()=>{state.filter.mockResolvedValueOnce([{id:"mine",user_id:"user-1",reaction_type:"interesting"}]).mockResolvedValueOnce([]);await expect(mobileApi.setSocialReaction("poll-1",null)).resolves.toEqual({contentId:"poll-1",selected:null,counts:{insightful:0,interesting:0,moving_forward:0}});expect(state.create).not.toHaveBeenCalled();});
});
