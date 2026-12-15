'use client';

/* eslint-disable @next/next/no-img-element */

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  Compass,
  Mountain,
  Landmark,
  Clock,
  ArrowRight,
  MapPin,
  Route,
  Footprints,
  Bus,
  Castle,
} from 'lucide-react';
import { ExperiencePlace } from '@/lib/experience/types';

interface ExperienceEditorialSectionsProps {
  allPlaces: ExperiencePlace[];
  lang: 'en' | 'mr';
}

const HERITAGE_SLUGS = [
  'shaniwar-wada',
  'aga-khan-palace',
  'lal-mahal',
  'vishrambaug-wada',
  'raja-dinkar-kelkar-museum',
  'pataleshwar-cave-temple',
];

const LANDSCAPE_SLUGS = [
  'sinhagad-fort',
  'rajgad-fort',
  'tamhini-ghat',
  'khadakwasla-dam',
  'bhimashankar-temple',
  'lohagad-fort',
];

const HISTORICAL_TIMELINE = [
  {
    era: '2nd Century BCE – 8th Century CE',
    titleEn: 'Satavahana & Rashtrakuta Rock-Cut Heritage',
    titleMr: 'सातवाहन व राष्ट्रकूट लेणी वारसा',
    bodyEn:
      'Ancient trade routes through Bor Ghat and Naneghat gave rise to Buddhist chaityas at Karla and Bhaja and the 8th-century monolithic Pataleshwar Cave Temple in Pune.',
    slug: 'pataleshwar-cave-temple',
  },
  {
    era: '17th Century (1645–1680)',
    titleEn: 'Swarajya & the Sahyadri Hill Forts',
    titleMr: 'स्वराज्य आणि सह्याद्रीचे गड-किल्ले',
    bodyEn:
      'Chhatrapati Shivaji Maharaj anchored the Maratha Empire across Pune’s Sahyadri bastions—Torna, Rajgad, Sinhagad, Purandar, and Shivneri—turning mountain geography into strategic defense.',
    slug: 'sinhagad-fort',
  },
  {
    era: '18th Century (1730–1818)',
    titleEn: 'Peshwa Cultural & Urban Capital',
    titleMr: 'पेशवेकालीन सांस्कृतिक राजधानी',
    bodyEn:
      'With Shaniwar Wada at its core, Pune flourished with historic wadas, water aqueducts (katraj-pune), temples, and classical arts along the Mula-Mutha riverfront.',
    slug: 'shaniwar-wada',
  },
  {
    era: '19th – 21st Century',
    titleEn: 'Social Reform, Education & Living Heritage',
    titleMr: 'सामाजिक प्रबोधन, शिक्षण व जिवंत वारसा',
    bodyEn:
      'From Fergusson College and Savitribai Phule Pune University to Aga Khan Palace, Pune evolved into Maharashtra’s cultural and educational capital.',
    slug: 'aga-khan-palace',
  },
];

