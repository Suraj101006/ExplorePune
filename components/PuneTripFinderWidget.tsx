'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Compass,
  Clock,
  MapPin,
  Plus,
  Check,
  Search,
  ArrowRight,
  Calendar,
} from 'lucide-react';
import { calculateGeoDistanceKm } from '@/lib/journeyStorage';

export interface FinderPlaceItem {
  slug: string;
  name: string;
  name_mr?: string;
  category: string;
  category_slug: string;
  image_url?: string;
  opening_hours?: string;
  entry_fee?: string;
  fee_status?: string;
  recommended_duration_minutes?: number;
  latitude: number;
  longitude: number;
  address?: string;
  popularity_score?: number;
}

type VibeFilter =
  | 'all'
  | 'free'
  | 'quick'
  | 'forts'
  | 'heritage'
  | 'temples'
  | 'nature'
  | 'food';

type RadiusFilter = 'all' | 'city' | 'escape' | 'daytrip' | 'far';

const PUNE_ZERO_LAT = 18.5204;
const PUNE_ZERO_LNG = 73.8567;
const TRIP_BUCKET_KEY = 'explorePuneTripBucket';

export default function PuneTripFinderWidget({
  places,
}: {
  places: FinderPlaceItem[];
}) {
  const [vibe, setVibe] = useState<VibeFilter>('all');
  const [radius, setRadius] = useState<RadiusFilter>('all');
  const [query, setQuery] = useState<string>('');
  const [tripSlugs, setTripSlugs] = useState<string[]>([]);
  const [showAll, setShowAll] = useState<boolean>(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TRIP_BUCKET_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setTripSlugs(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTripStop = (slug: string) => {
    setTripSlugs((prev) => {
      const next = prev.includes(slug)
        ? prev.filter((s) => s !== slug)
        : [...prev, slug];
      try {
        localStorage.setItem(TRIP_BUCKET_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const placesWithDistance = useMemo(
    () =>
      places.map((p) => ({
        ...p,
        distKm: calculateGeoDistanceKm(
          PUNE_ZERO_LAT,
          PUNE_ZERO_LNG,
          p.latitude,
          p.longitude
        ),
      })),
    [places]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return placesWithDistance
      .filter((p) => {
        if (vibe === 'free') {
          const fee = (p.entry_fee || '').toLowerCase();
          if (p.fee_status !== 'free' && !fee.includes('free') && !fee.includes('₹0')) {
            return false;
          }
        } else if (vibe === 'quick') {
          if ((p.recommended_duration_minutes || 90) > 120) return false;
        } else if (vibe === 'forts') {
          if (p.category_slug !== 'forts') return false;
        } else if (vibe === 'heritage') {
          if (p.category_slug !== 'heritage' && p.category_slug !== 'museums') {
            return false;
          }
        } else if (vibe === 'temples') {
          if (p.category_slug !== 'temples') return false;
        } else if (vibe === 'nature') {
          if (p.category_slug !== 'nature' && p.category_slug !== 'parks') {
            return false;
          }
        } else if (vibe === 'food') {
          if (p.category_slug !== 'food') return false;
        }

        if (radius === 'city' && p.distKm > 10) return false;
        if (radius === 'escape' && (p.distKm <= 10 || p.distKm > 35)) return false;
        if (radius === 'daytrip' && (p.distKm <= 35 || p.distKm > 90)) return false;
        if (radius === 'far' && p.distKm <= 90) return false;

        if (q) {
          const hay = `${p.name} ${p.name_mr || ''} ${p.address || ''} ${p.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.popularity_score || 0) - (a.popularity_score || 0));
  }, [placesWithDistance, vibe, radius, query]);

  const displayed = showAll ? filtered : filtered.slice(0, 9);

  return (
    <section
      aria-labelledby="pune-trip-finder-heading"
      className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-8 shadow-sm space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1.5">
            <Compass size={14} />
            <span>Interactive Vibe &amp; Distance Finder</span>
          </div>
          <h2
            id="pune-trip-finder-heading"
            className="text-2xl sm:text-3xl font-black text-[var(--ink)]"
          >
            Find Places by Travel Mood &amp; Distance
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
            Filter all {places.length} verified Pune places by travel vibe, radius from Pune city center, and build a quick shortlist.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fort, temple, area..."
            aria-label="Filter Pune destinations"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] pl-9 pr-3 py-2 text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Vibe Filter Pills */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${places.length})` },
              { id: 'free', label: 'Free Entry (₹0)' },
              { id: 'quick', label: 'Quick Half-Day (≤2h)' },
              { id: 'forts', label: 'Forts & Treks' },
              { id: 'heritage', label: 'Heritage & Museums' },
              { id: 'temples', label: 'Sacred Temples' },
              { id: 'nature', label: 'Nature & Lakes' },
              { id: 'food', label: 'Food & Cafes' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setVibe(item.id);
                setShowAll(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                vibe === item.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-[var(--surface-secondary)] text-[var(--ink)] border-[var(--border)] hover:border-emerald-500/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Distance Radius Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mr-1">
            Distance:
          </span>
          {(
            [
              { id: 'all', label: 'Any Distance' },
              { id: 'city', label: 'City Core (≤10 km)' },
              { id: 'escape', label: 'Quick Escape (10–35 km)' },
              { id: 'daytrip', label: 'Day Trip (35–90 km)' },
              { id: 'far', label: 'District Edge (90+ km)' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRadius(r.id);
                setShowAll(false);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                radius === r.id
                  ? 'bg-slate-900 text-amber-400 border-amber-400/50'
                  : 'bg-transparent text-[var(--muted)] border-[var(--border)] hover:text-[var(--ink)]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trip Shortlist Banner (when user adds >= 1 stop) */}
      {tripSlugs.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-[var(--ink)]">
            Trip Shortlist: <span className="text-emerald-600 dark:text-emerald-400">{tripSlugs.length}</span>{' '}
            {tripSlugs.length === 1 ? 'place' : 'places'} saved
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTripSlugs([]);
                try {
                  localStorage.removeItem(TRIP_BUCKET_KEY);
                } catch {
                  // ignore
                }
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Clear
            </button>
            <Link
              href="/planner"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500"
            >
              <Calendar size={13} />
              <span>Plan Trip in Planner →</span>
            </Link>
          </div>
        </div>
      )}

      {/* Results Grid */}
      {displayed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">
          No destinations match this combination. Try widening the distance filter or clearing search.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayed.map((place) => {
            const isSaved = tripSlugs.includes(place.slug);
            return (
              <article
                key={place.slug}
                className="rounded-2xl border border-[var(--border)] bg-[var(--background)] overflow-hidden flex flex-col"
              >
                <div className="relative h-40 bg-slate-900 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={place.image_url || `/images/places/${place.slug}.jpg`}
                    alt={place.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-slate-950/85 text-amber-300 text-[10.5px] font-bold">
                    {place.distKm.toFixed(1)} km from Pune
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleTripStop(place.slug)}
                    aria-label={isSaved ? `Remove ${place.name} from trip` : `Add ${place.name} to trip`}
                    className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold shadow transition-colors ${
                      isSaved
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950/85 text-white hover:bg-slate-900 border border-white/20'
                    }`}
                  >
                    {isSaved ? <Check size={11} /> : <Plus size={11} />}
                    <span>{isSaved ? 'Saved' : 'Add to Trip'}</span>
                  </button>
                </div>

                <div className="p-3.5 flex flex-col flex-1 gap-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                      {place.category}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      <span className="truncate max-w-[110px]">
                        {place.opening_hours || 'Daily'}
                      </span>
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[var(--ink)] truncate">
                    {place.name}
                  </h3>
                  {place.address && (
                    <div className="flex items-center gap-1 text-[11px] text-[var(--muted)] truncate">
                      <MapPin size={11} className="shrink-0" />
                      <span className="truncate">{place.address}</span>
                    </div>
                  )}
                  <div className="mt-auto pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ink)] truncate max-w-[120px]">
                      {place.entry_fee || 'Verified'}
                    </span>
                    <Link
                      href={`/places/${place.slug}`}
                      className="font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Guide</span>
                      <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Show More / Less */}
      {filtered.length > 9 && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] text-xs font-bold text-[var(--ink)] hover:border-emerald-500/50 transition-colors"
          >
            {showAll
              ? 'Show Fewer Places'
              : `Show All ${filtered.length} Matching Places`}
          </button>
        </div>
      )}
    </section>
  );
}
