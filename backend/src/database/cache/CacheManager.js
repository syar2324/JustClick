import { LRUCache } from 'lru-cache';

class CacheManager {
  constructor() {
    this.cache = new LRUCache({
      max: 500,
      ttl: 1000 * 60 * 10, // 10 minutes default
    });
  }

  get(key) {
    return this.cache.get(key);
  }

  set(key, value, ttlMs = null) {
    const opts = ttlMs ? { ttl: ttlMs } : {};
    this.cache.set(key, value, opts);
  }

  has(key) {
    return this.cache.has(key);
  }

  delete(key) {
    this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
  }

  async getOrFetch(key, fetchFn, ttlMs = null) {
    if (this.has(key)) return this.get(key);
    const value = await fetchFn();
    this.set(key, value, ttlMs);
    return value;
  }
}

export const cacheManager = new CacheManager();
