import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";

describe("Solo on-demand report UI",()=>{
 it("does not expose the obsolete archive or saved-report list",()=>{
  const invest=readFileSync(resolve(process.cwd(),"app/solo/invest.tsx"),"utf8");
  expect(invest).not.toContain("soloReports()");
  expect(invest).not.toContain("Your reports");
  expect(invest).toContain('item.key==="reports"?router.push("/solo/generate-report")');
  expect(invest).not.toContain("function Reports");
 });
 it("provides native report categories, selectors, visual preview, and PDF sharing",()=>{
  const detail=readFileSync(resolve(process.cwd(),"app/solo/[detail].tsx"),"utf8");
  expect(detail).toContain("GENERAL REPORTS");
  expect(detail).toContain("ADVANCED REPORTS");
  expect(detail).toContain('"monthly","quarterly","annual","month_to_date","year_to_date","trailing_3_months","trailing_6_months","trailing_12_months","all_time","custom"');
  expect(detail).toContain("ReportVisualSummary");
  expect(detail).toContain("INTERACTIVE CHART");
  expect(detail).toContain("ReportLineChart");
  expect(detail).toContain("Tap a point to inspect its value");
  expect(detail).not.toContain("Tap a bar to inspect its value");
  expect(detail).toContain("opens in a fixed scroll window");
  expect(detail).toContain("mobileRowsWindow");
  expect(detail).toContain("defaultOpen={index===0}");
  expect(detail).toContain("key metrics");
  expect(detail).toContain("Monthly Investment Review");
  expect(detail).toContain("Suggested Coach questions");
  expect(detail).toContain("Hide balances");
  expect(detail).toContain("Add favorite");
  expect(detail).toContain("saveReportCoachContext");
  expect(detail).toContain("Download or share PDF");
  expect(detail).toContain("Share.share");
  expect(detail).toContain("FileSystem.EncodingType.UTF8");
  expect(detail).toContain("FileSystem.getInfoAsync");
  expect(detail).not.toContain("btoa(reportPdf");
  expect(detail).not.toContain("Share CSV");
  expect(detail).not.toContain("report-library");
  expect(detail).not.toContain("recent-reports");
 });
 it("persists report preferences privately and passes structured context to Coach",()=>{
  const detail=readFileSync(resolve(process.cwd(),"app/solo/[detail].tsx"),"utf8");
  const storage=readFileSync(resolve(process.cwd(),"src/services/auth.ts"),"utf8");
  const coach=readFileSync(resolve(process.cwd(),"app/solo/coach.tsx"),"utf8");
  expect(detail).toContain("privateStorage.set");
  expect(storage).toContain("SecureStore.setItemAsync");
  expect(detail).toContain("summary:data.report.summary");
  expect(detail).toContain("tables:data.report.tables");
  expect(detail).toContain("limitations:extra.limitations");
  expect(coach).toContain("coshares.solo.report-context");
 });
 it("loads reports from the same scoped ledgers and owner-isolated daily snapshots as web",()=>{
  const adapter=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
  expect(adapter).toContain('PortfolioActivity.filter({club_id:solo_profile_id}');
  expect(adapter).toContain('PortfolioHolding.filter({club_id:solo_profile_id}');
  expect(adapter).toContain('PortfolioBalance.filter({club_id:solo_profile_id}');
  expect(adapter).toContain('PortfolioSnapshot.filter({owner_ref:solo_profile_id}');
 });
});
