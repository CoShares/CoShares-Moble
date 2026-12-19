import { afterEach, describe, expect, it, vi } from "vitest";

const originalEvent = globalThis.Event;
const originalEventTarget = globalThis.EventTarget;
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");

vi.mock("expo-crypto", () => ({
  getRandomValues: vi.fn((value: Uint8Array) => value.fill(9)),
  randomUUID: vi.fn(() => "09090909-0909-4909-8909-090909090909"),
}));

afterEach(() => {
  globalThis.Event = originalEvent;
  globalThis.EventTarget = originalEventTarget;
  if (originalCrypto) Object.defineProperty(globalThis, "crypto", originalCrypto);
  else Reflect.deleteProperty(globalThis, "crypto");
});

describe("native crypto globals", () => {
  it("loads and constructs the Base44 SDK after installing secure random values", async () => {
    vi.resetModules();
    Reflect.deleteProperty(globalThis, "crypto");

    await import("../src/polyfills/crypto");

    expect(globalThis.crypto.getRandomValues).toBeTypeOf("function");
    const { createClient } = await import("@base44/sdk");
    const client = createClient({ appId: "68af168d9a8ec965957c3bb4" });
    expect(client.auth).toBeDefined();
    client.cleanup();
  });
});

describe("native event globals", () => {
  it("loads the Base44 SDK after installing Event and EventTarget", async () => {
    vi.resetModules();
    Reflect.deleteProperty(globalThis, "Event");
    Reflect.deleteProperty(globalThis, "EventTarget");

    await import("../src/polyfills/event-target");

    expect(globalThis.Event).toBeTypeOf("function");
    expect(globalThis.EventTarget).toBeTypeOf("function");
    await expect(import("@base44/sdk")).resolves.toHaveProperty("createClient");
  });
});
