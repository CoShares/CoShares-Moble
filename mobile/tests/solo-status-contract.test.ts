// Solo status contract harness (Derrick, Dec 23 2026): fifth batch on
// "Elite in the ledger, wrong status on screen" — so prove the whole
// mobile chain in one test, end to end, with the exact pasted
// mobileGetSoloData envelope shapes:
//
//   mock fetch (captures URL / body / Authorization / X-App-Id)
//     -> real transport perform() + remoteError()
//     -> base44Api.soloSubscription() invoke + unwrapResponse()
//     -> SoloSubscriptionSchema (Tier/Status normalization)
//     -> resolveSoloSubscriptionRead (direct SoloProfile fallback)
//     -> resolveSoloMembership (Solo authoritative)
//     -> Billing card title / badge / copy / button strings
//
// Card strings below mirror app/solo/[detail].tsx billing card exactly;
// a source assertion ties them to that file so drift fails this test.
// What this cannot prove: live server profile resolution
// (resolveSoloOwner), entity RLS on the direct read, and the deployed
// function name — those only a device check against Base44 settles.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

const h = vi.hoisted(() => ({
  calls: [] as { url: string; method: string; headers: Record<string, string>; body: any }[],
  routes: new Map<string, { status: number; payload: unknown }>(),
  entityGets: [] as string[],
  clientTokens: [] as (string | undefined)[],
  entityRecord: null as any,
  entityError: null as Error | null,
}));

vi.mock("../src/adapters/base44/auth", () => ({
  loadAccessToken: async () => "test-access-token",
  clearSession: async () => {},
  subscribeToSession: () => () => {},
}));
vi.mock("../src/adapters/base44/client", () => ({
  base44Configuration: () => ({ appId: "test-app-id", serverUrl: "https://base44.example", appBaseUrl: null }),
  createBase44Client: async (token?: string) => {
    h.clientTokens.push(token);
    return {
      entities: {
        SoloProfile: {
          get: async (id: string) => {
            h.entityGets.push(id);
            if (h.entityError) throw h.entityError;
            return h.entityRecord;
          },
        },
      },
      cleanup: () => {},
    };
  },
}));
vi.mock("@contracts/v1", () => import("../contracts/v1"));

import { base44Api } from "../src/adapters/base44/api";
import { resolveSoloMembership, type MembershipVerdict } from "../src/features/upsell/membership";

// Exact pasted-handler envelope: ok({action, subscription, credits,
// eligibility, stripeVerification}) with {apiVersion, generatedAt, ...}.
const okEnvelope = (subscription: unknown) => ({
  apiVersion: "v1",
  generatedAt: "2026-12-23T17:45:00.000Z",
  action: "subscription",
  subscription,
  credits: { monthlyCredits: 350, purchasedCredits: 0, totalAvailable: 279 },
  eligibility: { isElite: true, canConnectBrokerage: true },
  stripeVerification: { status: "Verified" },
});
// err(owner.error, "Solo profile not found.", 404) envelope.
const errEnvelope = (code: string, message: string) => ({
  apiVersion: "v1",
  generatedAt: "2026-12-23T17:45:00.000Z",
  error: { code, message },
});
// getDashboardMetrics shape DashboardResponseSchema requires, nested
// dashboard block included — without it soloEnvironmentId() throws and
// the direct-record fallback never reaches the entity read.
const dashboard = {
  soloPortfolioValue: 0, soloHasConnection: false, soloProfileId: "sp-derrick",
  activeClubs: 0, activeCircles: 0, clubIndividualValue: 0, totalValue: 0,
  networkSize: 0,
  dashboard: {
    apiVersion: "v1",
    user: { id: "u-derrick", displayName: "Derrick Anderson", email: "derrick@example.com" },
    clubs: [], circles: [],
  },
};

function route(name: string, status: number, payload: unknown) {
  h.routes.set(name, { status, payload });
}

beforeEach(() => {
  h.calls.length = 0;
  h.routes.clear();
  h.entityGets.length = 0;
  h.clientTokens.length = 0;
  h.entityRecord = null;
  h.entityError = null;
  route("getDashboardMetrics", 200, dashboard);
  vi.stubGlobal("fetch", async (url: string, init: any) => {
    const name = String(url).split("/functions/")[1];
    h.calls.push({ url: String(url), method: init.method, headers: init.headers, body: JSON.parse(init.body) });
    const r = h.routes.get(name);
    if (!r) return { ok: false, status: 404, text: async () => "" };
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      text: async () => (typeof r.payload === "string" ? r.payload : JSON.stringify(r.payload)),
    };
  });
});

