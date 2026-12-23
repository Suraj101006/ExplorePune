'use client';

/* eslint-disable @next/next/no-img-element */

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  Compass,
  MapPin,
  ArrowRight,
  Footprints,
  Sparkles,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ExperiencePlace } from '@/lib/experience/types';
import { PUNE_TALUKAS } from '@/lib/experience/puneDistrictData';
import { getTalukaEnrichedDetails } from '@/lib/experience/talukaShowcaseData';
import { TOTAL_PUNE_PLACES_COUNT } from '@/lib/journeyStorage';

interface ExperienceEditorialSectionsProps {
  allPlaces: ExperiencePlace[];
  visitedSlugs: string[];
  onExploreRegion: (talukaId: string) => void;
  lang: 'en' | 'mr';
}

const FEATURED_SLUGS = [
  'sinhagad-fort',
  'shaniwar-wada',
  'aga-khan-palace',
  'dagdusheth-halwai-ganpati',
  'raja-dinkar-kelkar-museum',
  'tamhini-ghat',
];

function truncateAtWord(text: string, maxLen = 115): string {
  if (!text || text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 55 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export default function ExperienceEditorialSections({
  allPlaces,
  visitedSlugs,
  onExploreRegion,
  lang,
}: ExperienceEditorialSectionsProps) {
  const isMr = lang === 'mr';

  const placeMap = useMemo(
    () => new Map(allPlaces.map((p) => [p.slug, p])),
    [allPlaces]
  );

  const regionCards = useMemo(
    () =>
      PUNE_TALUKAS.map((taluka) => {
        const enriched = getTalukaEnrichedDetails(taluka.id, allPlaces);
        const thumb =
          enriched?.centreOfAttraction?.image_url ||
          enriched?.destinations[0]?.image_url ||
          '/images/places/sinhagad-fort.jpg';
        return {
          taluka,
          count: enriched?.destinations.length ?? 0,
          highlight: enriched?.centreOfAttraction ?? null,
          thumb,
        };
      }),
    [allPlaces]
  );

  const featuredPlaces = useMemo(
    () =>
      FEATURED_SLUGS.map((s) => placeMap.get(s)).filter(
        (p): p is ExperiencePlace => Boolean(p)
      ),
    [placeMap]
  );

  const visitedCount = visitedSlugs.length;
  const totalCount = allPlaces.length || TOTAL_PUNE_PLACES_COUNT;
  const progressPct = Math.min(100, Math.round((visitedCount / Math.max(1, totalCount)) * 100));

  return (
    <div
      style={{
        background: '#060a14',
        color: '#f8fafc',
        borderTop: '1px solid rgba(251, 191, 36, 0.16)',
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          padding: '56px 20px 72px',
          display: 'flex',
          flexDirection: 'column',
          gap: 64,
        }}
      >
        {/* SECTION 3 — EXPLORE BY REGION (14 Official Pune District Talukas) */}
        <section id="explore-by-region" aria-labelledby="exp-regions-heading">
          <div style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  color: '#fbbf24',
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>{isMr ? 'भाग ३ · तालुका निहाय शोध' : 'Section 3 · Explore By Region'}</span>
              </div>
              <h2
                id="exp-regions-heading"
                style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#ffffff' }}
              >
                {isMr ? `पुणे जिल्ह्यातील ${regionCards.length} प्रदेश व तालुके` : `${regionCards.length} Regions & Talukas of Pune District`}
              </h2>
            </div>
            <span style={{ fontSize: 12.5, color: '#94a3b8' }}>
              {isMr
                ? '३डी नकाशावर थेट झूम करण्यासाठी कोणताही तालुका निवडा'
                : 'Select any taluka to fly the 3D camera directly to that region'}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: 16,
            }}
          >
            {regionCards.map(({ taluka, count, highlight, thumb }) => (
              <article
                key={taluka.id}
                style={{
                  borderRadius: 18,
                  overflow: 'hidden',
                  border: '1px solid rgba(251, 191, 36, 0.18)',
                  background: '#0b1220',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden', background: '#111827' }}>
                  <img
                    src={thumb}
                    alt={isMr ? taluka.nameMr : taluka.nameEn}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(6,10,20,0.88), transparent 55%)',
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: 'rgba(6, 10, 20, 0.85)',
                      border: '1px solid rgba(52, 211, 153, 0.35)',
                      color: '#34d399',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    {count} {isMr ? 'स्थळे' : 'Places'}
                  </span>
                </div>

                <div style={{ padding: 15, display: 'flex', flexDirection: 'column', flex: 1, gap: 6 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                    {isMr ? taluka.nameMr : taluka.nameEn}
                  </h3>
                  <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', lineHeight: 1.45, flex: 1 }}>
                    {highlight
                      ? `${isMr ? 'प्रमुख आकर्षण:' : 'Featured:'} ${isMr && highlight.name_mr ? highlight.name_mr : highlight.name}`
                      : isMr ? `${taluka.nameMr} प्रदेश` : `${taluka.nameEn} Region, Pune District`}
                  </p>
                  <button
                    type="button"
                    onClick={() => onExploreRegion(taluka.id)}
                    style={{
                      marginTop: 6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '8px 12px',
                      borderRadius: 10,
                      border: '1px solid rgba(251, 191, 36, 0.35)',
                      background: 'rgba(251, 191, 36, 0.1)',
                      color: '#fbbf24',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{isMr ? '३डी प्रदेश पहा' : 'Explore Region'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 4 — FEATURED DESTINATIONS */}
        <section id="featured-destinations" aria-labelledby="exp-featured-heading">
          <div style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  color: '#34d399',
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isMr ? 'भाग ४ · निवडक प्रमुख स्थळे' : 'Section 4 · Featured Destinations'}</span>
              </div>
              <h2
                id="exp-featured-heading"
                style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#ffffff' }}
              >
                {isMr ? 'पुण्याची ओळख असलेली ऐतिहासिक व निसर्गरम्य स्थळे' : 'Signature Heritage & Sahyadri Landmarks'}
              </h2>
            </div>
            <Link
              href="/destinations"
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: '#fbbf24',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <span>{isMr ? `सर्व ${totalCount} स्थळे पहा` : `Browse all ${totalCount} destinations`}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 18,
            }}
          >
            {featuredPlaces.map((place) => (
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
                    src={place.image_url || `/images/places/${place.slug}.jpg`}
                    alt={place.name}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', flex: 1, gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11 }}>
                    <span style={{ color: '#fbbf24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MapPin className="h-3 w-3" />
                      {place.category}
                    </span>
                    {place.opening_hours && (
                      <span style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock className="h-3 w-3" />
                        <span className="truncate max-w-[140px]">{place.opening_hours}</span>
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                    {isMr && place.name_mr ? place.name_mr : place.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5, flex: 1 }}>
                    {truncateAtWord(isMr && place.description_mr ? place.description_mr : place.description, 115)}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                    <span style={{ fontSize: 11.5, color: '#34d399', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {place.entry_fee || 'Verified'}
                    </span>
                    <Link
                      href={`/places/${place.slug}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        color: '#fbbf24',
                        fontSize: 12.5,
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      <span>{isMr ? 'मार्गदर्शक पहा' : 'Explore Destination'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 5 — MY JOURNEY */}
        <section
          id="my-journey-connect"
          aria-labelledby="exp-journey-heading"
          style={{
            borderRadius: 24,
            border: '1px solid rgba(52, 211, 153, 0.25)',
            background: 'linear-gradient(135deg, rgba(6, 78, 59, 0.22) 0%, rgba(13, 20, 36, 0.96) 65%)',
            padding: '28px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
          }}
        >
          <div style={{ maxWidth: 640 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                color: '#34d399',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: 8,
              }}
            >
              <Footprints className="h-3.5 w-3.5" />
              <span>{isMr ? 'भाग ५ · माझी पुणे भ्रमंती' : 'Section 5 · My Journey'}</span>
            </div>
            <h2
              id="exp-journey-heading"
              style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 28px)', fontWeight: 800, color: '#ffffff' }}
            >
              {isMr ? 'तुमचा पुणे प्रवास आणि आठवणी जतन करा' : 'Track Your Explored Pune Landmarks'}
            </h2>
            <p style={{ margin: '8px 0 16px', fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.55 }}>
              {isMr
                ? `तुम्ही आतापर्यंत ${totalCount} पैकी ${visitedCount} प्रमाणित स्थळांना भेट दिली आहे. तुमचे प्रवास लॉग, बॅजेस आणि ट्रॅव्हल मेमरीज पहा.`
                : `You have explored ${visitedCount} of ${totalCount} verified destinations across Pune district. Open My Journey to view visited places, badges, and printable travel memories.`}
            </p>
            <div style={{ maxWidth: 420 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                <span>{isMr ? 'प्रगती' : 'District Coverage'}</span>
                <span style={{ color: '#34d399' }}>
                  {visitedCount} / {totalCount} ({progressPct}%)
                </span>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: '100%',
                    borderRadius: 999,
                    background: 'linear-gradient(90deg, #10b981, #fbbf24)',
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link
              href="/journey"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 20px',
                borderRadius: 12,
                background: '#10b981',
                color: '#060a14',
                fontWeight: 800,
                fontSize: 13.5,
                textDecoration: 'none',
              }}
            >
              <span>{isMr ? 'माझी भ्रमंती उघडा' : 'Continue My Journey'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/planner"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 18px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.06)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: 13.5,
                textDecoration: 'none',
              }}
            >
              <span>{isMr ? 'सहल नियोजन करा' : 'Open Trip Planner'}</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
