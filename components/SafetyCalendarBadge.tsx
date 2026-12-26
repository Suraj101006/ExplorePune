'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PlaceSafetyEvaluation, SafetyStatusCode } from '@/lib/safetyCalendar';
import { ShieldAlert, Calendar, ExternalLink, PhoneCall } from 'lucide-react';

interface SafetyCalendarBadgeProps {
  slug: string;
  isMarathi?: boolean;
}

function getBadgePalette(status: SafetyStatusCode) {
  switch (status) {
    case 'closed':
      return { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', pill: '#dc2626' };
    case 'caution':
      return { bg: '#fffbeb', border: '#fde68a', text: '#92400e', pill: '#d97706' };
    case 'no_known_advisory':
      return { bg: '#f0f9ff', border: '#bae6fd', text: '#075985', pill: '#0284c7' };
    case 'not_verified':
    default:
      // Never green when not verified
      return { bg: '#f8fafc', border: '#cbd5e1', text: '#334155', pill: '#64748b' };
  }
}

export default function SafetyCalendarBadge({
  slug,
  isMarathi = false,
}: SafetyCalendarBadgeProps) {
  const [evaluation, setEvaluation] = useState<PlaceSafetyEvaluation | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/calendar?slug=${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.evaluation) {
          setEvaluation(data.evaluation);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (!evaluation) return null;

  const palette = getBadgePalette(evaluation.status);

  return (
    <div
      style={{
        borderRadius: 'var(--radius-sm, 10px)',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        padding: '10px 14px',
        marginBottom: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 9px',
              borderRadius: 999,
              background: palette.pill,
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            <ShieldAlert size={12} />
            <span>{isMarathi ? evaluation.labelMr : evaluation.labelEn}</span>
          </span>
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: palette.text }}>
            {isMarathi ? evaluation.reasonMr : evaluation.reasonEn}
          </span>
        </div>

        <Link
          href="/calendar"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: '12px',
            fontWeight: 700,
            color: '#0284c7',
            textDecoration: 'none',
          }}
        >
          <Calendar size={13} />
          <span>{isMarathi ? 'सुरक्षा दिनदर्शिका' : 'Safety Calendar'}</span>
        </Link>
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '11px', color: 'var(--muted, #64748b)' }}>
        <span>
          {isMarathi ? 'शेवटचे अद्यतन:' : 'Last updated:'}{' '}
          {evaluation.lastUpdatedIso.slice(0, 10)}
        </span>
        <a
          href={evaluation.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#0284c7', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}
        >
          <span>{evaluation.sourceName}</span>
          <ExternalLink size={10} />
        </a>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <PhoneCall size={10} />
          <span>{isMarathi ? 'आपत्कालीन मदत: ११२' : 'Emergency Helpline: 112'}</span>
        </span>
      </div>
    </div>
  );
}
