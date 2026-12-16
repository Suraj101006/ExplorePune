import type { DestinationVisitRecord } from '@/lib/memoryAlbumStorage';
import type { MemoryPhotoRecord } from './types';

export interface PlaceSummaryInput {
  id: string;
  slug: string;
  name: string;
  name_mr?: string;
  category_slug?: string;
  category?: string;
  address?: string;
  image_url?: string;
  description?: string;
}

export interface DayTripStop {
  visitId: string;
  slug: string;
  name: string;
  name_mr?: string;
  category: string;
  address?: string;
  visitDateIst: string;
  visitTimeLabel: string;
  sortKey: string;
  photoUrl: string | null;
  photoCredit: string;
}

export interface DayTripGroup {
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  displayDate: string;
  totalPlaces: number;
  stops: DayTripStop[];
}

export interface MonthlyMemoryGroup {
  monthKey: string; // YYYY-MM
  year: number;
  monthIndex: number; // 1..12
  monthName: string;
  totalVisits: number;
  uniquePlaces: number;
  placeNames: string[];
  highlightPhotos: Array<{ url: string; placeName: string; slug: string; credit: string }>;
}

export interface YearlyMonthTile {
  monthIndex: number; // 1..12
  monthKey: string; // YYYY-MM
  shortName: string;
  visitCount: number;
  representativePhotoUrl: string | null;
  representativePlaceName: string | null;
  isEmpty: boolean;
}

export interface YearlyMemoryGroup {
  year: number;
  totalVisits: number;
  uniquePlaces: number;
  highlights: string[];
  months: YearlyMonthTile[]; // Always 12 entries (Jan..Dec)
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Converts a date/ISO timestamp to YYYY-MM-DD strictly in Asia/Kolkata (IST, UTC+05:30).
 * Pure YYYY-MM-DD date strings are preserved as-is so local dates never shift backward.
 */
export function toKolkataDateKey(input?: string | Date | null): string {
  if (!input) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(parsed);
    }
  }
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(input);
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function getTimeSortKey(visit: DestinationVisitRecord): { sortKey: string; label: string } {
  const raw = visit.visitedDate || visit.visitDate || visit.createdAt || '';
  if (raw && raw.includes('T')) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      const time24 = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(d);
      const label = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(d);
      return { sortKey: `0_${time24}`, label };
    }
  }
  // No time stored -> fallback prefix '1_' so timed visits come first, then alphabetical by name
  return { sortKey: '1_notime', label: '' };
}

function resolveBestPhoto(
  slug: string,
  dateKey: string | null,
  userPhotos: MemoryPhotoRecord[],
  place?: PlaceSummaryInput
): { url: string | null; credit: string } {
  // 1. User's uploaded photos first (matching date first if provided, else any for that place)
  const matchingUserPhoto =
    (dateKey
      ? userPhotos.find((p) => p.destination_id === slug && p.visit_date === dateKey)
      : undefined) || userPhotos.find((p) => p.destination_id === slug);

  if (matchingUserPhoto?.data_url) {
    return { url: matchingUserPhoto.data_url, credit: 'Your Photo' };
  }

  // 2. Licensed project fallback photo
  if (place?.image_url) {
    return { url: place.image_url, credit: 'Explore Pune Archive' };
  }

  return { url: null, credit: 'Placeholder' };
}

/**
 * Groups visits by Asia/Kolkata date, sorting stops by visit time (or name if no time stored).
 */
