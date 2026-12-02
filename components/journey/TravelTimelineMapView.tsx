'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useState, useMemo } from 'react';
import {
  Route,
  Map as MapIcon,
  Calendar,
  MapPin,
  ArrowRight,
  Lock,
  Globe,
  FileDown,
  Share2,
  Plus,
  Camera,
  X,
} from 'lucide-react';
import {
  DestinationVisitRecord,
  MemoryMediaItem,
  MemoryVisibility,
  addDestinationVisit,
  setVisitVisibility,
  resolveVisibility,
  getJournalDefaultVisibility,
} from '@/lib/memoryAlbumStorage';
import { DayJourney } from '@/lib/journeyStorage';
import { StructuredPlace } from '@/lib/chatKnowledgeEngine';
import PlaceMapWrapper from '@/components/PlaceMapWrapper';
import JourneyMapAnimation from '@/components/JourneyMapAnimation';

interface TravelTimelineMapViewProps {
  allVisits: DestinationVisitRecord[];
  allMemories?: MemoryMediaItem[];
  journeys?: DayJourney[];
  allPlaces: StructuredPlace[];
  isMr: boolean;
  userId?: string | null;
  onSelectPlaceDetails: (place: StructuredPlace) => void;
  onDownloadMemoryPdf?: (edition: 'personal' | 'public') => void;
  onShareJourney?: (journey?: DayJourney) => void;
}

