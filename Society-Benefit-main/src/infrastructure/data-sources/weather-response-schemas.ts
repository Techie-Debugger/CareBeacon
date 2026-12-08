import { z } from 'zod';
import type { EvidenceRecord } from '@/shared/validation/triage-plan-schema';

const GeocodedPlaceSchema = z.object({
  name: z.string(),
  country_code: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
});

/** Geocoded place type inferred from GeocodedPlaceSchema. */
export type GeocodedPlace = z.infer<typeof GeocodedPlaceSchema>;

/** Open-Meteo geocoding API response schema. */
export const GeocodingResponseSchema = z.object({
  results: z.array(GeocodedPlaceSchema).optional(),
});

/** NWS active alerts GeoJSON response schema. */
export const NwsAlertsResponseSchema = z.object({
  features: z
    .array(
      z.object({
        properties: z
          .object({
            event: z.string().optional(),
            headline: z.string().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

/** Open-Meteo current forecast response schema. */
export const OpenMeteoForecastResponseSchema = z.object({
  current: z
    .object({
      temperature_2m: z.number().optional(),
      precipitation: z.number().optional(),
      wind_speed_10m: z.number().optional(),
    })
    .optional(),
});

/** Sanitize a freeform location query for geocoding lookup. */
export function sanitizeLocation(location: string): string {
  return location
    .replace(/[^a-zA-Z0-9,\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** Convert a location string into a deterministic weather claim slug. */
export function toWeatherSlug(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'loc';
}

/** Build an unverified fallback evidence record when weather verification is unavailable. */
export function buildWeatherFallback(
  location: string,
  nowIso: string,
  reason: string,
): EvidenceRecord {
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
