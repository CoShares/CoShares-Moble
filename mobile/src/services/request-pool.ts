export class RequestTimeoutError extends Error {
  readonly code = "REQUEST_TIMEOUT";
  constructor() { super("The request timed out."); this.name = "RequestTimeoutError"; }
}

type QueueEntry<T> = {
  task: (signal: AbortSignal) => Promise<T>;
  controller: AbortController;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
  timeoutMs: number;
  timeout?: ReturnType<typeof setTimeout>;
  detach?: () => void;
};

export function createRequestPool(maxConcurrent = 6) {
  let active = 0;
  const queue: QueueEntry<unknown>[] = [];
  const controllers = new Set<AbortController>();

  const drain = () => {
    while (active < maxConcurrent && queue.length) {
      const entry = queue.shift()!;
      if (entry.controller.signal.aborted) {
        if (entry.timeout) clearTimeout(entry.timeout);
        entry.detach?.();
        continue;
      }
      active += 1;
      controllers.add(entry.controller);
      // A queued request has not touched the network yet. Starting its timeout
      // here prevents navigation bursts from expiring work while it waits for a
      // connection slot, which previously made later screens fail in waves.
      entry.timeout = setTimeout(() => {
        entry.controller.abort();
        entry.reject(new RequestTimeoutError());
      }, entry.timeoutMs);
      void entry.task(entry.controller.signal).then(entry.resolve, entry.reject).finally(() => {
        active -= 1;
        controllers.delete(entry.controller);
        if (entry.timeout) clearTimeout(entry.timeout);
        entry.detach?.();
        drain();
      });
    }
  };

  const run = <T>(task: (signal: AbortSignal) => Promise<T>, options: {signal?: AbortSignal; timeoutMs?: number} = {}) => new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    const entry: QueueEntry<T> = {task, controller, resolve, reject, timeoutMs: options.timeoutMs ?? 20_000};
    const abort = () => { controller.abort(); if (entry.timeout) clearTimeout(entry.timeout); reject(options.signal?.reason ?? new Error("Request cancelled.")); };
    if (options.signal) {
      if (options.signal.aborted) return abort();
      options.signal.addEventListener("abort", abort, {once: true});
      entry.detach = () => options.signal?.removeEventListener("abort", abort);
    }
    queue.push(entry as QueueEntry<unknown>);
    drain();
  });

  const cancelAll = () => {
    for (const controller of controllers) controller.abort();
    for (const entry of queue.splice(0)) {
      entry.controller.abort();
      if (entry.timeout) clearTimeout(entry.timeout);
      entry.detach?.();
      entry.reject(new Error("Request cancelled."));
    }
  };

  return {run, cancelAll, snapshot: () => ({active, queued: queue.length})};
}
