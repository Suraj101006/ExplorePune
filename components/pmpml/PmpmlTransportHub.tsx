'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Bus,
  MapPin,
  Search,
  Navigation,
  Clock,
  ArrowRight,
  AlertTriangle,
  TrainFront,
  Compass,
  Route as RouteIcon,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import type {
  PmpmlNetworkDataset,
  PmpmlRoute,
  PmpmlStop,
  PmpmlJourneyOption,
  PmpmlLiveTrackingStatus,
} from '@/lib/pmpmlTypes';
import type { ExperiencePlace } from '@/lib/experience/types';
import PmpmlNetworkMap from './PmpmlNetworkMap';

interface PmpmlTransportHubProps {
  places: ExperiencePlace[];
  initialFromSlug?: string;
  initialToSlug?: string;
}

type TabKey = 'routes' | 'stops' | 'journey' | 'depots';

export default function PmpmlTransportHub({
  places,
  initialFromSlug,
  initialToSlug,
}: PmpmlTransportHubProps) {
  const [network, setNetwork] = useState<PmpmlNetworkDataset | null>(null);
  const [liveStatus, setLiveStatus] = useState<PmpmlLiveTrackingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>(
    initialToSlug ? 'journey' : 'routes'
  );

  // Routes tab state
  const [routeQuery, setRouteQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'UP' | 'DOWN' | 'LOOP'>('ALL');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedRouteDetail, setSelectedRouteDetail] = useState<{
    route: PmpmlRoute;
    stops: PmpmlStop[];
    shape: Array<[number, number]>;
  } | null>(null);
  const [loadingRouteDetail, setLoadingRouteDetail] = useState(false);

  // Stops & Nearby tab state
  const [stopQuery, setStopQuery] = useState('');
  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [nearbyStops, setNearbyStops] = useState<
    Array<{
      stop: PmpmlStop;
      distance_km: number;
      routes: Array<{ route_id: string; bus_no: string; route_name: string }>;
    }>
  >([]);
  const [locError, setLocError] = useState<string | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Tourist Journey Planner state
  const [fromSlug, setFromSlug] = useState<string>(
    initialFromSlug || 'shaniwar-wada'
  );
  const [toSlug, setToSlug] = useState<string>(
    initialToSlug || 'aga-khan-palace'
  );
  const [journeyResult, setJourneyResult] = useState<{
    origin_stops: Array<{ stop: PmpmlStop; distance_km: number }>;
    destination_stops: Array<{ stop: PmpmlStop; distance_km: number }>;
    options: PmpmlJourneyOption[];
  } | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);

  // Load normalized GTFS network + honest live tracking status
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [netRes, liveRes] = await Promise.all([
          fetch('/pmpml/pmpml_network.json'),
          fetch('/api/v1/pmpml?action=live_status'),
        ]);
        if (!netRes.ok) throw new Error('Unable to load PMPML GTFS network dataset.');
        const netJson = (await netRes.json()) as PmpmlNetworkDataset;
        const liveJson = liveRes.ok ? await liveRes.json() : null;
        if (cancelled) return;
        setNetwork(netJson);
        if (liveJson?.live_tracking) {
          setLiveStatus(liveJson.live_tracking);
        }
        if (netJson.routes.length > 0) {
          setSelectedRouteId(netJson.routes[0].route_id);
        }
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load PMPML data');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load route sequence + shape when selectedRouteId changes
  useEffect(() => {
    if (!selectedRouteId) return;
    let cancelled = false;
    setLoadingRouteDetail(true);
    fetch(`/api/v1/pmpml?action=route_sequence&routeId=${encodeURIComponent(selectedRouteId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.success) {
          setSelectedRouteDetail({
            route: data.route,
            stops: data.stops,
            shape: data.shape || [],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRouteDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRouteId]);

  const filteredRoutes = useMemo(() => {
    if (!network) return [];
    const q = routeQuery.trim().toLowerCase();
    return network.routes.filter((r) => {
      if (directionFilter !== 'ALL' && r.direction_label !== directionFilter) return false;
      if (!q) return true;
      return (
        r.route_short_name.toLowerCase().includes(q) ||
        r.route_long_name.toLowerCase().includes(q) ||
        r.route_id.toLowerCase().includes(q)
      );
    });
  }, [network, routeQuery, directionFilter]);

  const filteredStops = useMemo(() => {
    if (!network) return [];
    const q = stopQuery.trim().toLowerCase();
    if (!q) return network.stops.slice(0, 60);
    return network.stops
      .filter(
        (s) =>
          s.stop_name.toLowerCase().includes(q) ||
          s.stop_id.toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [network, stopQuery]);

  const handleFindNearby = useCallback(() => {
    if (!navigator.geolocation) {
      setLocError('Geolocation is not supported by your browser.');
      return;
    }
    setLocLoading(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setUserLoc({ lat, lon });
        try {
          const res = await fetch(
            `/api/v1/pmpml?action=nearest_stops&lat=${lat}&lon=${lon}&radius=2.0&limit=10`
          );
          const data = await res.json();
          if (data.success) {
            setNearbyStops(data.stops || []);
          }
        } catch {
          setLocError('Failed to query nearby PMPML stops.');
        } finally {
          setLocLoading(false);
        }
      },
      () => {
        setLocError('Location permission denied. You can still search all 6,745 stops manually.');
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const runJourneyPlanner = useCallback(async () => {
    const fromPlace = places.find((p) => p.slug === fromSlug);
    const toPlace = places.find((p) => p.slug === toSlug);
    if (!fromPlace || !toPlace) return;
    setJourneyLoading(true);
    try {
      const res = await fetch(
        `/api/v1/pmpml?action=journey&fromLat=${fromPlace.latitude}&fromLon=${fromPlace.longitude}&toLat=${toPlace.latitude}&toLon=${toPlace.longitude}`
      );
      const data = await res.json();
      if (data.success) {
        setJourneyResult({
          origin_stops: data.origin_stops || [],
          destination_stops: data.destination_stops || [],
          options: data.options || [],
        });
      }
    } finally {
      setJourneyLoading(false);
    }
  }, [places, fromSlug, toSlug]);

  useEffect(() => {
    if (activeTab === 'journey' && network && !journeyResult) {
      runJourneyPlanner();
    }
  }, [activeTab, network, journeyResult, runJourneyPlanner]);

  const journeyHighlightPoints = useMemo(() => {
    if (activeTab !== 'journey' || !journeyResult || journeyResult.options.length === 0) {
      return [];
    }
    const best = journeyResult.options[0];
    const pts: Array<{
      lat: number;
      lon: number;
      label: string;
      kind: 'origin' | 'interchange' | 'dest';
    }> = [];
    const firstLeg = best.legs[0];
    const lastLeg = best.legs[best.legs.length - 1];
    if (firstLeg) {
      pts.push({
        lat: firstLeg.boarding_stop.stop_lat,
        lon: firstLeg.boarding_stop.stop_lon,
        label: `Board: ${firstLeg.boarding_stop.stop_name}`,
        kind: 'origin',
      });
    }
    if (best.interchange_stop) {
      pts.push({
        lat: best.interchange_stop.stop_lat,
        lon: best.interchange_stop.stop_lon,
        label: `Transfer: ${best.interchange_stop.stop_name}`,
        kind: 'interchange',
      });
    }
    if (lastLeg) {
      pts.push({
        lat: lastLeg.alighting_stop.stop_lat,
        lon: lastLeg.alighting_stop.stop_lon,
        label: `Drop: ${lastLeg.alighting_stop.stop_name}`,
        kind: 'dest',
      });
    }
    return pts;
  }, [activeTab, journeyResult]);

  if (loading) {
    return (
      <div className="pmpml-shell">
        <div className="pmpml-card" style={{ textAlign: 'center', padding: 48 }}>
          <RefreshCw className="h-7 w-7 animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 10px' }} />
          <p style={{ fontWeight: 700, fontSize: 14, color: 'var(--foreground)' }}>
            Loading verified PMPML GTFS Network (315 routes, 6,745 stops)...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !network) {
    return (
      <div className="pmpml-shell">
        <div className="pmpml-card" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b' }}>
          {loadError || 'Unable to load PMPML network data.'}
        </div>
      </div>
    );
  }

  return (
    <div className="pmpml-shell">
      {/* Header & Verified Source Transparency Banner */}
      <section className="pmpml-hero">
        <div className="pmpml-hero-top">
          <div>
            <div className="pmpml-badge">
              <Bus className="h-3.5 w-3.5" />
              <span>{network.agency.agency_name}</span>
            </div>
            <h1 className="pmpml-title">
              PMPML Public Transport Directory &amp; Journey Planner
            </h1>
            <p className="pmpml-subtitle">
              Verified GTFS route directory, stop coordinates, route-wise stop sequences, depots,
              and tourist bus connections across Pune &amp; Pimpri-Chinchwad.
            </p>
          </div>
          <div className="pmpml-stats-grid">
            <div className="pmpml-stat-box">
              <div className="pmpml-stat-num">{network.routes.length}</div>
              <div className="pmpml-stat-label">GTFS Routes</div>
            </div>
            <div className="pmpml-stat-box">
              <div className="pmpml-stat-num">{network.stops.length}</div>
              <div className="pmpml-stat-label">Bus Stops</div>
            </div>
            <div className="pmpml-stat-box">
              <div className="pmpml-stat-num" style={{ color: 'var(--accent)' }}>{network.depots.length}</div>
              <div className="pmpml-stat-label">Depots &amp; Hubs</div>
            </div>
          </div>
        </div>

        {/* Strict Separation: Static GTFS vs Schedule vs Live Tracking */}
        <div className="pmpml-layers-bar">
          <div className="pmpml-layer-pill static">
            <strong>Static GTFS Feed:</strong> {network.feed_info.feed_publisher_name}{' '}
            ({network.feed_info.feed_start_date} – {network.feed_info.feed_end_date})
          </div>
          <div className="pmpml-layer-pill schedule">
            <strong>Scheduled Timetables:</strong> Verified from GTFS{' '}
            <code>stop_times.txt</code> &amp; Chartr API where available
          </div>
          <div className="pmpml-layer-pill live">
            <AlertTriangle className="h-4 w-4" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong>Live Tracking:</strong>{' '}
              {liveStatus?.available
                ? 'Live GPS Active'
                : 'Unavailable (no authorized public PMPML GTFS-RT feed; buses are not simulated)'}
            </span>
          </div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="pmpml-tabs">
        {(
          [
            { key: 'routes', label: 'Routes & Stop Sequence', Icon: RouteIcon },
            { key: 'stops', label: 'Bus Stops & Nearby', Icon: MapPin },
            { key: 'journey', label: 'Tourist Journey Planner', Icon: Compass },
            { key: 'depots', label: 'Depots, Metro & Live Status', Icon: TrainFront },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`pmpml-tab-btn ${activeTab === key ? 'active' : ''}`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Main Content + Interactive Map */}
      <div className="pmpml-main-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {activeTab === 'routes' && (
            <>
              <div className="pmpml-card">
                <div className="pmpml-search-row">
                  <div className="pmpml-input-wrap">
                    <Search className="pmpml-input-icon h-4 w-4" />
                    <input
                      type="text"
                      value={routeQuery}
                      onChange={(e) => setRouteQuery(e.target.value)}
                      placeholder="Search bus no. (e.g. 100, 50, 204) or source/destination..."
                      className="pmpml-input"
                    />
                  </div>
                  <div className="pmpml-dir-group">
                    {(['ALL', 'UP', 'DOWN', 'LOOP'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setDirectionFilter(dir)}
                        className={`pmpml-dir-btn ${directionFilter === dir ? 'active' : ''}`}
                      >
                        {dir}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pmpml-scroll-list">
                  {filteredRoutes.slice(0, 80).map((r) => (
                    <button
                      key={r.route_id}
                      type="button"
                      onClick={() => setSelectedRouteId(r.route_id)}
                      className={`pmpml-route-row ${selectedRouteId === r.route_id ? 'active' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className="pmpml-bus-pill">{r.route_short_name}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.route_long_name}
                        </span>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', flexShrink: 0 }}>
                        {r.stop_ids.length} stops • {r.distance_km} km
                      </span>
                    </button>
                  ))}
                  {filteredRoutes.length === 0 && (
                    <p style={{ textAlign: 'center', padding: 16, fontSize: 13, color: 'var(--muted)' }}>
                      No matching PMPML routes found.
                    </p>
                  )}
                </div>
              </div>

              {/* Selected Route Ordered Stop Sequence & Verified Timetable */}
              {selectedRouteDetail && (
                <div className="pmpml-card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <span className="pmpml-bus-pill">
                        Bus {selectedRouteDetail.route.route_short_name}
                      </span>
                      <h2 style={{ margin: '6px 0 0', fontSize: 17, fontWeight: 800, color: 'var(--foreground)' }}>
                        {selectedRouteDetail.route.route_long_name}
                      </h2>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--muted)' }}>
                      <div>
                        <strong style={{ color: 'var(--foreground)' }}>{selectedRouteDetail.route.distance_km} km</strong> •{' '}
                        {selectedRouteDetail.stops.length} stops
                      </div>
                      {selectedRouteDetail.route.typical_duration_min && (
                        <div>Scheduled run: ~{selectedRouteDetail.route.typical_duration_min} min</div>
                      )}
                    </div>
                  </div>

                  {/* Verified Schedule Departures */}
                  <div style={{ marginTop: 12, borderRadius: 12, background: 'var(--surface-secondary)', padding: 12, fontSize: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 8, color: 'var(--foreground)' }}>
                      <Clock className="h-3.5 w-3.5" style={{ color: 'var(--primary)' }} />
                      <span>
                        GTFS Scheduled Departures ({selectedRouteDetail.route.trip_count} trips/day:{' '}
                        {selectedRouteDetail.route.first_departure || '—'} to{' '}
                        {selectedRouteDetail.route.last_departure || '—'})
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {selectedRouteDetail.route.sample_departures.map((dep) => (
                        <span key={dep} className="pmpml-dep-chip">
                          {dep}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Ordered Stop Sequence */}
                  <h3 style={{ margin: '14px 0 8px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                    Ordered Stop Sequence {loadingRouteDetail ? '(Loading...)' : ''}
                  </h3>
                  <div className="pmpml-scroll-list">
                    {selectedRouteDetail.stops.map((stop, idx) => (
                      <div key={`${stop.stop_id}-${idx}`} className="pmpml-stop-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="pmpml-stop-num">{idx + 1}</span>
                          <span style={{ fontWeight: 600, color: 'var(--foreground)' }}>{stop.stop_name}</span>
                        </div>
                        <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--muted)' }}>
                          {stop.stop_lat.toFixed(4)}, {stop.stop_lon.toFixed(4)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'stops' && (
            <div className="pmpml-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="pmpml-search-row">
                <div className="pmpml-input-wrap">
                  <Search className="pmpml-input-icon h-4 w-4" />
                  <input
                    type="text"
                    value={stopQuery}
                    onChange={(e) => setStopQuery(e.target.value)}
                    placeholder="Search 6,745 bus stops by name or stop ID..."
                    className="pmpml-input"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleFindNearby}
                  disabled={locLoading}
                  className="pmpml-tab-btn active"
                  style={{ background: '#0369a1', borderColor: '#0369a1' }}
                >
                  <LocateFixed className="h-4 w-4" />
                  <span>{locLoading ? 'Locating...' : 'Find Nearby Stops'}</span>
                </button>
              </div>
              {locError && (
                <p style={{ borderRadius: 10, background: '#fffbeb', padding: '8px 12px', fontSize: 12, color: '#92400e', margin: 0 }}>
                  {locError}
                </p>
              )}

              {nearbyStops.length > 0 && (
                <div>
                  <h3 style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#075985', marginBottom: 8 }}>
                    Nearest Stops to Your Location
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {nearbyStops.map(({ stop, distance_km, routes }) => (
                      <div key={stop.stop_id} style={{ borderRadius: 12, border: '1px solid #bae6fd', background: '#f0f9ff', padding: 10, fontSize: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                          <span>{stop.stop_name}</span>
                          <span style={{ color: '#0369a1' }}>{distance_km} km</span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                          {routes.slice(0, 8).map((r) => (
                            <button
                              key={r.route_id}
                              type="button"
                              onClick={() => {
                                setSelectedRouteId(r.route_id);
                                setActiveTab('routes');
                              }}
                              className="pmpml-route-tag"
                              style={{ cursor: 'pointer' }}
                            >
                              {r.bus_no}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 8 }}>
                  Stop Directory ({filteredStops.length} shown of {network.stops.length})
                </h3>
                <div className="pmpml-scroll-list" style={{ maxHeight: 380 }}>
                  {filteredStops.map((s) => (
                    <div key={s.stop_id} className="pmpml-stop-row">
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--foreground)' }}>{s.stop_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          ID: {s.stop_id} • {s.routes.length} routes
                        </div>
                      </div>
                      <div style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--muted)' }}>
                        {s.stop_lat.toFixed(5)}, {s.stop_lon.toFixed(5)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'journey' && (
            <div className="pmpml-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                    Starting Destination
                  </label>
                  <select
                    value={fromSlug}
                    onChange={(e) => setFromSlug(e.target.value)}
                    className="pmpml-input"
                    style={{ paddingLeft: 12 }}
                  >
                    {places.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                    Target Destination
                  </label>
                  <select
                    value={toSlug}
                    onChange={(e) => setToSlug(e.target.value)}
                    className="pmpml-input"
                    style={{ paddingLeft: 12 }}
                  >
                    {places.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={runJourneyPlanner}
                  disabled={journeyLoading}
                  className="pmpml-tab-btn active"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>{journeyLoading ? 'Finding PMPML Connections...' : 'Find PMPML Connections'}</span>
                </button>
              </div>

              {journeyResult && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {journeyResult.options.length === 0 ? (
                    <div style={{ borderRadius: 12, border: '1px solid #fde68a', background: '#fffbeb', padding: 14, fontSize: 12, color: '#78350f' }}>
                      No direct or 1-transfer PMPML GTFS bus connection found within 2.5 km walking
                      radius of both destinations. For distant Sahyadri forts (e.g. Rajgad/Torna),
                      use regional ST buses or cab connections from Swargate / Pune Station.
                    </div>
                  ) : (
                    journeyResult.options.map((opt, idx) => (
                      <div
                        key={idx}
                        style={{ borderRadius: 14, border: '1px solid var(--border)', background: 'var(--surface-secondary)', padding: 12, fontSize: 12 }}
                      >
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              className="pmpml-route-tag"
                              style={
                                opt.type === 'transfer'
                                  ? { background: '#f3e8ff', color: '#6b21a8', borderColor: '#d8b4fe' }
                                  : undefined
                              }
                            >
                              {opt.type === 'direct' ? 'Direct Bus' : '1 Interchange'}
                            </span>
                            {opt.total_bus_minutes !== null && (
                              <strong style={{ color: 'var(--foreground)' }}>
                                ~{opt.total_bus_minutes} min in bus
                              </strong>
                            )}
                          </div>
                          <span style={{ color: 'var(--muted)' }}>
                            Walk: {opt.start_walk_km} km + {opt.end_walk_km} km
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                          {opt.legs.map((leg, lIdx) => (
                            <div
                              key={`${leg.route_id}-${lIdx}`}
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                borderRadius: 10,
                                border: '1px solid var(--border)',
                                background: 'var(--surface)',
                                padding: '8px 10px',
                              }}
                            >
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedRouteId(leg.route_id);
                                    setActiveTab('routes');
                                  }}
                                  className="pmpml-bus-pill"
                                  style={{ border: 'none', cursor: 'pointer' }}
                                >
                                  Bus {leg.bus_no}
                                </button>
                                <span style={{ fontWeight: 600 }}>{leg.boarding_stop.stop_name}</span>
                                <ArrowRight className="h-3 w-3" style={{ color: 'var(--muted)' }} />
                                <span style={{ fontWeight: 600 }}>{leg.alighting_stop.stop_name}</span>
                              </div>
                              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                                {leg.stop_count} stops
                                {leg.estimated_minutes !== null ? ` (~${leg.estimated_minutes} min)` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'depots' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="pmpml-layer-pill live" style={{ padding: 14, fontSize: 12 }}>
                <AlertTriangle className="h-4 w-4" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Live Bus Tracking &amp; Service Alerts Status</strong>
                  <p style={{ margin: '4px 0 0' }}>
                    {liveStatus?.message ||
                      'No authorized public PMPML GTFS-Realtime vehicle feed is available. Live bus positions and live ETAs are not simulated.'}
                  </p>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                {network.depots.map((d) => (
                  <div key={d.depot_id} className="pmpml-card" style={{ padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="pmpml-route-tag" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fde68a', textTransform: 'uppercase' }}>
                        {d.type}
                      </span>
                      <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--muted)' }}>
                        {d.lat.toFixed(4)}, {d.lon.toFixed(4)}
                      </span>
                    </div>
                    <h3 style={{ margin: '8px 0 2px', fontSize: 14, fontWeight: 800, color: 'var(--foreground)' }}>{d.name}</h3>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{d.name_mr}</p>
                    {d.metro_interchange && (
                      <div style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 8, background: '#eff6ff', color: '#1e3a8a', padding: '4px 8px', fontSize: 11, fontWeight: 600 }}>
                        <TrainFront className="h-3 w-3" />
                        <span>{d.metro_interchange}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Interactive Map */}
        <div style={{ position: 'sticky', top: 96, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <PmpmlNetworkMap
            depots={network.depots}
            routeShape={activeTab === 'routes' ? selectedRouteDetail?.shape : []}
            routeStops={activeTab === 'routes' ? selectedRouteDetail?.stops : []}
            nearbyStops={activeTab === 'stops' ? nearbyStops : []}
            userLocation={userLoc}
            highlightPoints={journeyHighlightPoints}
          />
          <div className="pmpml-card" style={{ padding: 14, fontSize: 12, color: 'var(--muted)' }}>
            <strong style={{ color: 'var(--foreground)' }}>Explore Pune Transit Integration</strong>
            <p style={{ margin: '4px 0 0' }}>
              Planning a multi-stop itinerary? Open the{' '}
              <Link href="/planner" style={{ fontWeight: 700, color: 'var(--primary)', textDecoration: 'underline' }}>
                AI Trip Planner
              </Link>{' '}
              or inspect destination pages for nearest PMPML stops.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