// Billing card derivation, verbatim from app/solo/[detail].tsx (key==="billing").
function billingCard(membership: MembershipVerdict) {
  const isElite = membership.state === "elite";
  return {
    eyebrow: "SOLO MEMBERSHIP",
    title: membership.title,
    badge: membership.badge,
    copy:
      membership.state === "unknown"
        ? "We could not read your membership from the ledger yet. Your status has not changed — tap retry."
        : membership.state === "attention"
          ? `Your Elite membership needs attention: ${membership.label}. Manage it to restore full access.`
          : membership.state === "ended"
            ? `Your Elite membership is ${membership.label.replace("Elite · ", "").toLowerCase()}. Renew to restore brokerage connections, advanced reports, and monthly AI Coach credits.`
            : isElite
              ? "Multi-brokerage access, monthly AI credits, and premium Solo tools."
              : "Elite connects your brokerage accounts and unlocks advanced reports and monthly AI Coach credits.",
    button:
      membership.state === "unknown"
        ? "Retry status check"
        : isElite
          ? "Cancel or manage membership"
          : membership.state === "attention"
            ? "Manage membership"
            : membership.state === "ended"
              ? "Renew Elite"
              : "Upgrade to Elite",
    recordCopy: membership.state === "unknown" ? "Status unavailable — retry" : membership.label,
  };
}
const banner = (message: string) =>
  `Membership status could not load from your ledger. Tap to retry. (${message.slice(0, 120)})`;

async function displayedCard(extra: Parameters<typeof resolveSoloMembership>[0] = {}) {
  const data = await base44Api.soloSubscription();
  const membership = resolveSoloMembership({ solo: data.subscription, ...extra });
  return { data, membership, card: billingCard(membership) };
}

describe("Solo status contract: request shape", () => {
  it("POSTs mobileGetSoloData {action:subscription}, Bearer + X-App-Id, no soloProfileId", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ tier: "elite", status: "active" }));
    await base44Api.soloSubscription();
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].url).toBe("https://base44.example/api/apps/test-app-id/functions/mobileGetSoloData");
    expect(h.calls[0].method).toBe("POST");
    expect(h.calls[0].body).toEqual({ action: "subscription" });
    expect(h.calls[0].headers.Authorization).toBe("Bearer test-access-token");
    expect(h.calls[0].headers["X-App-Id"]).toBe("test-app-id");
    expect(h.entityGets).toEqual([]); // primary answered: no direct read
  });
});

describe("Solo status contract: displayed card per ledger state", () => {
  it("elite/active (tier/status DTO) displays Elite Member / ACTIVE", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ tier: "elite", status: "active", provider: "stripe" }));
    const { membership, card } = await displayedCard();
    expect(membership).toMatchObject({ state: "elite", source: "solo", label: "Elite · Active" });
    expect(card).toEqual({
      eyebrow: "SOLO MEMBERSHIP", title: "Elite Member", badge: "ACTIVE",
      copy: "Multi-brokerage access, monthly AI credits, and premium Solo tools.",
      button: "Cancel or manage membership", recordCopy: "Elite · Active",
    });
  });

  it("elite/trialing (subscription_tier/subscription_status columns) displays TRIAL, never ACTIVE", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ subscription_tier: "elite", subscription_status: "trialing" }));
    const { membership, card } = await displayedCard();
    expect(membership).toMatchObject({ state: "elite", label: "Elite · Trial" });
    expect(card.title).toBe("Elite Member");
    expect(card.badge).toBe("TRIAL");
    expect(card.button).toBe("Cancel or manage membership");
    expect(card.recordCopy).toBe("Elite · Trial");
  });

  it("Tier/Status ledger labels nested in subscription parse the same", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ Tier: "elite", Status: "active" }));
    const { card } = await displayedCard();
    expect(card).toMatchObject({ title: "Elite Member", badge: "ACTIVE" });
  });

  it("free/free displays Free Member / FREE / Upgrade to Elite", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ subscription_tier: "free", subscription_status: "free" }));
    const { membership, card } = await displayedCard();
    expect(membership).toMatchObject({ state: "free", source: "solo" });
    expect(card).toEqual({
      eyebrow: "SOLO MEMBERSHIP", title: "Free Member", badge: "FREE",
      copy: "Elite connects your brokerage accounts and unlocks advanced reports and monthly AI Coach credits.",
      button: "Upgrade to Elite", recordCopy: "Free",
    });
  });

  it("solo Free is authoritative: stale billing Elite cannot override it", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ tier: "free", status: "free" }));
    const { membership, card } = await displayedCard({ billing: { tier: "elite", status: "active" } });
    expect(membership).toMatchObject({ state: "free", source: "solo" });
    expect(card.badge).toBe("FREE");
  });

  it("elite/expired displays ended + Renew Elite, never Free", async () => {
    route("mobileGetSoloData", 200, okEnvelope({ tier: "elite", status: "expired" }));
    const { membership, card } = await displayedCard();
    expect(membership).toMatchObject({ state: "ended", label: "Elite · Expired" });
    expect(card.title).toBe("Elite membership ended");
    expect(card.badge).toBe("EXPIRED");
    expect(card.copy).toBe(
      "Your Elite membership is expired. Renew to restore brokerage connections, advanced reports, and monthly AI Coach credits.",
    );
    expect(card.button).toBe("Renew Elite");
  });
});

