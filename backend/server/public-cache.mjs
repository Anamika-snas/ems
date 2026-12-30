/**
 * server/public-cache.mjs
 *
 * Short memory for replies that are the same for every visitor (public
 * event and club lists), so 500 people opening the events page cost one
 * database read, not 500.
 *
 *  - only paths in isPublicPath are kept, and only for a few seconds
 *  - people asking for the same thing at the same moment share one read
 *  - any change made through the backend empties it at once
 */

const MAX_ENTRIES = 500;
export const MAX_CACHED_BYTES = 2 * 1024 * 1024;

/** Replies here never depend on who is asking (/sb ignores cookies). */
export function isPublicPath(pathname) {
  return (
    pathname.startsWith("/sb/rest/v1/") ||
    pathname === "/api/clubs/summary" ||
    /^\/api\/clubs\/[^/]+\/stats$/.test(pathname)
  );
}

/** Live-event queries carry the current time; the minute is exact enough. */
export function cacheKey(req) {
  const url = req.url.replace(
    /(publish_at\.lte\.\d{4}-\d\d-\d\dT\d\d(?::|%3A)\d\d)(?::|%3A)\d\d(?:\.\d+)?Z/gi,
    "$1"
  );
  const h = req.headers;
  return [
    url,
    h.accept ?? "",
    h["accept-profile"] ?? "",
    h.prefer ?? "",
    h.range ?? "",
  ].join("\n");
}

export class PublicCache {
  constructor(seconds) {
    this.ttl = seconds * 1000;
    this.entries = new Map();
    this.pending = new Map();
    this.version = 0;
    this.stats = { hits: 0, shared: 0, misses: 0 };
  }

  /** Something changed: forget everything, including reads under way. */
  clear() {
    this.version += 1;
    this.entries.clear();
    this.pending.clear();
  }

  /** The kept reply for this key, else load() it (once for all callers). */
  async get(key, load) {
    const hit = this.entries.get(key);
    if (hit && hit.until > Date.now()) {
      this.stats.hits += 1;
      return hit.reply;
    }
    const running = this.pending.get(key);
    if (running) {
      this.stats.shared += 1;
      return running;
    }
    this.stats.misses += 1;
    const version = this.version;
    const p = load().then(
      (reply) => {
        if (this.pending.get(key) === p) this.pending.delete(key);
        // A change happened while reading: this may be the old state.
        if (
          version === this.version &&
          reply.status === 200 &&
          !reply.headers["set-cookie"] &&
          reply.body.length <= MAX_CACHED_BYTES
        ) {
          if (this.entries.size >= MAX_ENTRIES)
            this.entries.delete(this.entries.keys().next().value);
          this.entries.set(key, { reply, until: Date.now() + this.ttl });
        }
        return reply;
      },
      (err) => {
        if (this.pending.get(key) === p) this.pending.delete(key);
        throw err;
      }
    );
    this.pending.set(key, p);
    return p;
  }
}
