import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {isClubAdmin} from "../src/features/club/navigation";
describe("Club brokerage admin gate",()=>{
 it("recognizes admin and owner roles only",()=>{expect(isClubAdmin("admin")).toBe(true);expect(isClubAdmin("club_admin")).toBe(true);expect(isClubAdmin("Owner")).toBe(true);expect(isClubAdmin("member")).toBe(false);expect(isClubAdmin("co_leader")).toBe(false);expect(isClubAdmin("administrator_assistant")).toBe(false);expect(isClubAdmin(undefined)).toBe(false);expect(isClubAdmin(null)).toBe(false);expect(isClubAdmin("")).toBe(false);});
 it("hides the brokerage row from non-admins in Club Portfolio",()=>{const workspace=readFileSync(resolve(process.cwd(),"src/components/club/ClubWorkspace.tsx"),"utf8");expect(workspace).toContain('{isClubAdmin(club.membership?.role)?<PortfolioRow title="Brokerage accounts"');});
 it("denies non-admins on the accounts route",()=>{const accounts=readFileSync(resolve(process.cwd(),"app/environment/club/[environmentId]/accounts.tsx"),"utf8");expect(accounts).toContain("club.membership&&!isClubAdmin(club.membership.role)");expect(accounts).toContain("Only Club admins can manage Club brokerage accounts.");});
});
