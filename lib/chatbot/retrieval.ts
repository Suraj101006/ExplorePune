/**
 * Explore Pune - Grounded Retrieval Layer
 * Provides deterministic, verified place search (trigram + BM25 + alias matching),
 * place details, public transit routing, live open/closed status, Pune weather,
 * and grounded itinerary construction with a 5-minute TTL in-memory cache.
 */

import { ALL_STRUCTURED_PLACES, type StructuredPlace } from '@/lib/chatKnowledgeEngine';
import { getOperatingStatus, type OperatingStatus } from '@/lib/operatingHours';
import { getDestinationLiveStatus } from '@/lib/liveStatusService';
import type { DestinationAlert, DestinationStatusType } from '@/lib/liveStatus';
import {
  calculateDistanceKm,
  getPublicTransitRoute,
  PUNE_COMMUTE_HUBS,
  type TransitRouteInfo,
} from '@/lib/publicTransit';
import {
  planMultimodalDestinationJourney,
  type MultimodalJourneyOption,
} from '@/lib/pmpmlNetwork';
import {
  getLandmarkPmpmlStops,
  getLandmarkTimetables,
  getUpcomingDepartures,
  type PmpmlTimetableRoute,
  type UpcomingDeparture,
} from '@/lib/pmpmlGtfs';
import { PLACE_ALIASES } from './aliases';

// ============================================================================
// 5-Minute TTL In-Memory Cache
// ============================================================================

const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const ttlCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | undefined {
  const entry = ttlCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    ttlCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): T {
  ttlCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
  return value;
}

export function clearRetrievalCache(): void {
  ttlCache.clear();
}

// ============================================================================
// Exported Types
// ============================================================================

export interface PlaceSearchCard {
  id: string;
  slug: string;
  name: string;
  name_mr?: string;
  category: string;
  category_slug: string;
  zone?: string;
  address?: string;
  latitude: number;
  longitude: number;
  entry_fee: number | null;
  fee_status: 'free' | 'paid' | 'not_verified';
  best_time?: string;
  recommended_duration_minutes?: number;
  image_url?: string;
  score: number;
  matchedBy: 'exact' | 'alias' | 'trigram_bm25' | 'filter';
}

export interface PlaceDetailRecord {
  id: string;
  slug: string;
  name: string;
  name_mr?: string;
  category: string;
  category_slug: string;
  description?: string;
  description_mr?: string;
  address?: string;
  address_mr?: string;
  latitude: number;
  longitude: number;
  entry_fee: number | null;
  fee_status: 'free' | 'paid' | 'not_verified';
  fee_details?: StructuredPlace['fee_details'];
  place_hours?: StructuredPlace['place_hours'];
  best_time?: string;
  best_time_mr?: string;
  recommended_duration_minutes?: number;
  image_url?: string;
  verification: {
    status: string;
    lastChecked?: string;
    sources: Array<{ name: string; url?: string }>;
  };
  officialPortalHint?: string;
}

export interface TimetableSnippet {
  routeNo: string;
  nameEn: string;
  frequency: string;
  fare: string;
  firstBus: string;
  lastBus: string;
  upcomingDepartures: UpcomingDeparture[];
}

export interface TransitSummary {
  slug: string;
  placeName: string;
  originUsed: {
    name: string;
    latitude: number;
    longitude: number;
    isDefaultHub: boolean;
  };
  verified: boolean;
  transitType?: TransitRouteInfo['transitType'];
  summaryEn: string;
  summaryMr: string;
  stepByStepEn: string[];
  estimatedMinutes?: number;
  estimatedCostInr?: number;
  nearestMetro?: TransitRouteInfo['nearestMetro'];
  nearestBus?: TransitRouteInfo['nearestBus'];
  timetables: TimetableSnippet[];
  multimodalOptions: MultimodalJourneyOption[];
  unverifiedNotice?: string;
  portals: {
    pmpml: string;
    puneMetro: string;
  };
}

export interface OpenNowStatus {
  slug: string;
  placeName: string;
  isOpenNow: boolean;
  statusLabel: string;
  operatingStatus: OperatingStatus;
  liveStatus: {
    status: DestinationStatusType;
    label: string;
    headline: string;
    canEnter: boolean | null;
    canTrek: boolean | null;
    canDarshan: boolean | null;
    lastVerifiedAt: string;
    activeAlerts: Array<Pick<DestinationAlert, 'title' | 'severity' | 'summary' | 'issuingAuthority' | 'sourceUrl'>>;
  };
  advisoryNote?: string;
}

