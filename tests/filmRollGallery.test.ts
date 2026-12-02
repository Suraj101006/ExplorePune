import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Cinematic 35mm Vintage Film-Roll Destination Gallery', () => {
  const componentPath = path.join(process.cwd(), 'components/VintageFilmRollGallery.tsx');
  const homeExplorerPath = path.join(process.cwd(), 'components/HomeExplorer.tsx');
  const homePagePath = path.join(process.cwd(), 'app/page.tsx');
  const globalsPath = path.join(process.cwd(), 'app/globals.css');
  const catalogPath = path.join(process.cwd(), 'data/pune_places_106.json');

  const componentSrc = fs.readFileSync(componentPath, 'utf8');
  const homeExplorerSrc = fs.readFileSync(homeExplorerPath, 'utf8');
  const homePageSrc = fs.readFileSync(homePagePath, 'utf8');
  const globalsSrc = fs.readFileSync(globalsPath, 'utf8');
  const placesCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as Array<{
    id?: string;
    slug?: string;
    name?: string;
    image_url?: string;
  }>;

  it('includes all 106 verified Explore Pune destinations with valid local photos on disk', () => {
    expect(placesCatalog.length).toBeGreaterThanOrEqual(106);
    for (const p of placesCatalog) {
      expect(p.slug || p.id).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.image_url).toBeTruthy();
      if (p.image_url?.startsWith('/')) {
        expect(fs.existsSync(path.join(process.cwd(), 'public', p.image_url))).toBe(true);
      }
    }
  });

  it('implements clean image slider, seamless duplicate track, click links, and excludes film perforations/numbers/pause overlays', () => {
    expect(componentSrc).not.toContain('film-perforations-top');
    expect(componentSrc).not.toContain('film-perforations-bottom');
    expect(componentSrc).toContain('renderSegment(false)');
    expect(componentSrc).toContain('renderSegment(true)');
    expect(componentSrc).toContain('href={`/places/${encodeURIComponent(place.slug)}`}');
    expect(componentSrc).toContain('aria-hidden={isClone ? \'true\' : undefined}');
    expect(componentSrc).toContain('tabIndex={isClone ? -1 : undefined}');
    expect(componentSrc).not.toContain('film-frame-number');
    expect(componentSrc).not.toContain('film-reel-toggle-btn');
    expect(componentSrc).not.toContain('FRAMES');
  });

  it('optimizes image quality, crisp 35mm 3:2 Retina dimensions, and lazy loading to prevent CLS and LCP contention', () => {
    expect(componentSrc).toContain('width={408}');
    expect(componentSrc).toContain('height={272}');
    expect(componentSrc).toContain("loading={isInitialVisible ? 'eager' : 'lazy'}");
    expect(componentSrc).toContain("fetchPriority={isInitialVisible ? undefined : 'low'}");
    expect(componentSrc).toContain('decoding="async"');
  });

  it('mounts VintageFilmRollGallery in HomeExplorer right above the Curated Field Guide hero and wires all destinations from app/page.tsx', () => {
    expect(homePageSrc).toContain('filmStripPlaces={filmStripPlaces}');
    expect(homeExplorerSrc).toContain('<VintageFilmRollGallery places={filmStripPlaces} />');

    const stripIdx = homeExplorerSrc.indexOf('<VintageFilmRollGallery');
    const heroHeadingIdx = homeExplorerSrc.indexOf('Curated Pune Heritage Field Guide · 2026');
    expect(stripIdx).toBeGreaterThan(-1);
    expect(heroHeadingIdx).toBeGreaterThan(stripIdx);
  });

  it('configures compositor transform loop, hover pause, responsive breakpoints, and reduced-motion guard in CSS', () => {
    expect(globalsSrc).toContain('@keyframes heritageFilmRollLoop');
    expect(globalsSrc).toContain('translate3d(-50%, 0, 0)');
    expect(globalsSrc).toContain('animation-play-state: paused');
    expect(globalsSrc).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(globalsSrc).toContain('.film-strip-track-clone');
    expect(globalsSrc).toContain('.hero.hero-with-film-strip');
  });
});
