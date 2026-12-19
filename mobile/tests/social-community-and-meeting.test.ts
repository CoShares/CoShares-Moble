import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {SocialContentTypeSchema} from "../contracts/v1";

describe("editorial Social and meeting controls",()=>{
 it("accepts every content category currently published by web",()=>{
  for(const type of ["wealth_shift","inside_coshares","ownership_playbook","community_conversation"])expect(SocialContentTypeSchema.parse(type)).toBe(type);
 });
 it("uses the editorial content records rather than Club or Circle interaction feeds",()=>{
  const screen=readFileSync(resolve(process.cwd(),"app/(tabs)/social.tsx"),"utf8"),adapter=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
  expect(screen).toContain("SocialEditorialFeed");
  expect(adapter).toContain("client.entities.SocialContentItem");
  expect(adapter).toContain("client.entities.SocialSavedItem");
  expect(adapter).toContain("client.entities.SocialContentReaction");
  expect(adapter).not.toContain("client.entities.SocialPost");
 });
 it("replaces the editable ISO meeting field with a visual confirmable picker",()=>{
  const source=readFileSync(resolve(process.cwd(),"src/components/circle/InteractionCreationForms.tsx"),"utf8");
  expect(source).toContain("MeetingDateTimeField");
  expect(source).toContain("Choose a date and time.");
  expect(source).toContain("Confirm time");
  expect(source).not.toContain("Date and time (YYYY-MM-DDTHH:mm)");
 });
});
