import advisoriesJson from '@/data/safety_advisories.json';

export type SafetyStatusCode =
  | 'closed'
  | 'caution'
  | 'no_known_advisory'
  | 'not_verified';

export interface SafetyAdvisoryRecord {
  id: string;
  placeSlug: string;
  type: 'closed' | 'caution' | 'no_known_advisory';
  messageEn: string;
  messageMr: string;
  officialSourceName: string;
  officialSourceUrl: string;
  issuedDate: string;
  expiryDate: string;
}

export interface DailyForecastPoint {
  date: string; // YYYY-MM-DD
  tempMaxC: number;
  tempMinC: number;
  precipitationMm: number;
  precipitationProbPct: number;
}

export interface PuneForecastCache {
  days: DailyForecastPoint[];
  fetchedAtIso: string;
  isStale: boolean;
  sourceName: 'Open-Meteo';
  sourceUrl: string;
}

export interface PlaceSafetyEvaluation {
  status: SafetyStatusCode;
  labelEn: string;
  labelMr: string;
  reasonEn: string;
  reasonMr: string;
  sourceName: string;
  sourceUrl: string;
  lastUpdatedIso: string;
}

export interface ExpectedCrowdInfo {
  level: 'low' | 'moderate' | 'high';
  labelEn: string;
  labelMr: string;
  reasonEn: string;
  reasonMr: string;
}

const FORECAST_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedForecast: { data: PuneForecastCache; storedAtMs: number } | null = null;

export function resetSafetyForecastCache(): void {
  cachedForecast = null;
}

export function getReviewedAdvisories(): SafetyAdvisoryRecord[] {
  return advisoriesJson as SafetyAdvisoryRecord[];
}

export function isAdvisoryExpired(advisory: SafetyAdvisoryRecord, now = new Date()): boolean {
  const expiryMs = Date.parse(`${advisory.expiryDate}T23:59:59+05:30`);
  if (Number.isNaN(expiryMs)) return true;
  return now.getTime() > expiryMs;
}

export async function fetchPuneOpenMeteoForecast(now = new Date()): Promise<PuneForecastCache> {
  const nowMs = now.getTime();
  if (cachedForecast && nowMs - cachedForecast.storedAtMs < FORECAST_CACHE_TTL_MS) {
    return cachedForecast.data;
  }

  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=18.5204&longitude=73.8567&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=16';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal, next: { revalidate: 1800 } });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const json = await res.json();
    const daily = json?.daily;
    if (!daily || !Array.isArray(daily.time)) {
      throw new Error('Malformed Open-Meteo daily payload');
    }

    const days: DailyForecastPoint[] = daily.time.map((date: string, idx: number) => ({
      date,
      tempMaxC: Number(daily.temperature_2m_max?.[idx] ?? 0),
      tempMinC: Number(daily.temperature_2m_min?.[idx] ?? 0),
      precipitationMm: Number(daily.precipitation_sum?.[idx] ?? 0),
      precipitationProbPct: Number(daily.precipitation_probability_max?.[idx] ?? 0),
    }));

    const fresh: PuneForecastCache = {
      days,
      fetchedAtIso: now.toISOString(),
      isStale: false,
      sourceName: 'Open-Meteo',
      sourceUrl: 'https://open-meteo.com/',
    };
    cachedForecast = { data: fresh, storedAtMs: nowMs };
    return fresh;
  } catch {
    return {
      days: cachedForecast?.data.days || [],
      fetchedAtIso: cachedForecast?.data.fetchedAtIso || now.toISOString(),
      isStale: true,
      sourceName: 'Open-Meteo',
      sourceUrl: 'https://open-meteo.com/',
    };
  }
}

export function isMonsoonOutdoorHazardPlace(place: {
  slug?: string;
  category?: string;
  category_slug?: string;
  name?: string;
}): boolean {
  const cat = (place.category_slug || place.category || '').toLowerCase();
  const slug = (place.slug || '').toLowerCase();
  const name = (place.name || '').toLowerCase();
  return (
    cat === 'forts' ||
    cat === 'nature' ||
    /fort|gad|ghat|dam|waterfall|falls|lake|kund|trek/.test(`${slug} ${name}`)
  );
}

export function getStatusLabel(status: SafetyStatusCode): { en: string; mr: string } {
  switch (status) {
    case 'closed':
      return { en: 'Closed', mr: 'बंद' };
    case 'caution':
      return { en: 'Caution', mr: 'सावधगिरी' };
    case 'no_known_advisory':
      return { en: 'No known advisory', mr: 'ज्ञात सूचना नाही' };
    case 'not_verified':
    default:
      return { en: 'Not verified', mr: 'प्रमाणित नाही' };
  }
}

