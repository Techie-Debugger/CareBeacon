import { NextResponse } from 'next/server';
import { loadServerConfig } from '@/shared/configuration/env';

/** GET exported symbol. */
export function GET(): NextResponse {
  const config = loadServerConfig();
  return NextResponse.json(
    {
      status: 'ok',
      geminiConfigured: Boolean(config.geminiApiKey),
      model: config.geminiModel,
      liveVerificationEnabled: config.liveVerificationEnabled,
      testFixtureMode: config.testFixtureMode,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
