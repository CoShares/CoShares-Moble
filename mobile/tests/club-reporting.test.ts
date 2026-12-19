import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {CLUB_REPORTS,clubReportRequest,isPremiumClub,normalizeGeneratedClubReport} from "../src/features/club/reporting";

describe("Club on-demand reporting",()=>{
 it("exposes the three General and three Premium Advanced reports",()=>{
  expect(CLUB_REPORTS.map(item=>item.name)).toEqual(["Club Summary","Contributions & Withdrawals","Member Capital & Allocation","Holdings & Realized Results","Member Annual Statements","CPA Prep Package"]);
  expect(CLUB_REPORTS.filter(item=>item.premium)).toHaveLength(3);
  expect(isPremiumClub("premium")).toBe(true);
  expect(isPremiumClub("free")).toBe(false);
 });

 it("sends the complete selection to the existing server reporting action",()=>{
  expect(clubReportRequest({reportId:"member_capital_allocation",period:"custom",comparison:"prior_year",year:2026,startDate:"2026-01-01",endDate:"2026-12-31",memberIds:["member-1"]})).toMatchObject({action:"generateReport",reportId:"member_capital_allocation",periodType:"custom",comparison:"prior_year",startDate:"2026-01-01",endDate:"2026-12-31",memberIds:["member-1"],format:"pdf"});
 });

 it("renders only report fields returned by Base44 and preserves explicit limitations",()=>{
  const result=normalizeGeneratedClubReport({success:true,report:{reportId:"club_summary",title:"Club Summary",reportingPeriod:"2026",summary:[{label:"Portfolio value",value:null}],chart:{title:"Club value",points:[{date:"2026-01",value:100}]},tables:[{title:"Capital",columns:[{key:"member",label:"Member"},{key:"capital",label:"Capital"}],rows:[{member:"Derrick",capital:100}]}],limitations:["Historical allocations unavailable."],pdf_file_url:"https://www.co-shares.com/report.pdf"}},"club_summary");
  expect(result.summary).toEqual([{label:"Portfolio value",value:null}]);
  expect(result.charts[0].points).toEqual([{label:"2026-01",value:100}]);
  expect(result.tables[0].rows).toEqual([{member:"Derrick",capital:100}]);
  expect(result.limitations).toEqual(["Historical allocations unavailable."]);
  expect(result.pdfUrl).toBe("https://www.co-shares.com/report.pdf");
 });

 it("replaces the obsolete five-chip Club generator with collapsible mobile previews",()=>{
  const screen=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/reports/[view].tsx"),"utf8"),studio=readFileSync(resolve(process.cwd(),"src/components/club/ClubReportStudio.tsx"),"utf8");
  expect(screen).toContain("ClubReportStudio");
  expect(studio).toContain("GENERAL REPORTS");
  expect(studio).toContain("PREMIUM ADVANCED REPORTS");
  expect(studio).toContain("Generate preview");
  expect(studio).toContain("scroll within table");
  expect(studio).toContain("PDF not yet available");
  expect(studio).toContain("Ask Club Coach about this report");
  expect(studio).toContain("Answer using only this server-authorized Club report output");
  expect(studio).not.toContain('id:"performance"');
  const workspace=readFileSync(resolve(process.cwd(),"src/components/club/ClubWorkspace.tsx"),"utf8");
  expect(workspace).toContain("Authorized report only");
  expect(workspace).toContain("reportContextId?false");
 });
});
