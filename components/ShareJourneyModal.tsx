'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useState, useRef, useEffect } from 'react';
import ModalPortal from '@/components/ModalPortal';
import { DayJourney } from '@/lib/journeyStorage';
import { X, Download, Share2, Copy, Check, Lock, Globe, Eye, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { shareOrCopy } from '@/lib/shareUtils';

interface ShareJourneyModalProps {
  isOpen: boolean;
  onClose: () => void;
  journey: DayJourney | null;
  userName?: string;
  isMr?: boolean;
}

export default function ShareJourneyModal({
  isOpen,
  onClose,
  journey,
  userName = 'Pune Explorer',
  isMr = false,
}: ShareJourneyModalProps) {
  const [aspectRatio, setAspectRatio] = useState<'story' | 'square' | 'landscape'>('square');
  const [visibility, setVisibility] = useState<'private' | 'only_me' | 'shareable'>('shareable');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  if (!isOpen || !journey) return null;

  const places = journey.places || [];
  const visitedStops = places.filter((p) => p.isVisited);
  const topPlaces = visitedStops.length > 0 ? visitedStops.slice(0, 3) : places.slice(0, 3);
  const heroImage = topPlaces[0]?.image_url || '/images/places/shaniwar-wada.jpg';
  const totalKm = journey.totalDistanceKm || 12.4;
  const placeCount = visitedStops.length > 0 ? visitedStops.length : places.length;

  const handleCopyLink = async () => {
    if (typeof window !== 'undefined') {
      const shareUrl = `${window.location.origin}/journey?date=${journey.date}`;
      const res = await shareOrCopy({
        title: `${userName}'s Pune Travel Journey`,
        text: `Check out ${userName}'s Pune travel journey on Explore Pune:`,
        url: shareUrl,
      });
      if (res === 'copied' || res === 'shared') {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  };

  const handleDownloadImage = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let width = 1080;
      let height = 1080;
      if (aspectRatio === 'story') {
        width = 1080;
        height = 1920;
      } else if (aspectRatio === 'landscape') {
        width = 1200;
        height = 675;
      }

      canvas.width = width;
      canvas.height = height;

      // Base heritage emerald backdrop gradient
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#064e3b');
      grad.addColorStop(0.65, '#022c22');
      grad.addColorStop(1, '#090d16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Blend landmark hero photo subtly if available
      try {
        const bgImg = new Image();
        bgImg.crossOrigin = 'anonymous';
        await new Promise<void>((res, rej) => {
          bgImg.onload = () => res();
          bgImg.onerror = () => rej();
          bgImg.src = heroImage;
        });
        ctx.save();
        ctx.globalAlpha = 0.24;
        const scale = Math.max(width / bgImg.width, height / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.restore();
      } catch {
        // Proceed smoothly with gradient if cross-origin photo fails
      }

      // Contrast scrim
      const scrim = ctx.createLinearGradient(0, 0, 0, height);
      scrim.addColorStop(0, 'rgba(2, 44, 34, 0.72)');
      scrim.addColorStop(1, 'rgba(9, 13, 22, 0.92)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);

      // Header Pill
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.beginPath();
      ctx.roundRect(60, 56, 360, 44, 22);
      ctx.fill();

      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(isMr ? 'EXPLORE PUNE • प्रवास कार्ड' : 'EXPLORE PUNE JOURNEY', 82, 86);

      // Title & Date
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 50px sans-serif';
      ctx.fillText(`${userName}'s Pune Journey`, 60, 165);

      ctx.fillStyle = '#a7f3d0';
      ctx.font = '28px sans-serif';
      ctx.fillText(`${journey.title}  •  ${journey.dateLabelEn}`, 60, 212);

      // Landmarks cards list
      let listY = 270;
      const cardRowW = width - 120;
      topPlaces.forEach((p, idx) => {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
        ctx.beginPath();
        ctx.roundRect(60, listY, cardRowW, 64, 14);
        ctx.fill();

        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(`0${idx + 1}`, 82, listY + 40);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(p.placeName || 'Pune Landmark', 135, listY + 40);
        listY += 80;
      });

      // Stats pill
      const statsY = Math.max(listY + 24, height - 210);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(60, statsY, Math.min(540, width - 120), 66, 16);
      ctx.fill();

      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(`${placeCount} Places Visited  •  ${totalKm} km`, 88, statsY + 44);

      // Branding Footer
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'italic 24px sans-serif';
      ctx.fillText('“Pune isn’t just a destination, it’s a journey remembered.”', 60, height - 92);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '22px sans-serif';
      ctx.fillText('Explore Pune • explorepune-guide.vercel.app', 60, height - 48);

      const link = document.createElement('a');
      link.download = `pune-journey-${journey.date}-${aspectRatio}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to generate image:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div
        className="journey-reel-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Share Journey"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: 'min(94vw, 620px)',
          maxHeight: '92vh',
          borderRadius: 20,
          background: 'var(--card)',
          color: 'var(--ink)',
          boxShadow: '0 20px 50px -10px rgba(0, 0, 0, 0.35)',
          border: '1px solid var(--line)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'modalSlideUp 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                color: '#34d399',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Share2 size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {isMr ? 'पुणे प्रवास आठवण' : 'Explore Pune Journey'}
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {isMr ? 'सफर शेअर करा' : 'Share Your Pune Journey'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
        {/* Aspect Ratio Switcher */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>
            {isMr ? 'कार्ड आकार (Aspect Ratio)' : 'Card Format'}
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { id: 'square', label: '1:1 Square', icon: '⏹️' },
              { id: 'story', label: '9:16 Story', icon: '📱' },
              { id: 'landscape', label: '16:9 Landscape', icon: '🖥️' },
            ].map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setAspectRatio(fmt.id as any)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: aspectRatio === fmt.id ? '2px solid #10b981' : '1px solid var(--border)',
                  background: aspectRatio === fmt.id ? 'var(--primary-light)' : 'var(--surface-secondary)',
                  color: aspectRatio === fmt.id ? 'var(--primary)' : 'var(--ink)',
                  fontWeight: aspectRatio === fmt.id ? 700 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  transition: 'all 150ms ease',
                }}
              >
                <span>{fmt.icon}</span> {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Visual Card Preview */}
        <div
          style={{
            position: 'relative',
            borderRadius: 18,
            overflow: 'hidden',
            background: 'linear-gradient(145deg, #064e3b 0%, #022c22 70%, #01140e 100%)',
            color: '#ffffff',
            padding: 24,
            boxShadow: '0 8px 24px rgba(6, 95, 70, 0.25)',
            marginBottom: 20,
            aspectRatio: aspectRatio === 'story' ? '9/14' : aspectRatio === 'landscape' ? '16/9' : '1/1',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Subtle Top Photo Backdrop with opacity */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundImage: `url(${heroImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: 0.25,
            }}
          />

          {/* Top Card Info */}
          <div style={{ position: 'relative', zIndex: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  background: 'rgba(255, 255, 255, 0.2)',
                  padding: '3px 8px',
                  borderRadius: 10,
                  textTransform: 'uppercase',
                }}
              >
                Explore Pune Journey
              </span>
              <span style={{ fontSize: 12, opacity: 0.9 }}>{journey.dateLabelEn}</span>
            </div>

            <h3 style={{ fontSize: 22, fontWeight: 800, margin: '0 0 4px', color: '#ffffff' }}>
              {userName}&apos;s Pune Journey
            </h3>
            <p style={{ fontSize: 13, color: '#a7f3d0', margin: 0 }}>
              {isMr ? (journey.titleMr || journey.title) : journey.title}
            </p>
          </div>

          {/* Middle Landmarks Snapshot */}
          <div style={{ position: 'relative', zIndex: 10, margin: '14px 0' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {topPlaces.map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'rgba(255, 255, 255, 0.12)',
                    backdropFilter: 'blur(6px)',
                    padding: '6px 10px',
                    borderRadius: 10,
                    fontSize: 13,
                  }}
                >
                  <span style={{ fontSize: 15 }}>📍</span>
                  <span style={{ fontWeight: 600 }}>{p.placeName}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Summary Bar */}
          <div style={{ position: 'relative', zIndex: 10 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: 12,
                borderTop: '1px solid rgba(255, 255, 255, 0.18)',
              }}
            >
              <div>
                <span style={{ fontSize: 16, fontWeight: 800, color: '#34d399' }}>
                  {placeCount} places • {totalKm} km
                </span>
                <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                  {isMr ? 'सत्य ऐतिहासिक वाटा' : 'Authentic Exploration Trail'}
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', textAlign: 'right' }}>
                <div>🏛️ Explore Pune</div>
                <div>punetrail.web.app</div>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Privacy Control */}
        <div
          style={{
            padding: '12px 14px',
            background: 'var(--surface-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            marginBottom: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {visibility === 'shareable' ? <Globe size={15} color="#059669" /> : <Lock size={15} color="#ea580c" />}
              <span>{isMr ? 'गोपनीयता नियंत्रण' : 'Share Privacy Control'}</span>
            </span>
            <div style={{ display: 'inline-flex', padding: 3, borderRadius: 9, background: 'var(--card)', border: '1px solid var(--border)', gap: 4 }}>
              <button
                type="button"
                onClick={() => setVisibility('shareable')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 0,
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: visibility === 'shareable' ? '#059669' : 'transparent',
                  color: visibility === 'shareable' ? '#ffffff' : 'var(--muted)',
                  cursor: 'pointer',
                }}
              >
                {isMr ? 'सार्वजनिक' : 'Public Card'}
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 0,
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: visibility === 'private' ? '#ea580c' : 'transparent',
                  color: visibility === 'private' ? '#ffffff' : 'var(--muted)',
                  cursor: 'pointer',
                }}
              >
                {isMr ? 'खाजगी' : 'Private (Locked)'}
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
            {visibility === 'shareable'
              ? isMr
                ? 'हे कार्ड केवळ निवडलेली सार्वजनिक स्थळे दर्शवते. खाजगी आठवणी व घरचे GPS स्थान लपवलेले राहतात.'
                : 'Share card includes only public landmarks & summary stats. Exact GPS logs & private memories stay hidden.'
              : isMr
              ? 'खाजगी मोड सक्रिय आहे — सार्वजनिक लिंक आणि समुदाय पोस्ट लॉक केलेले आहेत. फक्त तुम्ही PNG जतन करू शकता.'
              : 'Private mode active — public link copying and community posting are disabled. You can still download a personal PNG.'}
          </div>
        </div>

        {/* Actions Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <button
            type="button"
            onClick={handleDownloadImage}
            disabled={downloading}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 16px',
              borderRadius: 14,
              background: '#10b981',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: 13.5,
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
            }}
          >
            <Download size={16} />
            {downloading ? (isMr ? 'तयार होत आहे...' : 'Generating...') : isMr ? 'इमेज डाउनलोड' : 'Download PNG'}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            disabled={visibility === 'private'}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 16px',
              borderRadius: 14,
              background: copied ? '#ecfdf5' : 'var(--surface-secondary)',
              color: copied ? '#059669' : 'var(--ink)',
              border: copied ? '1.5px solid #10b981' : '1px solid var(--border)',
              fontWeight: 600,
              fontSize: 13.5,
              opacity: visibility === 'private' ? 0.5 : 1,
              cursor: visibility === 'private' ? 'not-allowed' : 'pointer',
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? (isMr ? 'लिंक कॉपी झाली!' : 'Link Copied!') : isMr ? 'लिंक कॉपी' : 'Copy Link'}
          </button>

          {visibility === 'shareable' ? (
            <Link
              href={`/community?shareJourney=${journey.id}&title=${encodeURIComponent(journey.title)}&places=${placeCount}`}
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 16px',
                borderRadius: 14,
                background: '#0f172a',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: 13.5,
                textDecoration: 'none',
              }}
            >
              <Globe size={16} />
              {isMr ? 'समुदायात शेअर' : 'Post to Community'}
            </Link>
          ) : (
            <button
              type="button"
              disabled
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 16px',
                borderRadius: 14,
                background: 'var(--surface-secondary)',
                color: 'var(--muted)',
                border: '1px solid var(--border)',
                fontWeight: 600,
                fontSize: 13.5,
                opacity: 0.55,
                cursor: 'not-allowed',
              }}
            >
              <Lock size={16} />
              {isMr ? 'समुदाय लॉक' : 'Locked (Private)'}
            </button>
          )}
        </div>
        </div>{/* end scrollable body */}
      </div>
    </div>
    </ModalPortal>
  );
}
