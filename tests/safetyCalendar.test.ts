import { describe, it, expect, afterEach } from 'vitest';
import {
  evaluatePlaceSafetyStatus,
  getBestWeekendSpots,
  getExpectedCrowdEstimate,
  getSeasonalGuidanceLabel,
  getStatusLabel,
  type PuneForecastCache,
  type SafetyAdvisoryRecord,
} from '@/lib/safetyCalendar';
import { isFeatureEnabled } from '@/lib/featureFlags';

const FRESH_DRY_FORECAST: PuneForecastCache = {
  days: [
    {
      date: '2026-12-26',
      tempMaxC: 29,
      tempMinC: 15,
      precipitationMm: 0,
      precipitationProbPct: 5,
    },
  ],
  fetchedAtIso: '2026-12-26T08:00:00.000Z',
  isStale: false,
  sourceName: 'Open-Meteo',
  sourceUrl: 'https://open-meteo.com/',
};

const STALE_FORECAST: PuneForecastCache = {
  ...FRESH_DRY_FORECAST,
  isStale: true,
};

const HEAVY_RAIN_FORECAST: PuneForecastCache = {
  days: [
    {
      date: '2026-07-18',
      tempMaxC: 24,
      tempMinC: 21,
      precipitationMm: 42,
      precipitationProbPct: 90,
    },
  ],
  fetchedAtIso: '2026-07-18T08:00:00.000Z',
  isStale: false,
  sourceName: 'Open-Meteo',
  sourceUrl: 'https://open-meteo.com/',
};

describe('Feature A: Monsoon & Ghat Safety Calendar', () => {
  const prevFlag = process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR;

  afterEach(() => {
    if (prevFlag === undefined) {
      delete process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR;
    } else {
      process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR = prevFlag;
    }
  });

  it('1. returns "Not verified" on stale weather data and never uses "Safe"', () => {
    const res = evaluatePlaceSafetyStatus(
      { slug: 'aga-khan-palace', category: 'heritage', verification_tier: 'verified' },
      [],
      STALE_FORECAST,
      '2026-12-26'
    );
    expect(res.status).toBe('not_verified');
    expect(res.labelEn).toBe('Not verified');

    for (const code of ['closed', 'caution', 'no_known_advisory', 'not_verified'] as const) {
      expect(getStatusLabel(code).en.toLowerCase()).not.toContain('safe');
    }
  });

  it('2. returns "Not verified" when an advisory has expired without replacement', () => {
    const expiredAdvisory: SafetyAdvisoryRecord[] = [
      {
        id: 'adv-expired',
        placeSlug: 'lohagad-fort',
        type: 'caution',
        messageEn: 'Old caution',
        messageMr: 'जुनी सूचना',
        officialSourceName: 'Forest Dept',
        officialSourceUrl: 'https://mahaforest.gov.in',
        issuedDate: '2026-06-01',
        expiryDate: '2026-09-30',
      },
    ];

    const res = evaluatePlaceSafetyStatus(
      { slug: 'lohagad-fort', category: 'forts', verification_tier: 'verified' },
      expiredAdvisory,
      FRESH_DRY_FORECAST,
      '2026-12-26',
      new Date('2026-12-26T10:00:00+05:30')
    );
    expect(res.status).toBe('not_verified');
  });

  it('3. excludes closed places and unverified places from Best Weekend Spots', () => {
    const samplePlaces = [
      {
        slug: 'bhide-wada',
        name: 'Bhide Wada',
        category: 'heritage',
        verification_tier: 'verified',
        opening_hours: 'Memorial under construction, not confirmed open',
      },
      {
        slug: 'unverified-spot',
        name: 'Unverified Spot',
        category: 'parks',
        verification_tier: 'community',
      },
      {
        slug: 'raja-dinkar-kelkar-museum',
        name: 'Raja Dinkar Kelkar Museum',
        category: 'museums',
        verification_tier: 'verified',
      },
    ];

    const spots = getBestWeekendSpots(
      samplePlaces,
      [],
      FRESH_DRY_FORECAST,
      '2026-12-26',
      new Date('2026-12-26T10:00:00+05:30')
    );

    const slugs = spots.map((s) => s.slug);
    expect(slugs).not.toContain('bhide-wada');
    expect(slugs).not.toContain('unverified-spot');
    expect(slugs).toContain('raja-dinkar-kelkar-museum');
  });

  it('4. lowers forts, ghats, waterfalls & dams in ranking during heavy rain', () => {
    const samplePlaces = [
      {
        slug: 'sinhagad-fort',
        name: 'Sinhagad Fort',
        category: 'forts',
        verification_tier: 'verified',
      },
      {
        slug: 'raja-dinkar-kelkar-museum',
        name: 'Raja Dinkar Kelkar Museum',
        category: 'museums',
        verification_tier: 'verified',
      },
    ];

    const spots = getBestWeekendSpots(
      samplePlaces,
      [],
      HEAVY_RAIN_FORECAST,
      '2026-07-18',
      new Date('2026-07-18T10:00:00+05:30')
    );

    expect(spots[0].slug).toBe('raja-dinkar-kelkar-museum');
    expect(spots[1].slug).toBe('sinhagad-fort');
    expect(spots[1].evaluation.status).toBe('caution');
  });

  it('5. labels crowd as "Expected crowd" (never "Live"), provides seasonal guidance, and checks feature flag', () => {
    const crowd = getExpectedCrowdEstimate('2026-12-26');
    expect(crowd.labelEn).toContain('Expected crowd');
    expect(crowd.labelEn.toLowerCase()).not.toContain('live');

    const guidance = getSeasonalGuidanceLabel('2026-07-15');
    expect(guidance.en).toContain('Seasonal guidance');

    delete process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR;
    expect(isFeatureEnabled('safetyCalendar')).toBe(true);
    process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR = 'false';
    expect(isFeatureEnabled('safetyCalendar')).toBe(false);
  });
});
