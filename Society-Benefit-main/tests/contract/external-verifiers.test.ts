import { describe, expect, it, vi } from 'vitest';
import { CompositeExternalVerifier } from '@/infrastructure/data-sources/composite-external-verifier';
import { verifyLocationWeather } from '@/infrastructure/data-sources/nws-weather-verifier';
import { verifyMedicationWithOpenFda } from '@/infrastructure/data-sources/openfda-medication-verifier';

function mockWeatherFetch(input: string | URL | Request): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes('geocoding-api.open-meteo.com')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          results: [{ name: 'Austin', country_code: 'US', latitude: 30.2672, longitude: -97.7431 }],
        }),
        { status: 200 },
      ),
    );
  }
  if (url.includes('api.open-meteo.com/v1/forecast')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          current: { temperature_2m: 18.5, precipitation: 12.4, wind_speed_10m: 38 },
        }),
        { status: 200 },
      ),
    );
  }
  if (url.includes('api.weather.gov/alerts/active')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          features: [{ properties: { headline: 'Flash Flood Warning issued for Travis County' } }],
        }),
        { status: 200 },
      ),
    );
  }
  return Promise.resolve(new Response('{}', { status: 404 }));
}

describe('external data source verifiers', () => {
  it('verifies OpenFDA boxed warning, general warning, and fallback error states', async () => {
    const boxedFetch: typeof fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              openfda: { generic_name: ['WARFARIN SODIUM'] },
              boxed_warning: ['WARNING: BLEEDING RISK.'],
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const boxed = await verifyMedicationWithOpenFda({
      drugName: 'Warfarin 5mg',
      timeoutMs: 2000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: boxedFetch,
    });
    expect(boxed.verificationStatus).toBe('VERIFIED');
    expect(boxed.finding).toContain('BLEEDING RISK');

    const warnFetch: typeof fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ results: [{ warnings: ['Do not exceed daily limit.'] }] }), {
        status: 200,
      }),
    );
    const warn = await verifyMedicationWithOpenFda({
      drugName: 'Tylenol',
      timeoutMs: 2000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: warnFetch,
    });
    expect(warn.finding).toContain('Do not exceed daily limit');

    const emptyFetch: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ results: [] }), { status: 200 }));
    expect(
      (
        await verifyMedicationWithOpenFda({
          drugName: 'UnknownPill',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
          fetchFn: emptyFetch,
        })
      ).verificationStatus,
    ).toBe('UNVERIFIED');

    const httpErrFetch: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 503 }));
    expect(
      (
        await verifyMedicationWithOpenFda({
          drugName: 'Ibuprofen',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
          fetchFn: httpErrFetch,
        })
      ).sourceType,
    ).toBe('UNAVAILABLE_FALLBACK');

    expect(
      (
        await verifyMedicationWithOpenFda({
          drugName: 'X',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
        })
      ).verificationStatus,
    ).toBe('UNVERIFIED');
  });

  it('geocodes location, aggregates NWS/Open-Meteo, and falls back on network/empty geocode', async () => {
    const fetchMock = vi.fn(mockWeatherFetch) as unknown as typeof fetch;
    const record = await verifyLocationWeather({
      location: 'Austin, TX',
      timeoutMs: 2000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: fetchMock,
    });
    expect(record.verificationStatus).toBe('VERIFIED');
    expect(record.finding).toContain('Flash Flood Warning');

    const noGeoFetch: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ results: [] }), { status: 200 }));
    expect(
      (
        await verifyLocationWeather({
          location: 'NowhereCity',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
          fetchFn: noGeoFetch,
        })
      ).verificationStatus,
    ).toBe('UNVERIFIED');

    const errGeoFetch: typeof fetch = vi.fn().mockRejectedValue(new Error('offline'));
    expect(
      (
        await verifyLocationWeather({
          location: 'Austin, TX',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
          fetchFn: errGeoFetch,
        })
      ).sourceType,
    ).toBe('UNAVAILABLE_FALLBACK');

    expect(
      (
        await verifyLocationWeather({
          location: 'A',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
        })
      ).verificationStatus,
    ).toBe('UNVERIFIED');

    expect(
      (
        await verifyLocationWeather({
          location: '---',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
        })
      ).verificationStatus,
    ).toBe('UNVERIFIED');

    const badGeoStatus: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 500 }));
    expect(
      (
        await verifyLocationWeather({
          location: 'Dallas, TX',
          timeoutMs: 1000,
          nowIso: '2026-11-28T00:00:00.000Z',
          fetchFn: badGeoStatus,
        })
      ).sourceType,
    ).toBe('UNAVAILABLE_FALLBACK');

    const nonUsFetch = vi.fn((input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('geocoding-api')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              results: [
                { name: 'Toronto', country_code: 'CA', latitude: 43.65, longitude: -79.38 },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 500 }));
    }) as unknown as typeof fetch;

    const controller = new AbortController();
    const caRes = await verifyLocationWeather({
      location: 'Toronto',
      timeoutMs: 1000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: nonUsFetch,
      signal: controller.signal,
    });
    expect(caRes.finding).toContain('Verified coordinates for Toronto');

    const malformedGeoFetch: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ results: 'invalid' }), { status: 200 }));
    const malformedWeather = await verifyLocationWeather({
      location: 'Austin, TX',
      timeoutMs: 1000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: malformedGeoFetch,
    });
    expect(malformedWeather.verificationStatus).toBe('UNVERIFIED');

    const malformedFdaFetch: typeof fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ results: 'invalid' }), { status: 200 }));
    const malformedFda = await verifyMedicationWithOpenFda({
      drugName: 'Aspirin',
      timeoutMs: 1000,
      nowIso: '2026-11-28T00:00:00.000Z',
      fetchFn: malformedFdaFetch,
    });
    expect(malformedFda.verificationStatus).toBe('UNVERIFIED');
  });

  it('runs bounded concurrent verification when enabled and skips when disabled', async () => {
    const disabled = new CompositeExternalVerifier({ enabled: false, timeoutMs: 1000 });
    expect(
      await disabled.verifyClaims({
        claims: [],
        medications: ['Tylenol'],
        locations: ['Austin'],
        nowIso: '2026-11-28T00:00:00.000Z',
      }),
    ).toHaveLength(0);

    const fetchMock = vi.fn(mockWeatherFetch) as unknown as typeof fetch;
    const enabled = new CompositeExternalVerifier({
      enabled: true,
      timeoutMs: 2000,
      fetchFn: fetchMock,
    });
    const results = await enabled.verifyClaims({
      claims: [],
      medications: ['Aspirin', 'aspirin ', 'Warfarin', 'Ibuprofen', 'Tylenol'],
      locations: ['Austin, TX', 'austin, tx', 'Dallas, TX', 'Houston, TX'],
      nowIso: '2026-11-28T00:00:00.000Z',
    });
    expect(results).toHaveLength(5);
  });
});
