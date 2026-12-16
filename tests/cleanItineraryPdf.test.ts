import { describe, it, expect } from 'vitest';
import { generateCleanItineraryPdf } from '@/lib/generateCleanItineraryPdf';
import type { ItineraryPdfData } from '@/lib/generateItineraryPdf';

const SAMPLE_DATA: ItineraryPdfData = {
  userName: 'Suraj Dhok',
  planTitle: 'Peshwa Heritage & Sinhagad Trail',
  planTitleMr: 'पेशवे वारसा आणि सिंहगड सफर',
  planTheme: 'Forts, historic wadas, and verified transit connections',
  planThemeMr: 'किल्ले, ऐतिहासिक वाडे आणि सार्वजनिक वाहतूक',
  badge: '🏰',
  startLocationName: 'Central Pune (Shaniwar Wada)',
  startTime: '09:00 AM',
  travelMode: 'public_transit',
  totalDurationMinutes: 270,
  bufferMinutes: 20,
  estimatedCost: 75,
  totalDistanceKm: 28.4,
  stops: [
    {
      index: 1,
      placeSlug: 'shaniwar-wada',
      name: 'Shaniwar Wada',
      nameMr: 'शनिवार वाडा',
      arrivalTime: '09:15 AM',
      departureTime: '10:30 AM',
      visitMinutes: 75,
      travelMinutes: 15,
      entryCost: 25,
      nearestMetro: 'Budhwar Peth Metro',
      nearestBus: 'PMPML Bus 24',
    },
    {
      index: 2,
      placeSlug: 'sinhagad-fort',
      name: 'Sinhagad Fort',
      nameMr: 'सिंहगड किल्ला',
      arrivalTime: '11:30 AM',
      departureTime: '01:30 PM',
      visitMinutes: 120,
      travelMinutes: 60,
      entryCost: 50,
      nearestBus: 'PMPML Bus 50 to Donje',
    },
  ],
};

describe('Clean Bilingual Trip Planner PDF (English & Marathi)', () => {
  it('generates a concise, well-formatted English PDF (2 pages for 2 stops)', async () => {
    const doc = await generateCleanItineraryPdf(SAMPLE_DATA, 'en');
    expect(doc).toBeDefined();
    expect(doc.getNumberOfPages()).toBe(2);
    const output = doc.output();
    expect(output).toContain('EXPLORE PUNE');
    expect(output).toContain('Shaniwar Wada');
    expect(output).toContain('Sinhagad Fort');
  });

  it('generates a separate Marathi PDF cleanly without throwing', async () => {
    const doc = await generateCleanItineraryPdf(SAMPLE_DATA, 'mr');
    expect(doc).toBeDefined();
    expect(doc.getNumberOfPages()).toBe(2);
    expect(doc.output().length).toBeGreaterThan(5000);
  });
});
