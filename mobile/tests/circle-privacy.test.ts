import {describe,expect,it} from "vitest";
import {circlePrivacyCategories,circlePrivacyMutation,circleRowCategoryAuthorized,privacyCategoryChanged} from "../src/features/circle/privacy";

describe("Circle six-category ledger privacy",()=>{
 it("maps the current web ledger fields to the six canonical categories",()=>{
  expect(circlePrivacyCategories({show_holdings:true,show_balances:false,show_closed_positions:true,show_cash:false,show_gains_losses:true,show_performance:true})).toEqual({open_holdings:true,position_details:false,closed_positions:true,cash_balance:false,gain_loss:true,performance:true});
 });

 it("fails every missing category closed",()=>{
  expect(circlePrivacyCategories(undefined)).toEqual({open_holdings:false,position_details:false,closed_positions:false,cash_balance:false,gain_loss:false,performance:false});
 });

 it("allows the viewer to retain their own values but requires explicit authorization for another member",()=>{
  const privateRow={member_id:"member-2",privacy_authorized:false,privacy_categories:{open_holdings:false,position_details:false,closed_positions:false,cash_balance:false,gain_loss:false,performance:false}};
  expect(circleRowCategoryAuthorized(privateRow,"performance","member-2")).toBe(true);
  expect(circleRowCategoryAuthorized(privateRow,"performance","member-1")).toBe(false);
  expect(circleRowCategoryAuthorized({...privateRow,privacy_authorized:true,privacy_categories:{...privateRow.privacy_categories,performance:true}},"performance","member-1")).toBe(true);
 });

 it("writes the same six categories and legacy ledger fields through the authorized action",()=>{
  const categories={open_holdings:true,position_details:true,closed_positions:false,cash_balance:false,gain_loss:true,performance:true};
  expect(circlePrivacyMutation(categories,"2026-12-17T22:58:16Z")).toMatchObject({action:"updatePrivacy",privacy_categories:categories,show_holdings:true,show_balances:true,show_closed_positions:false,show_cash:false,show_gains_losses:true,show_performance:true,expected_updated_date:"2026-12-17T22:58:16Z"});
  expect(privacyCategoryChanged(categories,{...categories,performance:false})).toBe(true);
 });
});
