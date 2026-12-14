import fs from 'fs';
import path from 'path';
import type {
  PmpmlNetworkDataset,
  PmpmlRoute,
  PmpmlStop,
  PmpmlJourneyOption,
  PmpmlLiveTrackingStatus,
  PmpmlServiceAlert,
} from './pmpmlTypes';

let cachedNetwork: PmpmlNetworkDataset | null = null;
let cachedStopMap: Map<string, PmpmlStop> | null = null;
let cachedRouteMap: Map<string, PmpmlRoute> | null = null;
let cachedShapes: Record<string, Array<[number, number]>> | null = null;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function loadPmpmlNetwork(): {
  network: PmpmlNetworkDataset;
  stopMap: Map<string, PmpmlStop>;
  routeMap: Map<string, PmpmlRoute>;
} {
  if (!cachedNetwork) {
    const filePath = path.join(process.cwd(), 'public', 'pmpml', 'pmpml_network.json');
    const raw = fs.readFileSync(filePath, 'utf-8');
    cachedNetwork = JSON.parse(raw) as PmpmlNetworkDataset;
    cachedStopMap = new Map(cachedNetwork.stops.map((s) => [s.stop_id, s]));
    cachedRouteMap = new Map(cachedNetwork.routes.map((r) => [r.route_id, r]));
  }
  return {
    network: cachedNetwork,
    stopMap: cachedStopMap!,
    routeMap: cachedRouteMap!,
  };
}

export function loadPmpmlShapes(): Record<string, Array<[number, number]>> {
  if (!cachedShapes) {
    const filePath = path.join(process.cwd(), 'public', 'pmpml', 'pmpml_shapes.json');
    cachedShapes = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<
      string,
      Array<[number, number]>
    >;
  }
  return cachedShapes;
}

export function getLiveTrackingStatus(): PmpmlLiveTrackingStatus {
  return {
    available: false,
    provider: 'PMPML / Apli-PMPML (Chartr)',
    checkedAt: new Date().toISOString(),
    message:
      'Authorized live vehicle GPS / GTFS-Realtime feed is not publicly available from PMPML. Displaying verified static GTFS routes, stops, and scheduled departure windows without simulated buses.',
    vehicles: [],
  };
}

export function getServiceAlerts(): PmpmlServiceAlert[] {
  return [];
}

export function findNearestStopsWithRoutes(
  lat: number,
  lon: number,
  radiusKm = 2.0,
  limit = 6
): Array<{
  stop: PmpmlStop;
  distance_km: number;
  routes: Array<{ route_id: string; bus_no: string; route_name: string }>;
}> {
  const { network, routeMap } = loadPmpmlNetwork();
  const candidates: Array<{ stop: PmpmlStop; distance_km: number }> = [];

  for (const s of network.stops) {
    // Fast bounding-box pre-filter (~0.025 deg ~ 2.7 km)
    if (Math.abs(s.stop_lat - lat) > 0.035 || Math.abs(s.stop_lon - lon) > 0.035) continue;
    const d = haversineKm(lat, lon, s.stop_lat, s.stop_lon);
    if (d <= radiusKm) {
      candidates.push({ stop: s, distance_km: Number(d.toFixed(2)) });
    }
  }

  candidates.sort((a, b) => a.distance_km - b.distance_km);

  return candidates.slice(0, limit).map(({ stop, distance_km }) => ({
    stop,
    distance_km,
    routes: stop.routes
      .map((rid) => routeMap.get(rid))
      .filter((r): r is PmpmlRoute => Boolean(r))
      .slice(0, 14)
      .map((r) => ({
        route_id: r.route_id,
        bus_no: r.route_short_name,
        route_name: r.route_long_name,
      })),
  }));
}

export function getRouteSequenceDetails(routeId: string) {
  const { stopMap, routeMap } = loadPmpmlNetwork();
  const route = routeMap.get(routeId);
  if (!route) return null;

  const stops = route.stop_ids
    .map((sid) => stopMap.get(sid))
    .filter((s): s is PmpmlStop => Boolean(s));

  const shapes = loadPmpmlShapes();
  const shape = route.shape_id ? shapes[route.shape_id] || [] : [];

  return {
    route,
    stops,
    shape,
  };
}

function estimateLegMinutes(route: PmpmlRoute, stopCount: number): number | null {
  if (!route.typical_duration_min || route.stop_ids.length <= 1) return null;
  const ratio = stopCount / (route.stop_ids.length - 1);
  return Math.max(3, Math.round(route.typical_duration_min * ratio));
}

