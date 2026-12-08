import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { processTriageRequest } from '@/application/use-cases/process-triage-request';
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

function isOriginPermitted(request: Request, allowedOrigins: readonly string[]): boolean {
  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }
  const host = request.headers.get('host');
  if (host && (origin === `http://${host}` || origin === `https://${host}`)) {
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

async function parseJsonPayload(request: Request): Promise<unknown> {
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
    return JSON.parse(bodyText) as unknown;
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

function enforceSecurityAndRateLimit(request: Request): TriageRuntimeServices {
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

function buildErrorResponse(error: unknown, requestId: string, startMs: number): NextResponse {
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

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = randomUUID();
  const startMs = Date.now();

  try {
    const services = enforceSecurityAndRateLimit(request);
    const rawBody = await parseJsonPayload(request);
    const plan = await processTriageRequest({
      rawBody,
      requestId,
      extractor: services.extractor,
      externalVerifier: services.externalVerifier,
      signal: request.signal,
    });

    logEvent('info', 'Triage pipeline completed', {
      requestId,
      stage: 'complete',
      latencyMs: Date.now() - startMs,
      meta: { riskLevel: plan.riskLevel, domainCount: plan.detectedDomains.length },
    });

    return NextResponse.json(plan, {
      status: 200,
      headers: {
        'X-Request-Id': requestId,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return buildErrorResponse(error, requestId, startMs);
  }
}
