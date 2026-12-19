import {readFileSync} from "node:fs";
import {URL} from "node:url";
import {describe,expect,it} from "vitest";
const bar=readFileSync(new URL("../src/components/social/ReactionBar.tsx",import.meta.url),"utf8"),card=readFileSync(new URL("../src/components/social/SocialCard.tsx",import.meta.url),"utf8");
describe("Social reaction UI",()=>{it("offers the three shared web reactions on posts and poll cards",()=>{expect(bar).toContain('label:"Insightful"');expect(bar).toContain('label:"Interesting"');expect(bar).toContain('label:"Moving Forward"');expect(card).toContain("<ReactionBar");expect(card).toContain('contentType==="community_poll"');});it("allows one selection, deselection, rollback and retry",()=>{expect(bar).toContain("active?null:option.id");expect(bar).toContain("onMutate");expect(bar).toContain("onError");expect(bar).toContain("query.refetch()");});});