export default function TravelTimelineMapView({
  allVisits,
  allMemories = [],
  journeys = [],
  allPlaces,
  isMr,
  userId,
  onSelectPlaceDetails,
  onDownloadMemoryPdf,
  onShareJourney,
}: TravelTimelineMapViewProps) {
  const [viewMode, setViewMode] = useState<'timeline' | 'map'>('timeline');
  const [privacyFilter, setPrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [selectedMapPlaceId, setSelectedMapPlaceId] = useState<string>('');
  const [mapDayId, setMapDayId] = useState<string>('overall');

  // Quick "Log Journal Visit" form state
  const [isLoggingOpen, setIsLoggingOpen] = useState(false);
  const [logPlaceId, setLogPlaceId] = useState(allPlaces[0]?.id || 'sinhagad-fort');
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logNotes, setLogNotes] = useState('');
  const [logRating, setLogRating] = useState(5);
  const [logVisibility, setLogVisibility] = useState<MemoryVisibility>(() =>
    getJournalDefaultVisibility(userId)
  );

  // Merge direct visits and journey stops into a unified timeline if no explicit visits exist
  const unifiedVisits = useMemo(() => {
    const map = new Map<string, DestinationVisitRecord>();
    for (const v of allVisits) {
      map.set(v.id, v);
    }

    // Also include visited stops from DayJourneys that don't yet have an explicit visit record
    const existingKeys = new Set(
      allVisits.map((v) => `${v.placeId}:${(v.visitDate || v.visitedDate || '').slice(0, 10)}`)
    );
    for (const j of journeys) {
      for (const stop of j.places) {
        if (!stop.isVisited) continue;
        const key = `${stop.placeId}:${j.date}`;
        if (!existingKeys.has(key)) {
          map.set(`jstop_${j.id}_${stop.placeId}`, {
            id: `jstop_${j.id}_${stop.placeId}`,
            placeId: stop.placeId,
            placeSlug: stop.placeSlug,
            placeName: isMr && stop.placeNameMr ? stop.placeNameMr : stop.placeName,
            visitDate: j.date,
            visitedDate: j.date,
            notes: isMr && stop.noteMr ? stop.noteMr : stop.note,
            locationName: stop.address || j.title,
            latitude: stop.latitude,
            longitude: stop.longitude,
            visibility: j.visibility || 'public',
            isPublic: (j.visibility || 'public') === 'public',
            createdAt: j.date,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      (b.visitDate || b.visitedDate || '').localeCompare(a.visitDate || a.visitedDate || '')
    );
  }, [allVisits, journeys, isMr]);

  const filteredVisits = useMemo(() => {
    return unifiedVisits.filter((v) => {
      const vis = resolveVisibility(v);
      if (privacyFilter !== 'all' && vis !== privacyFilter) return false;
      return true;
    });
  }, [unifiedVisits, privacyFilter]);

  // Unique visited places for the Personal Map pin list
  const visitedMapPlaces = useMemo(() => {
    const visitedIds = new Set<string>();
    for (const v of unifiedVisits) {
      if (v.placeId) visitedIds.add(v.placeId);
      if (v.placeSlug) visitedIds.add(v.placeSlug);
    }
    const list = allPlaces.filter((p) => visitedIds.has(p.id) || visitedIds.has(p.slug));
    return list.length > 0 ? list : allPlaces.slice(0, 6);
  }, [unifiedVisits, allPlaces]);

  const activeMapPlace = useMemo(() => {
    return (
      visitedMapPlaces.find((p) => p.id === selectedMapPlaceId || p.slug === selectedMapPlaceId) ||
      visitedMapPlaces[0] ||
      allPlaces[0]
    );
  }, [visitedMapPlaces, selectedMapPlaceId, allPlaces]);

  // Synthetic "Overall Personal Journey" built from visited places for the animated route map
  const overallJourneyForMap = useMemo<DayJourney | null>(() => {
    if (mapDayId !== 'overall') {
      return journeys.find((j) => j.id === mapDayId || j.date === mapDayId) || journeys[0] || null;
    }
    const stops = visitedMapPlaces.slice(0, 12).map((p, idx) => ({
      placeId: p.id,
      placeSlug: p.slug,
      placeName: p.name,
      placeNameMr: p.name_mr,
      category: p.category,
      image_url: p.image_url,
      latitude: p.latitude,
      longitude: p.longitude,
      isVisited: true,
      order: idx + 1,
      address: p.address,
    }));

    return {
      id: 'personal-overall-map',
      date: new Date().toISOString().slice(0, 10),
      dateLabelEn: `${visitedMapPlaces.length} Places Explored`,
      dateLabelMr: `${visitedMapPlaces.length} ठिकाणे भेट दिली`,
      title: 'Personal Pune Travel Map',
      titleMr: 'वैयक्तिक पुणे प्रवास नकाशा',
      startLocation: 'Pune City',
      travelMode: 'driving',
      status: 'completed',
      places: stops,
      totalDistanceKm: Math.round(journeys.reduce((s, j) => s + (j.totalDistanceKm || 0), 0) * 10) / 10,
      totalDurationMinutes: 0,
    };
  }, [mapDayId, journeys, visitedMapPlaces]);

  const handleSaveQuickVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = allPlaces.find((item) => item.id === logPlaceId || item.slug === logPlaceId) || allPlaces[0];
    if (!p) return;
    addDestinationVisit({
      placeId: p.id,
      placeSlug: p.slug,
      placeName: p.name,
      visitDate: logDate,
      visitedDate: logDate,
      notes: logNotes.trim() || undefined,
      rating: logRating,
      locationName: p.address || `${p.name}, Pune`,
      latitude: p.latitude,
      longitude: p.longitude,
      visibility: logVisibility,
      isPublic: logVisibility === 'public',
      userId: userId || undefined,
    });
    setLogNotes('');
    setIsLoggingOpen(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%' }}>
      {/* Header & Controls */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: 'var(--surface-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Route size={22} color="#db2777" />
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0, color: 'var(--ink)' }}>
                {isMr ? 'प्रवास टाईमलाईन व वैयक्तिक नकाशा' : 'Visited Places Timeline & Personal Map'}
              </h2>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                {isMr
                  ? `${unifiedVisits.length} भेटी आणि ${visitedMapPlaces.length} पिन केलेली ठिकाणे`
                  : `${unifiedVisits.length} journal checkpoints across ${visitedMapPlaces.length} Pune landmarks`}
              </span>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div style={{ display: 'flex', gap: 6, background: 'var(--surface-secondary)', padding: 4, borderRadius: 12 }}>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              style={{
                padding: '7px 16px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: viewMode === 'timeline' ? 700 : 500,
                border: 'none',
                background: viewMode === 'timeline' ? 'var(--card)' : 'transparent',
                color: viewMode === 'timeline' ? '#db2777' : 'var(--muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Calendar size={14} />
              <span>{isMr ? 'टाईमलाईन' : 'Timeline Trail'}</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('map')}
              style={{
                padding: '7px 16px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: viewMode === 'map' ? 700 : 500,
                border: 'none',
                background: viewMode === 'map' ? 'var(--card)' : 'transparent',
                color: viewMode === 'map' ? '#db2777' : 'var(--muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <MapIcon size={14} />
              <span>{isMr ? 'वैयक्तिक नकाशा' : 'Personal Travel Map'}</span>
            </button>
          </div>
        </div>

        {/* Action Strip: Log Visit, Privacy Filter, PDF Export & Share Card */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'inline-flex', padding: 3, borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)', gap: 3 }}>
            {[
              { key: 'all', labelEn: 'All Visits', labelMr: 'सर्व भेटी' },
              { key: 'public', labelEn: 'Public', labelMr: 'सार्वजनिक' },
              { key: 'private', labelEn: 'Private', labelMr: 'खाजगी' },
            ].map((pf) => (
              <button
                key={pf.key}
                type="button"
                onClick={() => setPrivacyFilter(pf.key as any)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: 0,
                  fontSize: 12,
                  fontWeight: privacyFilter === pf.key ? 700 : 500,
                  background: privacyFilter === pf.key ? 'var(--card)' : 'transparent',
                  color: privacyFilter === pf.key ? 'var(--primary)' : 'var(--muted)',
                  cursor: 'pointer',
                }}
              >
                {isMr ? pf.labelMr : pf.labelEn}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setLogVisibility(getJournalDefaultVisibility(userId));
                setIsLoggingOpen(!isLoggingOpen);
              }}
              style={{
                padding: '7px 14px',
                borderRadius: 10,
                background: '#ea580c',
                color: '#ffffff',
                border: 'none',
                fontSize: 12.5,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
              }}
            >
              <Plus size={14} />
              <span>{isMr ? 'भेट नोंदवा' : 'Log Visit'}</span>
            </button>

            {onDownloadMemoryPdf && (
              <button
                type="button"
                onClick={() => onDownloadMemoryPdf(privacyFilter === 'public' ? 'public' : 'personal')}
                style={{
                  padding: '7px 13px',
                  borderRadius: 10,
                  background: 'var(--surface-secondary)',
                  color: 'var(--ink)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <FileDown size={14} color="#059669" />
                <span>{isMr ? 'PDF डाउनलोड' : 'Memory PDF'}</span>
              </button>
            )}

            {onShareJourney && (
              <button
                type="button"
                onClick={() => onShareJourney(journeys[0])}
                style={{
                  padding: '7px 13px',
                  borderRadius: 10,
                  background: 'var(--surface-secondary)',
                  color: 'var(--ink)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <Share2 size={14} color="#2563eb" />
                <span>{isMr ? 'कार्ड शेअर' : 'Share Card'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Quick Visit Logger */}
        {isLoggingOpen && (
          <form
            onSubmit={handleSaveQuickVisit}
            style={{
              padding: 16,
              borderRadius: 14,
              background: 'var(--surface-secondary)',
              border: '1px solid var(--border)',
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 14, color: 'var(--ink)' }}>
                {isMr ? 'नवीन ठिकाण भेट नोंदवा' : 'Log a Visited Place Checkpoint'}
              </strong>
              <button
                type="button"
                onClick={() => setIsLoggingOpen(false)}
                style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--muted)' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <select
                value={logPlaceId}
                onChange={(e) => setLogPlaceId(e.target.value)}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input)', color: 'var(--ink)', fontSize: 13 }}
              >
                {allPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isMr && p.name_mr ? p.name_mr : p.name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                required
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input)', color: 'var(--ink)', fontSize: 13 }}
              />

              <select
                value={logRating}
                onChange={(e) => setLogRating(Number(e.target.value))}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input)', color: 'var(--ink)', fontSize: 13 }}
              >
                <option value={5}>★★★★★ (5/5 Unforgettable)</option>
                <option value={4}>★★★★☆ (4/5 Great)</option>
                <option value={3}>★★★☆☆ (3/5 Good)</option>
              </select>

              <select
                value={logVisibility}
                onChange={(e) => setLogVisibility(e.target.value as MemoryVisibility)}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input)', color: 'var(--ink)', fontSize: 13 }}
              >
                <option value="private">🔒 {isMr ? 'खाजगी (फक्त मी)' : 'Private (Only Me)'}</option>
                <option value="public">🌐 {isMr ? 'सार्वजनिक (शेअर)' : 'Public (Shareable)'}</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder={isMr ? 'तुमची आठवण किंवा टीप लिहा…' : 'Write a short travel reflection or memory…'}
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                style={{ flex: 1, minWidth: 200, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input)', color: 'var(--ink)', fontSize: 13 }}
              />
              <button
                type="submit"
                style={{ padding: '8px 18px', borderRadius: 8, border: 0, background: '#059669', color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                {isMr ? 'जतन करा' : 'Save Check-In'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Mode 1: Visited Places Timeline View */}
      {viewMode === 'timeline' && (
        <div
          style={{
            background: 'var(--card)',
            borderRadius: 20,
            border: '1px solid var(--border)',
            padding: '28px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {filteredVisits.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--muted)', fontSize: 13.5 }}>
              {isMr
                ? 'निवडलेल्या श्रेणीत कोणत्याही भेटी नोंदवलेल्या नाहीत. वरील "भेट नोंदवा" बटणावर क्लिक करा!'
                : 'No visits match this filter yet. Click "Log Visit" above to record your first Pune checkpoint!'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, position: 'relative' }}>
              {/* Vertical connector line */}
              <div
                style={{
                  position: 'absolute',
                  left: 19,
                  top: 10,
                  bottom: 10,
                  width: 2,
                  backgroundColor: 'var(--border)',
                }}
              />

              {filteredVisits.map((visit) => {
                const place = allPlaces.find((p) => p.id === visit.placeId || p.slug === visit.placeId || p.slug === visit.placeSlug);
                const vis = resolveVisibility(visit);
                const isExplicitRecord = !visit.id.startsWith('jstop_');
                const visitDateStr = (visit.visitDate || visit.visitedDate || '').slice(0, 10);
                const matchingPhotos = allMemories.filter(
                  (m) =>
                    (m.placeId === visit.placeId || m.placeSlug === visit.placeSlug) &&
                    (!visitDateStr || (m.capturedDate || m.visitDate || '').startsWith(visitDateStr.slice(0, 7)))
                );

                return (
                  <div
                    key={visit.id}
                    style={{
                      display: 'flex',
                      gap: 16,
                      alignItems: 'flex-start',
                      position: 'relative',
                      zIndex: 2,
                    }}
                  >
                    {/* Pin dot */}
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: vis === 'public' ? '#059669' : '#db2777',
                        border: '3px solid var(--card)',
                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        flexShrink: 0,
                      }}
                    >
                      <MapPin size={18} />
                    </div>

                    {/* Milestone Card */}
                    <div
                      style={{
                        flex: 1,
                        padding: '16px 20px',
                        borderRadius: 16,
                        backgroundColor: 'var(--surface-secondary)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, color: '#db2777', fontWeight: 800 }}>
                            {visitDateStr}
                          </span>
                          {visit.rating && (
                            <span style={{ fontSize: 12, color: '#f59e0b' }}>
                              {'★'.repeat(visit.rating)}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={!isExplicitRecord}
                            title={
                              isExplicitRecord
                                ? vis === 'public'
                                  ? 'Public memory — click to make Private'
                                  : 'Private memory — click to make Public'
                                : 'Auto-synced from Day Journey'
                            }
                            onClick={() => {
                              if (isExplicitRecord) {
                                setVisitVisibility(visit.id, vis === 'public' ? 'private' : 'public', userId);
                              }
                            }}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              border: '1px solid var(--border)',
                              background: vis === 'public' ? 'rgba(5, 150, 105, 0.14)' : 'rgba(219, 39, 119, 0.12)',
                              color: vis === 'public' ? 'var(--success)' : '#db2777',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              cursor: isExplicitRecord ? 'pointer' : 'default',
                            }}
                          >
                            {vis === 'public' ? <Globe size={10} /> : <Lock size={10} />}
                            <span>{vis === 'public' ? (isMr ? 'सार्वजनिक' : 'Public') : (isMr ? 'खाजगी' : 'Private')}</span>
                          </button>
                        </div>

                        <h4 style={{ margin: '5px 0 0', fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
                          {isMr && place?.name_mr ? place.name_mr : visit.placeName}
                        </h4>

                        {(visit.locationName || place?.address) && (
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                            📍 {visit.locationName || place?.address}
                          </div>
                        )}

                        {visit.notes && (
                          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                            {visit.notes}
                          </p>
                        )}

                        {matchingPhotos.length > 0 && (
                          <div style={{ display: 'flex', gap: 6, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            {matchingPhotos.slice(0, 3).map((mp) => (
                              <img
                                key={mp.id}
                                src={mp.mediaUrl || mp.url}
                                alt={mp.caption || visit.placeName}
                                style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border)' }}
                              />
                            ))}
                            <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Camera size={11} />
                              {matchingPhotos.length} {isMr ? 'फोटो' : 'photos'}
                            </span>
                          </div>
                        )}
                      </div>

                      {place && (
                        <button
                          type="button"
                          onClick={() => onSelectPlaceDetails(place)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 10,
                            background: 'var(--card)',
                            border: '1px solid var(--border)',
                            color: 'var(--ink)',
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span>{isMr ? 'आठवणी पहा' : 'View Memories'}</span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Multi-Pin Personal Travel Map View */}
      {viewMode === 'map' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 1. Animated Personal Route Trail Map */}
          <div
            style={{
              background: 'var(--card)',
              borderRadius: 20,
              border: '1px solid var(--border)',
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>
                  {isMr ? 'माझा वैयक्तिक पुणे प्रवास नकाशा' : 'Personal Travel Route Map'}
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  {isMr
                    ? `१०६ पैकी ${visitedMapPlaces.length} ठिकाणे नकाशावर जोडलेली आहेत`
                    : `${visitedMapPlaces.length} of 106 Pune landmarks mapped across your exploration trail`}
                </span>
              </div>

              <select
                aria-label="Filter personal map by journey date"
                value={mapDayId}
                onChange={(e) => setMapDayId(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--input)',
                  color: 'var(--ink)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <option value="overall">
                  🗺️ {isMr ? `संपूर्ण प्रवास (${visitedMapPlaces.length} ठिकाणे)` : `All Visited Pins (${visitedMapPlaces.length})`}
                </option>
                {journeys.map((j) => (
                  <option key={j.id} value={j.id}>
                    📅 {j.date} — {isMr && j.titleMr ? j.titleMr : j.title}
                  </option>
                ))}
              </select>
            </div>

            <JourneyMapAnimation
              journey={overallJourneyForMap}
              allJourneys={journeys}
              isOverallMode={mapDayId === 'overall'}
              selectedDateId={mapDayId}
              onSelectDate={(dId) => setMapDayId(dId)}
              onStopClick={(stop) => {
                setSelectedMapPlaceId(stop.placeId || stop.placeSlug);
              }}
              isMr={isMr}
            />
          </div>

          {/* 2. Interactive Visited Pins & Satellite Explorer */}
          <div
            style={{
              background: 'var(--card)',
              borderRadius: 20,
              border: '1px solid var(--border)',
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
                  {isMr ? 'भेट दिलेल्या ठिकाणांचा अचूक नकाशा' : 'Inspect Visited Landmark Coordinates'}
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  {isMr ? 'नकाशावर पाहण्यासाठी खालील भेट दिलेले ठिकाण निवडा' : 'Click any visited landmark pill to inspect GPS coordinates and satellite view'}
                </span>
              </div>

              <select
                aria-label="Inspect visited landmark on map"
                value={activeMapPlace.id}
                onChange={(e) => setSelectedMapPlaceId(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--input)',
                  color: 'var(--ink)',
                  fontSize: 13,
                  outline: 'none',
                }}
              >
                {visitedMapPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    ✓ {isMr && p.name_mr ? p.name_mr : p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Visited Place Pills */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {visitedMapPlaces.map((p) => {
                const isSelected = activeMapPlace.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedMapPlaceId(p.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      border: isSelected ? '1.5px solid #059669' : '1px solid var(--border)',
                      background: isSelected ? 'var(--primary-light)' : 'var(--surface-secondary)',
                      color: isSelected ? 'var(--primary)' : 'var(--ink)',
                      fontSize: 12,
                      fontWeight: isSelected ? 700 : 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <MapPin size={12} color={isSelected ? '#059669' : '#ea580c'} />
                    <span>{isMr && p.name_mr ? p.name_mr : p.name}</span>
                  </button>
                );
              })}
            </div>

            <PlaceMapWrapper
              latitude={activeMapPlace.latitude || 18.5204}
              longitude={activeMapPlace.longitude || 73.8567}
              name={activeMapPlace.name}
            />
          </div>
        </div>
      )}
    </div>
  );
}
