'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  TrainFront,
  Footprints,
  LocateFixed,
  RefreshCw,
  Search,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Smartphone,
} from 'lucide-react';
import { PUNE_COMMUTE_HUBS } from '@/lib/publicTransit';
import type { MultimodalJourneyOption } from '@/lib/pmpmlNetwork';
import DestinationTransitMap from './DestinationTransitMap';

interface DestinationTransitFinderProps {
  slug: string;
  name: string;
  latitude: number;
  longitude: number;
  isMr?: boolean;
}

type GpsState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';
type ModeFilter = 'all' | 'pmpml_only' | 'metro_only' | 'pmpml_metro';

export default function DestinationTransitFinder({
  slug,
  name,
  latitude,
  longitude,
  isMr = false,
}: DestinationTransitFinderProps) {
  const [gpsState, setGpsState] = useState<GpsState>('idle');
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lon: number; label: string }>({
    lat: 18.5284,
    lon: 73.8739,
    label: 'Pune Railway Station (Default Hub)',
  });

  // Manual search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ label: string; lat: number; lng: number }>
  >([]);
  const [searching, setSearching] = useState(false);

  // Journey results
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [options, setOptions] = useState<MultimodalJourneyOption[]>([]);
  const [directDistKm, setDirectDistKm] = useState<number | null>(null);
  const [feedMeta, setFeedMeta] = useState<{
    feed_publisher_name: string;
    feed_start_date: string;
    feed_end_date: string;
  } | null>(null);
  const [liveAvailable, setLiveAvailable] = useState(false);

  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [expandedOptionId, setExpandedOptionId] = useState<string | null>(null);
  const autoRequestedRef = useRef(false);

  const fetchMultimodalRoutes = useCallback(
    async (fromLat: number, fromLon: number) => {
      setLoadingRoutes(true);
      setRouteError(null);
      try {
        const res = await fetch(
          `/api/v1/pmpml?action=multimodal&fromLat=${fromLat}&fromLon=${fromLon}&toLat=${latitude}&toLon=${longitude}&destName=${encodeURIComponent(
            name
          )}`
        );
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Unable to fetch transit connections.');
        }
        const opts = (data.options || []) as MultimodalJourneyOption[];
        setOptions(opts);
        setDirectDistKm(data.direct_distance_km ?? null);
        setFeedMeta(data.feed_info || null);
        setLiveAvailable(Boolean(data.live_tracking?.available));
        setSelectedOptionId(opts[0]?.id ?? null);
      } catch (err) {
        setRouteError(
          err instanceof Error ? err.message : 'Transit lookup temporarily unavailable.'
        );
      } finally {
        setLoadingRoutes(false);
      }
    },
    [latitude, longitude, name]
  );

  const requestGpsLocation = useCallback(
    (isManualRefresh = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsState('unavailable');
        setGpsNotice(
          'Browser GPS is unavailable on this device. Please select or search your starting location below.'
        );
        return;
      }
      if (!isManualRefresh && gpsState === 'denied') return;

      setGpsState('requesting');
      setGpsNotice('Requesting your location to find nearest PMPML bus stops and Pune Metro stations...');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          setGpsState('granted');
          setGpsNotice('Using your current GPS location (never stored permanently or shared).');
          setOrigin({ lat, lon, label: 'Your Current GPS Location' });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGpsState('denied');
            setGpsNotice(
              'Location permission was denied. Select a Pune hub or search your starting area manually.'
            );
          } else {
            setGpsState('unavailable');
            setGpsNotice(
              'Unable to detect GPS right now. Select a Pune hub or search your starting area manually.'
            );
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    },
    [gpsState]
  );

  // Automatic permission-aware GPS detection on page mount
  useEffect(() => {
    if (autoRequestedRef.current) return;
    autoRequestedRef.current = true;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsState('unavailable');
      return;
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (status.state === 'denied') {
            setGpsState('denied');
            setGpsNotice(
              'Location permission is blocked in browser settings. Choose a starting hub or search manually.'
            );
          } else {
            requestGpsLocation(false);
          }
        })
        .catch(() => {
          requestGpsLocation(false);
        });
    } else {
      requestGpsLocation(false);
    }
  }, [requestGpsLocation]);

  // Re-run multimodal search whenever origin or destination coordinates change
  useEffect(() => {
    fetchMultimodalRoutes(origin.lat, origin.lon);
  }, [origin.lat, origin.lon, fetchMultimodalRoutes]);

  const handleManualSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/v1/location/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      const list = (data.results || data.locations || []) as Array<{
        name?: string;
        display_name?: string;
        latitude?: number;
        longitude?: number;
        lat?: number;
        lng?: number;
      }>;
      setSearchResults(
        list
          .map((item) => ({
            label: item.name || item.display_name || q,
            lat: Number(item.latitude ?? item.lat),
            lng: Number(item.longitude ?? item.lng),
          }))
          .filter((x) => !Number.isNaN(x.lat) && !Number.isNaN(x.lng))
          .slice(0, 5)
      );
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const filteredOptions = useMemo(() => {
    if (modeFilter === 'all') return options;
    return options.filter((o) => o.category === modeFilter);
  }, [options, modeFilter]);

  const selectedJourney = useMemo(
    () =>
      filteredOptions.find((o) => o.id === selectedOptionId) ||
      filteredOptions[0] ||
      null,
    [filteredOptions, selectedOptionId]
  );

  return (
    <section
      id="how-to-reach"
      className="pmpml-place-card"
      style={{ marginTop: 24, padding: 20 }}
      aria-labelledby={`how-to-reach-${slug}`}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <div>
          <h3
            id={`how-to-reach-${slug}`}
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 800,
              color: 'var(--foreground)',
            }}
          >
            {isMr ? `${name} येथे कसे पोहोचाल` : `How to Reach ${name}`}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
            Location-aware PMPML Bus, Pune Metro &amp; walking connections using verified coordinates (
            {latitude.toFixed(4)}° N, {longitude.toFixed(4)}° E)
          </p>
        </div>

        <button
          type="button"
          onClick={() => requestGpsLocation(true)}
          disabled={gpsState === 'requesting'}
          className="pmpml-tab-btn active"
          style={{ padding: '8px 14px', fontSize: 12 }}
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span>
            {gpsState === 'requesting'
              ? 'Detecting GPS...'
              : gpsState === 'granted'
              ? 'Refresh Location'
              : 'Detect My Location'}
          </span>
        </button>
      </div>

      {/* Permission & Privacy Notice */}
      {gpsNotice && (
        <div
          style={{
            marginTop: 10,
            borderRadius: 10,
            padding: '8px 12px',
            fontSize: 12,
            background: gpsState === 'granted' ? '#ecfdf5' : '#fffbeb',
            color: gpsState === 'granted' ? '#064e3b' : '#78350f',
            border: `1px solid ${gpsState === 'granted' ? '#a7f3d0' : '#fde68a'}`,
          }}
        >
          {gpsNotice}
        </div>
      )}

      {/* Starting Location Selector + Manual Search */}
      <div
        style={{
          marginTop: 12,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
          alignItems: 'end',
        }}
      >
        <div>
          <label
            htmlFor={`start-hub-${slug}`}
            style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 4, color: 'var(--muted)' }}
          >
            Starting Location ({origin.label})
          </label>
          <select
            id={`start-hub-${slug}`}
            className="pmpml-input"
            style={{ paddingLeft: 10 }}
            value=""
            onChange={(e) => {
              const hub = PUNE_COMMUTE_HUBS.find((h) => h.id === e.target.value);
              if (hub) {
                setOrigin({ lat: hub.latitude, lon: hub.longitude, label: hub.nameEn });
              }
            }}
          >
            <option value="">Switch Pune Starting Hub...</option>
            {PUNE_COMMUTE_HUBS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <div className="pmpml-input-wrap">
            <Search className="pmpml-input-icon h-3.5 w-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleManualSearch();
              }}
              placeholder="Or search starting area (e.g. Kothrud, Viman Nagar)..."
              className="pmpml-input"
            />
          </div>
          <button
            type="button"
            onClick={handleManualSearch}
            disabled={searching}
            className="pmpml-dir-btn active"
            style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}
          >
            {searching ? '...' : 'Find'}
          </button>
        </div>
      </div>

      {searchResults.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {searchResults.map((res, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setOrigin({ lat: res.lat, lon: res.lng, label: res.label });
                setSearchResults([]);
              }}
              className="pmpml-route-tag"
              style={{ cursor: 'pointer', padding: '4px 9px' }}
            >
              Use: {res.label}
            </button>
          ))}
        </div>
      )}

      {/* Mode Filter Tabs */}
      <div className="pmpml-tabs" style={{ marginTop: 14, marginBottom: 12 }}>
        {(
          [
            { key: 'all', label: `All Options (${options.length})` },
            { key: 'pmpml_only', label: 'PMPML Bus' },
            { key: 'metro_only', label: 'Pune Metro' },
            { key: 'pmpml_metro', label: 'Combined Journey' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setModeFilter(tab.key)}
            className={`pmpml-dir-btn ${modeFilter === tab.key ? 'active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
        {directDistKm !== null && (
          <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: 'var(--muted)', alignSelf: 'center' }}>
            Straight-line distance: {directDistKm} km
          </span>
        )}
      </div>

      {/* Main Grid: Ranked Journeys + Interactive Map */}
      <div className="pmpml-main-grid" style={{ gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {loadingRoutes && (
            <div className="pmpml-card" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Finding verified PMPML &amp; Pune Metro routes...</span>
            </div>
          )}

          {routeError && (
            <div className="pmpml-card" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b', fontSize: 12 }}>
              {routeError}
            </div>
          )}

          {!loadingRoutes && !routeError && filteredOptions.length === 0 && (
            <div
              style={{
                borderRadius: 14,
                padding: 14,
                border: '1px solid rgba(245, 158, 11, 0.45)',
                background: 'rgba(245, 158, 11, 0.14)',
                color: 'var(--foreground)',
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <strong>No direct PMPML or Pune Metro route found for this filter.</strong>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)' }}>
                For hill forts or outer-district destinations (such as Sinhagad, Rajgad, Torna, or
                Bhimashankar), take PMPML or Metro to Swargate / Katraj / Pune Station and continue
                via MSRTC ST bus or local cab.
              </p>
            </div>
          )}

          {filteredOptions.map((opt) => {
            const isSelected = selectedJourney?.id === opt.id;
            const isExpanded = expandedOptionId === opt.id;
            return (
              <div
                key={opt.id}
                onClick={() => setSelectedOptionId(opt.id)}
                className="pmpml-card"
                style={{
                  cursor: 'pointer',
                  padding: 14,
                  borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                  boxShadow: isSelected ? '0 0 0 2px var(--ring)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--foreground)' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--primary)', marginTop: 2 }}>
                      {opt.recommended_reason}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 12 }}>
                    {opt.total_minutes !== null && (
                      <div style={{ fontWeight: 800, color: 'var(--foreground)' }}>
                        ~{opt.total_minutes} min
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {opt.transfers} {opt.transfers === 1 ? 'transfer' : 'transfers'} • Walk {opt.total_walk_km} km
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {opt.legs.map((leg, lIdx) => (
                    <div
                      key={lIdx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                        background: 'var(--surface-secondary)',
                        padding: '6px 9px',
                        borderRadius: 9,
                      }}
                    >
                      {leg.mode === 'walk' && <Footprints className="h-3.5 w-3.5" style={{ color: '#475569', flexShrink: 0 }} />}
                      {leg.mode === 'pmpml' && <Bus className="h-3.5 w-3.5" style={{ color: '#059669', flexShrink: 0 }} />}
                      {leg.mode === 'metro' && <TrainFront className="h-3.5 w-3.5" style={{ color: '#7c3aed', flexShrink: 0 }} />}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong style={{ color: 'var(--foreground)' }}>{leg.title}:</strong>{' '}
                        <span style={{ color: 'var(--muted)' }}>{leg.subtitle}</span>
                        {leg.first_departure && (
                          <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--muted)' }}>
                            ({leg.first_departure}–{leg.last_departure})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--muted)' }}>
                  <span>{opt.fare_note}</span>
                  {opt.legs.some((l) => (l.stop_names?.length ?? 0) > 0) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedOptionId(isExpanded ? null : opt.id);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--primary)',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <span>{isExpanded ? 'Hide Stops' : 'Stop Sequence'}</span>
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--muted)' }}>
                    {opt.legs
                      .filter((l) => l.stop_names && l.stop_names.length > 0)
                      .map((l, idx) => (
                        <div key={idx} style={{ marginBottom: 4 }}>
                          <strong style={{ color: 'var(--foreground)' }}>{l.title} stops:</strong>{' '}
                          {l.stop_names!.join(' → ')}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Interactive Journey Map */}
        <div>
          <DestinationTransitMap
            origin={origin}
            destination={{ lat: latitude, lon: longitude, label: name }}
            selectedJourney={selectedJourney}
          />
          <div
            style={{
              marginTop: 8,
              borderRadius: 10,
              padding: '7px 10px',
              fontSize: 11,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <AlertTriangle className="h-3.5 w-3.5" style={{ color: '#d97706', flexShrink: 0 }} />
            <span>
              <strong>Static GTFS &amp; Schedule:</strong>{' '}
              {feedMeta
                ? `${feedMeta.feed_publisher_name} (${feedMeta.feed_start_date}–${feedMeta.feed_end_date})`
                : 'Verified local feed'}{' '}
              • <strong>Live GPS:</strong>{' '}
              {liveAvailable ? 'Active' : 'Unavailable (use official apps below for live tracking)'}
            </span>
          </div>
        </div>
      </div>

      {/* Official App Integration Cards */}
      <div
        style={{
          marginTop: 18,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
        }}
      >
        <div className="pmpml-card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 13, color: 'var(--foreground)' }}>
            <Smartphone className="h-4 w-4" style={{ color: 'var(--primary)' }} />
            <span>Continue Your Journey with Official Apli PMPML</span>
          </div>
          <p style={{ margin: '5px 0 10px', fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
            Use the official Apli PMPML app for digital bus ticketing and live bus tracking. Explore
            Pune does not issue PMPML tickets.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <a
              href="https://play.google.com/store/apps/details?id=in.chartr.pmpml"
              target="_blank"
              rel="noopener noreferrer"
              className="pmpml-route-tag"
              style={{ textDecoration: 'none', padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>Android App</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://apps.apple.com/in/app/aplipmpml/id6739840715"
              target="_blank"
              rel="noopener noreferrer"
              className="pmpml-route-tag"
              style={{ textDecoration: 'none', padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>iOS App</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://pmpml.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="pmpml-route-tag"
              style={{ textDecoration: 'none', padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>Official Website</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        <div className="pmpml-card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 13, color: 'var(--foreground)' }}>
            <TrainFront className="h-4 w-4" style={{ color: '#7c3aed' }} />
            <span>Pune Metro Official App (External Official Links)</span>
          </div>
          <p style={{ margin: '5px 0 10px', fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
            Book official Pune Metro QR tickets and view station schedules on the Maha Metro app.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <a
              href="https://play.google.com/store/apps/details?id=org.mahametro.punemobileapp"
              target="_blank"
              rel="noopener noreferrer"
              className="pmpml-route-tag"
              style={{
                textDecoration: 'none',
                padding: '5px 9px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: '#f3e8ff',
                color: '#6b21a8',
                borderColor: '#d8b4fe',
              }}
            >
              <span>Android App</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://apps.apple.com/in/app/pune-metro-official-app/id1571012648"
              target="_blank"
              rel="noopener noreferrer"
              className="pmpml-route-tag"
              style={{
                textDecoration: 'none',
                padding: '5px 9px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: '#f3e8ff',
                color: '#6b21a8',
                borderColor: '#d8b4fe',
              }}
            >
              <span>iOS App</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
