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
                width={408}
                height={272}
                sizes="(max-width: 600px) 105px, (max-width: 900px) 120px, 136px"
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
      aria-label={isMr ? 'पुणे पर्यटन स्थळे छायाचित्र गॅलरी' : 'Explore Pune Destinations Photo Gallery'}
    >
      <div className="film-strip-stage">
        <div className="film-strip-viewport">
          <div className="film-strip-track">
            {renderSegment(false)}
            {renderSegment(true)}
          </div>
        </div>

        {/* Soft Edge Fade matching site background */}
        <div className="film-vignette-left" aria-hidden="true" />
        <div className="film-vignette-right" aria-hidden="true" />
      </div>
    </section>
  );
}
