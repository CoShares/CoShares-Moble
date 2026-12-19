import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {AUTO_LOCK_MS,shouldAutoLock} from "../src/security/policy";

const root=readFileSync(resolve(process.cwd(),"app/_layout.tsx"),"utf8");
const provider=readFileSync(resolve(process.cwd(),"src/security/AppSecurityProvider.tsx"),"utf8");
const security=readFileSync(resolve(process.cwd(),"src/security/device-security.ts"),"utf8");
const settings=readFileSync(resolve(process.cwd(),"app/(tabs)/settings.tsx"),"utf8");
const config=readFileSync(resolve(process.cwd(),"app.config.ts"),"utf8");

describe("native device security",()=>{
  it("locks only after five minutes in the background when enabled",()=>{
    expect(AUTO_LOCK_MS).toBe(300_000);
    expect(shouldAutoLock(true,1_000,300_999)).toBe(false);
    expect(shouldAutoLock(true,1_000,301_000)).toBe(true);
    expect(shouldAutoLock(false,1_000,900_000)).toBe(false);
    expect(shouldAutoLock(true,null,900_000)).toBe(false);
  });
  it("keeps Base44 sessions device-only and binds biometric enrollment",()=>{
    expect(security).toContain("WHEN_UNLOCKED_THIS_DEVICE_ONLY");
    expect(security).toContain("requireAuthentication:true");
    expect(provider).toContain("Your private information is hidden.");
    expect(root).toContain("<AppSecurityProvider>");
  });
  it("exposes security and permission controls in Profile & settings",()=>{
    for(const marker of ["Lock CoShares now","Automatic lock","Notifications","Photo selection","Camera","Sign out securely"])expect(settings).toContain(marker);
    for(const plugin of ["expo-local-authentication","expo-notifications","cameraPermission","NSFaceIDUsageDescription"])expect(config).toContain(plugin);
  });
});
