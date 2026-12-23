// Neon free tier suspends compute when idle; first query after sleep can
// fail while it wakes. Retry transient connection errors only — never
// retry real query errors (bad data, constraints), and only wrap reads.
const TRANSIENT = /can't reach database|connection|timed out|timeout|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|socket|terminating connection|server closed|P1001|P1002|P1008|P1017/i;

export function isTransientDbError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return TRANSIENT.test(code) || TRANSIENT.test(msg);
}

export async function withDbRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delaysMs: number[] = [400, 1200],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (!isTransientDbError(err) || i === attempts - 1) throw err;
      await sleep(delaysMs[i] ?? 1200);
    }
  }
  throw last;
}
