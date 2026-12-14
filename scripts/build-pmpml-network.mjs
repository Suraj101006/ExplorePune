/**
 * Builds the normalized GTFS-compatible PMPML network JSON & route shapes JSON
 * from the verified local GTFS feed in data/pmpml-extracted/.
 *
 * Run: node scripts/build-pmpml-network.mjs
 */

import fs from 'fs';
import path from 'path';

const GTFS_DIR = path.join(process.cwd(), 'data', 'pmpml-extracted');
const OUT_DIR = path.join(process.cwd(), 'public', 'pmpml');

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function readCsv(filename) {
  const fullPath = path.join(GTFS_DIR, filename);
  const raw = fs.readFileSync(fullPath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = vals[j] ?? '';
    }
    rows.push(obj);
  }
  return rows;
}

function haversineKm(lat1, lon1, lat2, lon2) {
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

function timeToMinutes(t) {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

// Verified major PMPML depots & terminals with optional Pune Metro interchanges
const DEPOTS = [
  { depot_id: 'swargate', name: 'Swargate Bus Terminal & Depot', name_mr: 'स्वारगेट बस टर्मिनल व डेपो', lat: 18.5018, lon: 73.8586, type: 'depot', metro_interchange: 'Swargate Metro Station (Purple Line)' },
  { depot_id: 'katraj', name: 'Katraj Bus Depot', name_mr: 'कात्रज बस डेपो', lat: 18.4575, lon: 73.8587, type: 'depot' },
  { depot_id: 'kothrud', name: 'Kothrud Bus Depot', name_mr: 'कोथरूड बस डेपो', lat: 18.5020, lon: 73.8050, type: 'depot', metro_interchange: 'Vanaz / Anand Nagar Metro (Aqua Line)' },
  { depot_id: 'pune-station', name: 'Pune Railway Station PMPML Hub', name_mr: 'पुणे रेल्वे स्टेशन पीएमपीएमएल केंद्र', lat: 18.5284, lon: 73.8739, type: 'terminal', metro_interchange: 'Pune Railway Station Metro (Aqua Line)' },
  { depot_id: 'shivajinagar', name: 'Shivajinagar / Ma.Na.Pa. Bus Hub', name_mr: 'शिवाजीनगर / मनपा बस केंद्र', lat: 18.5314, lon: 73.8446, type: 'terminal', metro_interchange: 'Shivajinagar / Civil Court Interchange' },
  { depot_id: 'hadapsar', name: 'Hadapsar Gadital Depot', name_mr: 'हडपसर गाडीतळ डेपो', lat: 18.4999, lon: 73.9390, type: 'depot' },
  { depot_id: 'nigdi', name: 'Nigdi Bhakti Shakti Depot', name_mr: 'निगडी भक्ती शक्ती डेपो', lat: 18.6540, lon: 73.7745, type: 'depot', metro_interchange: 'PCMC Metro Corridor (Extension)' },
  { depot_id: 'bhosari', name: 'Bhosari Depot', name_mr: 'भोसरी डेपो', lat: 18.6250, lon: 73.8480, type: 'depot' },
  { depot_id: 'pimpri', name: 'Pimpri / Nehrunagar Depot', name_mr: 'पिंपरी / नेहरूनगर डेपो', lat: 18.6275, lon: 73.8130, type: 'depot', metro_interchange: 'Pimpri Metro Station (Purple Line)' },
  { depot_id: 'baner-balewadi', name: 'Balewadi / Baner Depot', name_mr: 'बालेवाडी / बाणेर डेपो', lat: 18.5740, lon: 73.7720, type: 'depot' },
  { depot_id: 'wagholi', name: 'Wagholi Bus Terminal', name_mr: 'वाघोली बस टर्मिनल', lat: 18.5808, lon: 73.9787, type: 'hub' },
  { depot_id: 'marketyard', name: 'Market Yard Bus Depot', name_mr: 'मार्केट यार्ड बस डेपो', lat: 18.4867, lon: 73.8692, type: 'depot' },
  { depot_id: 'pune-nt-wadi', name: 'Pune Station NT Wadi Depot', name_mr: 'पुणे स्टेशन एनटी वाडी डेपो', lat: 18.5295, lon: 73.8768, type: 'depot' },
  { depot_id: 'bhekrai-nagar', name: 'Bhekrai Nagar Depot', name_mr: 'भेक्राई नगर डेपो', lat: 18.4820, lon: 73.9535, type: 'depot' },
];

function main() {
  console.log('Reading GTFS files from', GTFS_DIR);
  const agencies = readCsv('agency.txt');
  const feedInfos = readCsv('feed_info.txt');
  const routesRows = readCsv('routes.txt');
  const stopsRows = readCsv('stops.txt');
  const tripsRows = readCsv('trips.txt');
  const stopTimesRows = readCsv('stop_times.txt');
  const shapesRows = readCsv('shapes.txt');

  const agency = agencies[0] || {
    agency_id: 'PMPML',
    agency_name: 'Pune Mahanagar Parivahan Mahamandal Limited',
    agency_url: 'https://www.pmpml.org',
    agency_timezone: 'Asia/Kolkata',
  };
  const feedInfo = feedInfos[0] || {
    feed_publisher_name: 'BLRTransit',
    feed_publisher_url: 'https://blrtransit.com',
    feed_lang: 'en',
    feed_start_date: '20261007',
    feed_end_date: '20270405',
  };

  // 1. Stops map
  const stopsMap = new Map();
  for (const s of stopsRows) {
    const lat = parseFloat(s.stop_lat);
    const lon = parseFloat(s.stop_lon);
    if (!s.stop_id || Number.isNaN(lat) || Number.isNaN(lon)) continue;
    stopsMap.set(s.stop_id, {
      stop_id: s.stop_id,
      stop_name: s.stop_name || s.stop_id,
      stop_lat: Number(lat.toFixed(6)),
      stop_lon: Number(lon.toFixed(6)),
      routes: new Set(),
    });
  }

  // 2. Trips per route
  const routeTrips = new Map(); // route_id -> Array<{ trip_id, shape_id }>
  const tripToRoute = new Map();
  for (const t of tripsRows) {
    if (!t.route_id || !t.trip_id) continue;
    tripToRoute.set(t.trip_id, t.route_id);
    if (!routeTrips.has(t.route_id)) routeTrips.set(t.route_id, []);
    routeTrips.get(t.route_id).push({ trip_id: t.trip_id, shape_id: t.shape_id || null });
  }

  // 3. Stop times grouped by trip_id
  const tripStopTimes = new Map();
  for (const st of stopTimesRows) {
    if (!st.trip_id || !st.stop_id) continue;
    if (!tripStopTimes.has(st.trip_id)) tripStopTimes.set(st.trip_id, []);
    tripStopTimes.get(st.trip_id).push({
      stop_id: st.stop_id,
      seq: parseInt(st.stop_sequence, 10) || 0,
      dep: (st.departure_time || st.arrival_time || '').slice(0, 5),
    });
  }
  for (const arr of tripStopTimes.values()) {
    arr.sort((a, b) => a.seq - b.seq);
  }

  // 4. Shapes grouped & decimated (every 3rd point + endpoints) for fast web rendering
  const rawShapes = new Map();
  for (const sh of shapesRows) {
    if (!sh.shape_id) continue;
    const lat = parseFloat(sh.shape_pt_lat);
    const lon = parseFloat(sh.shape_pt_lon);
    const seq = parseInt(sh.shape_pt_sequence, 10) || 0;
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    if (!rawShapes.has(sh.shape_id)) rawShapes.set(sh.shape_id, []);
    rawShapes.get(sh.shape_id).push({ lat, lon, seq });
  }
  const shapesObj = {};
  for (const [shapeId, pts] of rawShapes.entries()) {
    pts.sort((a, b) => a.seq - b.seq);
    const simplified = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === 0 || i === pts.length - 1 || i % 3 === 0) {
        simplified.push([Number(pts[i].lon.toFixed(5)), Number(pts[i].lat.toFixed(5))]);
      }
    }
    shapesObj[shapeId] = simplified;
  }

  // 5. Build normalized routes
  const routes = [];
  for (const r of routesRows) {
    const routeId = r.route_id;
    if (!routeId) continue;
    const shortName = r.route_short_name || routeId;
    const longName = (r.route_long_name || shortName).replace(/\uFFFD/g, '↔');
    const trips = routeTrips.get(routeId) || [];

    // Pick canonical trip (longest stop sequence)
    let bestSeq = [];
    let bestShapeId = null;
    const departures = [];
    const durations = [];

    for (const tr of trips) {
      const sts = tripStopTimes.get(tr.trip_id);
      if (!sts || sts.length === 0) continue;
      if (sts.length > bestSeq.length) {
        bestSeq = sts;
        bestShapeId = tr.shape_id;
      }
      if (sts[0].dep) departures.push(sts[0].dep);
      const startM = timeToMinutes(sts[0].dep);
      const endM = timeToMinutes(sts[sts.length - 1].dep);
      if (startM !== null && endM !== null && endM >= startM) {
        durations.push(endM - startM);
      }
    }

    const stopIds = [];
    let distKm = 0;
    for (let i = 0; i < bestSeq.length; i++) {
      const sid = bestSeq[i].stop_id;
      const stopObj = stopsMap.get(sid);
      if (!stopObj) continue;
      stopIds.push(sid);
      stopObj.routes.add(routeId);
      if (stopIds.length >= 2) {
        const prevStop = stopsMap.get(stopIds[stopIds.length - 2]);
        if (prevStop) {
          distKm += haversineKm(prevStop.stop_lat, prevStop.stop_lon, stopObj.stop_lat, stopObj.stop_lon);
        }
      }
    }

    departures.sort();
    const uniqueDeps = Array.from(new Set(departures));
    const medianDuration =
      durations.length > 0
        ? durations.sort((a, b) => a - b)[Math.floor(durations.length / 2)]
        : null;

    routes.push({
      route_id: routeId,
      agency_id: r.agency_id || agency.agency_id,
      route_short_name: shortName,
      route_long_name: longName,
      route_type: parseInt(r.route_type, 10) || 3,
      direction_label: routeId.endsWith('UP') ? 'UP' : routeId.endsWith('DOWN') ? 'DOWN' : 'LOOP',
      stop_ids: stopIds,
      distance_km: Number(distKm.toFixed(1)),
      trip_count: trips.length,
      first_departure: uniqueDeps[0] || null,
      last_departure: uniqueDeps[uniqueDeps.length - 1] || null,
      typical_duration_min: medianDuration,
      sample_departures: uniqueDeps.slice(0, 24),
      shape_id: bestShapeId && shapesObj[bestShapeId] ? bestShapeId : null,
    });
  }

  // Only keep stops that are valid; attach route IDs array
  const stops = Array.from(stopsMap.values()).map((s) => ({
    stop_id: s.stop_id,
    stop_name: s.stop_name,
    stop_lat: s.stop_lat,
    stop_lon: s.stop_lon,
    routes: Array.from(s.routes),
  }));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const networkOut = {
    generated_at: new Date().toISOString(),
    agency,
    feed_info: feedInfo,
    depots: DEPOTS,
    routes,
    stops,
  };

  const netPath = path.join(OUT_DIR, 'pmpml_network.json');
  const shapesPath = path.join(OUT_DIR, 'pmpml_shapes.json');
  fs.writeFileSync(netPath, JSON.stringify(networkOut));
  fs.writeFileSync(shapesPath, JSON.stringify(shapesObj));

  console.log(`Built ${netPath} (${(fs.statSync(netPath).size / 1024).toFixed(1)} KB): ${routes.length} routes, ${stops.length} stops, ${DEPOTS.length} depots`);
  console.log(`Built ${shapesPath} (${(fs.statSync(shapesPath).size / 1024).toFixed(1)} KB): ${Object.keys(shapesObj).length} route shapes`);
}

main();