export interface WeatherSummary {
  city: string;
  source: 'open-meteo' | 'fallback';
  fetchedAtIso: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  todayMaxC: number | null;
  todayMinC: number | null;
  rainProbabilityPercent: number | null;
  weatherCode: number | null;
  conditionLabel: string;
  travelAdvisory: string;
}

export interface ItineraryStop {
  order: number;
  slug: string;
  name: string;
  category_slug: string;
  address?: string;
  latitude: number;
  longitude: number;
  durationMinutes: number;
  travelMinutesFromPrev: number;
  distanceKmFromPrev: number;
  entry_fee: number | null;
  fee_status: 'free' | 'paid' | 'not_verified';
  hoursSummary: string;
  isCurrentlyOpen: boolean;
  best_time?: string;
  officialPortalHint?: string;
}

export interface GroundedItinerary {
  requestedHours: number;
  allocatedMinutes: number;
  startZone: string;
  freeOnly: boolean;
  interests: string[];
  stops: ItineraryStop[];
  estimatedTotalEntryFeeInr: number;
  hasUnverifiedFees: boolean;
  notes: string[];
}

// ============================================================================
// Normalization, Trigram & BM25 Helpers
// ============================================================================

interface IndexedPlace {
  place: StructuredPlace;
  categorySlug: string;
  normName: string;
  normNameMr: string;
  normAliases: string[];
  tokens: string[];
  tokenSet: Set<string>;
  trigrams: Set<string>;
  aliasTrigrams: Set<string>;
  popularity: number;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  return norm.split(' ').filter((t) => t.length > 0);
}

function buildTrigrams(text: string): Set<string> {
  const padded = `  ${text} `;
  const set = new Set<string>();
  if (padded.length < 3) {
    if (text.length > 0) set.add(text);
    return set;
  }
  for (let i = 0; i <= padded.length - 3; i++) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

function trigramSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const g of a) {
    if (b.has(g)) intersection++;
  }
  return (2 * intersection) / (a.size + b.size);
}

function getPlaceCategorySlug(place: StructuredPlace): string {
  return (place.category_slug || place.category || 'general').toLowerCase().trim();
}

function getPlacePopularity(place: StructuredPlace): number {
  const raw = (place as StructuredPlace & { popularity_score?: number }).popularity_score;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
}

function isPlaceFree(place: StructuredPlace): boolean {
  if (place.fee_status === 'free') return true;
  if (place.entry_fee === 0) return true;
  if (Array.isArray(place.place_prices) && place.place_prices.some((p) => p.is_free === true || p.amount === 0)) {
    return true;
  }
  return false;
}

function getOfficialPortalHint(place: StructuredPlace): string | undefined {
  const feeUnverified = place.fee_status === 'not_verified' || (place.fee_status !== 'free' && place.entry_fee == null);
  const hoursUnverified = !Array.isArray(place.place_hours) || place.place_hours.length === 0;
  if (!feeUnverified && !hoursUnverified) return undefined;

  const firstSource = place.verification?.sources?.find((s) => s.url)?.url;
  if (firstSource) {
    return `Verify latest timings/entry fee at official source: ${firstSource}`;
  }
  const cat = getPlaceCategorySlug(place);
  if (cat === 'forts' || cat === 'heritage') {
    return 'Verify latest timings/entry fee at Archaeological Survey of India (https://asi.nic.in) or Maharashtra Tourism (https://maharashtratourism.gov.in).';
  }
  return 'Verify latest timings/entry fee at Pune Municipal Corporation (https://pmc.gov.in) or Maharashtra Tourism (https://maharashtratourism.gov.in).';
}

// Pre-compute search index & IDF table once from ALL_STRUCTURED_PLACES
let cachedIndex: { docs: IndexedPlace[]; idf: Map<string, number>; avgDocLen: number } | null = null;

