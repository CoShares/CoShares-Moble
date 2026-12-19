import {describe,expect,it} from "vitest";
import {authorizedClubCoachReportIds,isClubReportQuestion} from "../src/features/club/coach-reporting";

describe("Club Coach report contract",()=>{
 it("offers General reports to Free Clubs and all six reports to Premium Clubs",()=>{
  expect(authorizedClubCoachReportIds("free")).toEqual(["club_summary","contributions_withdrawals","member_capital_allocation"]);
  expect(authorizedClubCoachReportIds("premium")).toHaveLength(6);
 });
 it("recognizes report questions without calculating anything on-device",()=>{
  expect(isClubReportQuestion("Compare member contributions this year")).toBe(true);
  expect(isClubReportQuestion("Tell me a joke")).toBe(false);
 });
});
