import { cosharesApi } from "./api";
import { recordActivity, type ActivityEnvironmentType } from "./activity";
import type { CoachRequest } from "../models/coach";

// No model calls, token estimates, credit deductions or retries in the client.
// The shared server route owns authorization, context, accounting and persistence.
function submit(input: CoachRequest, environmentType: ActivityEnvironmentType) {
  if (!input.prompt.trim()) return Promise.reject(new Error("Enter a message for Coach."));
  // Batch 9 API audit: aiCoachRun is a paid mutation with no dedupe in the
  // transport. Every send carries one client request id (reused when the
  // caller retries the same send) so Base44 can make the credit charge
  // idempotent; until the server honors it, the key is inert metadata.
  const clientRequestId = input.clientRequestId ?? globalThis.crypto?.randomUUID?.() ?? `coach-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  recordActivity({ action: "coach_asked", environmentType });
  return cosharesApi.runSoloCoach({ ...input, prompt: input.prompt.trim(), clientRequestId });
}
export const aiService = {
  submitSoloPrompt: (input: CoachRequest) => submit(input, "solo"),
  submitClubPrompt: (input: CoachRequest) => submit(input, "club"),
  submitCirclePrompt: (input: CoachRequest) => submit(input, "circle"),
};
