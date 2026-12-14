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

import { PUNE_METRO_STATIONS, MetroStation } from './publicTransit';

export interface MultimodalLeg {
  mode: 'walk' | 'pmpml' | 'metro';
  title: string;
  subtitle: string;
  from_name: string;
  to_name: string;
  from_lat: number;
  from_lon: number;
  to_lat: number;
  to_lon: number;
  distance_km?: number;
  estimated_minutes: number | null;
  route_id?: string;
  bus_no?: string;
  stop_count?: number;
  stop_names?: string[];
  metro_line?: 'purple' | 'aqua' | 'both';
  shape?: Array<[number, number]>;
  first_departure?: string | null;
  last_departure?: string | null;
}

export interface MultimodalJourneyOption {
  id: string;
  category: 'pmpml_only' | 'metro_only' | 'pmpml_metro' | 'walk_only';
  label: string;
  recommended_reason: string;
  total_minutes: number | null;
  total_walk_km: number;
  transfers: number;
  estimated_fare_inr: number | null;
  fare_note: string;
  legs: MultimodalLeg[];
}

function getMetroLineOrder(line: 'purple' | 'aqua'): MetroStation[] {
  return PUNE_METRO_STATIONS.filter((s) => s.line === line || s.line === 'both');
}

function estimateMetroFareInr(stationHops: number): number {
  if (stationHops <= 2) return 10;
  if (stationHops <= 5) return 15;
  if (stationHops <= 8) return 20;
  if (stationHops <= 12) return 25;
  return 30;
}

function findNearestMetroStations(lat: number, lon: number, maxKm = 6.0, limit = 3) {
  return PUNE_METRO_STATIONS.map((s) => ({
    station: s,
    distance_km: Number(haversineKm(lat, lon, s.latitude, s.longitude).toFixed(2)),
  }))
    .filter((x) => x.distance_km <= maxKm)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);
}

function buildMetroLegs(
  fromStation: MetroStation,
  toStation: MetroStation
): { legs: MultimodalLeg[]; hops: number; minutes: number } | null {
  if (fromStation.id === toStation.id) return null;

  const purple = getMetroLineOrder('purple');
  const aqua = getMetroLineOrder('aqua');

  const inPurpleA = purple.findIndex((s) => s.id === fromStation.id);
  const inPurpleB = purple.findIndex((s) => s.id === toStation.id);
  if (inPurpleA !== -1 && inPurpleB !== -1) {
    const hops = Math.abs(inPurpleB - inPurpleA);
    const slice =
      inPurpleA < inPurpleB
        ? purple.slice(inPurpleA, inPurpleB + 1)
        : purple.slice(inPurpleB, inPurpleA + 1).reverse();
    return {
      hops,
      minutes: Math.max(4, Math.round(hops * 2.2)),
      legs: [
        {
          mode: 'metro',
          title: `Pune Metro • Purple Line`,
          subtitle: `${fromStation.nameEn} → ${toStation.nameEn} (${hops} stops)`,
          from_name: fromStation.nameEn,
          to_name: toStation.nameEn,
          from_lat: fromStation.latitude,
          from_lon: fromStation.longitude,
          to_lat: toStation.latitude,
          to_lon: toStation.longitude,
          estimated_minutes: Math.max(4, Math.round(hops * 2.2)),
          stop_count: hops,
          stop_names: slice.map((s) => s.nameEn),
          metro_line: 'purple',
          shape: slice.map((s) => [s.longitude, s.latitude]),
        },
      ],
    };
  }

  const inAquaA = aqua.findIndex((s) => s.id === fromStation.id);
  const inAquaB = aqua.findIndex((s) => s.id === toStation.id);
  if (inAquaA !== -1 && inAquaB !== -1) {
    const hops = Math.abs(inAquaB - inAquaA);
    const slice =
      inAquaA < inAquaB
        ? aqua.slice(inAquaA, inAquaB + 1)
        : aqua.slice(inAquaB, inAquaA + 1).reverse();
    return {
      hops,
      minutes: Math.max(4, Math.round(hops * 2.2)),
      legs: [
        {
          mode: 'metro',
          title: `Pune Metro • Aqua Line`,
          subtitle: `${fromStation.nameEn} → ${toStation.nameEn} (${hops} stops)`,
          from_name: fromStation.nameEn,
          to_name: toStation.nameEn,
          from_lat: fromStation.latitude,
          from_lon: fromStation.longitude,
          to_lat: toStation.latitude,
          to_lon: toStation.longitude,
          estimated_minutes: Math.max(4, Math.round(hops * 2.2)),
          stop_count: hops,
          stop_names: slice.map((s) => s.nameEn),
          metro_line: 'aqua',
          shape: slice.map((s) => [s.longitude, s.latitude]),
        },
      ],
    };
  }

  // Interchange at Civil Court
  const civilCourt = PUNE_METRO_STATIONS.find((s) => s.id === 'civil-court');
  if (!civilCourt) return null;
  const firstHalf = buildMetroLegs(fromStation, civilCourt);
  const secondHalf = buildMetroLegs(civilCourt, toStation);
  if (!firstHalf || !secondHalf) return null;
  const totalHops = firstHalf.hops + secondHalf.hops;
  const totalMin = firstHalf.minutes + secondHalf.minutes + 4;
  return {
    hops: totalHops,
    minutes: totalMin,
    legs: [...firstHalf.legs, ...secondHalf.legs],
  };
}