function getSearchIndex() {
  if (cachedIndex) return cachedIndex;

  const df = new Map<string, number>();
  let totalLen = 0;

  const docs: IndexedPlace[] = ALL_STRUCTURED_PLACES.map((place) => {
    const aliases = PLACE_ALIASES[place.slug] || [];
    const normName = normalizeText(place.name || '');
    const normNameMr = normalizeText(place.name_mr || '');
    const normAliases = aliases.map(normalizeText).filter(Boolean);
    const categorySlug = getPlaceCategorySlug(place);

    const combinedText = [
      place.name,
      place.name_mr || '',
      categorySlug,
      place.address || '',
      place.description || '',
      ...aliases,
    ].join(' ');

    const tokens = tokenize(combinedText);
    const tokenSet = new Set(tokens);
    totalLen += tokens.length;

    for (const t of tokenSet) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }

    const aliasTrigrams = new Set<string>();
    for (const a of normAliases) {
      for (const g of buildTrigrams(a)) {
        aliasTrigrams.add(g);
      }
    }

    return {
      place,
      categorySlug,
      normName,
      normNameMr,
      normAliases,
      tokens,
      tokenSet,
      trigrams: buildTrigrams(normName),
      aliasTrigrams,
      popularity: getPlacePopularity(place),
    };
  });

  const N = Math.max(docs.length, 1);
  const idf = new Map<string, number>();
  for (const [term, freq] of df.entries()) {
    idf.set(term, Math.log(1 + (N - freq + 0.5) / (freq + 0.5)));
  }

  cachedIndex = {
    docs,
    idf,
    avgDocLen: totalLen / N,
  };
  return cachedIndex;
}

function computeBm25Score(
  queryTokens: string[],
  doc: IndexedPlace,
  idf: Map<string, number>,
  avgDocLen: number
): number {
  if (queryTokens.length === 0 || doc.tokens.length === 0) return 0;
  const k1 = 1.5;
  const b = 0.75;
  const tfMap = new Map<string, number>();
  for (const t of doc.tokens) {
    tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
  }

  let score = 0;
  const docLen = doc.tokens.length;
  for (const qt of queryTokens) {
    const tf = tfMap.get(qt) ?? 0;
    if (tf === 0) continue;
    const termIdf = idf.get(qt) ?? 0;
    const denom = tf + k1 * (1 - b + b * (docLen / Math.max(avgDocLen, 1)));
    score += termIdf * ((tf * (k1 + 1)) / denom);
  }
  return score;
}

function findPlaceBySlug(slug: string): StructuredPlace | undefined {
  const clean = slug.trim().toLowerCase();
  return ALL_STRUCTURED_PLACES.find((p) => p.slug.toLowerCase() === clean);
}

// ============================================================================
// 1. searchPlacesTop5
// ============================================================================

