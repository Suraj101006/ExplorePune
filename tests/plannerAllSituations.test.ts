import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/itineraries/generate/route';

async function callPlanner(body: Record<string, unknown>) {
  const req = new NextRequest('http://localhost:3000/api/v1/itineraries/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 200) + 1}`,
    },
    body: JSON.stringify(body),
  });
  const res = await POST(req);
  const json = await res.json();
  return { status: res.status, json };
}

describe('Trip Planner — Correct Output in All Situations', () => {
  it('1. handles short 60-minute window without returning 0 stops', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 60,
      mode: 'driving',
      startMinuteOfDay: 600, // 10:00 AM
      interests: ['heritage'],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.stops.length).toBeGreaterThanOrEqual(1);
    expect(json.data.plans.length).toBe(3);
  });

  it('2. handles forts-only 3-hour (180m) trip without empty result', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 180,
      mode: 'driving',
      startMinuteOfDay: 540, // 09:00 AM
      interests: ['forts'],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.stops.length).toBeGreaterThanOrEqual(1);
  });

  it('3. handles late evening 8:00 PM start gracefully without crashing or 0 stops', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 180,
      mode: 'public_transit',
      startMinuteOfDay: 1200, // 8:00 PM
      interests: ['heritage', 'temples'],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.stops.length).toBeGreaterThanOrEqual(1);
  });

  it('4. enforces ₹0 free-only budget strictly', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 240,
      mode: 'walking',
      budgetPerPerson: 0,
      startMinuteOfDay: 540,
      interests: [],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.knownCost).toBe(0);
    for (const s of json.data.stops) {
      expect(s.entryCost === 0 || s.entryCost === null).toBe(true);
    }
  });

  it('5. respects tight ₹50 budget across all stops', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 300,
      mode: 'public_transit',
      budgetPerPerson: 50,
      startMinuteOfDay: 570,
      interests: ['heritage', 'forts', 'temples'],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.knownCost).toBeLessThanOrEqual(50);
  });

  it('6. clamps out-of-bounds GPS coordinates to Central Pune with explicit notice', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 180,
      mode: 'driving',
      startMinuteOfDay: 600,
      start: { lat: 51.5074, lng: -0.1278 }, // London
      interests: ['heritage'],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.warnings.some((w: string) => w.includes('outside the Pune district boundary'))).toBe(true);
  });

  it('7. handles verified-only (includeUnverified: false) + full-day 10h trip', async () => {
    const { status, json } = await callPlanner({
      availableMinutes: 600,
      mode: 'public_transit',
      includeUnverified: false,
      startMinuteOfDay: 540,
      interests: [],
    });
    expect(status).toBe(200);
    expect(json.data.feasible).toBe(true);
    expect(json.data.stops.length).toBeGreaterThanOrEqual(2);
    expect(json.data.totalDurationMinutes).toBeLessThanOrEqual(600);
  });
});
