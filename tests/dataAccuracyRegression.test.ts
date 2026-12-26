import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import placesJson from '@/data/pune_places_220.json';
import { getPlaceCatalogStats } from '@/lib/serverPlaces';
import { TOTAL_PUNE_PLACES_COUNT } from '@/lib/journeyStorage';
import { getPublicTransitRoute } from '@/lib/publicTransit';
import { getOperatingStatus } from '@/lib/operatingHours';
import { getPlaceVisitorGuidelines } from '@/lib/visitorGuidelines';
import { DESTINATION_PROFILES, OFFICIAL_STANDING_REGULATIONS } from '@/lib/liveStatus';
import { getMarqueeItems } from '@/lib/experience/selectors';

function isSpecificUrl(u?: string): boolean {
  if (!u || typeof u !== 'string') return false;
  try {
    const parsed = new URL(u);
    return Boolean(parsed.pathname && parsed.pathname !== '/' && parsed.pathname.length > 2);
  } catch {
    return false;
  }
}

describe('Data Accuracy, Safety & Trust Regression Suite', () => {
  const places = placesJson as any[];

  it('1. Computes place count from a single canonical source with no mismatched totals', () => {
    const stats = getPlaceCatalogStats();
    expect(stats.totalPublished).toBe(places.length);
    expect(TOTAL_PUNE_PLACES_COUNT).toBe(places.length);
    expect(stats.sourceVerified + stats.needsReview).toBe(stats.totalPublished);
  });

  it('2. Ensures every place marked verified has a specific source URL (no root-only homepages)', () => {
    const verifiedPlaces = places.filter((p) => p.data_tier === 'verified');
    for (const p of verifiedPlaces) {
      const hasSpecificFieldSource =
        p.field_sources &&
        Object.values(p.field_sources).some((v: any) =>
          typeof v === 'string' ? isSpecificUrl(v) : Boolean(v?.source_url && isSpecificUrl(v.source_url))
        );
      const hasSpecificVerifSource =
        p.verification &&
        Array.isArray(p.verification.sources) &&
        p.verification.sources.some((s: any) => isSpecificUrl(s?.url));
      expect(
        hasSpecificFieldSource || hasSpecificVerifSource,
        `${p.slug} is marked verified without a specific source URL`
      ).toBe(true);
    }
  });

  it('3. Enforces Kundamala, Bhide Wada, Bushi Dam, and water/ghat safety warnings', () => {
    const kundamala = places.find((p) => p.slug === 'kundamala-talegaon');
    expect(kundamala).toBeDefined();
    expect(kundamala.safety_notes).toMatch(/15 June 2025/i);
    expect(kundamala.description).not.toMatch(/celebrated for.*pedestrian bridge/i);

    const bhideWada = places.find((p) => p.slug === 'bhide-wada');
    expect(bhideWada).toBeDefined();
    expect(bhideWada.operationalStatus).toMatch(/Under Construction|Not Confirmed Open/i);
    expect(bhideWada.opening_hours).toMatch(/not confirmed open/i);

    const bushi = places.find((p) => p.slug === 'bushi-dam');
    expect(bushi).toBeDefined();
    expect(JSON.stringify(bushi)).not.toMatch(/sit safely/i);
    expect(bushi.safety_notes).toMatch(/drown|prohibitory orders/i);
  });

  it('4. Uses one canonical hours field without hardcoded 9:30 AM fallback on Andharban or conflicting Shaniwar Wada hours', () => {
    const andharban = places.find((p) => p.slug === 'andharban-trek-mulshi');
    expect(andharban).toBeDefined();
    // 10:00 PM IST -> closed, must reference 6:00 AM, never 9:30 AM
    const nightDate = new Date('2026-07-15T16:30:00.000Z'); // 22:00 IST
    const andharbanNight = getOperatingStatus(andharban, nightDate);
    expect(andharbanNight.isOpen).toBe(false);
    expect(andharbanNight.statusTextEn).not.toContain('9:30 AM');
    expect(andharbanNight.detailEn).not.toContain('9:30 AM');

    const shaniwar = places.find((p) => p.slug === 'shaniwar-wada');
    expect(shaniwar.opening_hours).toContain('09:00 AM');
    const marquee = getMarqueeItems().find((m) => m.id === 'shaniwar-hours');
    expect(marquee?.textEn).toContain('09:00 AM');

    const bhideWada = places.find((p) => p.slug === 'bhide-wada');
    expect(bhideWada).toBeDefined();
    const bhideOp = getOperatingStatus(bhideWada);
    expect(bhideOp.isOpen).toBe(false);
    expect(bhideOp.statusTextEn).toMatch(/Not Confirmed Open|Under Construction/i);
    const bhideGuide = getPlaceVisitorGuidelines(bhideWada);
    const bhideGuideText = JSON.stringify(bhideGuide);
    expect(bhideGuideText).not.toMatch(/curated exhibits|stone courtyards|approx ₹25|09:30 AM to 05:30 PM/i);
  });

  it('5. Never generates "Local Feeder", "Local Stop", or same-station Metro rides', () => {
    const budhwarPethLat = 18.517;
    const budhwarPethLng = 73.8565;

    for (const slug of ['shaniwar-wada', 'bhide-wada', 'kundamala-talegaon', 'andharban-trek-mulshi']) {
      const p = places.find((x) => x.slug === slug);
      expect(p).toBeDefined();
      const route = getPublicTransitRoute(budhwarPethLat, budhwarPethLng, p, 'Budhwar Peth');
      const allText = [route.summaryEn, ...route.stepByStepEn, route.nearestBus?.stopNameEn || '', ...(route.nearestBus?.routeNumbers || [])].join(' ');
      expect(allText).not.toMatch(/Local Feeder|Local Stop/i);

      if (slug === 'shaniwar-wada' || slug === 'bhide-wada') {
        expect(route.transitType).toBe('walk_only');
      }
    }
  });

  it('6. Removes old domain punetrail.web.app, generic map queries, and 2024-01-01 default dates', () => {
    const plannerSrc = fs.readFileSync(path.join(process.cwd(), 'app/planner/page.tsx'), 'utf8');
    expect(plannerSrc).not.toContain('punetrail.web.app');

    const placeDetailSrc = fs.readFileSync(path.join(process.cwd(), 'components/PlaceDetailClient.tsx'), 'utf8');
    expect(placeDetailSrc).not.toContain('query=Pune+Maharashtra');
    expect(placeDetailSrc).not.toContain('`${place.name}, Pune`');

    for (const reg of OFFICIAL_STANDING_REGULATIONS) {
      expect(reg.effectiveFrom).not.toBe('2024-01-01T00:00:00.000Z');
    }

    const sinhagadProfile = DESTINATION_PROFILES['sinhagad-fort'];
    expect(sinhagadProfile.negativeMatchKeywords).toContain('college');
    expect(sinhagadProfile.negativeMatchKeywords).toContain('medical');
  });
});
