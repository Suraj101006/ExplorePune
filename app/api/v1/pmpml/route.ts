import { NextRequest, NextResponse } from 'next/server';
import {
  getPmpmlLiveStops,
  searchPmpmlLiveStops,
  getPmpmlNearbyStops,
  getPmpmlLiveRoutes,
  getPmpmlRouteDetails,
  getPmpmlRouteSchedule,
} from '@/lib/pmpmlLiveService';
import {
  loadPmpmlNetwork,
  getLiveTrackingStatus,
  getServiceAlerts,
  getRouteSequenceDetails,
  findNearestStopsWithRoutes,
  planPmpmlJourney,
  planMultimodalDestinationJourney,
} from '@/lib/pmpmlNetwork';
import { isLimited } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // Rate limit: 120 queries per minute per IP
  if (isLimited(req, 'pmpml-api', 120, 60_000)) {
    return NextResponse.json(
      { success: false, error: 'Too many requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action') || 'routes';

    switch (action) {
      case 'stops': {
        const query = searchParams.get('search');
        if (query) {
          const results = await searchPmpmlLiveStops(query, 25);
          return NextResponse.json({
            success: true,
            action: 'stops',
            count: results.length,
            stops: results,
          });
        }
        const allStops = await getPmpmlLiveStops();
        return NextResponse.json({
          success: true,
          action: 'stops',
          count: allStops.length,
          stops: allStops.slice(0, 50), // paginate first 50 by default
        });
      }

      case 'nearby': {
        const lat = parseFloat(searchParams.get('lat') || '');
        const lon = parseFloat(searchParams.get('lon') || searchParams.get('lng') || '');
        const maxDist = parseFloat(searchParams.get('radius') || '1.5');
        const limit = parseInt(searchParams.get('limit') || '10', 10);

        if (isNaN(lat) || isNaN(lon)) {
          return NextResponse.json(
            { success: false, error: 'Valid "lat" and "lon" query parameters are required.' },
            { status: 400 }
          );
        }

        const nearby = await getPmpmlNearbyStops(lat, lon, maxDist, limit);
        return NextResponse.json({
          success: true,
          action: 'nearby',
          origin: { lat, lon },
          count: nearby.length,
          stops: nearby,
        });
      }

      case 'routes': {
        const search = searchParams.get('q') || searchParams.get('search') || undefined;
        const routes = await getPmpmlLiveRoutes(search);
        return NextResponse.json({
          success: true,
          action: 'routes',
          count: routes.length,
          routes: routes.slice(0, 100),
        });
      }

      case 'route_details': {
        const routeName = searchParams.get('route');
        if (!routeName) {
          return NextResponse.json(
            { success: false, error: 'Missing required "route" parameter (e.g. ?route=100ADOWN)' },
            { status: 400 }
          );
        }
        const details = await getPmpmlRouteDetails(routeName);
        return NextResponse.json({
          success: true,
          action: 'route_details',
          route: routeName,
          details,
        });
      }

      case 'schedule': {
        const routeName = searchParams.get('route');
        if (!routeName) {
          return NextResponse.json(
            { success: false, error: 'Missing required "route" parameter (e.g. ?route=100ADOWN)' },
            { status: 400 }
          );
        }
        const schedule = await getPmpmlRouteSchedule(routeName);
        return NextResponse.json({
          success: true,
          action: 'schedule',
          route: routeName,
          schedule,
        });
      }

      case 'network_meta': {
        const { network } = loadPmpmlNetwork();
        return NextResponse.json({
          success: true,
          action: 'network_meta',
          generated_at: network.generated_at,
          agency: network.agency,
          feed_info: network.feed_info,
          counts: {
            routes: network.routes.length,
            stops: network.stops.length,
            depots: network.depots.length,
          },
          depots: network.depots,
          live_tracking: getLiveTrackingStatus(),
          alerts: getServiceAlerts(),
        });
      }

      case 'route_sequence': {
        const routeId = searchParams.get('routeId') || searchParams.get('route');
        if (!routeId) {
          return NextResponse.json(
            { success: false, error: 'Missing required "routeId" parameter.' },
            { status: 400 }
          );
        }
        const details = getRouteSequenceDetails(routeId);
        if (!details) {
          return NextResponse.json(
            { success: false, error: `Route "${routeId}" not found in GTFS dataset.` },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          action: 'route_sequence',
          ...details,
        });
      }

      case 'nearest_stops': {
        const lat = parseFloat(searchParams.get('lat') || '');
        const lon = parseFloat(searchParams.get('lon') || searchParams.get('lng') || '');
        const radius = Math.min(5, Math.max(0.2, parseFloat(searchParams.get('radius') || '2.0')));
        const limit = Math.min(20, Math.max(1, parseInt(searchParams.get('limit') || '6', 10)));
        if (Number.isNaN(lat) || Number.isNaN(lon)) {
          return NextResponse.json(
            { success: false, error: 'Valid "lat" and "lon" parameters are required.' },
            { status: 400 }
          );
        }
        const stops = findNearestStopsWithRoutes(lat, lon, radius, limit);
        return NextResponse.json({
          success: true,
          action: 'nearest_stops',
          origin: { lat, lon },
          count: stops.length,
          stops,
        });
      }

      case 'journey': {
        const fromLat = parseFloat(searchParams.get('fromLat') || '');
        const fromLon = parseFloat(searchParams.get('fromLon') || '');
        const toLat = parseFloat(searchParams.get('toLat') || '');
        const toLon = parseFloat(searchParams.get('toLon') || '');
        if ([fromLat, fromLon, toLat, toLon].some((n) => Number.isNaN(n))) {
          return NextResponse.json(
            { success: false, error: 'Valid fromLat, fromLon, toLat, toLon parameters are required.' },
            { status: 400 }
          );
        }
        const plan = planPmpmlJourney(fromLat, fromLon, toLat, toLon);
        return NextResponse.json({
          success: true,
          action: 'journey',
          ...plan,
        });
      }

      case 'live_status': {
        return NextResponse.json({
          success: true,
          action: 'live_status',
          live_tracking: getLiveTrackingStatus(),
          alerts: getServiceAlerts(),
        });
      }

      case 'multimodal': {
        const fromLat = parseFloat(searchParams.get('fromLat') || '');
        const fromLon = parseFloat(searchParams.get('fromLon') || '');
        const toLat = parseFloat(searchParams.get('toLat') || '');
        const toLon = parseFloat(searchParams.get('toLon') || '');
        const destName = (searchParams.get('destName') || 'Destination').slice(0, 120);
        if ([fromLat, fromLon, toLat, toLon].some((n) => Number.isNaN(n))) {
          return NextResponse.json(
            { success: false, error: 'Valid fromLat, fromLon, toLat, toLon parameters are required.' },
            { status: 400 }
          );
        }
        const result = planMultimodalDestinationJourney(
          fromLat,
          fromLon,
          toLat,
          toLon,
          destName
        );
        return NextResponse.json({
          success: true,
          action: 'multimodal',
          ...result,
        });
      }

      default:
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported action "${action}". Supported: stops, nearby, routes, route_details, schedule, network_meta, route_sequence, nearest_stops, journey, live_status`,
          },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('[API /api/v1/pmpml Error]', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal transit server error',
      },
      { status: 500 }
    );
  }
}
