'use client';

import Image from 'next/image';
import Link from 'next/link';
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
        const isInitialVisible = !isClone && index < 14;

        return (
          <div key={`${isClone ? 'clone' : 'lead'}-${place.slug}-${index}`} className="film-frame-slot">
            <Link
              href={`/places/${encodeURIComponent(place.slug)}`}
              className="film-frame-card"
              tabIndex={isClone ? -1 : undefined}
              title={label}
              aria-label={isClone ? undefined : `${label} — ${isMr ? 'सविस्तर पहा' : 'Explore destination'}`}
            >
              <Image
                src={place.image_url}
                alt={isClone ? '' : label}
                width={360}
                height={220}
                sizes="(max-width: 600px) 120px, (max-width: 900px) 144px, 180px"
                loading={isInitialVisible ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={isInitialVisible ? undefined : 'low'}
                className="film-frame-img"
              />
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
        <div className="film-strip-viewport">
          <div className="film-strip-track">
            {renderSegment(false)}
            {renderSegment(true)}
          </div>
        </div>

        {/* Soft Cinema Edge Vignettes */}
        <div className="film-vignette-left" aria-hidden="true" />
        <div className="film-vignette-right" aria-hidden="true" />
      </div>

      {/* Bottom 35mm Film Perforations */}
      <div className="film-perforations-track film-perforations-bottom" aria-hidden="true" />
    </section>
  );
}