export function planPmpmlJourney(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): {
  origin_stops: Array<{ stop: PmpmlStop; distance_km: number }>;
  destination_stops: Array<{ stop: PmpmlStop; distance_km: number }>;
  options: PmpmlJourneyOption[];
} {
  const { stopMap, routeMap } = loadPmpmlNetwork();

  const originStops = findNearestStopsWithRoutes(fromLat, fromLon, 2.5, 6).map((x) => ({
    stop: x.stop,
    distance_km: x.distance_km,
  }));
  const destStops = findNearestStopsWithRoutes(toLat, toLon, 2.5, 6).map((x) => ({
    stop: x.stop,
    distance_km: x.distance_km,
  }));

  const options: PmpmlJourneyOption[] = [];
  const seenKeys = new Set<string>();

  // 1. Direct routes
  for (const o of originStops) {
    for (const d of destStops) {
      const commonRouteIds = o.stop.routes.filter((rid) => d.stop.routes.includes(rid));
      for (const rid of commonRouteIds) {
        const route = routeMap.get(rid);
        if (!route) continue;
        const iStart = route.stop_ids.indexOf(o.stop.stop_id);
        const iEnd = route.stop_ids.indexOf(d.stop.stop_id);
        if (iStart === -1 || iEnd === -1 || iStart >= iEnd) continue;

        const key = `direct:${route.route_short_name}:${o.stop.stop_id}:${d.stop.stop_id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const stopCount = iEnd - iStart;
        const estMin = estimateLegMinutes(route, stopCount);
        options.push({
          type: 'direct',
          start_walk_km: o.distance_km,
          end_walk_km: d.distance_km,
          total_walk_km: Number((o.distance_km + d.distance_km).toFixed(2)),
          interchange_stop: null,
          legs: [
            {
              route_id: route.route_id,
              bus_no: route.route_short_name,
              route_name: route.route_long_name,
              boarding_stop: o.stop,
              alighting_stop: d.stop,
              stop_count: stopCount,
              estimated_minutes: estMin,
              first_departure: route.first_departure,
              last_departure: route.last_departure,
            },
          ],
          total_bus_minutes: estMin,
          data_source: 'gtfs-static',
        });
      }
    }
  }

  // 2. 1-transfer connections (if fewer than 4 direct options)
  if (options.length < 4 && originStops.length > 0 && destStops.length > 0) {
    const topOrigin = originStops.slice(0, 3);
    const topDest = destStops.slice(0, 3);

    for (const o of topOrigin) {
      for (const rid1 of o.stop.routes.slice(0, 15)) {
        const r1 = routeMap.get(rid1);
        if (!r1) continue;
        const i1 = r1.stop_ids.indexOf(o.stop.stop_id);
        if (i1 === -1) continue;

        const downstreamStops = r1.stop_ids.slice(i1 + 1);
        for (const midId of downstreamStops) {
          const midStop = stopMap.get(midId);
          if (!midStop || midStop.routes.length < 2) continue;

          for (const d of topDest) {
            const rid2List = midStop.routes.filter((r2Id) => d.stop.routes.includes(r2Id));
            for (const rid2 of rid2List.slice(0, 4)) {
              if (rid2 === rid1) continue;
              const r2 = routeMap.get(rid2);
              if (!r2) continue;
              const i2Start = r2.stop_ids.indexOf(midId);
              const i2End = r2.stop_ids.indexOf(d.stop.stop_id);
              if (i2Start === -1 || i2End === -1 || i2Start >= i2End) continue;

              const key = `xfer:${r1.route_short_name}->${r2.route_short_name}`;
              if (seenKeys.has(key)) continue;
              seenKeys.add(key);

              const stops1 = r1.stop_ids.indexOf(midId) - i1;
              const stops2 = i2End - i2Start;
              const min1 = estimateLegMinutes(r1, stops1);
              const min2 = estimateLegMinutes(r2, stops2);

              options.push({
                type: 'transfer',
                start_walk_km: o.distance_km,
                end_walk_km: d.distance_km,
                total_walk_km: Number((o.distance_km + d.distance_km).toFixed(2)),
                interchange_stop: midStop,
                legs: [
                  {
                    route_id: r1.route_id,
                    bus_no: r1.route_short_name,
                    route_name: r1.route_long_name,
                    boarding_stop: o.stop,
                    alighting_stop: midStop,
                    stop_count: stops1,
                    estimated_minutes: min1,
                    first_departure: r1.first_departure,
                    last_departure: r1.last_departure,
                  },
                  {
                    route_id: r2.route_id,
                    bus_no: r2.route_short_name,
                    route_name: r2.route_long_name,
                    boarding_stop: midStop,
                    alighting_stop: d.stop,
                    stop_count: stops2,
                    estimated_minutes: min2,
                    first_departure: r2.first_departure,
                    last_departure: r2.last_departure,
                  },
                ],
                total_bus_minutes: min1 !== null && min2 !== null ? min1 + min2 : null,
                data_source: 'gtfs-static',
              });
              if (options.length >= 8) break;
            }
            if (options.length >= 8) break;
          }
          if (options.length >= 8) break;
        }
        if (options.length >= 8) break;
      }
      if (options.length >= 8) break;
    }
  }

  options.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'direct' ? -1 : 1;
    const scoreA = a.total_walk_km * 10 + (a.legs[0]?.stop_count ?? 0);
    const scoreB = b.total_walk_km * 10 + (b.legs[0]?.stop_count ?? 0);
    return scoreA - scoreB;
  });

  return {
    origin_stops: originStops,
    destination_stops: destStops,
    options: options.slice(0, 6),
  };
}