export function evaluatePlaceSafetyStatus(
  place: {
    slug: string;
    name?: string;
    category?: string;
    category_slug?: string;
    verification_tier?: string;
    opening_hours?: string;
  },
  advisories: SafetyAdvisoryRecord[],
  forecast: PuneForecastCache,
  targetDateIso?: string,
  now = new Date()
): PlaceSafetyEvaluation {
  const matchingAdvisories = advisories.filter((a) => a.placeSlug === place.slug);
  const activeAdvisories = matchingAdvisories.filter((a) => !isAdvisoryExpired(a, now));
  const hadOnlyExpiredAdvisory =
    matchingAdvisories.length > 0 && activeAdvisories.length === 0;

  const targetDay =
    (targetDateIso && forecast.days.find((d) => d.date === targetDateIso)) || forecast.days[0];

  // 1. Explicit closed advisory or under construction
  const closedAdv = activeAdvisories.find((a) => a.type === 'closed');
  if (
    closedAdv ||
    /under construction|not confirmed open/i.test(place.opening_hours || '')
  ) {
    const labels = getStatusLabel('closed');
    return {
      status: 'closed',
      labelEn: labels.en,
      labelMr: labels.mr,
      reasonEn:
        closedAdv?.messageEn ||
        'Site is under construction or closed; public entry is not confirmed.',
      reasonMr:
        closedAdv?.messageMr ||
        'ठिकाण बंद किंवा बांधकाम सुरू आहे; प्रवेशाची पुष्टी नाही.',
      sourceName: closedAdv?.officialSourceName || 'Pune District / Municipal Records',
      sourceUrl: closedAdv?.officialSourceUrl || 'https://pune.gov.in',
      lastUpdatedIso: closedAdv?.issuedDate || forecast.fetchedAtIso,
    };
  }

  // 2. Active caution advisory
  const cautionAdv = activeAdvisories.find((a) => a.type === 'caution');
  if (cautionAdv) {
    const labels = getStatusLabel('caution');
    return {
      status: 'caution',
      labelEn: labels.en,
      labelMr: labels.mr,
      reasonEn: cautionAdv.messageEn,
      reasonMr: cautionAdv.messageMr,
      sourceName: cautionAdv.officialSourceName,
      sourceUrl: cautionAdv.officialSourceUrl,
      lastUpdatedIso: cautionAdv.issuedDate,
    };
  }

  // 3. Stale weather, expired advisory, or unverified place -> strictly "Not verified" (never green)
  if (forecast.isStale || hadOnlyExpiredAdvisory || place.verification_tier !== 'verified') {
    const labels = getStatusLabel('not_verified');
    return {
      status: 'not_verified',
      labelEn: labels.en,
      labelMr: labels.mr,
      reasonEn: hadOnlyExpiredAdvisory
        ? 'Previous advisory expired; awaiting fresh official check.'
        : forecast.isStale
        ? 'Weather feed is unavailable or stale; confirm conditions locally.'
        : 'Place record is pending source verification; check locally before visiting.',
      reasonMr: hadOnlyExpiredAdvisory
        ? 'मागील सूचना कालबाह्य झाली आहे; नवीन तपासणी बाकी आहे.'
        : forecast.isStale
        ? 'हवामान माहिती ताजी नसल्यामुळे स्थानिक पातळीवर खात्री करा.'
        : 'या ठिकाणाची अधिकृत स्रोत पडताळणी प्रलंबित आहे; भेटीपूर्वी खात्री करा.',
      sourceName: forecast.sourceName,
      sourceUrl: forecast.sourceUrl,
      lastUpdatedIso: forecast.fetchedAtIso,
    };
  }

  // 4. Heavy rain check on forts/ghats/waterfalls/dams
  const isOutdoorHazard = isMonsoonOutdoorHazardPlace(place);
  if (
    isOutdoorHazard &&
    targetDay &&
    (targetDay.precipitationMm >= 20 || targetDay.precipitationProbPct >= 70)
  ) {
    const labels = getStatusLabel('caution');
    return {
      status: 'caution',
      labelEn: labels.en,
      labelMr: labels.mr,
      reasonEn: `Heavy rain forecast (${targetDay.precipitationMm.toFixed(1)} mm / ${targetDay.precipitationProbPct}% chance) — slippery trails & possible monsoon curbs.`,
      reasonMr: `मुसळधार पावसाचा अंदाज (${targetDay.precipitationMm.toFixed(1)} मिमी / ${targetDay.precipitationProbPct}%) — निसरड्या वाटा व प्रवेश निर्बंधांची शक्यता.`,
      sourceName: forecast.sourceName,
      sourceUrl: forecast.sourceUrl,
      lastUpdatedIso: forecast.fetchedAtIso,
    };
  }

  // 5. Verified + fresh weather + no adverse advisory -> "No known advisory" (never "Safe")
  const labels = getStatusLabel('no_known_advisory');
  return {
    status: 'no_known_advisory',
    labelEn: labels.en,
    labelMr: labels.mr,
    reasonEn: 'No active closure or weather hazard advisory found in current checks.',
    reasonMr: 'सध्याच्या नोंदींमध्ये बंद किंवा हवामानाचा कोणताही धोका आढळलेला नाही.',
    sourceName: forecast.sourceName,
    sourceUrl: forecast.sourceUrl,
    lastUpdatedIso: forecast.fetchedAtIso,
  };
}

