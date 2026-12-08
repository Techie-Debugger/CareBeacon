import { z } from 'zod';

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
