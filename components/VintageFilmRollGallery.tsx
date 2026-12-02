'use client';
/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import Link from 'next/link';
import { Pause, Play, Film } from 'lucide-react';
import { useLanguage } from '@/lib/LanguageContext';

export interface FilmStripPlace {
  slug: string;
  name: string;
  name_mr?: string;
  image_url: string;
}

interface VintageFilmRollGalleryProps {
  places: FilmStripPlace[];
}

export default function VintageFilmRollGallery({ places }: VintageFilmRollGalleryProps) {
  const { isMr } = useLanguage();
  const [isPaused, setIsPaused] = useState(false);

  const validPlaces = (places || []).filter(
    (p) => p && typeof p.slug === 'string' && p.slug.length > 0 && typeof p.image_url === 'string' && p.image_url.length > 0
  );

  if (validPlaces.length === 0) {
    return null;
  }

  const renderSegment = (isClone: boolean) => (
    <div
      className={`film-strip-segment${isClone ? ' film-strip-track-clone' : ''}`}
      aria-hidden={isClone ? 'true' : undefined}
    >
      {validPlaces.map((place, index) => {
        const label = isMr && place.name_mr ? place.name_mr : place.name;
        const frameNum = String(index + 1).padStart(2, '0');
        // Load first ~12 frames eagerly with default priority; lazily defer offscreen & clone frames
        // so hero LCP assets are never throttled (Guided by modern-web-guidance: optimize-image-priority).
        const isInitialVisible = !isClone && index < 12;

        return (
          <div key={`${isClone ? 'clone' : 'lead'}-${place.slug}-${index}`} className="film-frame-slot">
            <Link
              href={`/places/${encodeURIComponent(place.slug)}`}
              className="film-frame-card"
              tabIndex={isClone ? -1 : undefined}
              title={label}
              aria-label={isClone ? undefined : `${label} — ${isMr ? 'सविस्तर पहा' : 'Explore destination'}`}
            >
              <img
                src={place.image_url}
                alt={isClone ? '' : label}
                width={132}
                height={82}
                loading={isInitialVisible ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={isInitialVisible ? undefined : 'low'}
                className="film-frame-img"
              />
              <span className="film-frame-number" aria-hidden="true">
                {frameNum}
              </span>
              <span className="film-frame-caption" aria-hidden="true">
                {label}
              </span>
            </Link>
          </div>
        );
      })}
    </div>
  );

  return (
    <section
      className="heritage-film-strip-section"
      aria-label={isMr ? 'पुणे वारसा स्थळे फिल्म-रोल गॅलरी' : 'Explore Pune Heritage 35mm Destination Film Reel'}
    >
      {/* Top 35mm Film Perforations */}
      <div className="film-perforations-track film-perforations-top" aria-hidden="true" />

      <div className="film-strip-stage">
        <div className={`film-strip-viewport${isPaused ? ' is-paused' : ''}`}>
          <div className="film-strip-track">
            {renderSegment(false)}
            {renderSegment(true)}
          </div>
        </div>

        {/* Soft Cinema Edge Vignettes */}
        <div className="film-vignette-left" aria-hidden="true" />
        <div className="film-vignette-right" aria-hidden="true" />

        {/* Accessible Documentary Reel Status & Pause/Play Control (WCAG 2.2.2) */}
        <div className="film-reel-controls">
          <span className="film-reel-badge" aria-hidden="true">
            <Film size={11} />
            <span>{validPlaces.length} {isMr ? 'स्थळे' : 'FRAMES'}</span>
          </span>
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            className="film-reel-toggle-btn"
            aria-label={
              isPaused
                ? isMr
                  ? 'फिल्म रील सुरू करा'
                  : 'Play destination film reel'
                : isMr
                ? 'फिल्म रील थांबवा'
                : 'Pause destination film reel'
            }
          >
            {isPaused ? <Play size={11} aria-hidden="true" /> : <Pause size={11} aria-hidden="true" />}
            <span>{isPaused ? (isMr ? 'सुरू करा' : 'Play') : (isMr ? 'थांबवा' : 'Pause')}</span>
          </button>
        </div>
      </div>

      {/* Bottom 35mm Film Perforations */}
      <div className="film-perforations-track film-perforations-bottom" aria-hidden="true" />
    </section>
  );
}
