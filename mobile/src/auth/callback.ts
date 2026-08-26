import { z } from "zod";

const callbackSchema = z.object({ access_token: z.string().min(20), state: z.string().min(32) });
const allowedDev = { scheme: "coshares", hostname: "auth", path: "callback" };
const allowedRelease = { scheme: "https", hostname: "mobile.coshares.com", path: "auth/callback" };

export function parseAuthCallback(url: string, expectedState: string) {
  const parsed = new URL(url);
  const target = { scheme: parsed.protocol.replace(":", ""), hostname: parsed.hostname || null, path: parsed.pathname.replace(/^\//, "") };
  const allowed = (target.scheme === allowedDev.scheme && target.hostname === allowedDev.hostname && target.path === allowedDev.path) ||
    (target.scheme === allowedRelease.scheme && target.hostname === allowedRelease.hostname && target.path === allowedRelease.path);
  if (!allowed) throw new Error("Untrusted authentication callback");
  const values = callbackSchema.parse({ access_token: parsed.searchParams.get("access_token"), state: parsed.searchParams.get("state") });
  if (!timingSafeEqual(values.state, expectedState)) throw new Error("Authentication state mismatch");
  return { accessToken: values.access_token };
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
