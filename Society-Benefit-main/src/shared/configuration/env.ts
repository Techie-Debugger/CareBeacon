import { z } from 'zod';

const BooleanFlagSchema = z
  .enum(['true', 'false'])
  .optional()
  .transform((val) => val === 'true');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-4-hydrogen'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
  GEMINI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(256).max(16384).default(4096),
  LIVE_VERIFICATION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  EXTERNAL_VERIFIER_TIMEOUT_MS: z.coerce.number().int().min(500).max(15000).default(4000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(500).default(20),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),
  APP_TEST_FIXTURE_MODE: BooleanFlagSchema,
});

/** ServerConfig exported symbol. */
export interface ServerConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly geminiApiKey: string | undefined;
  readonly geminiModel: string;
  readonly geminiTimeoutMs: number;
  readonly geminiMaxOutputTokens: number;
  readonly liveVerificationEnabled: boolean;
  readonly externalVerifierTimeoutMs: number;
  readonly rateLimitMaxRequests: number;
  readonly rateLimitWindowMs: number;
  readonly allowedOrigins: readonly string[];
  readonly testFixtureMode: boolean;
}

/** loadServerConfig exported symbol. */
export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = EnvSchema.parse(env);
  const allowedOrigins = parsed.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  // Never allow test fixture mode in production regardless of env flags.
  const testFixtureMode = parsed.NODE_ENV !== 'production' && parsed.APP_TEST_FIXTURE_MODE;

  return {
    nodeEnv: parsed.NODE_ENV,
    geminiApiKey:
      parsed.GEMINI_API_KEY && parsed.GEMINI_API_KEY.length > 0 ? parsed.GEMINI_API_KEY : undefined,
    geminiModel: parsed.GEMINI_MODEL,
    geminiTimeoutMs: parsed.GEMINI_TIMEOUT_MS,
    geminiMaxOutputTokens: parsed.GEMINI_MAX_OUTPUT_TOKENS,
    liveVerificationEnabled: parsed.LIVE_VERIFICATION_ENABLED,
    externalVerifierTimeoutMs: parsed.EXTERNAL_VERIFIER_TIMEOUT_MS,
    rateLimitMaxRequests: parsed.RATE_LIMIT_MAX_REQUESTS,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    allowedOrigins,
    testFixtureMode,
  };
}