describe("Solo status contract: 404 paths and direct-record fallback", () => {
  it("404 Solo profile not found -> direct SoloProfile record elite/active displays Elite", async () => {
    route("mobileGetSoloData", 404, errEnvelope("NOT_FOUND", "Solo profile not found."));
    h.entityRecord = { id: "sp-derrick", subscription_tier: "elite", subscription_status: "active" };
    const { membership, card } = await displayedCard();
    expect(h.calls.map(c => c.url.split("/functions/")[1])).toEqual(["mobileGetSoloData", "getDashboardMetrics"]);
    expect(h.entityGets).toEqual(["sp-derrick"]);
    expect(h.clientTokens).toEqual(["test-access-token"]); // direct read is authenticated as the member
    expect(membership).toMatchObject({ state: "elite", source: "solo" });
    expect(card).toMatchObject({ title: "Elite Member", badge: "ACTIVE", button: "Cancel or manage membership" });
  });

  it("empty Tier/Status in a 200 envelope -> direct record wins over unknown", async () => {
    route("mobileGetSoloData", 200, okEnvelope({}));
    h.entityRecord = { id: "sp-derrick", subscription_tier: "elite", subscription_status: "trialing" };
    const { card } = await displayedCard();
    expect(card).toMatchObject({ title: "Elite Member", badge: "TRIAL" });
  });

  it("404 Solo profile not found + direct read denied -> unavailable, banner quotes server, never Free", async () => {
    route("mobileGetSoloData", 404, errEnvelope("NOT_FOUND", "Solo profile not found."));
    h.entityError = new Error("permission denied");
    const error = await base44Api.soloSubscription().catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Solo profile not found.");
    const membership = resolveSoloMembership({ solo: undefined });
    const card = billingCard(membership);
    expect(membership.state).toBe("unknown");
    expect(card).toEqual({
      eyebrow: "SOLO MEMBERSHIP", title: "Membership status unavailable", badge: "RETRY",
      copy: "We could not read your membership from the ledger yet. Your status has not changed — tap retry.",
      button: "Retry status check", recordCopy: "Status unavailable — retry",
    });
    expect(banner((error as Error).message)).toBe(
      "Membership status could not load from your ledger. Tap to retry. (Solo profile not found.)",
    );
  });

  it("route 404 (no JSON body) + direct record -> Elite; both failing keeps generic reason", async () => {
    route("mobileGetSoloData", 404, "");
    h.entityRecord = { id: "sp-derrick", subscription_tier: "elite", subscription_status: "active" };
    const { card } = await displayedCard();
    expect(card).toMatchObject({ title: "Elite Member", badge: "ACTIVE" });

    h.entityError = new Error("permission denied");
    const error = await base44Api.soloSubscription().catch((e: Error) => e);
    expect((error as Error).message).toBe("This record is no longer available.");
    expect(banner((error as Error).message)).toBe(
      "Membership status could not load from your ledger. Tap to retry. (This record is no longer available.)",
    );
  });

  it("err envelope delivered with HTTP 200 still surfaces the server message", async () => {
    route("mobileGetSoloData", 200, errEnvelope("NOT_FOUND", "Solo profile not found."));
    h.entityError = new Error("permission denied");
    const error = await base44Api.soloSubscription().catch((e: Error) => e);
    expect((error as Error).message).toBe("Solo profile not found.");
  });

  it("direct record with mismatched id is rejected, never displayed", async () => {
    route("mobileGetSoloData", 404, errEnvelope("NOT_FOUND", "Solo profile not found."));
    h.entityRecord = { id: "sp-someone-else", subscription_tier: "elite", subscription_status: "active" };
    const error = await base44Api.soloSubscription().catch((e: Error) => e);
    expect((error as Error).message).toBe("Solo profile not found.");
  });
});

describe("Solo status contract: card strings are tied to the screen source", () => {
  it("app/solo/[detail].tsx contains the exact copy/button/banner templates asserted above", () => {
    const src = readFileSync("app/solo/[detail].tsx", "utf8");
    for (const s of [
      "SOLO MEMBERSHIP",
      "We could not read your membership from the ledger yet. Your status has not changed — tap retry.",
      "Multi-brokerage access, monthly AI credits, and premium Solo tools.",
      "Elite connects your brokerage accounts and unlocks advanced reports and monthly AI Coach credits.",
      "Retry status check",
      "Cancel or manage membership",
      "Manage membership",
      "Renew Elite",
      "Upgrade to Elite",
      "Status unavailable — retry",
      "Membership status could not load from your ledger. Tap to retry.",
    ]) expect(src).toContain(s);
  });
});