export async function searchPlacesTop5(params: {
  query?: string;
  category?: string;
  zone?: string;
  free_only?: boolean;
  limit?: number;
}): Promise<PlaceSearchCard[]> {
  const cappedLimit = Math.min(Math.max(params.limit ?? 5, 1), 5);
  const cacheKey = `search:${JSON.stringify({
    q: params.query?.trim() || '',
    c: params.category?.trim().toLowerCase() || '',
    z: params.zone?.trim().toLowerCase() || '',
    f: Boolean(params.free_only),
    l: cappedLimit,
  })}`;

  const cached = getCached<PlaceSearchCard[]>(cacheKey);
  if (cached) return cached;

  const { docs, idf, avgDocLen } = getSearchIndex();
  const rawQuery = (params.query || '').trim();
  const normQuery = normalizeText(rawQuery);
  const queryTokens = tokenize(rawQuery);
  const queryTrigrams = buildTrigrams(normQuery);

  const catFilter = params.category ? normalizeText(params.category) : '';
  const zoneFilter = params.zone ? normalizeText(params.zone) : '';

  const scored: PlaceSearchCard[] = [];

  for (const doc of docs) {
    const p = doc.place;

    if (catFilter && doc.categorySlug !== catFilter && !doc.categorySlug.includes(catFilter)) {
      continue;
    }

    if (zoneFilter) {
      const placeZone = normalizeText(((p as StructuredPlace & { zone?: string }).zone || '') + ' ' + (p.address || ''));
      if (!placeZone.includes(zoneFilter)) {
        continue;
      }
    }

    if (params.free_only && !isPlaceFree(p)) {
      continue;
    }

    if (!normQuery) {
      scored.push({
        id: p.id,
        slug: p.slug,
        name: p.name,
        name_mr: p.name_mr,
        category: p.category,
        category_slug: doc.categorySlug,
        zone: (p as StructuredPlace & { zone?: string }).zone,
        address: p.address,
        latitude: p.latitude,
        longitude: p.longitude,
        entry_fee: p.entry_fee ?? null,
        fee_status: p.fee_status ?? (isPlaceFree(p) ? 'free' : 'not_verified'),
        best_time: p.best_time,
        recommended_duration_minutes: p.recommended_duration_minutes,
        image_url: p.image_url,
        score: doc.popularity,
        matchedBy: 'filter',
      });
      continue;
    }

    let matchedBy: PlaceSearchCard['matchedBy'] = 'trigram_bm25';
    let exactBonus = 0;
    let aliasBonus = 0;

    if (doc.normName === normQuery || p.slug.toLowerCase() === normQuery || doc.normNameMr === normQuery) {
      exactBonus = 12;
      matchedBy = 'exact';
    } else if (doc.normName.includes(normQuery) || (doc.normNameMr && doc.normNameMr.includes(normQuery))) {
      exactBonus = 6;
      matchedBy = 'exact';
    }

    if (doc.normAliases.some((a) => a === normQuery)) {
      aliasBonus = 11;
      if (matchedBy !== 'exact') matchedBy = 'alias';
    } else if (doc.normAliases.some((a) => a.includes(normQuery) || normQuery.includes(a))) {
      aliasBonus = 6.5;
      if (matchedBy !== 'exact') matchedBy = 'alias';
    }

    const nameTrigramSim = trigramSimilarity(queryTrigrams, doc.trigrams);
    const aliasTrigramSim = trigramSimilarity(queryTrigrams, doc.aliasTrigrams);
    const maxAliasSim = doc.normAliases.reduce(
      (best, a) => Math.max(best, trigramSimilarity(queryTrigrams, buildTrigrams(a))),
      0
    );
    const bestTrigram = Math.max(nameTrigramSim, aliasTrigramSim * 0.8, maxAliasSim);
    const bm25 = computeBm25Score(queryTokens, doc, idf, avgDocLen);

    const totalScore =
      exactBonus +
      aliasBonus +
      bestTrigram * 5.0 +
      bm25 * 1.4 +
      doc.popularity * 0.002;

    const isRelevant =
      exactBonus > 0 ||
      aliasBonus > 0 ||
      bestTrigram >= 0.24 ||
      bm25 >= 1.2;

    if (!isRelevant) continue;

    scored.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      name_mr: p.name_mr,
      category: p.category,
      category_slug: doc.categorySlug,
      zone: (p as StructuredPlace & { zone?: string }).zone,
      address: p.address,
      latitude: p.latitude,
      longitude: p.longitude,
      entry_fee: p.entry_fee ?? null,
      fee_status: p.fee_status ?? (isPlaceFree(p) ? 'free' : 'not_verified'),
      best_time: p.best_time,
      recommended_duration_minutes: p.recommended_duration_minutes,
      image_url: p.image_url,
      score: Number(totalScore.toFixed(4)),
      matchedBy,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return setCached(cacheKey, scored.slice(0, cappedLimit));
}

// ============================================================================
// 2. getPlaceDetailsBySlug
// ============================================================================

export async function getPlaceDetailsBySlug(slug: string): Promise<PlaceDetailRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const cacheKey = `detail:${cleanSlug}`;
  const cached = getCached<PlaceDetailRecord | null>(cacheKey);
  if (cached !== undefined) return cached;

  const place = findPlaceBySlug(cleanSlug);
  if (!place) {
    return setCached(cacheKey, null);
  }

  const detail: PlaceDetailRecord = {
    id: place.id,
    slug: place.slug,
    name: place.name,
    name_mr: place.name_mr,
    category: place.category,
    category_slug: getPlaceCategorySlug(place),
    description: place.description,
    description_mr: place.description_mr,
    address: place.address,
    address_mr: place.address_mr,
    latitude: place.latitude,
    longitude: place.longitude,
    entry_fee: place.entry_fee ?? null,
    fee_status: place.fee_status ?? (isPlaceFree(place) ? 'free' : 'not_verified'),
    fee_details: place.fee_details,
    place_hours: place.place_hours,
    best_time: place.best_time,
    best_time_mr: place.best_time_mr,
    recommended_duration_minutes: place.recommended_duration_minutes,
    image_url: place.image_url,
    verification: {
      status: place.verification?.status || 'verified_dataset',
      lastChecked: place.verification?.lastChecked,
      sources: place.verification?.sources || [],
    },
    officialPortalHint: getOfficialPortalHint(place),
  };

  return setCached(cacheKey, detail);
}

