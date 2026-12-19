import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";

const coach=readFileSync(resolve(process.cwd(),"src/components/circle/CircleCoach.tsx"),"utf8");
const shell=readFileSync(resolve(process.cwd(),"src/components/circle/CircleShell.tsx"),"utf8");

describe("Circle Coach parity surface",()=>{
 it("matches the Solo conversation workflow",()=>{for(const marker of ["＋ New","Refresh","Minimize ↙","Expand ↗","Recent conversations","focused={expanded}","composer={composer}","CoachMarkdown"])expect(coach).toContain(marker);expect(shell).toContain("KeyboardAvoidingView");expect(shell).toContain("!focused&&");});
 it("uses only Circle models and Circle credits",()=>{expect(coach).toContain('creditSource:"club"');expect(coach).toContain("CIRCLE CREDITS AVAILABLE");expect(coach).toContain("MONTHLY ALLOWANCE");expect(coach).toContain("Solo balances are never used here");expect(coach).not.toContain('creditSource:"personal"');expect(coach).not.toContain('creditSource:"elite"');});
 it("sends transcript follow-ups through the shared report-aware server workflow",()=>{expect(coach).toContain("history:messages.map");expect(coach).toContain("useData});");expect(coach).toContain("Use authorized Circle reports");expect(coach).toContain("Generating the authorized Circle report context and answer");expect(coach).not.toMatch(/mobileGenerate|sharedPortfolio\.data|entities\./);});
 it("reauthorizes each send and preserves prior-screen navigation",()=>{expect(coach).toContain('circleData(id,"overview")');expect(coach).toContain("hasCircleReportingAccess");expect(coach).toContain("router.canGoBack()");expect(coach).toContain("router.back()");expect(coach).toContain('backLabel={expanded?"Back to previous Circle Coach screen"');});
});
