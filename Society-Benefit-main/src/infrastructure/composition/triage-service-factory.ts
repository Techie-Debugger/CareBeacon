import type { ExternalVerifierPort } from '@/application/ports/external-verifier';
import type { TriageExtractorPort } from '@/application/ports/triage-extractor';
import { loadServerConfig, type ServerConfig } from '@/shared/configuration/env';
import { AppError } from '@/shared/errors/app-error';
import { CompositeExternalVerifier } from '../data-sources/composite-external-verifier';
import { GeminiTriageExtractor } from '../gemini/gemini-triage-extractor';
import { TestFixtureTriageExtractor } from '../gemini/test-fixture-extractor';
import { SlidingWindowRateLimiter } from '../security/rate-limiter';

/** TriageRuntimeServices exported symbol. */
export interface TriageRuntimeServices {
  readonly config: ServerConfig;
  readonly extractor: TriageExtractorPort;
  readonly externalVerifier: ExternalVerifierPort;
  readonly rateLimiter: SlidingWindowRateLimiter;
}

let cachedRateLimiter:
  { readonly key: string; readonly limiter: SlidingWindowRateLimiter } | undefined;

function getRateLimiter(config: ServerConfig): SlidingWindowRateLimiter {
  const key = `${String(config.rateLimitMaxRequests)}:${String(config.rateLimitWindowMs)}`;
  if (cachedRateLimiter?.key !== key) {
    cachedRateLimiter = {
      key,
      limiter: new SlidingWindowRateLimiter(config.rateLimitMaxRequests, config.rateLimitWindowMs),
    };
  }
  return cachedRateLimiter.limiter;
}

/** createTriageRuntimeServices exported symbol. */
export function createTriageRuntimeServices(
  env: NodeJS.ProcessEnv = process.env,
): TriageRuntimeServices {
  const config = loadServerConfig(env);

  let extractor: TriageExtractorPort;
  if (config.testFixtureMode) {
    extractor = new TestFixtureTriageExtractor(config.geminiModel);
  } else if (config.geminiApiKey) {
    extractor = new GeminiTriageExtractor({
      apiKey: config.geminiApiKey,
      model: config.geminiModel,
      timeoutMs: config.geminiTimeoutMs,
      maxOutputTokens: config.geminiMaxOutputTokens,
    });
  } else {
    throw new AppError({
      code: 'CONFIGURATION_ERROR',
      httpStatus: 503,
      userMessage: 'Gemini API key is not configured on the server.',
      recoveryGuidance:
        'Set GEMINI_API_KEY in your server environment (.env.local) and restart the server. For immediate emergencies, call 911.',
      retryable: false,
    });
  }

  const externalVerifier = new CompositeExternalVerifier({
    enabled: config.liveVerificationEnabled,
    timeoutMs: config.externalVerifierTimeoutMs,
  });

  return {
    config,
    extractor,
    externalVerifier,
    rateLimiter: getRateLimiter(config),
  };
}