export function groupVisitsByDay(
  visits: DestinationVisitRecord[],
  places: PlaceSummaryInput[],
  userPhotos: MemoryPhotoRecord[] = []
): DayTripGroup[] {
  const placeMap = new Map(places.map((p) => [p.slug, p]));
  const byDate = new Map<string, DayTripStop[]>();

  for (const v of visits) {
    const slug = v.placeSlug || v.placeId || 'unknown';
    const dateKey = toKolkataDateKey(v.visitedDate || v.visitDate || v.createdAt);
    const place = placeMap.get(slug);
    const name = v.placeName || place?.name || slug;
    const { sortKey, label } = getTimeSortKey(v);
    const photo = resolveBestPhoto(slug, dateKey, userPhotos, place);

    const stop: DayTripStop = {
      visitId: v.id,
      slug,
      name,
      name_mr: place?.name_mr,
      category: place?.category || place?.category_slug || 'heritage',
      address: place?.address,
      visitDateIst: dateKey,
      visitTimeLabel: label,
      sortKey: `${sortKey}_${name.toLowerCase()}`,
      photoUrl: photo.url,
      photoCredit: photo.credit,
    };

    const existing = byDate.get(dateKey) || [];
    existing.push(stop);
    byDate.set(dateKey, existing);
  }

  const groups: DayTripGroup[] = [];
  for (const [dateKey, stops] of byDate.entries()) {
    stops.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const [y, m, d] = dateKey.split('-').map(Number);
    const displayDate =
      y && m && d ? `${d} ${MONTH_NAMES[m - 1] || ''} ${y}` : dateKey;

    groups.push({
      dateKey,
      displayDate,
      totalPlaces: stops.length,
      stops,
    });
  }

  return groups.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

/**
 * Aggregates visits and user photos for a given year & month (1..12) in Asia/Kolkata.
 */
export function groupVisitsByMonth(
  visits: DestinationVisitRecord[],
  places: PlaceSummaryInput[],
  userPhotos: MemoryPhotoRecord[],
  year: number,
  monthIndex: number
): MonthlyMemoryGroup {
  const monthStr = String(monthIndex).padStart(2, '0');
  const monthKey = `${year}-${monthStr}`;
  const placeMap = new Map(places.map((p) => [p.slug, p]));

  const matching = visits.filter((v) =>
    toKolkataDateKey(v.visitedDate || v.visitDate || v.createdAt).startsWith(monthKey)
  );
  const seenSlugs = new Set<string>();
  const placeNames: string[] = [];
  const highlightPhotos: MonthlyMemoryGroup['highlightPhotos'] = [];

  for (const v of matching) {
    const slug = v.placeSlug || v.placeId || 'unknown';
    const place = placeMap.get(slug);
    const name = v.placeName || place?.name || slug;
    if (!seenSlugs.has(slug)) {
      seenSlugs.add(slug);
      placeNames.push(name);
      const dateKey = toKolkataDateKey(v.visitedDate || v.visitDate || v.createdAt);
      const photo = resolveBestPhoto(slug, dateKey, userPhotos, place);
      if (photo.url) {
        highlightPhotos.push({
          url: photo.url,
          placeName: name,
          slug,
          credit: photo.credit,
        });
      }
    }
  }

  return {
    monthKey,
    year,
    monthIndex,
    monthName: MONTH_NAMES[monthIndex - 1] || monthStr,
    totalVisits: matching.length,
    uniquePlaces: seenSlugs.size,
    placeNames,
    highlightPhotos,
  };
}

/**
 * Aggregates all 12 months of a given year into a YearlyMemoryGroup.
 * Empty months are explicitly returned with `isEmpty: true` for calm "No trips yet" tiles.
 */
export function groupVisitsByYear(
  visits: DestinationVisitRecord[],
  places: PlaceSummaryInput[],
  userPhotos: MemoryPhotoRecord[],
  year: number
): YearlyMemoryGroup {
  const months: YearlyMonthTile[] = [];
  const yearSlugs = new Set<string>();
  const highlights: string[] = [];
  let totalVisits = 0;

  for (let m = 1; m <= 12; m++) {
    const mg = groupVisitsByMonth(visits, places, userPhotos, year, m);
    totalVisits += mg.totalVisits;
    for (const name of mg.placeNames) {
      if (!yearSlugs.has(name)) {
        yearSlugs.add(name);
        if (highlights.length < 6) highlights.push(name);
      }
    }
    const rep = mg.highlightPhotos[0] || null;
    months.push({
      monthIndex: m,
      monthKey: mg.monthKey,
      shortName: MONTH_SHORT[m - 1] || String(m),
      visitCount: mg.uniquePlaces,
      representativePhotoUrl: rep ? rep.url : null,
      representativePlaceName: rep ? rep.placeName : null,
      isEmpty: mg.totalVisits === 0,
    });
  }

  return {
    year,
    totalVisits,
    uniquePlaces: yearSlugs.size,
    highlights,
    months,
  };
}
