import { cosharesApi } from "./api";
import type { CoachRequest } from "../models/coach";

// No model calls, token estimates, credit deductions or retries in the client.
// The shared server route owns authorization, context, accounting and persistence.
export const aiService = {
  submitSoloPrompt(input: CoachRequest) {
    if (!input.prompt.trim()) return Promise.reject(new Error("Enter a message for Coach."));
    return cosharesApi.runSoloCoach({ ...input, prompt: input.prompt.trim() });
  },
  submitClubPrompt(input: CoachRequest) {
    if (!input.prompt.trim()) return Promise.reject(new Error("Enter a message for Coach."));
    return cosharesApi.runSoloCoach({ ...input, prompt: input.prompt.trim() });
  },
  submitCirclePrompt(input: CoachRequest) {
    if (!input.prompt.trim()) return Promise.reject(new Error("Enter a message for Coach."));
    return cosharesApi.runSoloCoach({ ...input, prompt: input.prompt.trim() });
  },
};
