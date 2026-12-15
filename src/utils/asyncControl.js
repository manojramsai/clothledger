/**
 * Lightweight concurrency primitives for multi-deal load protection:
 * - KeyedMutex: serializes async work per key (e.g. per shopId) while allowing cross-shop parallelism.
 * - ConcurrencyLimiter: bounds concurrent outbound HTTP calls to external APIs.
 * - retryTransient: retries transient 429/502/503/504 failures with jittered backoff.
 */

export class KeyedMutex {
  constructor() {
    this.queues = new Map();
  }

  async withLock(key, fn) {
    const prev = this.queues.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => next, () => next);
    this.queues.set(key, chained);

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.queues.get(key) === chained) {
        this.queues.delete(key);
      }
    }
  }

  activeCount() {
    return this.queues.size;
  }
}

export class ConcurrencyLimiter {
  constructor(maxConcurrent = 4) {
    this.maxConcurrent = Math.max(1, Number(maxConcurrent) || 4);
    this.active = 0;
    this.waiters = [];
  }

  async run(fn) {
    if (this.active >= this.maxConcurrent) {
      await new Promise((resolve) => this.waiters.push(resolve));
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }

  stats() {
    return {
      maxConcurrent: this.maxConcurrent,
      active: this.active,
      queued: this.waiters.length
    };
  }
}

export async function retryTransient(fn, { retries = 1, baseDelayMs = 200 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = err?.status;
      const isTransient = status === 429 || status === 502 || status === 503 || status === 504;
      if (!isTransient || attempt >= retries) {
        throw err;
      }
      attempt += 1;
      const jitter = Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt + jitter));
    }
  }
}