// ============================================================================
// 3. getTransitForSlug
// ============================================================================

const DEFAULT_ORIGIN_HUB = {
  name: 'Pune Railway Station',
  latitude: 18.5289,
  longitude: 73.8744,
};

function buildTimetableSnippets(slug: string): TimetableSnippet[] {
  const routes: PmpmlTimetableRoute[] = getLandmarkTimetables(slug);
  return routes.slice(0, 4).map((r) => ({
    routeNo: r.routeNo,
    nameEn: r.nameEn,
    frequency: r.frequency,
    fare: r.fare,
    firstBus: r.firstBus,
    lastBus: r.lastBus,
    upcomingDepartures: getUpcomingDepartures(r.routeNo, 0, 3),
  }));
}

export async function getTransitForSlug(
  slug: string,
  userLat?: number,
  userLng?: number
): Promise<TransitSummary | null> {
  const cleanSlug = slug.trim().toLowerCase();
  const place = findPlaceBySlug(cleanSlug);
  if (!place) return null;

  const hasUserCoords =
    typeof userLat === 'number' &&
    Number.isFinite(userLat) &&
    typeof userLng === 'number' &&
    Number.isFinite(userLng);

  const originLat = hasUserCoords ? userLat : DEFAULT_ORIGIN_HUB.latitude;
  const originLng = hasUserCoords ? userLng : DEFAULT_ORIGIN_HUB.longitude;
  const originName = hasUserCoords ? 'Your Location' : DEFAULT_ORIGIN_HUB.name;

  const cacheKey = `transit:${cleanSlug}:${originLat.toFixed(3)},${originLng.toFixed(3)}`;
  const cached = getCached<TransitSummary>(cacheKey);
  if (cached) return cached;

  const routeInfo = getPublicTransitRoute(
    originLat,
    originLng,
    {
      id: place.id,
      slug: place.slug,
      name: place.name,
      name_mr: place.name_mr,
      latitude: place.latitude,
      longitude: place.longitude,
    },
    originName
  );

  const landmarkStops = getLandmarkPmpmlStops(cleanSlug);
  const timetables = buildTimetableSnippets(cleanSlug);

  let multimodalOptions: MultimodalJourneyOption[] = [];
  try {
    const mm = planMultimodalDestinationJourney(
      originLat,
      originLng,
      place.latitude,
      place.longitude,
      place.name
    );
    multimodalOptions = (mm.options || []).slice(0, 3);
  } catch {
    // Graceful fallback if static network JSON is unavailable in current runtime
    multimodalOptions = [];
  }

  const hasVerifiedTransit =
    Boolean(routeInfo?.hasTransit) &&
    (Boolean(routeInfo.nearestMetro) ||
      Boolean(routeInfo.nearestBus) ||
      Boolean(landmarkStops?.nearestStops?.length) ||
      timetables.length > 0 ||
      multimodalOptions.length > 0);

  const summary: TransitSummary = {
    slug: place.slug,
    placeName: place.name,
    originUsed: {
      name: originName,
      latitude: originLat,
      longitude: originLng,
      isDefaultHub: !hasUserCoords,
    },
    verified: hasVerifiedTransit,
    transitType: routeInfo?.transitType,
    summaryEn: hasVerifiedTransit
      ? routeInfo.summaryEn
      : `No verified direct PMPML or Pune Metro route is available in our dataset for ${place.name}.`,
    summaryMr: hasVerifiedTransit
      ? routeInfo.summaryMr
      : `${place.name_mr || place.name} साठी आमच्या डेटासेटमध्ये थेट PMPML किंवा पुणे मेट्रो मार्ग उपलब्ध नाही.`,
    stepByStepEn: hasVerifiedTransit ? routeInfo.stepByStepEn : [],
    estimatedMinutes: routeInfo?.estimatedMinutes,
    estimatedCostInr: routeInfo?.estimatedCostInr,
    nearestMetro: routeInfo?.nearestMetro,
    nearestBus: routeInfo?.nearestBus,
    timetables,
    multimodalOptions,
    unverifiedNotice: hasVerifiedTransit
      ? undefined
      : 'Please check official PMPML (https://pmpml.org) and Pune Metro (https://punemetrorail.org) portals for live routes and schedules.',
    portals: {
      pmpml: 'https://pmpml.org',
      puneMetro: 'https://punemetrorail.org',
    },
  };

  return setCached(cacheKey, summary);
}

