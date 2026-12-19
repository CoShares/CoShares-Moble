import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";

const workspace=readFileSync(resolve(process.cwd(),"src/components/club/ClubWorkspace.tsx"),"utf8");
const reportRoute=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/reports/[view].tsx"),"utf8");

describe("Club Coach access and report navigation parity",()=>{
 it("loads the existing Club AI resource instead of the unsupported coach section",()=>{
  expect(workspace).toContain('area==="coach"?"ai":area');
  expect(workspace).toContain("<ClubCoach club={club}");
 });
 it("opens the report studio directly from the Reports tab",()=>{
  expect(workspace).toContain('item.key==="reports"?router.push(`/environment/club/${encodeURIComponent(id)}/reports/generate`');
  expect(workspace).not.toContain("<Reports club={club}");
  expect(reportRoute).toContain("<ClubReportStudio");
 });
});
