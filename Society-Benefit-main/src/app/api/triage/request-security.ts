import { NextResponse } from 'next/server';
import {
  createTriageRuntimeServices,
  type TriageRuntimeServices,
} from '@/infrastructure/composition/triage-service-factory';
import { AppError, normalizeUnknownError } from '@/shared/errors/app-error';
import { logEvent } from '@/shared/utilities/logger';

const MAX_REQUEST_BODY_BYTES = 18 * 1024 * 1024;

function resolveClientIdentifier(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  return request.headers.get('x-real-ip') ?? 'local-client';
}

function getRequestUrlOrigin(request: Request): string | null {
  try {
    return new URL(request.url).origin;
  } catch {
    return null;
  }
}

function isOriginPermitted(request: Request, allowedOrigins: readonly string[]): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }
  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }
  const requestOrigin = getRequestUrlOrigin(request);
  if (requestOrigin && origin === requestOrigin) {
    return true;
  }
  return allowedOrigins.includes(origin);
}

function payloadTooLargeError(): AppError {
  return new AppError({
    code: 'INVALID_INPUT',
    httpStatus: 413,
    userMessage: 'Request payload exceeds maximum allowed size.',
    recoveryGuidance: 'Reduce attachment sizes under 4 MB each and retry.',
    retryable: false,
  });
}

async function readBoundedBodyText(request: Request): Promise<string> {
  if (!request.body) {
    return request.text();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    totalBytes += chunk.value.byteLength;
    if (totalBytes > MAX_REQUEST_BODY_BYTES) {
      await reader.cancel();
      throw payloadTooLargeError();
    }
    chunks.push(chunk.value);
  }

  return Buffer.concat(chunks, totalBytes).toString('utf8');
}

/** Enforce JSON Content-Type, bounded Content-Length, and parse the JSON body. */
export async function parseJsonPayload(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new AppError({
      code: 'INVALID_INPUT',
      httpStatus: 415,
      userMessage: 'Content-Type must be application/json.',
      recoveryGuidance: 'Submit requests using JSON encoding.',
      retryable: false,
    });
  }
  const rawLength = request.headers.get('content-length');
  if (rawLength !== null) {
    const contentLength = Number(rawLength);
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      throw new AppError({
        code: 'INVALID_INPUT',
        httpStatus: 400,
        userMessage: 'Invalid Content-Length header.',
        recoveryGuidance: 'Verify your request headers and retry.',
        retryable: false,
      });
    }
    if (contentLength > MAX_REQUEST_BODY_BYTES) {
      throw payloadTooLargeError();
    }
  }
  const bodyText = await readBoundedBodyText(request);
  try {
    const parsed: unknown = JSON.parse(bodyText);
    return parsed;
  } catch {
    throw new AppError({
      code: 'INVALID_INPUT',
      httpStatus: 400,
      userMessage: 'Malformed JSON request body.',
      recoveryGuidance: 'Verify your request format and retry.',
      retryable: false,
    });
  }
}

/** Validate request origin and sliding-window rate limits, returning runtime services. */
export function enforceSecurityAndRateLimit(request: Request): TriageRuntimeServices {
  const services = createTriageRuntimeServices();
  if (!isOriginPermitted(request, services.config.allowedOrigins)) {
    throw new AppError({
      code: 'AUTHORIZATION_ERROR',
      httpStatus: 403,
      userMessage: 'Cross-origin request blocked by security policy.',
      recoveryGuidance: 'Use the application from an authorized origin.',
      retryable: false,
    });
  }

  const rateDecision = services.rateLimiter.check(resolveClientIdentifier(request));
  const retryAfterSeconds = Math.max(1, Math.ceil((rateDecision.resetAtMs - Date.now()) / 1000));
  if (!rateDecision.allowed) {
    throw new AppError({
      code: 'RATE_LIMITED',
      httpStatus: 429,
      userMessage: 'Too many triage requests from this client.',
      recoveryGuidance:
        'Wait up to one minute before submitting again, or call 911 for urgent emergencies.',
      retryable: true,
      retryAfterSeconds,
      internalDetail: `Rate limit exceeded; retry after ${String(retryAfterSeconds)}s`,
    });
  }
  return services;
}

/** Build a sanitized JSON error NextResponse with request correlation and caching headers. */
export function buildErrorResponse(
  error: unknown,
  requestId: string,
  startMs: number,
): NextResponse {
  const normalized = normalizeUnknownError(error);
  logEvent('error', normalized.internalDetail ?? normalized.userMessage, {
    requestId,
    stage: 'error',
    latencyMs: Date.now() - startMs,
    errorCode: normalized.code,
  });

  const headers: Record<string, string> = {
    'X-Request-Id': requestId,
    'Cache-Control': 'no-store',
  };
  if (normalized.code === 'RATE_LIMITED') {
    headers['Retry-After'] = String(normalized.retryAfterSeconds ?? 60);
  }

  return NextResponse.json(normalized.toPublicResponse(requestId), {
    status: normalized.httpStatus,
    headers,
  });
}