export function getExpectedCrowdEstimate(dateStr: string): ExpectedCrowdInfo {
  const d = new Date(`${dateStr}T12:00:00+05:30`);
  const dayOfWeek = d.getDay(); // 0 Sun, 6 Sat
  const mmdd = dateStr.slice(5);

  const publicHolidays = new Set([
    '01-26', // Republic Day
    '05-01', // Maharashtra Day
    '08-15', // Independence Day
    '10-02', // Gandhi Jayanti
    '12-25', // Christmas
  ]);

  if (publicHolidays.has(mmdd)) {
    return {
      level: 'high',
      labelEn: 'High (Expected crowd)',
      labelMr: 'जास्त (अपेक्षित गर्दी)',
      reasonEn: 'Public holiday estimate based on calendar.',
      reasonMr: 'सार्वजनिक सुट्टीमुळे अपेक्षित गर्दी.',
    };
  }

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return {
      level: 'high',
      labelEn: 'High (Expected crowd)',
      labelMr: 'जास्त (अपेक्षित गर्दी)',
      reasonEn: 'Weekend visitor pattern estimate.',
      reasonMr: 'शनिवार-रविवारमुळे अपेक्षित गर्दी.',
    };
  }

  if (dayOfWeek === 5) {
    return {
      level: 'moderate',
      labelEn: 'Moderate (Expected crowd)',
      labelMr: 'मध्यम (अपेक्षित गर्दी)',
      reasonEn: 'Friday afternoon/evening estimate.',
      reasonMr: 'शुक्रवार संध्याकाळची अपेक्षित गर्दी.',
    };
  }

  return {
    level: 'low',
    labelEn: 'Low (Expected crowd)',
    labelMr: 'कमी (अपेक्षित गर्दी)',
    reasonEn: 'Weekday estimate.',
    reasonMr: 'आठवड्याच्या कामाच्या दिवसातील अपेक्षित गर्दी.',
  };
}

export interface WeekendSpotRecommendation {
  slug: string;
  name: string;
  nameMr?: string;
  category: string;
  evaluation: PlaceSafetyEvaluation;
  rankScore: number;
}

export function getBestWeekendSpots(
  places: Array<{
    slug: string;
    name: string;
    name_mr?: string;
    category: string;
    category_slug?: string;
    verification_tier?: string;
    opening_hours?: string;
  }>,
  advisories: SafetyAdvisoryRecord[],
  forecast: PuneForecastCache,
  targetDateIso?: string,
  now = new Date(),
  limit = 8
): WeekendSpotRecommendation[] {
  const targetDay =
    (targetDateIso && forecast.days.find((d) => d.date === targetDateIso)) || forecast.days[0];
  const isHeavyRain = Boolean(
    targetDay && (targetDay.precipitationMm >= 15 || targetDay.precipitationProbPct >= 65)
  );

  const candidates: WeekendSpotRecommendation[] = [];

  for (const place of places) {
    // Only source-verified places may appear in "Best Weekend Spots"
    if (place.verification_tier !== 'verified') continue;

    const evaluation = evaluatePlaceSafetyStatus(place, advisories, forecast, targetDateIso, now);
    // Closed places are strictly excluded
    if (evaluation.status === 'closed') continue;

    let rankScore = 100;
    if (evaluation.status === 'no_known_advisory') rankScore += 40;
    else if (evaluation.status === 'not_verified') rankScore -= 20;
    else if (evaluation.status === 'caution') rankScore -= 45;

    const outdoorHazard = isMonsoonOutdoorHazardPlace(place);
    if (isHeavyRain && outdoorHazard) {
      // Heavy rain lowers forts, ghats, waterfalls, and dams in ranking
      rankScore -= 60;
    } else if (!outdoorHazard && isHeavyRain) {
      // Museums, heritage halls, temples rank higher during heavy rain
      rankScore += 20;
    }

    candidates.push({
      slug: place.slug,
      name: place.name,
      nameMr: place.name_mr,
      category: place.category_slug || place.category,
      evaluation,
      rankScore,
    });
  }

  candidates.sort((a, b) => b.rankScore - a.rankScore);
  return candidates.slice(0, limit);
}

export function getSeasonalGuidanceLabel(dateStr: string): { en: string; mr: string } {
  const month = Number(dateStr.slice(5, 7)); // 1..12
  if (month >= 6 && month <= 9) {
    return {
      en: 'Seasonal guidance: Monsoon months — expect wet trails, ghat fog & possible district curbs.',
      mr: 'हंगामी मार्गदर्शन: पावसाळा — निसरड्या वाटा, धुके व प्रतिबंधात्मक आदेशांची शक्यता.',
    };
  }
  if (month >= 10 || month <= 2) {
    return {
      en: 'Seasonal guidance: Post-monsoon / Winter — generally pleasant daytime visibility.',
      mr: 'हंगामी मार्गदर्शन: हिवाळा व पावसाळ्यानंतरचा काळ — दिवसाचा प्रवास आल्हाददायक.',
    };
  }
  return {
    en: 'Seasonal guidance: Summer — carry extra water and plan fort/outdoor visits early morning.',
    mr: 'हंगामी मार्गदर्शन: उन्हाळा — सकाळी लवकर भेट द्या आणि पुरेसे पाणी सोबत ठेवा.',
  };
}
