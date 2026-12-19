import { describe, expect, it } from "vitest";
import { COSHARES_BASE44_APP_ID, resolveBase44AppId } from "../src/config/base44";

describe("Base44 production configuration", () => {
  it("uses the CoShares app ID recovered from the reference export", () => {
    expect(resolveBase44AppId()).toBe(COSHARES_BASE44_APP_ID);
  });

  it("rejects malformed override IDs before creating an SDK client", () => {
    expect(() => resolveBase44AppId("not-an-app-id")).toThrow("CoShares sign-in configuration is invalid");
  });
});

