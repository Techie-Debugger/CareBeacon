import type { z } from 'zod';
import type { EvidenceRecord } from '@/shared/validation/triage-plan-schema';
import {
  GeocodingResponseSchema,
  NwsAlertsResponseSchema,
  OpenMeteoForecastResponseSchema,
  type GeocodedPlace,
} from './weather-response-schemas';

function sanitizeLocation(location: string): string {
  return location
    .replace(/[^a-zA-Z0-9,\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function toWeatherSlug(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'loc';
}

function buildWeatherFallback(location: string, nowIso: string, reason: string): EvidenceRecord {
  const slug = toWeatherSlug(sanitizeLocation(location));
  return {
    claimId: `wx-${slug}`,
    claimValue: location,
    sourceId: 'nws-open-meteo',
    sourceName: 'NWS Alerts & Open-Meteo Weather',
    sourceUrl: 'https://www.weather.gov/',
    sourceType: 'UNAVAILABLE_FALLBACK',
    retrievedAt: nowIso,
    verificationStatus: 'UNVERIFIED',
    freshnessStatus: 'UNAVAILABLE',
    finding: reason,
    conflicts: [],
    missingEvidence: [
      'Live weather alert feed unavailable; verify local radio/NWS alerts directly.',
    ],
  };
}

async function fetchNwsAlerts(
  lat: number,
  lon: number,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<string[]> {
  const url = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;
  const res = await fetcher(url, {
    headers: {
      Accept: 'application/geo+json',
      'User-Agent': 'CareBeacon/1.0 (civic-triage-verification)',
    },
    signal,
  });
  if (!res.ok) {
    return [];
  }
  const parsed = NwsAlertsResponseSchema.safeParse(await res.json());
  if (!parsed.success) {
    return [];
  }
  return (parsed.data.features ?? [])
    .map((f) => f.properties?.headline ?? f.properties?.event)
    .filter((h): h is string => Boolean(h))
    .slice(0, 3);
}

function formatForecastConditions(
  placeName: string,
  forecast: z.infer<typeof OpenMeteoForecastResponseSchema>,
): string {
  const temp = forecast.current?.temperature_2m;
  if (temp === undefined) {
    return `Verified coordinates for ${placeName}.`;
  }
  const wind = String(forecast.current?.wind_speed_10m ?? 0);
  const precip = String(forecast.current?.precipitation ?? 0);
  return `Current conditions near ${placeName}: ${String(temp)}°C, wind ${wind} km/h, precip ${precip} mm.`;
}

async function fetchConditionsSummary(
  place: GeocodedPlace,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<string> {
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${String(place.latitude)}&longitude=${String(place.longitude)}&current=temperature_2m,precipitation,wind_speed_10m`;
  const [forecastRes, nwsAlerts] = await Promise.all([
    fetcher(weatherUrl, { signal }),
    place.country_code === 'US'
      ? fetchNwsAlerts(place.latitude, place.longitude, signal, fetcher).catch(() => [])
      : Promise.resolve([]),
  ]);

  const parsedForecast = forecastRes.ok
    ? OpenMeteoForecastResponseSchema.safeParse(await forecastRes.json())
    : null;
  const conditions = formatForecastConditions(
    place.name,
    parsedForecast?.success ? parsedForecast.data : {},
  );
  const alerts =
    nwsAlerts.length > 0
      ? ` Active NWS alerts: ${nwsAlerts.join(' | ')}`
      : ' No active NWS alerts returned at coordinates.';
  return `${conditions}${alerts}`;
}

async function lookupWeatherRecord(
  cleanLocation: string,
  originalLocation: string,
  nowIso: string,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<EvidenceRecord> {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanLocation)}&count=1&format=json`;
  const geoRes = await fetcher(geoUrl, { signal });
  if (!geoRes.ok) {
    return buildWeatherFallback(
      cleanLocation,
      nowIso,
      `Geocoding failed with status ${String(geoRes.status)}.`,
    );
  }
  const parsedGeo = GeocodingResponseSchema.safeParse(await geoRes.json());
  const place = parsedGeo.success ? parsedGeo.data.results?.[0] : undefined;
  if (!place) {
    return buildWeatherFallback(
      cleanLocation,
      nowIso,
      `No geographic match found for "${cleanLocation}".`,
    );
  }
  const finding = await fetchConditionsSummary(place, signal, fetcher);
  return {
    claimId: `wx-${toWeatherSlug(cleanLocation)}`,
    claimValue: originalLocation,
    sourceId: 'nws-open-meteo',
    sourceName: 'NWS Alerts & Open-Meteo Weather',
    sourceUrl: 'https://api.weather.gov/',
    sourceType: 'LIVE_PUBLIC_API',
    retrievedAt: nowIso,
    verificationStatus: 'VERIFIED',
    freshnessStatus: 'LIVE',
    finding,
    conflicts: [],
    missingEvidence: [],
  };
}

/** verifyLocationWeather exported symbol. */
export async function verifyLocationWeather(params: {
  readonly location: string;
  readonly timeoutMs: number;
  readonly nowIso: string;
  readonly fetchFn?: typeof fetch;
  readonly signal?: AbortSignal;
}): Promise<EvidenceRecord> {
  const cleanLocation = sanitizeLocation(params.location);
  if (cleanLocation.replace(/[^a-zA-Z0-9]/g, '').length < 2) {
    return buildWeatherFallback(
      params.location,
      params.nowIso,
      'Location string insufficient for geocoding.',
    );
  }

  const fetcher = params.fetchFn ?? fetch;
  const timeoutSignal = AbortSignal.timeout(params.timeoutMs);
  const signal = params.signal ? AbortSignal.any([params.signal, timeoutSignal]) : timeoutSignal;

  try {
    return await lookupWeatherRecord(
      cleanLocation,
      params.location,
      params.nowIso,
      signal,
      fetcher,
    );
  } catch {
    return buildWeatherFallback(
      cleanLocation,
      params.nowIso,
      `Live weather verification timed out or was unreachable for "${cleanLocation}".`,
    );
  }
}
