import {
  searchPlacesTop5,
  getPlaceDetailsBySlug,
  getTransitForSlug,
  isPlaceOpenNow,
  getPuneWeatherSummary,
  buildGroundedItinerary,
  type PlaceSearchCard,
} from './retrieval';

export type { PlaceSearchCard };

export interface ToolExecutionContext {
  userLat?: number;
  userLng?: number;
}

export interface ToolExecutionOutcome {
  result: unknown;
  places: PlaceSearchCard[];
}

export const GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: 'search_places',
    description:
      'Search verified Explore Pune attractions, forts, temples, museums, food spots, and parks. Returns up to 5 grounded place cards with slugs, timings, fees, and zones.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Search keywords, e.g. "Sinhagad", "misal", "quiet temple", "museum".',
        },
        category: {
          type: 'STRING',
          description: 'Optional category slug such as forts, temples, heritage, museums, nature, food, parks.',
        },
        zone: {
          type: 'STRING',
          description: 'Optional Pune area or zone, e.g. "Central Pune", "Kothrud", "Sinhagad Road", "Deccan".',
        },
        free_only: {
          type: 'BOOLEAN',
          description: 'If true, return only places with free entry.',
        },
      },
    },
  },
  {
    name: 'get_place_details',
    description:
      'Fetch complete verified operational details (timings, entry fee, accessibility, best time, address, coordinates) for a specific place by its slug.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: {
          type: 'STRING',
          description: 'Exact place slug, e.g. "sinhagad-fort" or "shaniwar-wada".',
        },
      },
      required: ['slug'],
    },
  },
  {
    name: 'get_transit',
    description:
      'Get grounded Pune Metro, PMPML bus routes, and distance/travel guidance for reaching a place by its slug.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: {
          type: 'STRING',
          description: 'Exact place slug, e.g. "shaniwar-wada" or "aga-khan-palace".',
        },
      },
      required: ['slug'],
    },
  },
  {
    name: 'build_itinerary',
    description:
      'Build a grounded, time-boxed Pune itinerary based on available hours, interests, starting zone, and budget preference.',
    parameters: {
      type: 'OBJECT',
      properties: {
        hours: {
          type: 'NUMBER',
          description: 'Available hours for the trip (e.g., 3, 6, 8, 12).',
        },
        interests: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Interest tags like "heritage", "forts", "temples", "food", "nature", "museums".',
        },
        start_zone: {
          type: 'STRING',
          description: 'Optional starting area or zone in Pune.',
        },
        free_only: {
          type: 'BOOLEAN',
          description: 'If true, include only free-entry attractions.',
        },
      },
      required: ['hours'],
    },
  },
  {
    name: 'get_weather',
    description: 'Get current Pune weather summary and outdoor/trekking advisories.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'is_open_now',
    description: 'Check whether a specific Pune attraction is currently open right now based on IST hours.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: {
          type: 'STRING',
          description: 'Exact place slug, e.g. "raja-dinkar-kelkar-museum".',
        },
      },
      required: ['slug'],
    },
  },
] as const;

function asPlaceCards(items: unknown): PlaceSearchCard[] {
  if (!Array.isArray(items)) return [];
  return items.filter(
    (item): item is PlaceSearchCard =>
      Boolean(item && typeof item === 'object' && typeof (item as PlaceSearchCard).slug === 'string')
  );
}

/**
 * Executes a Gemini function call against lib/chatbot/retrieval.ts
 * and collects referenced PlaceSearchCard items for inline UI rendering.
 */
export async function executeToolCall(
  name: string,
  args: Record<string, unknown> = {},
  ctx: ToolExecutionContext = {}
): Promise<ToolExecutionOutcome> {
  try {
    switch (name) {
      case 'search_places': {
        const query = typeof args.query === 'string' ? args.query : undefined;
        const category = typeof args.category === 'string' ? args.category : undefined;
        const zone = typeof args.zone === 'string' ? args.zone : undefined;
        const free_only = typeof args.free_only === 'boolean' ? args.free_only : undefined;

        const res = await searchPlacesTop5({ query, category, zone, free_only, limit: 5 });
        const places = Array.isArray(res)
          ? asPlaceCards(res)
          : asPlaceCards((res as { places?: unknown; results?: unknown })?.places ?? (res as { results?: unknown })?.results);
        return { result: res, places };
      }

      case 'get_place_details': {
        const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
        if (!slug) {
          return { result: { error: 'slug is required' }, places: [] };
        }
        const details = await getPlaceDetailsBySlug(slug);
        const places: PlaceSearchCard[] = details
          ? [
              {
                id: details.id,
                slug: details.slug,
                name: details.name,
                name_mr: details.name_mr,
                category: details.category,
                category_slug: details.category_slug,
                address: details.address,
                latitude: details.latitude,
                longitude: details.longitude,
                entry_fee: details.entry_fee,
                fee_status: details.fee_status,
                best_time: details.best_time,
                recommended_duration_minutes: details.recommended_duration_minutes,
                image_url: details.image_url,
                score: 1,
                matchedBy: 'exact',
              },
            ]
          : [];
        return { result: details ?? { error: `No place found for slug "${slug}"` }, places };
      }

      case 'get_transit': {
        const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
        if (!slug) {
          return { result: { error: 'slug is required' }, places: [] };
        }
        const transit = await getTransitForSlug(slug, ctx.userLat, ctx.userLng);
        return { result: transit ?? { error: `No transit data found for "${slug}"` }, places: [] };
      }

      case 'build_itinerary': {
        const rawHours = Number(args.hours);
        const hours = Number.isFinite(rawHours) && rawHours > 0 ? Math.min(rawHours, 24) : 4;
        const interests = Array.isArray(args.interests)
          ? args.interests.filter((x): x is string => typeof x === 'string')
          : undefined;
        const start_zone = typeof args.start_zone === 'string' ? args.start_zone : undefined;
        const free_only = typeof args.free_only === 'boolean' ? args.free_only : undefined;

        const itinerary = await buildGroundedItinerary({ hours, interests, start_zone, free_only });
        const places: PlaceSearchCard[] = (itinerary?.stops || []).map((s) => ({
          id: s.slug,
          slug: s.slug,
          name: s.name,
          category: s.category_slug,
          category_slug: s.category_slug,
          address: s.address,
          latitude: s.latitude,
          longitude: s.longitude,
          entry_fee: s.entry_fee,
          fee_status: s.fee_status,
          best_time: s.best_time,
          recommended_duration_minutes: s.durationMinutes,
          score: 1,
          matchedBy: 'filter',
        }));
        return { result: itinerary, places };
      }

      case 'get_weather': {
        const weather = await getPuneWeatherSummary();
        return { result: weather, places: [] };
      }

      case 'is_open_now': {
        const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
        if (!slug) {
          return { result: { error: 'slug is required' }, places: [] };
        }
        const status = await isPlaceOpenNow(slug);
        return { result: status, places: [] };
      }

      default:
        return { result: { error: `Unknown tool: ${name}` }, places: [] };
    }
  } catch (err: any) {
    return {
      result: { error: err?.message || `Tool ${name} failed` },
      places: [],
    };
  }
}
