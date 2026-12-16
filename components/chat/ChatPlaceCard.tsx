'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Navigation,
  Bookmark,
  CalendarPlus,
  MapPin,
  Clock,
  Ticket,
} from 'lucide-react';
import { ALL_STRUCTURED_PLACES } from '@/lib/chatKnowledgeEngine';
import { getOperatingStatus } from '@/lib/operatingHours';
import { isPlaceSaved, toggleSavedPlace } from '@/lib/savedPlaces';

interface ChatPlaceCardProps {
  place: any;
  isMr: boolean;
  onNavigate?: () => void;
}

const FALLBACK_IMAGE = '/images/places/shaniwar-wada.jpg';

export default function ChatPlaceCard({ place, isMr, onNavigate }: ChatPlaceCardProps) {
  // Enrich minimal backend place objects with local catalog metadata when available
  const catalogMatch = ALL_STRUCTURED_PLACES.find(
    (item) => (place.slug && item.slug === place.slug) || (place.id && item.id === place.id)
  );
  const enriched = { ...catalogMatch, ...place };
  const placeId = enriched.id || enriched.slug;

  const [imgSrc, setImgSrc] = useState<string>(enriched.image_url || FALLBACK_IMAGE);
  const [saved, setSaved] = useState<boolean>(false);

  useEffect(() => {
    setImgSrc(enriched.image_url || FALLBACK_IMAGE);
  }, [enriched.image_url]);

  useEffect(() => {
    setSaved(isPlaceSaved(placeId));
    const handleSavedChanged = () => {
      setSaved(isPlaceSaved(placeId));
    };
    window.addEventListener('explore-pune-saved-changed', handleSavedChanged);
    return () => window.removeEventListener('explore-pune-saved-changed', handleSavedChanged);
  }, [placeId]);

  const opStatus = getOperatingStatus(enriched);
  const hasVerifiedHours =
    Array.isArray(enriched.place_hours) && enriched.place_hours.length > 0;

  const timingsText = hasVerifiedHours
    ? isMr
      ? opStatus.detailMr
      : opStatus.detailEn
    : enriched.best_time || (isMr ? 'सत्यापित नाही' : 'Not verified');

  // Entry fee computation with "Not verified" fallback
  let feeText = isMr ? 'सत्यापित नाही' : 'Not verified';
  const firstPrice = Array.isArray(enriched.place_prices) ? enriched.place_prices[0] : null;
  if (enriched.fee_status === 'free' || enriched.entry_fee === 0 || firstPrice?.is_free) {
    feeText = isMr ? 'मोफत प्रवेश (₹0)' : 'Free (₹0)';
  } else if (typeof enriched.entry_fee === 'number' && enriched.entry_fee > 0) {
    feeText = `₹${enriched.entry_fee}`;
  } else if (typeof firstPrice?.amount === 'number' && firstPrice.amount > 0) {
    feeText = `₹${firstPrice.amount}`;
  }

  const mapsUrl =
    typeof enriched.latitude === 'number' && typeof enriched.longitude === 'number'
      ? `https://www.google.com/maps/dir/?api=1&destination=${enriched.latitude},${enriched.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${enriched.name} Pune`
        )}`;

  const handleToggleSave = () => {
    const next = toggleSavedPlace({
      id: placeId,
      slug: enriched.slug,
      name: enriched.name,
      name_mr: enriched.name_mr,
      image_url: enriched.image_url,
      category_slug: enriched.category_slug,
      category: enriched.category,
      data_tier: enriched.data_tier,
    });
    setSaved(next);
  };

  return (
    <div className="chat-place-card">
      <div className="chat-place-header-row">
        <img
          src={imgSrc}
          alt={enriched.name}
          className="chat-place-thumbnail"
          loading="lazy"
          onError={() => {
            if (imgSrc !== FALLBACK_IMAGE) setImgSrc(FALLBACK_IMAGE);
          }}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
            <strong style={{ fontSize: 13.5, color: 'var(--ink)', lineHeight: 1.3 }}>
              {isMr && enriched.name_mr ? enriched.name_mr : enriched.name}
            </strong>
            <span className={`status-badge ${opStatus.badgeClass}`} style={{ fontSize: 10, padding: '2px 7px' }}>
              {isMr ? opStatus.statusTextMr.split('•')[0].trim() : opStatus.statusTextEn.split('•')[0].trim()}
            </span>
          </div>

          <div className="chat-place-meta">
            <span className="chat-place-meta-item" title={isMr ? 'प्रवेश शुल्क' : 'Entry Fee'}>
              <Ticket size={11} />
              <span>{feeText}</span>
            </span>
            <span className="chat-place-meta-item" title={isMr ? 'वेळ' : 'Timings'}>
              <Clock size={11} />
              <span>{timingsText}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="chat-place-actions-row">
        <Link
          href={`/places/${enriched.slug}`}
          onClick={onNavigate}
          className="btn outline chat-place-btn"
        >
          <BookOpen size={12} />
          <span>{isMr ? 'मार्गदर्शक' : 'Guide'}</span>
        </Link>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn outline chat-place-btn directions"
        >
          <Navigation size={12} />
          <span>{isMr ? 'मार्ग' : 'Route'}</span>
        </a>

        <button
          type="button"
          onClick={handleToggleSave}
          className={`btn outline chat-place-btn ${saved ? 'saved-active' : ''}`}
          aria-pressed={saved}
        >
          <Bookmark size={12} fill={saved ? 'currentColor' : 'none'} />
          <span>{saved ? (isMr ? 'जतन केले' : 'Saved') : (isMr ? 'जतन करा' : 'Save place')}</span>
        </button>

        <Link
          href={`/planner?add=${enriched.slug}`}
          onClick={onNavigate}
          className="btn outline chat-place-btn"
        >
          <CalendarPlus size={12} />
          <span>{isMr ? 'सहलीत जोडा' : 'Add to trip'}</span>
        </Link>

        <Link
          href={`/experience?place=${enriched.slug}`}
          onClick={onNavigate}
          className="btn outline chat-place-btn"
        >
          <MapPin size={12} />
          <span>{isMr ? 'नकाशावर पहा' : 'Show on map'}</span>
        </Link>
      </div>
    </div>
  );
}
