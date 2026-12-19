import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {eligibleNotificationPreferences,notificationEligibility,NOTIFICATION_PREFERENCES} from "../src/notifications/catalog";
import {inQuietHours,safeNotificationRoute} from "../src/notifications/logic";
import {canReceiveEvent} from "../src/notifications/events";

describe("native notification preferences",()=>{
 it("keeps performance alerts disabled by default and omits report-ready alerts",()=>{
  const defaults=Object.fromEntries(NOTIFICATION_PREFERENCES.map(item=>[item.key,item.defaultEnabled]));
  expect(defaults["solo.performance"]).toBe(false);
  expect(defaults["club.performance"]).toBe(false);
  expect(defaults["circle.performance"]).toBe(false);
  expect(NOTIFICATION_PREFERENCES.some(item=>/report/i.test(item.key))).toBe(false);
 });
 it("shows admin controls only for a current authorized role",()=>{
  const member=eligibleNotificationPreferences({hasSolo:false,hasClubs:true,hasCircles:true,clubAdmin:false,circleAdmin:false});
  expect(member.some(item=>item.adminOnly)).toBe(false);
  const admin=eligibleNotificationPreferences({hasSolo:false,hasClubs:true,hasCircles:true,clubAdmin:true,circleAdmin:true});
  expect(admin.filter(item=>item.adminOnly).map(item=>item.key)).toEqual(expect.arrayContaining(["club.approvals","club.membershipRequests","circle.membershipRequests"]));
 });
 it("derives eligibility from active dashboard memberships",()=>{
  const eligibility=notificationEligibility({soloPortfolioValue:0,soloHasConnection:true,soloProfileId:"solo-1",activeClubs:1,activeCircles:1,clubIndividualValue:0,totalValue:0,networkSize:2,networkMembers:[],dashboard:{apiVersion:"v1",user:{id:"u1",displayName:"D",email:"d@example.com"},clubs:[{id:"c1",displayName:"Club",roleInClub:"admin"}],circles:[{id:"r1",displayName:"Circle",roleInCircle:"member"}]}});
  expect(eligibility).toEqual({hasSolo:true,hasClubs:true,hasCircles:true,clubAdmin:true,circleAdmin:false});
 });
 it("allows only known internal deep links",()=>{
  expect(safeNotificationRoute("/environment/club/abc/tasks")).toBe("/environment/club/abc/tasks");
  expect(safeNotificationRoute("https://evil.example")).toBeUndefined();
  expect(safeNotificationRoute("//evil.example")).toBeUndefined();
  expect(safeNotificationRoute("/admin/secrets")).toBeUndefined();
 });
 it("handles overnight quiet hours",()=>{
  expect(inQuietHours(23,22,7)).toBe(true);
  expect(inQuietHours(5,22,7)).toBe(true);
 expect(inQuietHours(12,22,7)).toBe(false);
 });
 it("selects recipients from active environment membership and role",()=>{
  const preferences={"club.approvals":true} as const;
  expect(canReceiveEvent("club_approval",{userId:"admin",active:true,environmentId:"club-a",role:"admin",preferences},{environmentId:"club-a"})).toBe(true);
  expect(canReceiveEvent("club_approval",{userId:"member",active:true,environmentId:"club-a",role:"member",preferences},{environmentId:"club-a"})).toBe(false);
 expect(canReceiveEvent("club_approval",{userId:"admin",active:true,environmentId:"club-b",role:"admin",preferences},{environmentId:"club-a"})).toBe(false);
 });
 it("does not import the native notification package during app startup",()=>{
  const service=readFileSync("src/notifications/service.ts","utf8"),provider=readFileSync("src/notifications/NotificationProvider.tsx","utf8"),native=readFileSync("src/notifications/native.ts","utf8");
  expect(service).not.toMatch(/import \* as Notifications from ["']expo-notifications/);
  expect(provider).not.toMatch(/import \* as Notifications from ["']expo-notifications/);
  expect(native).toContain("requireOptionalNativeModule");
 });
});
