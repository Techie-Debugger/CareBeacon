import { describe, expect, it } from 'vitest';
import { normalizeTriageInput } from '@/domain/services/normalize-input';
import { GeminiTriageExtractor } from '@/infrastructure/gemini/gemini-triage-extractor';
import { loadServerConfig } from '@/shared/configuration/env';

const shouldRunLive =
  process.env['RUN_LIVE_GEMINI_SMOKE'] === 'true' && Boolean(process.env['GEMINI_API_KEY']);

describe.skipIf(!shouldRunLive)('Live Gemini API smoke test (opt-in)', () => {
  it('extracts structured triage output from live Gemini endpoint', async () => {
    const config = loadServerConfig();
    if (!config.geminiApiKey) {
      throw new Error('GEMINI_API_KEY required for live smoke test.');
    }

    const extractor = new GeminiTriageExtractor({
      apiKey: config.geminiApiKey,
      model: config.geminiModel,
      timeoutMs: config.geminiTimeoutMs,
      maxOutputTokens: config.geminiMaxOutputTokens,
    });

    const normalized = normalizeTriageInput({
      requestId: 'live-smoke-1',
      request: {
        rawText:
          'Synthetic test: 72-year-old relative in Austin, TX received a 48-hour electric shutoff notice and uses a home oxygen concentrator.',
        voiceTranscript: '',
        locationHint: 'Austin, TX',
        attachments: [],
        isSyntheticDemo: true,
      },
      attachments: [],
    });

    const result = await extractor.extract(normalized);
    expect(result.isTestFixtureResponse).toBe(false);
    expect(result.extraction.detectedDomains.length).toBeGreaterThan(0);
    expect(result.extraction.entities.locations).toContain('Austin, TX');
  });
});