// ============================================================================
// 4. isPlaceOpenNow
// ============================================================================

export async function isPlaceOpenNow(slug: string): Promise<OpenNowStatus | null> {
  const cleanSlug = slug.trim().toLowerCase();
  const place = findPlaceBySlug(cleanSlug);
  if (!place) return null;

  const cacheKey = `opennow:${cleanSlug}`;
  const cached = getCached<OpenNowStatus>(cacheKey);
  if (cached) return cached;

  const operatingStatus = getOperatingStatus(place);

  let liveStatusResult;
  try {
    liveStatusResult = await getDestinationLiveStatus(cleanSlug);
  } catch {
    liveStatusResult = {
      destinationSlug: cleanSlug,
      destinationName: place.name,
      destinationNameMr: place.name_mr || place.name,
      status: 'unconfirmed' as DestinationStatusType,
      statusLabelEn: 'Unconfirmed',
      statusLabelMr: 'अनिश्चित',
      badgeClass: 'unconfirmed',
      headlineEn: 'Live status feed temporarily unavailable; showing regular schedule.',
      headlineMr: 'थेट स्थिती तात्पुरती उपलब्ध नाही.',
      canEnter: null,
      canTrek: null,
      canDarshan: null,
      activeAlerts: [],
      newsUpdates: [],
      lastVerifiedAt: new Date().toISOString(),
      lastVerifiedIso: new Date().toISOString(),
      sourceCount: 0,
      isStale: true,
    };
  }

  // Never contradict standing curfews, closures, or entry bans from liveStatusService
  const blockedByLiveOrder =
    liveStatusResult.status === 'closed' || liveStatusResult.canEnter === false;

  const effectiveOpen = blockedByLiveOrder ? false : operatingStatus.isOpen;

  let statusLabel = operatingStatus.statusTextEn;
  if (blockedByLiveOrder) {
    statusLabel = `Closed / Restricted (${liveStatusResult.statusLabelEn})`;
  } else if (liveStatusResult.status === 'restricted' || liveStatusResult.status === 'warning') {
    statusLabel = `${operatingStatus.statusTextEn} • ${liveStatusResult.statusLabelEn}`;
  }

  const advisoryNote =
    liveStatusResult.activeAlerts.length > 0
      ? liveStatusResult.activeAlerts.map((a) => `${a.title}: ${a.summary}`).join(' | ')
      : blockedByLiveOrder
      ? liveStatusResult.headlineEn
      : undefined;

  const result: OpenNowStatus = {
    slug: place.slug,
    placeName: place.name,
    isOpenNow: effectiveOpen,
    statusLabel,
    operatingStatus,
    liveStatus: {
      status: liveStatusResult.status,
      label: liveStatusResult.statusLabelEn,
      headline: liveStatusResult.headlineEn,
      canEnter: liveStatusResult.canEnter,
      canTrek: liveStatusResult.canTrek,
      canDarshan: liveStatusResult.canDarshan,
      lastVerifiedAt: liveStatusResult.lastVerifiedAt,
      activeAlerts: liveStatusResult.activeAlerts.map((a) => ({
        title: a.title,
        severity: a.severity,
        summary: a.summary,
        issuingAuthority: a.issuingAuthority,
        sourceUrl: a.sourceUrl,
      })),
    },
    advisoryNote,
  };

  return setCached(cacheKey, result);
}

// ============================================================================
// 5. getPuneWeatherSummary
// ============================================================================

function describeWmoWeatherCode(code: number | null): { label: string; advisory: string } {
  if (code === null) {
    return {
      label: 'Unavailable',
      advisory: 'Check IMD Pune (https://mausam.imd.gov.in) before heading to forts or ghats.',
    };
  }
  if (code === 0) return { label: 'Clear sky', advisory: 'Great visibility for forts, tekdis, and heritage walks.' };
  if (code <= 3) return { label: 'Partly cloudy', advisory: 'Pleasant conditions for outdoor sightseeing.' };
  if (code === 45 || code === 48) return { label: 'Foggy / Misty', advisory: 'Low visibility on ghats and hilltops; drive carefully.' };
  if (code >= 51 && code <= 67) return { label: 'Rain / Drizzle', advisory: 'Carry rain gear; fort trails and stone steps may be slippery.' };
  if (code >= 71 && code <= 77) return { label: 'Sleet / Hail', advisory: 'Avoid exposed hilltops and treks.' };
  if (code >= 80 && code <= 82) return { label: 'Rain showers', advisory: 'Expect intermittent showers; plan indoor museums or covered heritage spots.' };
  if (code >= 95) return { label: 'Thunderstorm', advisory: 'Avoid trekking, forts, and open dams during lightning/storms.' };
  return { label: 'Variable weather', advisory: 'Check local conditions before outdoor travel.' };
}

