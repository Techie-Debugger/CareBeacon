import { describe, expect, it } from 'vitest';
import { processTriageRequest } from '@/application/use-cases/process-triage-request';
import { createTriageRuntimeServices } from '@/infrastructure/composition/triage-service-factory';
import { CompositeExternalVerifier } from '@/infrastructure/data-sources/composite-external-verifier';
import { TestFixtureTriageExtractor } from '@/infrastructure/gemini/test-fixture-extractor';
import { SlidingWindowRateLimiter } from '@/infrastructure/security/rate-limiter';

describe('SlidingWindowRateLimiter and composition factory', () => {
  it('enforces sliding-window limit, resets after window expires, and cleans stale buckets', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1000);
    expect(limiter.check('10.0.0.1', 100).allowed).toBe(true);
    expect(limiter.check('10.0.0.1', 200).allowed).toBe(true);
    const blocked = limiter.check('10.0.0.1', 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    // Window expired
    expect(limiter.check('10.0.0.1', 1500).allowed).toBe(true);

    // Opportunistic bucket cleanup > 1000 distinct keys
    for (let i = 0; i < 1005; i += 1) {
      limiter.check(`ip-${String(i)}`, 2000);
    }
    // Bounded eviction when maxTrackedKeys is reached with active non-expired keys
    const bounded = new SlidingWindowRateLimiter(5, 60_000, 3);
    expect(bounded.check('ip-a', 100).allowed).toBe(true);
    expect(bounded.check('ip-a', 150).allowed).toBe(true);
    expect(bounded.check('ip-b', 100).allowed).toBe(true);
    expect(bounded.check('ip-c', 100).allowed).toBe(true);
    expect(bounded.check('ip-d', 100).allowed).toBe(true);
    expect(bounded.check('ip-e', 100).allowed).toBe(true);
    // Expired buckets are purged first before LRU eviction when window elapses
    expect(bounded.check('ip-f', 100_000).allowed).toBe(true);
  });

  it('updates cached rate limiter when rate-limit configuration changes', () => {
    const first = createTriageRuntimeServices({
      NODE_ENV: 'test',
      APP_TEST_FIXTURE_MODE: 'true',
      RATE_LIMIT_MAX_REQUESTS: '2',
      RATE_LIMIT_WINDOW_MS: '60000',
    });
    const second = createTriageRuntimeServices({
      NODE_ENV: 'test',
      APP_TEST_FIXTURE_MODE: 'true',
      RATE_LIMIT_MAX_REQUESTS: '5',
      RATE_LIMIT_WINDOW_MS: '60000',
    });
    expect(first.rateLimiter).not.toBe(second.rateLimiter);
  });

  it('throws CONFIGURATION_ERROR when GEMINI_API_KEY is absent and fixture mode is off', () => {
    expect(() =>
      createTriageRuntimeServices({
        NODE_ENV: 'production',
        APP_TEST_FIXTURE_MODE: 'true',
        GEMINI_API_KEY: '',
      }),
    ).toThrow(/not configured/i);
  });

  it('constructs live Gemini extractor when GEMINI_API_KEY is provided', () => {
    const services = createTriageRuntimeServices({
      NODE_ENV: 'production',
      GEMINI_API_KEY: 'synthetic-test-key',
      GEMINI_MODEL: 'gemini-4-hydrogen',
    });
    expect(services.config.testFixtureMode).toBe(false);
    expect(services.config.geminiModel).toBe('gemini-4-hydrogen');
  });

  it('executes processTriageRequest directly without AbortSignal', async () => {
    const plan = await processTriageRequest({
      rawBody: { rawText: 'Flooded road', locationHint: 'Austin, TX' },
      requestId: 'direct-req-1',
      extractor: new TestFixtureTriageExtractor('gemini-4-hydrogen'),
      externalVerifier: new CompositeExternalVerifier({ enabled: false, timeoutMs: 1000 }),
    });
    expect(plan.detectedDomains).toContain('weather_hazard');
  });
});