export function planMultimodalDestinationJourney(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
  destName: string
) {
  const { network, stopMap, routeMap } = loadPmpmlNetwork();
  const shapes = loadPmpmlShapes();
  const directDistKm = Number(haversineKm(fromLat, fromLon, toLat, toLon).toFixed(2));

  const nearestOriginBusStops = findNearestStopsWithRoutes(fromLat, fromLon, 2.5, 5);
  const nearestDestBusStops = findNearestStopsWithRoutes(toLat, toLon, 2.5, 5);
  const nearestOriginMetro = findNearestMetroStations(fromLat, fromLon, 8.0, 2);
  const nearestDestMetro = findNearestMetroStations(toLat, toLon, 4.0, 2);

  const options: MultimodalJourneyOption[] = [];

  // 0. Walking only if <= 1.8 km
  if (directDistKm <= 1.8) {
    const walkMin = Math.max(2, Math.round(directDistKm * 12));
    options.push({
      id: 'walk-direct',
      category: 'walk_only',
      label: 'Direct Walk',
      recommended_reason: 'Short distance (< 1.8 km)',
      total_minutes: walkMin,
      total_walk_km: directDistKm,
      transfers: 0,
      estimated_fare_inr: 0,
      fare_note: 'Free (walking)',
      legs: [
        {
          mode: 'walk',
          title: 'Walk to Destination',
          subtitle: `${directDistKm} km (~${walkMin} min)`,
          from_name: 'Your Starting Point',
          to_name: destName,
          from_lat: fromLat,
          from_lon: fromLon,
          to_lat: toLat,
          to_lon: toLon,
          distance_km: directDistKm,
          estimated_minutes: walkMin,
        },
      ],
    });
  }

  // 1. PMPML Bus Only (Direct + 1-Transfer)
  const busPlan = planPmpmlJourney(fromLat, fromLon, toLat, toLon);
  busPlan.options.slice(0, 3).forEach((bOpt, idx) => {
    const walkStartMin = Math.round(bOpt.start_walk_km * 12);
    const walkEndMin = Math.round(bOpt.end_walk_km * 12);
    const totalMin =
      bOpt.total_bus_minutes !== null ? bOpt.total_bus_minutes + walkStartMin + walkEndMin : null;

    const legs: MultimodalLeg[] = [];
    const firstLeg = bOpt.legs[0];
    const lastLeg = bOpt.legs[bOpt.legs.length - 1];

    if (bOpt.start_walk_km > 0.05 && firstLeg) {
      legs.push({
        mode: 'walk',
        title: `Walk to ${firstLeg.boarding_stop.stop_name}`,
        subtitle: `${bOpt.start_walk_km} km (~${walkStartMin} min)`,
        from_name: 'Your Starting Point',
        to_name: firstLeg.boarding_stop.stop_name,
        from_lat: fromLat,
        from_lon: fromLon,
        to_lat: firstLeg.boarding_stop.stop_lat,
        to_lon: firstLeg.boarding_stop.stop_lon,
        distance_km: bOpt.start_walk_km,
        estimated_minutes: walkStartMin,
      });
    }

    for (const leg of bOpt.legs) {
      const r = routeMap.get(leg.route_id);
      let stopNames: string[] = [];
      if (r) {
        const iA = r.stop_ids.indexOf(leg.boarding_stop.stop_id);
        const iB = r.stop_ids.indexOf(leg.alighting_stop.stop_id);
        if (iA !== -1 && iB !== -1 && iA < iB) {
          stopNames = r.stop_ids
            .slice(iA, iB + 1)
            .map((sid) => stopMap.get(sid)?.stop_name || sid);
        }
      }
      const shape = r?.shape_id ? shapes[r.shape_id] : undefined;
      legs.push({
        mode: 'pmpml',
        title: `PMPML Bus ${leg.bus_no}`,
        subtitle: `${leg.boarding_stop.stop_name} → ${leg.alighting_stop.stop_name} (${leg.stop_count} stops)`,
        from_name: leg.boarding_stop.stop_name,
        to_name: leg.alighting_stop.stop_name,
        from_lat: leg.boarding_stop.stop_lat,
        from_lon: leg.boarding_stop.stop_lon,
        to_lat: leg.alighting_stop.stop_lat,
        to_lon: leg.alighting_stop.stop_lon,
        estimated_minutes: leg.estimated_minutes,
        route_id: leg.route_id,
        bus_no: leg.bus_no,
        stop_count: leg.stop_count,
        stop_names: stopNames,
        shape:
          shape && shape.length >= 2
            ? shape
            : [
                [leg.boarding_stop.stop_lon, leg.boarding_stop.stop_lat],
                [leg.alighting_stop.stop_lon, leg.alighting_stop.stop_lat],
              ],
        first_departure: leg.first_departure,
        last_departure: leg.last_departure,
      });
    }

    if (bOpt.end_walk_km > 0.05 && lastLeg) {
      legs.push({
        mode: 'walk',
        title: `Walk to ${destName}`,
        subtitle: `${bOpt.end_walk_km} km (~${walkEndMin} min)`,
        from_name: lastLeg.alighting_stop.stop_name,
        to_name: destName,
        from_lat: lastLeg.alighting_stop.stop_lat,
        from_lon: lastLeg.alighting_stop.stop_lon,
        to_lat: toLat,
        to_lon: toLon,
        distance_km: bOpt.end_walk_km,
        estimated_minutes: walkEndMin,
      });
    }

    options.push({
      id: `pmpml-${idx}`,
      category: 'pmpml_only',
      label: bOpt.type === 'direct' ? `Direct PMPML Bus ${firstLeg?.bus_no}` : `PMPML Bus (${bOpt.legs.map((l) => l.bus_no).join(' → ')})`,
      recommended_reason:
        bOpt.type === 'direct' ? 'Direct bus • No transfers' : '1 bus interchange',
      total_minutes: totalMin,
      total_walk_km: bOpt.total_walk_km,
      transfers: bOpt.type === 'direct' ? 0 : 1,
      estimated_fare_inr: null,
      fare_note: 'Check exact ticket fare in Apli PMPML app',
      legs,
    });
  });

  // 2. Pune Metro Only (when both ends are within 2.5 km of Metro)
  if (
    nearestOriginMetro.length > 0 &&
    nearestDestMetro.length > 0 &&
    nearestOriginMetro[0].distance_km <= 2.5 &&
    nearestDestMetro[0].distance_km <= 2.5
  ) {
    const oM = nearestOriginMetro[0];
    const dM = nearestDestMetro[0];
    const metroBuilt = buildMetroLegs(oM.station, dM.station);
    if (metroBuilt) {
      const walk1 = Math.round(oM.distance_km * 12);
      const walk2 = Math.round(dM.distance_km * 12);
      const totalWalk = Number((oM.distance_km + dM.distance_km).toFixed(2));
      const fare = estimateMetroFareInr(metroBuilt.hops);
      const legs: MultimodalLeg[] = [];
      if (oM.distance_km > 0.05) {
        legs.push({
          mode: 'walk',
          title: `Walk to ${oM.station.nameEn}`,
          subtitle: `${oM.distance_km} km (~${walk1} min)`,
          from_name: 'Your Starting Point',
          to_name: oM.station.nameEn,
          from_lat: fromLat,
          from_lon: fromLon,
          to_lat: oM.station.latitude,
          to_lon: oM.station.longitude,
          distance_km: oM.distance_km,
          estimated_minutes: walk1,
        });
      }
      legs.push(...metroBuilt.legs);
      if (dM.distance_km > 0.05) {
        legs.push({
          mode: 'walk',
          title: `Walk to ${destName}`,
          subtitle: `${dM.distance_km} km (~${walk2} min)`,
          from_name: dM.station.nameEn,
          to_name: destName,
          from_lat: dM.station.latitude,
          from_lon: dM.station.longitude,
          to_lat: toLat,
          to_lon: toLon,
          distance_km: dM.distance_km,
          estimated_minutes: walk2,
        });
      }
      options.push({
        id: 'metro-only',
        category: 'metro_only',
        label: `Pune Metro (${oM.station.nameEn} → ${dM.station.nameEn})`,
        recommended_reason:
          metroBuilt.legs.length === 1
            ? 'Traffic-free Metro • Same line'
            : 'Traffic-free Metro • Civil Court interchange',
        total_minutes: metroBuilt.minutes + walk1 + walk2,
        total_walk_km: totalWalk,
        transfers: metroBuilt.legs.length - 1,
        estimated_fare_inr: fare,
        fare_note: `Official Pune Metro slab (~₹${fare})`,
        legs,
      });
    }
  }

  // 3. Combined PMPML + Pune Metro (when one end benefits from bus feeder to/from Metro)
  if (nearestOriginMetro.length > 0 && nearestDestMetro.length > 0) {
    const oM = nearestOriginMetro[0];
    const dM = nearestDestMetro[0];
    if (oM.station.id !== dM.station.id && (oM.distance_km > 1.0 || dM.distance_km > 1.0)) {
      const metroBuilt = buildMetroLegs(oM.station, dM.station);
      if (metroBuilt) {
        // Try feeder bus on the longer leg
        const needOriginFeeder = oM.distance_km >= dM.distance_km && oM.distance_km > 1.0;
        const feederPlan = needOriginFeeder
          ? planPmpmlJourney(fromLat, fromLon, oM.station.latitude, oM.station.longitude)
          : planPmpmlJourney(dM.station.latitude, dM.station.longitude, toLat, toLon);

        const directFeeder = feederPlan.options.find((o) => o.type === 'direct');
        if (directFeeder && directFeeder.legs[0]) {
          const fLeg = directFeeder.legs[0];
          const r = routeMap.get(fLeg.route_id);
          const shape = r?.shape_id ? shapes[r.shape_id] : undefined;
          const busLeg: MultimodalLeg = {
            mode: 'pmpml',
            title: `PMPML Feeder Bus ${fLeg.bus_no}`,
            subtitle: `${fLeg.boarding_stop.stop_name} → ${fLeg.alighting_stop.stop_name}`,
            from_name: fLeg.boarding_stop.stop_name,
            to_name: fLeg.alighting_stop.stop_name,
            from_lat: fLeg.boarding_stop.stop_lat,
            from_lon: fLeg.boarding_stop.stop_lon,
            to_lat: fLeg.alighting_stop.stop_lat,
            to_lon: fLeg.alighting_stop.stop_lon,
            estimated_minutes: fLeg.estimated_minutes,
            route_id: fLeg.route_id,
            bus_no: fLeg.bus_no,
            stop_count: fLeg.stop_count,
            shape:
              shape && shape.length >= 2
                ? shape
                : [
                    [fLeg.boarding_stop.stop_lon, fLeg.boarding_stop.stop_lat],
                    [fLeg.alighting_stop.stop_lon, fLeg.alighting_stop.stop_lat],
                  ],
            first_departure: fLeg.first_departure,
            last_departure: fLeg.last_departure,
          };

          const legs: MultimodalLeg[] = needOriginFeeder
            ? [busLeg, ...metroBuilt.legs]
            : [...metroBuilt.legs, busLeg];
          const otherWalkKm = needOriginFeeder ? dM.distance_km : oM.distance_km;
          const totalWalk = Number(
            (directFeeder.total_walk_km + otherWalkKm).toFixed(2)
          );
          const totalMin =
            (fLeg.estimated_minutes ?? 15) +
            metroBuilt.minutes +
            Math.round(totalWalk * 12);

          options.push({
            id: 'pmpml-metro-combo',
            category: 'pmpml_metro',
            label: `Bus ${fLeg.bus_no} + Pune Metro`,
            recommended_reason: 'Combines fast Metro corridor with PMPML feeder',
            total_minutes: totalMin,
            total_walk_km: totalWalk,
            transfers: metroBuilt.legs.length,
            estimated_fare_inr: null,
            fare_note: `Metro ~₹${estimateMetroFareInr(metroBuilt.hops)} + PMPML ticket`,
            legs,
          });
        }
      }
    }
  }

  // Rank: shortest duration -> fewest transfers -> shortest walk
  options.sort((a, b) => {
    const tA = a.total_minutes ?? 999;
    const tB = b.total_minutes ?? 999;
    if (tA !== tB) return tA - tB;
    if (a.transfers !== b.transfers) return a.transfers - b.transfers;
    return a.total_walk_km - b.total_walk_km;
  });

  return {
    direct_distance_km: directDistKm,
    feed_info: network.feed_info,
    live_tracking: getLiveTrackingStatus(),
    nearest_origin_bus_stops: nearestOriginBusStops,
    nearest_dest_bus_stops: nearestDestBusStops,
    nearest_origin_metro: nearestOriginMetro,
    nearest_dest_metro: nearestDestMetro,
    options,
  };
}
