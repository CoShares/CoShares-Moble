// Batch 12 (Derrick Dec 21 screenshot 3): first Connect tap failed with
// "Connection unavailable", leaving and returning worked. The start call
// now retries once silently on transient failure before any alert, with
// the same idempotency key on both attempts so a retry can never create
// a duplicate connection session server-side.
export type StartResult = { success: boolean; redirectUrl?: string | null; error?: string | null; message?: string | null };

const PERMANENT = /unauthor|forbidden|not eligible|ineligible|invalid|not verified|verification required|already connected/i;

export function isTransientStartFailure(message: string): boolean {
  return !PERMANENT.test(message);
}

export async function startBrokerageWithRetry<T extends StartResult>(
  start: (idempotencyKey: string) => Promise<T>,
  idempotencyKey: string,
  wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms)),
): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await start(idempotencyKey);
      if (result.success && result.redirectUrl) return result;
      const message = result.error || result.message || "CoShares could not start this brokerage connection.";
      if (!isTransientStartFailure(message) || attempt === 1) throw new Error(message);
      lastError = new Error(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!isTransientStartFailure(message) || attempt === 1) throw error instanceof Error ? error : new Error(message);
      lastError = error instanceof Error ? error : new Error(message);
    }
    await wait(700);
  }
  throw lastError ?? new Error("CoShares could not start this brokerage connection.");
}

export function brokerageStartKey(scope: string, brokerageId: string, nonce: string): string {
  return `brokerage-start:${scope}:${brokerageId}:${nonce}`;
}
