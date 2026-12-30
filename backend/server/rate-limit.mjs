/** Fixed-window request counter: allow(key) is false once over the limit. */
export class RateLimiter {
  constructor(limit, windowMs = 60_000, maxKeys = 100_000) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.hits = new Map();
    this.sweep = setInterval(() => {
      const now = Date.now();
      for (const [k, h] of this.hits) if (h.until <= now) this.hits.delete(k);
    }, windowMs);
    this.sweep.unref();
  }

  allow(key, now = Date.now()) {
    let h = this.hits.get(key);
    if (!h || h.until <= now) {
      if (!h && this.hits.size >= this.maxKeys)
        this.hits.delete(this.hits.keys().next().value);
      h = { n: 0, until: now + this.windowMs };
      this.hits.set(key, h);
    }
    h.n += 1;
    return h.n <= this.limit;
  }
}