function truncateAtWord(text: string, maxLen = 125): string {
  if (!text || text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 60 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export default function ExperienceEditorialSections({
  allPlaces,
  lang,
}: ExperienceEditorialSectionsProps) {
  const isMr = lang === 'mr';

  const placeMap = useMemo(
    () => new Map(allPlaces.map((p) => [p.slug, p])),
    [allPlaces]
  );

  const heritagePlaces = useMemo(
    () =>
      HERITAGE_SLUGS.map((s) => placeMap.get(s)).filter(
        (p): p is ExperiencePlace => Boolean(p)
      ),
    [placeMap]
  );

  const landscapePlaces = useMemo(
    () =>
      LANDSCAPE_SLUGS.map((s) => placeMap.get(s)).filter(
        (p): p is ExperiencePlace => Boolean(p)
      ),
    [placeMap]
  );

  const cardGridStyle: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: 18,
  };

  return (
    <div
      style={{
        background: '#060a14',
        color: '#f8fafc',
        borderTop: '1px solid rgba(251, 191, 36, 0.18)',
      }}
    >
      <div style={{ maxWidth: 1240, margin: '0 auto', padding: '56px 20px 72px', display: 'flex', flexDirection: 'column', gap: 64 }}>
        {/* C. Discover Pune's Heritage */}
        <section aria-labelledby="exp-heritage-heading">
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#fbbf24', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
              <Landmark className="h-3.5 w-3.5" />
              <span>{isMr ? 'पुण्याचा ऐतिहासिक वारसा' : "Discover Pune's Heritage"}</span>
            </div>
            <h2 id="exp-heritage-heading" style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#ffffff' }}>
              {isMr ? 'वाडे, लेणी आणि ऐतिहासिक वास्तू' : 'Wadas, Caves & Living Monuments'}
            </h2>
          </div>

          <div style={cardGridStyle}>
            {heritagePlaces.map((place) => (
              <article
                key={place.slug}
                style={{
                  borderRadius: 18,
                  overflow: 'hidden',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: '#0d1424',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', aspectRatio: '16 / 10', overflow: 'hidden', background: '#111827' }}>
                  <img
                    src={place.image_url || '/images/hero-shaniwar-wada.webp'}
                    alt={place.name}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', flex: 1, gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#fbbf24', fontWeight: 700 }}>
                    <MapPin className="h-3 w-3" />
                    <span>{place.address || 'Pune, Maharashtra'}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                    {isMr && place.name_mr ? place.name_mr : place.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5, flex: 1 }}>
                    {truncateAtWord(isMr && place.description_mr ? place.description_mr : place.description, 125)}
                  </p>
                  <Link
                    href={`/places/${place.slug}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 4,
                      color: '#34d399',
                      fontSize: 12,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    <span>{isMr ? 'सविस्तर पहा' : 'Explore Destination'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* D. Explore Pune's Natural Landscapes */}
        <section aria-labelledby="exp-landscapes-heading">
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#34d399', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
              <Mountain className="h-3.5 w-3.5" />
              <span>{isMr ? 'सह्याद्री आणि निसर्ग' : "Explore Pune's Natural Landscapes"}</span>
            </div>
            <h2 id="exp-landscapes-heading" style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#ffffff' }}>
              {isMr ? 'सह्याद्री पर्वतरांगा, किल्ले, धरणे व घाट' : 'Sahyadri Ridges, Hill Forts, Lakes & Ghats'}
            </h2>
          </div>

          <div style={cardGridStyle}>
            {landscapePlaces.map((place) => (
              <article
                key={place.slug}
                style={{
                  borderRadius: 18,
                  overflow: 'hidden',
                  border: '1px solid rgba(52, 211, 153, 0.18)',
                  background: '#0b161b',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', aspectRatio: '16 / 10', overflow: 'hidden', background: '#111827' }}>
                  <img
                    src={place.image_url || '/images/hero-shaniwar-wada.webp'}
                    alt={place.name}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', flex: 1, gap: 8 }}>
                  <div style={{ fontSize: 11, color: '#34d399', fontWeight: 700, textTransform: 'uppercase' }}>
                    {place.category}
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                    {isMr && place.name_mr ? place.name_mr : place.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5, flex: 1 }}>
                    {truncateAtWord(isMr && place.description_mr ? place.description_mr : place.description, 125)}
                  </p>
                  <Link
                    href={`/places/${place.slug}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 4,
                      color: '#fbbf24',
                      fontSize: 12,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    <span>{isMr ? 'मार्गदर्शक वाचा' : 'View Field Guide'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* E. Historical Storytelling Timeline */}
        <section aria-labelledby="exp-history-heading">
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#fbbf24', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
              <Clock className="h-3.5 w-3.5" />
              <span>{isMr ? 'पुण्याचा कालखंड' : 'Historical Storytelling'}</span>
            </div>
            <h2 id="exp-history-heading" style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#ffffff' }}>
              {isMr ? 'प्राचीन लेण्यांपासून आधुनिक पुण्यापर्यंत' : 'Two Millennia of Pune Geography & Culture'}
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {HISTORICAL_TIMELINE.map((item) => {
              const p = placeMap.get(item.slug);
              return (
                <div
                  key={item.era}
                  style={{
                    borderRadius: 16,
                    border: '1px solid rgba(251, 191, 36, 0.2)',
                    background: '#0d1424',
                    padding: 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#fbbf24', fontFamily: 'monospace' }}>
                    {item.era}
                  </span>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#ffffff' }}>
                    {isMr ? item.titleMr : item.titleEn}
                  </h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.55, flex: 1 }}>
                    {item.bodyEn}
                  </p>
                  {p && (
                    <Link
                      href={`/places/${p.slug}`}
                      style={{ fontSize: 12, fontWeight: 700, color: '#34d399', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <span>{p.name}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* F. Explore More */}
        <section aria-labelledby="exp-more-heading">
          <h2 id="exp-more-heading" style={{ margin: '0 0 18px', fontSize: 20, fontWeight: 800, color: '#ffffff' }}>
            {isMr ? 'पुढील एक्सप्लोर करा' : 'Explore More on Explore Pune'}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            {[
              { href: '/destinations', title: 'All 106 Destinations', desc: 'Browse complete curated guides', Icon: Compass },
              { href: '/planner', title: 'AI Trip Planner', desc: 'Build time-aware itineraries', Icon: Route },
              { href: '/pmpml', title: 'PMPML Bus & Metro', desc: '315 routes & 6,745 GTFS stops', Icon: Bus },
              { href: '/journey', title: 'My Journey', desc: 'Track visits & memory reels', Icon: Footprints },
              { href: '/experience/sinhagad', title: 'Sinhagad 3D Simulation', desc: 'Historic fort bastion walk', Icon: Castle },
            ].map(({ href, title, desc, Icon }) => (
              <Link
                key={href}
                href={href}
                style={{
                  borderRadius: 14,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: '#0f172a',
                  padding: 16,
                  textDecoration: 'none',
                  color: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <Icon className="h-5 w-5" style={{ color: '#fbbf24' }} />
                <div style={{ fontSize: 14, fontWeight: 800 }}>{title}</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{desc}</div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