export async function getPuneWeatherSummary(): Promise<WeatherSummary> {
  const cacheKey = 'weather:pune';
  const cached = getCached<WeatherSummary>(cacheKey);
  if (cached) return cached;

  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=18.5204&longitude=73.8567' +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&timezone=Asia%2FKolkata&forecast_days=1';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const code = typeof data.current?.weather_code === 'number' ? data.current.weather_code : null;
    const desc = describeWmoWeatherCode(code);

    const summary: WeatherSummary = {
      city: 'Pune',
      source: 'open-meteo',
      fetchedAtIso: new Date().toISOString(),
      temperatureC: data.current?.temperature_2m ?? null,
      apparentTemperatureC: data.current?.apparent_temperature ?? null,
      humidityPercent: data.current?.relative_humidity_2m ?? null,
      windSpeedKmh: data.current?.wind_speed_10m ?? null,
      precipitationMm: data.current?.precipitation ?? null,
      todayMaxC: data.daily?.temperature_2m_max?.[0] ?? null,
      todayMinC: data.daily?.temperature_2m_min?.[0] ?? null,
      rainProbabilityPercent: data.daily?.precipitation_probability_max?.[0] ?? null,
      weatherCode: code,
      conditionLabel: desc.label,
      travelAdvisory: desc.advisory,
    };

    return setCached(cacheKey, summary);
  } catch {
    const fallback: WeatherSummary = {
      city: 'Pune',
      source: 'fallback',
      fetchedAtIso: new Date().toISOString(),
      temperatureC: null,
      apparentTemperatureC: null,
      humidityPercent: null,
      windSpeedKmh: null,
      precipitationMm: null,
      todayMaxC: null,
      todayMinC: null,
      rainProbabilityPercent: null,
      weatherCode: null,
      conditionLabel: 'Live weather unavailable',
      travelAdvisory:
        'Live Open-Meteo weather could not be fetched right now. Check IMD Pune (https://mausam.imd.gov.in) for current forecasts.',
    };
    return setCached(cacheKey, fallback, 60 * 1000);
  }
}

// ============================================================================
// 6. buildGroundedItinerary
// ============================================================================

function resolveStartZoneCoords(startZone?: string): { label: string; lat: number; lng: number } {
  if (!startZone) {
    return { label: 'Central Pune (Shivajinagar)', lat: 18.5308, lng: 73.8475 };
  }
  const norm = normalizeText(startZone);
  const matchedHub = PUNE_COMMUTE_HUBS.find(
    (h) => normalizeText(h.nameEn).includes(norm) || norm.includes(normalizeText(h.nameEn)) || normalizeText(h.id).includes(norm)
  );
  if (matchedHub) {
    return { label: matchedHub.nameEn, lat: matchedHub.latitude, lng: matchedHub.longitude };
  }
  return { label: startZone, lat: 18.5308, lng: 73.8475 };
}

function formatHoursSummary(place: StructuredPlace, opStatus: OperatingStatus): string {
  if (Array.isArray(place.place_hours) && place.place_hours.length > 0) {
    const firstOpen = place.place_hours.find((h) => !h.is_closed && h.opens_at && h.closes_at);
    if (firstOpen) {
      return `${firstOpen.opens_at} - ${firstOpen.closes_at} (${opStatus.statusTextEn})`;
    }
  }
  return opStatus.detailEn || opStatus.statusTextEn;
}

