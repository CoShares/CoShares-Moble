import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const eas = JSON.parse(readFileSync(join(process.cwd(), "eas.json"), "utf8"));
const appConfig = readFileSync(join(process.cwd(), "app.config.ts"), "utf8");
describe("EAS production/TestFlight config", () => {
  it("production iOS builds on Xcode 26 image, remote auto-increment", () => {
    expect(eas.build.production.ios.image).toBe("macos-sequoia-15.6-xcode-26.2");
    expect(eas.cli.appVersionSource).toBe("remote");
    expect(eas.build.production.autoIncrement).toBe(true);
    expect(eas.build.production.env.EAS_BUILD_PROFILE).toBe("production");
  });
  it("production submit uses documented ascAppId only, no env, dev separate", () => {
    expect(eas.submit.production).toEqual({ ios: { ascAppId: "6786411927" } });
    expect(eas.submit.production.env).toBeUndefined();
    expect(appConfig).toContain('IS_PRODUCTION ? "com.coshares.mobile" : "com.coshares.mobile.dev"');
    expect(eas.build.development.developmentClient).toBe(true);
    expect(eas.build.development.environment).toBe("development");
  });
});
