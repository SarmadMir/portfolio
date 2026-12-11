/**
 * A sliding-window counter kept in memory. It is per server instance: on a
 * serverless host each warm instance counts on its own and a cold start
 * forgets, so this only slows down a loop of requests. The deploy should
 * add a Vercel Firewall rate-limit rule on /api/contact for the real limit.
 */
export function createRateLimiter({ limit, windowMs, maxKeys = 5000 }: { limit: number; windowMs: number; maxKeys?: number }) {
  const hits = new Map<string, number[]>();

  const recent = (key: string, now: number) => (hits.get(key) ?? []).filter((time) => now - time < windowMs);

  return {
    /** Seconds to wait when the key is at its limit, otherwise 0. Does not count. */
    retryAfter(key: string, now = Date.now()): number {
      const times = recent(key, now);
      if (times.length < limit) return 0;
      return Math.max(1, Math.ceil((times[0] + windowMs - now) / 1000));
    },
    /** Counts one use of the key. */
    record(key: string, now = Date.now()): void {
      if (hits.size >= maxKeys && !hits.has(key)) {
        for (const [other, times] of hits) if (recent(other, now).length === 0 || times.length === 0) hits.delete(other);
        // Still full of live keys: drop the oldest rather than grow without bound.
        if (hits.size >= maxKeys) hits.delete(hits.keys().next().value as string);
      }
      hits.set(key, [...recent(key, now), now]);
    },
  };
}