export async function buildGroundedItinerary(params: {
  hours: number;
  interests?: string[];
  start_zone?: string;
  free_only?: boolean;
}): Promise<GroundedItinerary> {
  const clampedHours = Math.min(Math.max(params.hours || 4, 1), 14);
  const totalBudgetMinutes = Math.round(clampedHours * 60);
  const interests = (params.interests || []).map(normalizeText).filter(Boolean);
  const freeOnly = Boolean(params.free_only);
  const startPoint = resolveStartZoneCoords(params.start_zone);

  // Filter strictly to verified places in ALL_STRUCTURED_PLACES
  let candidates = ALL_STRUCTURED_PLACES.filter((place) => {
    if (freeOnly && !isPlaceFree(place)) return false;
    if (interests.length === 0) return true;
    const haystack = normalizeText(
      [getPlaceCategorySlug(place), place.name, place.description || '', place.address || ''].join(' ')
    );
    return interests.some((interest) => haystack.includes(interest));
  });

  if (candidates.length === 0) {
    candidates = ALL_STRUCTURED_PLACES.filter((p) => (!freeOnly ? true : isPlaceFree(p)));
  }

  // Score by popularity & interest match, take top 25 pool for geographic chaining
  const rankedPool = [...candidates]
    .sort((a, b) => getPlacePopularity(b) - getPlacePopularity(a))
    .slice(0, 25);

  const stops: ItineraryStop[] = [];
  const usedSlugs = new Set<string>();
  let remainingMinutes = totalBudgetMinutes;
  let currentLat = startPoint.lat;
  let currentLng = startPoint.lng;
  let estimatedTotalEntryFeeInr = 0;
  let hasUnverifiedFees = false;

  while (remainingMinutes >= 45 && stops.length < 6) {
    let bestCandidate: {
      place: StructuredPlace;
      distKm: number;
      travelMin: number;
      visitMin: number;
      score: number;
    } | null = null;

    for (const candidate of rankedPool) {
      if (usedSlugs.has(candidate.slug)) continue;
      const distKm = calculateDistanceKm(currentLat, currentLng, candidate.latitude, candidate.longitude);
      // Skip distant outstation forts/dams for short < 5h city itineraries
      if (clampedHours <= 5 && distKm > 25) continue;

      const travelMin = stops.length === 0 ? Math.min(Math.round(distKm * 3.0), 35) : Math.max(10, Math.round(distKm * 3.2));
      const visitMin = Math.min(Math.max(candidate.recommended_duration_minutes || 60, 30), 180);

      if (travelMin + visitMin > remainingMinutes) continue;

      const score = getPlacePopularity(candidate) * 0.05 - distKm * 1.5;
      if (!bestCandidate || score > bestCandidate.score) {
        bestCandidate = { place: candidate, distKm, travelMin, visitMin, score };
      }
    }

    if (!bestCandidate) break;

    const { place, distKm, travelMin, visitMin } = bestCandidate;
    usedSlugs.add(place.slug);
    remainingMinutes -= travelMin + visitMin;
    currentLat = place.latitude;
    currentLng = place.longitude;

    const opStatus = getOperatingStatus(place);
    const feeStatus = place.fee_status ?? (isPlaceFree(place) ? 'free' : 'not_verified');
    const entryFee = place.entry_fee ?? null;

    if (feeStatus === 'paid' && typeof entryFee === 'number') {
      estimatedTotalEntryFeeInr += entryFee;
    } else if (feeStatus === 'not_verified') {
      hasUnverifiedFees = true;
    }

    stops.push({
      order: stops.length + 1,
      slug: place.slug,
      name: place.name,
      category_slug: getPlaceCategorySlug(place),
      address: place.address,
      latitude: place.latitude,
      longitude: place.longitude,
      durationMinutes: visitMin,
      travelMinutesFromPrev: travelMin,
      distanceKmFromPrev: Number(distKm.toFixed(2)),
      entry_fee: entryFee,
      fee_status: feeStatus,
      hoursSummary: formatHoursSummary(place, opStatus),
      isCurrentlyOpen: opStatus.isOpen,
      best_time: place.best_time,
      officialPortalHint: getOfficialPortalHint(place),
    });
  }

  const notes: string[] = [
    'All stops, durations, and entry fees are grounded in the verified Explore Pune dataset.',
  ];
  if (hasUnverifiedFees) {
    notes.push('One or more stops have unverified entry fees; check the officialPortalHint before visiting.');
  }

  return {
    requestedHours: clampedHours,
    allocatedMinutes: totalBudgetMinutes - remainingMinutes,
    startZone: startPoint.label,
    freeOnly,
    interests: params.interests || [],
    stops,
    estimatedTotalEntryFeeInr,
    hasUnverifiedFees,
    notes,
  };
}
