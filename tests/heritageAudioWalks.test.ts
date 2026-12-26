import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { getAllAudioWalks, getAudioWalkBySlug, countWords } from '@/lib/audioWalks';
import { isFeatureEnabled } from '@/lib/featureFlags';

const PILOT_SLUGS = [
  'shaniwar-wada',
  'sinhagad-fort',
  'aga-khan-palace',
  'pataleshwar-cave-temple',
  'shreemant-dagdusheth-halwai-ganpati',
];

describe('Feature C: Heritage Audio Walks (Pilot 5)', () => {
  const prevFlag = process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS;

  afterEach(() => {
    if (prevFlag === undefined) {
      delete process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS;
    } else {
      process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS = prevFlag;
    }
  });

  it('1. contains all 5 pilot destinations and resolves each by slug', () => {
    const walks = getAllAudioWalks();
    expect(walks.length).toBe(5);
    for (const slug of PILOT_SLUGS) {
      const walk = getAudioWalkBySlug(slug);
      expect(walk).not.toBeNull();
      expect(walk?.slug).toBe(slug);
    }
  });

  it('2. enforces 220-280 words per language (English & Marathi) on every pilot walk', () => {
    const walks = getAllAudioWalks();
    for (const walk of walks) {
      const enCount = countWords(walk.scriptEn);
      const mrCount = countWords(walk.scriptMr);
      expect(enCount).toBeGreaterThanOrEqual(220);
      expect(enCount).toBeLessThanOrEqual(280);
      expect(mrCount).toBeGreaterThanOrEqual(220);
      expect(mrCount).toBeLessThanOrEqual(280);
    }
  });

  it('3. marks all pilot walks as Draft until human review and cites reputable sources', () => {
    const walks = getAllAudioWalks();
    for (const walk of walks) {
      expect(walk.status).toBe('draft');
      expect(Array.isArray(walk.sources)).toBe(true);
      expect(walk.sources.length).toBeGreaterThanOrEqual(2);
      for (const src of walk.sources) {
        expect(src.name.length).toBeGreaterThan(3);
        expect(src.url).toMatch(/^https:\/\//);
      }
    }
  });

  it('4. supports recorded MP3 paths and hides Marathi browser speech fallback when no Marathi voice exists', () => {
    const walks = getAllAudioWalks();
    for (const walk of walks) {
      expect(walk.audioFiles.en).toBe(`/audio/walks/${walk.slug}-en.mp3`);
      expect(walk.audioFiles.mr).toBe(`/audio/walks/${walk.slug}-mr.mp3`);
    }

    const playerSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/HeritageAudioWalkPlayer.tsx'),
      'utf8'
    );
    expect(playerSrc).toContain('preload="none"');
    expect(playerSrc).toContain("v.lang.toLowerCase().startsWith('mr')");
    expect(playerSrc).toContain('canPlayAnyAudio ?');
    expect(playerSrc).toContain('Draft — Pending Review');
  });

  it('5. gates audio walks behind NEXT_PUBLIC_FEATURE_AUDIO_WALKS feature flag', () => {
    delete process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS;
    expect(isFeatureEnabled('audioWalks')).toBe(true);
    process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS = 'false';
    expect(isFeatureEnabled('audioWalks')).toBe(false);
  });
});
