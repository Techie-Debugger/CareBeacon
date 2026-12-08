const REDACTION_PATTERNS: ReadonlyArray<{ readonly regex: RegExp; readonly replacement: string }> =
  [
    { regex: /AIza[0-9A-Za-z_-]{35}/g, replacement: '[REDACTED_API_KEY]' },
    { regex: /Bearer\s+[A-Za-z0-9._-]{12,}/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
    {
      regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      replacement: '[REDACTED_EMAIL]',
    },
    {
      regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g,
      replacement: '[REDACTED_PHONE]',
    },
    { regex: /\b\d{3}-\d{2}-\d{4}\b/g, replacement: '[REDACTED_SSN]' },
  ];

/** redactSensitiveFields exported symbol. */
export function redactSensitiveFields(input: string): string {
  let output = input;
  for (const { regex, replacement } of REDACTION_PATTERNS) {
    output = output.replace(regex, replacement);
  }
  return output;
}

/** LogLevel exported symbol. */
export type LogLevel = 'info' | 'warn' | 'error';

/** LogContext exported symbol. */
export interface LogContext {
  readonly requestId: string;
  readonly stage?: string;
  readonly latencyMs?: number;
  readonly errorCode?: string;
  readonly meta?: Readonly<Record<string, string | number | boolean>>;
}

function sanitizeMeta(
  meta: Readonly<Record<string, string | number | boolean>>,
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(meta)) {
    clean[key] = typeof value === 'string' ? redactSensitiveFields(value) : value;
  }
  return clean;
}

/** logEvent exported symbol. */
export function logEvent(level: LogLevel, message: string, context: LogContext): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message: redactSensitiveFields(message),
    requestId: context.requestId,
    ...(context.stage ? { stage: context.stage } : {}),
    ...(context.latencyMs !== undefined ? { latencyMs: context.latencyMs } : {}),
    ...(context.errorCode ? { errorCode: context.errorCode } : {}),
    ...(context.meta ? { meta: sanitizeMeta(context.meta) } : {}),
  };

  const serialized = JSON.stringify(payload);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    process.stdout.write(`${serialized}\n`);
  }
}
