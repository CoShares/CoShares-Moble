import {describe,it,expect} from "vitest";
import {coachModels,coachModelLabel} from "../src/features/solo/coach-models";
describe("Coach model choices",()=>{
 it("includes all three requested model IDs independently of history",()=>{expect(coachModels.map(x=>x.id)).toEqual(["claude-haiku","claude-sonnet","claude-opus"]);});
 it("uses the same descriptive label for selection and collapsed display",()=>{expect(coachModelLabel("claude-haiku")).toBe("Claude Haiku (Light)");expect(coachModelLabel("claude-sonnet")).toBe("Claude Sonnet (Balanced)");expect(coachModelLabel("claude-opus")).toBe("Claude Opus (Advanced)");});
 it("retains the server's label for additional configured models",()=>{expect(coachModelLabel("another-model","Configured model")).toBe("Configured model");});
});
