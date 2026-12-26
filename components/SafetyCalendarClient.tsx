'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import {
  evaluatePlaceSafetyStatus,
  getBestWeekendSpots,
  getExpectedCrowdEstimate,
  getSeasonalGuidanceLabel,
  type PuneForecastCache,
  type SafetyAdvisoryRecord,
  type SafetyStatusCode,
} from '@/lib/safetyCalendar';
import { Calendar, CloudRain, PhoneCall, ExternalLink, Compass, Users } from 'lucide-react';

interface PlaceSummaryItem {
  slug: string;
  name: string;
  name_mr?: string;
  category: string;
  category_slug?: string;
  verification_tier?: string;
  opening_hours?: string;
}

interface SafetyCalendarClientProps {
  places: PlaceSummaryItem[];
  advisories: SafetyAdvisoryRecord[];
  forecast: PuneForecastCache;
  todayIstIso: string;
}

function getStatusPillStyle(status: SafetyStatusCode) {
  switch (status) {
    case 'closed':
      return { bg: '#dc2626', text: '#ffffff' };
    case 'caution':
      return { bg: '#d97706', text: '#ffffff' };
    case 'no_known_advisory':
      return { bg: '#0284c7', text: '#ffffff' };
    case 'not_verified':
    default:
      // Never green when not verified
      return { bg: '#64748b', text: '#ffffff' };
  }
}

function getUpcomingWeekendDate(todayIstIso: string): string {
  const base = new Date(`${todayIstIso}T12:00:00+05:30`);
  const day = base.getDay();
  const offset = day === 6 || day === 0 ? 0 : 6 - day;
  const target = new Date(base.getTime() + offset * 86400_000);
  return target.toISOString().slice(0, 10);
}

