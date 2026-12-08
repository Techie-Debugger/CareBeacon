/** RateLimitDecision exported symbol. */
export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetAtMs: number;
}

const DEFAULT_MAX_TRACKED_KEYS = 2000;

/**
 * Process-local sliding-window rate limiter for single-instance abuse protection.
 * Enforces a bounded key capacity to prevent unbounded memory growth under IP-rotation floods.
 * Distributed multi-instance deployments should back this interface with a shared store.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;

  constructor(
    maxRequests: number,
    windowMs: number,
    maxTrackedKeys: number = DEFAULT_MAX_TRACKED_KEYS,
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxTrackedKeys = maxTrackedKeys;
  }

  private evictIfNeeded(cutoff: number): void {
    if (this.buckets.size < this.maxTrackedKeys) {
      return;
    }
    for (const [bucketKey, timestamps] of this.buckets.entries()) {
      if (timestamps.every((ts) => ts <= cutoff)) {
        this.buckets.delete(bucketKey);
      }
    }
    while (this.buckets.size >= this.maxTrackedKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.buckets.delete(oldestKey);
    }
  }

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const cutoff = nowMs - this.windowMs;
    const raw = this.buckets.get(key);
    const existing = raw ? raw.filter((ts) => ts > cutoff) : [];

    // Refresh Map insertion order so active keys are not evicted ahead of idle keys.
    if (raw !== undefined) {
      this.buckets.delete(key);
    } else {
      this.evictIfNeeded(cutoff);
    }

    if (existing.length >= this.maxRequests) {
      const oldest = existing[0] ?? nowMs;
      this.buckets.set(key, existing);
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: oldest + this.windowMs,
      };
    }

    existing.push(nowMs);
    this.buckets.set(key, existing);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.length),
      resetAtMs: nowMs + this.windowMs,
    };
  }
}
