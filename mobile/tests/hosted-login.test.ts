import { beforeEach, describe, expect, it, vi } from "vitest";

const secureItems = vi.hoisted(() => new Map<string, string>());
const browser = vi.hoisted(() => ({ open: vi.fn(), complete: vi.fn() }));
const sdk = vi.hoisted(() => ({ me: vi.fn(), cleanup: vi.fn(), createClient: vi.fn() }));

vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: { base44AppId: "68af168d9a8ec965957c3bb4" } } } }));
vi.mock("expo-crypto", () => ({
  getRandomBytesAsync: vi.fn(async () => new Uint8Array(32).fill(7)),
  getRandomValues: vi.fn((value: Uint8Array) => value.fill(7)),
  randomUUID: vi.fn(() => "07070707-0707-4707-8707-070707070707"),
}));
vi.mock("expo-linking", () => ({ createURL: vi.fn((_path: string, options: { queryParams: { state: string } }) => `coshares://auth/callback?state=${options.queryParams.state}`) }));
vi.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "device-only",
  getItemAsync: vi.fn(async (key: string) => secureItems.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => { secureItems.set(key, value); }),
  deleteItemAsync: vi.fn(async (key: string) => { secureItems.delete(key); }),
}));
vi.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: browser.complete, openAuthSessionAsync: browser.open }));
vi.mock("@base44/sdk", () => ({ createClient: sdk.createClient }));

describe("hosted Base44 login", () => {
  beforeEach(() => {
    secureItems.clear();
    vi.clearAllMocks();
    sdk.me.mockResolvedValue({ id: "user-1", email: "member@example.com", role: "user", app_id: "68af168d9a8ec965957c3bb4" });
    sdk.createClient.mockImplementation(() => ({ auth: { me: sdk.me }, cleanup: sdk.cleanup }));
    const state = "07".repeat(32);
    browser.open.mockResolvedValue({ type: "success", url: `coshares://auth/callback?state=${state}&access_token=${"a".repeat(20)}` });
  });

  it("opens Base44 with a state-bound native callback and persists the validated session", async () => {
    const { beginHostedLogin, clearSession, restoreSession, subscribeToSession } = await import("../src/auth/session");
    const sessionChanges: boolean[] = [];
    const unsubscribe = subscribeToSession(authenticated => sessionChanges.push(authenticated));
    await expect(beginHostedLogin("https://coshares.base44.app/login")).resolves.toMatchObject({ status: "success" });
    expect(browser.open).toHaveBeenCalledWith(expect.stringContaining("from_url=https%3A%2F%2Fcoshares.base44.app%2Fmobile-auth%2Fcallback%3Fstate%3D"), expect.stringContaining("coshares://auth/callback?state="));
    expect(secureItems.get("coshares.base44.accessToken")).toBe("a".repeat(20));
    await expect(restoreSession()).resolves.toMatchObject({ email: "member@example.com" });
    await clearSession();
    expect(sessionChanges).toEqual([false, true, false]);
    await expect(restoreSession()).resolves.toBeNull();
    unsubscribe();
  });
  it("clears cached account data inside the service and hides provider identity fields",async()=>{
    const {beginHostedLogin,clearSession}=await import("../src/services/auth");
    const {queryClient}=await import("../src/query/client");
    queryClient.setQueryData(["v1","previous-user","solo"],{privateRecord:true});
    const result=await beginHostedLogin("https://coshares.base44.app/login");
    expect(queryClient.getQueryData(["v1","previous-user","solo"])).toBeUndefined();
    if(result.status==="success"){expect(result.user.id).toBe("user-1");expect(result.user).not.toHaveProperty("appId");expect(result.user).not.toHaveProperty("accessToken");}
    queryClient.setQueryData(["v1","current-user","solo"],{privateRecord:true});
    await clearSession();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(secureItems.has("coshares.base44.accessToken")).toBe(false);
  });
});
