import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { processTriageRequest } from '@/application/use-cases/process-triage-request';
import { logEvent } from '@/shared/utilities/logger';
import {
  buildErrorResponse,
  enforceSecurityAndRateLimit,
  parseJsonPayload,
} from './request-security';

/** Handle POST /api/triage requests through security validation, triage processing, and safe response serialization. */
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