function getMonthDates(yearMonth: string): string[] {
  const [y, m] = yearMonth.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= count; d++) {
    out.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

export default function SafetyCalendarClient({
  places,
  advisories,
  forecast,
  todayIstIso,
}: SafetyCalendarClientProps) {
  const { lang } = useLanguage();
  const isMr = lang === 'mr';

  const [viewMode, setViewMode] = useState<'weekend' | 'month'>('weekend');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getUpcomingWeekendDate(todayIstIso)
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(todayIstIso.slice(0, 7));

  const forecastByDate = useMemo(() => {
    const map = new Map<string, PuneForecastCache['days'][number]>();
    for (const d of forecast.days) {
      map.set(d.date, d);
    }
    return map;
  }, [forecast.days]);

  const bestWeekendSpots = useMemo(
    () => getBestWeekendSpots(places, advisories, forecast, selectedDate, new Date(), 10),
    [places, advisories, forecast, selectedDate]
  );

  const watchedAdvisories = useMemo(() => {
    return advisories.map((adv) => {
      const place = places.find((p) => p.slug === adv.placeSlug);
      const evalResult = evaluatePlaceSafetyStatus(
        place || { slug: adv.placeSlug, verification_tier: 'verified' },
        advisories,
        forecast,
        selectedDate
      );
      return { adv, place, evalResult };
    });
  }, [advisories, places, forecast, selectedDate]);

  const monthDates = useMemo(() => getMonthDates(selectedMonth), [selectedMonth]);
  const selectedForecast = forecastByDate.get(selectedDate);
  const selectedCrowd = getExpectedCrowdEstimate(selectedDate);
  const seasonalGuidance = getSeasonalGuidanceLabel(selectedDate);

  return (
    <main style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 16px 64px' }}>
      {/* Header */}
      <section
        style={{
          padding: '22px 24px',
          borderRadius: 'var(--radius-md, 16px)',
          border: '1.5px solid var(--border, #e2e8f0)',
          background: 'var(--surface, #ffffff)',
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '12px', fontWeight: 800, color: '#0284c7', marginBottom: 6 }}>
              <Calendar size={15} />
              <span>{isMr ? 'पावसाळा व घाट सुरक्षा दिनदर्शिका' : 'Monsoon & Ghat Safety Calendar'}</span>
            </div>
            <h1 style={{ margin: '0 0 8px', fontSize: '26px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
              {isMr ? 'पुणे प्रवास सुरक्षा व आठवड्याचे नियोजन' : 'Pune Travel Safety & Weekend Planner'}
            </h1>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--ink-secondary, #475569)', maxWidth: 720 }}>
              {isMr
                ? 'अधिकृत सूचना, Open-Meteo हवामान अंदाज आणि अपेक्षित गर्दीचा अंदाज एकत्र पाहून सुरक्षित सहलीचे नियोजन करा.'
                : 'Check reviewed official advisories, Open-Meteo weather forecasts (or seasonal guidance beyond forecast range), and expected crowd estimates before heading out.'}
            </p>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              borderRadius: 10,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              fontSize: '13px',
              fontWeight: 800,
            }}
          >
            <PhoneCall size={15} />
            <span>{isMr ? 'आपत्कालीन हेल्पलाईन: ११२' : 'Emergency Helpline: 112'}</span>
          </div>
        </div>

        {/* Source & Last Updated + View Toggle */}
        <div
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTop: '1px solid var(--border, #e2e8f0)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '12px', color: 'var(--muted, #64748b)' }}>
            <span>
              <strong>{isMr ? 'शेवटचे अद्यतन:' : 'Last updated:'}</strong>{' '}
              {forecast.fetchedAtIso.slice(0, 16).replace('T', ' ')} UTC
            </span>
            <span>
              <strong>{isMr ? 'हवामान स्रोत:' : 'Weather source:'}</strong>{' '}
              <a href={forecast.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7' }}>
                {forecast.sourceName}
              </a>
              {forecast.isStale && (isMr ? ' (ताजी नाही — प्रमाणित नाही)' : ' (Stale — showing Not verified)')}
            </span>
          </div>

          <div
            role="group"
            aria-label={isMr ? 'दृश्य निवडा' : 'Select calendar view'}
            style={{
              display: 'inline-flex',
              borderRadius: 999,
              border: '1px solid var(--border, #cbd5e1)',
              overflow: 'hidden',
              background: 'var(--bg, #f8fafc)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('weekend')}
              style={{
                padding: '6px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'weekend' ? '#0f172a' : 'transparent',
                color: viewMode === 'weekend' ? '#ffffff' : 'var(--ink-secondary, #475569)',
              }}
            >
              {isMr ? 'वीकेंड दृश्य' : 'Weekend View'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              style={{
                padding: '6px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'month' ? '#0f172a' : 'transparent',
                color: viewMode === 'month' ? '#ffffff' : 'var(--ink-secondary, #475569)',
              }}
            >
              {isMr ? 'महिना दृश्य' : 'Month View'}
            </button>
          </div>
        </div>
      </section>

      {/* Date Picker & Selected Day Summary */}
      <section
        style={{
          padding: '18px 20px',
          borderRadius: 'var(--radius-md, 14px)',
          border: '1px solid var(--border, #e2e8f0)',
          background: 'var(--surface, #ffffff)',
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label htmlFor="safety-date-input" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink, #0f172a)' }}>
            {isMr ? 'तारीख निवडा:' : 'Selected Date:'}
          </label>
          <input
            id="safety-date-input"
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
                setSelectedMonth(e.target.value.slice(0, 7));
              }
            }}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border, #cbd5e1)',
              background: 'var(--bg, #f8fafc)',
              color: 'var(--ink, #0f172a)',
              fontSize: '13px',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '13px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink, #0f172a)' }}>
            <CloudRain size={15} style={{ color: '#0284c7' }} />
            {selectedForecast ? (
              <span>
                <strong>Open-Meteo:</strong> {selectedForecast.precipitationMm.toFixed(1)} mm (
                {selectedForecast.precipitationProbPct}%), {Math.round(selectedForecast.tempMinC)}°–
                {Math.round(selectedForecast.tempMaxC)}°C
              </span>
            ) : (
              <span>{isMr ? seasonalGuidance.mr : seasonalGuidance.en}</span>
            )}
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-secondary, #475569)' }}>
            <Users size={15} />
            <span>
              <strong>{isMr ? 'अपेक्षित गर्दी:' : 'Expected crowd:'}</strong>{' '}
              {isMr ? selectedCrowd.labelMr : selectedCrowd.labelEn}
            </span>
          </span>
        </div>
      </section>

      {/* Month Grid View */}
      {viewMode === 'month' && (
        <section
          style={{
            padding: '18px 20px',
            borderRadius: 'var(--radius-md, 14px)',
            border: '1px solid var(--border, #e2e8f0)',
            background: 'var(--surface, #ffffff)',
            marginBottom: 22,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
              {isMr ? 'मासिक हवामान व अपेक्षित गर्दी' : 'Monthly Forecast & Expected Crowd'}
            </h2>
            <input
              type="month"
              aria-label={isMr ? 'महिना निवडा' : 'Select month'}
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--border, #cbd5e1)',
                background: 'var(--bg, #f8fafc)',
                color: 'var(--ink, #0f172a)',
                fontSize: '13px',
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
              gap: 10,
            }}
          >
            {monthDates.map((dStr) => {
              const f = forecastByDate.get(dStr);
              const crowd = getExpectedCrowdEstimate(dStr);
              const isSelected = dStr === selectedDate;
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDate(dStr)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 11px',
                    borderRadius: 10,
                    border: isSelected ? '2px solid #0284c7' : '1px solid var(--border, #e2e8f0)',
                    background: isSelected ? 'rgba(2, 132, 199, 0.07)' : 'var(--bg, #f8fafc)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
                    {dStr}
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--ink-secondary, #475569)' }}>
                    {f
                      ? `${f.precipitationMm.toFixed(1)}mm · ${f.precipitationProbPct}%`
                      : isMr
                      ? 'हंगामी मार्गदर्शन'
                      : 'Seasonal guidance'}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--muted, #64748b)' }}>
                    {isMr ? 'अपेक्षित गर्दी:' : 'Expected crowd:'}{' '}
                    {crowd.level === 'high' ? (isMr ? 'जास्त' : 'High') : crowd.level === 'moderate' ? (isMr ? 'मध्यम' : 'Moderate') : isMr ? 'कमी' : 'Low'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Reviewed Advisories Watchlist */}
      <section
        style={{
          padding: '20px 22px',
          borderRadius: 'var(--radius-md, 14px)',
          border: '1px solid var(--border, #e2e8f0)',
          background: 'var(--surface, #ffffff)',
          marginBottom: 22,
        }}
      >
        <h2 style={{ margin: '0 0 14px', fontSize: '18px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
          {isMr ? 'सक्रिय सुरक्षा व हवामान सूचना' : 'Reviewed Safety & Ghat Advisories'}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {watchedAdvisories.map(({ adv, place, evalResult }) => {
            const pill = getStatusPillStyle(evalResult.status);
            return (
              <div
                key={adv.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border, #e2e8f0)',
                  background: 'var(--bg, #f8fafc)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Link
                    href={`/places/${adv.placeSlug}`}
                    style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--ink, #0f172a)', textDecoration: 'none' }}
                  >
                    {isMr ? place?.name_mr || place?.name || adv.placeSlug : place?.name || adv.placeSlug}
                  </Link>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: pill.bg,
                      color: pill.text,
                      fontSize: '11px',
                      fontWeight: 800,
                    }}
                  >
                    {isMr ? evalResult.labelMr : evalResult.labelEn}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-secondary, #334155)' }}>
                  {isMr ? evalResult.reasonMr : evalResult.reasonEn}
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '11.5px', color: 'var(--muted, #64748b)' }}>
                  <span>
                    {isMr ? 'जारी:' : 'Issued:'} {adv.issuedDate} · {isMr ? 'वैध:' : 'Expires:'} {adv.expiryDate}
                  </span>
                  <a
                    href={evalResult.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}
                  >
                    <span>{evalResult.sourceName}</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Best Weekend Spots Right Now */}
      <section
        style={{
          padding: '20px 22px',
          borderRadius: 'var(--radius-md, 14px)',
          border: '1px solid var(--border, #e2e8f0)',
          background: 'var(--surface, #ffffff)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Compass size={18} style={{ color: '#0284c7' }} />
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
            {isMr ? 'सध्याच्या वीकेंडसाठी सर्वोत्तम ठिकाणे' : 'Best Weekend Spots Right Now'}
          </h2>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: 'var(--muted, #64748b)' }}>
          {isMr
            ? 'केवळ अधिकृत स्रोतांद्वारे प्रमाणित ठिकाणे समाविष्ट आहेत; बंद ठिकाणे वगळली आहेत आणि मुसळधार पावसात किल्ले/घाट खाली ठेवले आहेत.'
            : 'Includes only source-verified places; closed locations are excluded and heavy rain lowers forts, ghats, waterfalls & dams in ranking.'}
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 12,
          }}
        >
          {bestWeekendSpots.map((spot) => {
            const pill = getStatusPillStyle(spot.evaluation.status);
            return (
              <Link
                key={spot.slug}
                href={`/places/${spot.slug}`}
                style={{
                  textDecoration: 'none',
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border, #e2e8f0)',
                  background: 'var(--bg, #f8fafc)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <strong style={{ fontSize: '14px', color: 'var(--ink, #0f172a)' }}>
                    {isMr ? spot.nameMr || spot.name : spot.name}
                  </strong>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: pill.bg,
                      color: pill.text,
                      fontSize: '10.5px',
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    {isMr ? spot.evaluation.labelMr : spot.evaluation.labelEn}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: 'var(--ink-secondary, #475569)' }}>
                  {isMr ? spot.evaluation.reasonMr : spot.evaluation.reasonEn}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
