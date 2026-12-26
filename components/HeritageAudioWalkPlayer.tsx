'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAudioWalkBySlug } from '@/lib/audioWalks';
import { Headphones, Play, Pause, RotateCcw, FileText, ChevronDown, ChevronUp, ExternalLink, Volume2 } from 'lucide-react';

interface HeritageAudioWalkPlayerProps {
  slug: string;
  isMarathi?: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function HeritageAudioWalkPlayer({
  slug,
  isMarathi = false,
}: HeritageAudioWalkPlayerProps) {
  const walk = useMemo(() => getAudioWalkBySlug(slug), [slug]);

  const [audioLang, setAudioLang] = useState<'en' | 'mr'>(isMarathi ? 'mr' : 'en');
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(walk?.estimatedDurationSec || 120);
  const [showTranscript, setShowTranscript] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState<{ en: boolean; mr: boolean }>({
    en: false,
    mr: false,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speechProgressRef = useRef(0);

  useEffect(() => {
    setAudioLang(isMarathi ? 'mr' : 'en');
  }, [isMarathi]);

  // Detect browser speechSynthesis voices strictly (hide Marathi speech fallback if no mr voice exists)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechAvailable({ en: false, mr: false });
      return;
    }

    const detectVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      const hasEn = voices.some((v) => v.lang.toLowerCase().startsWith('en'));
      const hasMr = voices.some((v) => v.lang.toLowerCase().startsWith('mr'));
      setSpeechAvailable({ en: hasEn, mr: hasMr });
    };

    detectVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', detectVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', detectVoices);
    };
  }, []);

  // Cleanup any active speech or audio on unmount or language switch
  const stopAllPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (speechTimerRef.current) {
      clearInterval(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopAllPlayback();
    };
  }, []);

  useEffect(() => {
    stopAllPlayback();
    setCurrentTime(0);
    setDuration(walk?.estimatedDurationSec || 120);
  }, [audioLang, walk?.estimatedDurationSec]);

  if (!walk) return null;

  const hasRecordedMp3 =
    audioLang === 'mr' ? walk.audioFiles.hasRecordedMr : walk.audioFiles.hasRecordedEn;
  const mp3Url = audioLang === 'mr' ? walk.audioFiles.mr : walk.audioFiles.en;
  const canUseSpeechFallback =
    !hasRecordedMp3 && (audioLang === 'mr' ? speechAvailable.mr : speechAvailable.en);
  const canPlayAnyAudio = hasRecordedMp3 || canUseSpeechFallback;

  const activeTitle = audioLang === 'mr' ? walk.titleMr : walk.titleEn;
  const activeScript = audioLang === 'mr' ? walk.scriptMr : walk.scriptEn;

  const handleTogglePlay = () => {
    if (!canPlayAnyAudio) return;

    if (hasRecordedMp3 && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.playbackRate = speed;
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
      return;
    }

    // Browser speechSynthesis fallback (only reachable when matching voice exists)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (isPlaying) {
        stopAllPlayback();
        return;
      }

      window.speechSynthesis.cancel();
      const words = activeScript.trim().split(/\s+/);
      const startIndex = Math.min(
        words.length - 1,
        Math.floor((currentTime / Math.max(duration, 1)) * words.length)
      );
      const remainingText = words.slice(Math.max(0, startIndex)).join(' ');
      const utterance = new SpeechSynthesisUtterance(remainingText);
      const voices = window.speechSynthesis.getVoices();
      const matchedVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith(audioLang === 'mr' ? 'mr' : 'en')
      );
      if (matchedVoice) utterance.voice = matchedVoice;
      utterance.lang = audioLang === 'mr' ? 'mr-IN' : 'en-IN';
      utterance.rate = speed;

      utterance.onend = () => {
        if (speechTimerRef.current) clearInterval(speechTimerRef.current);
        setIsPlaying(false);
        setCurrentTime(0);
      };
      utterance.onerror = () => {
        stopAllPlayback();
      };

      speechProgressRef.current = currentTime;
      if (speechTimerRef.current) clearInterval(speechTimerRef.current);
      speechTimerRef.current = setInterval(() => {
        speechProgressRef.current = Math.min(duration, speechProgressRef.current + 0.5 * speed);
        setCurrentTime(speechProgressRef.current);
      }, 500);

      window.speechSynthesis.speak(utterance);
      setIsPlaying(true);
    }
  };

  const handleSeek = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(duration, nextSec));
    setCurrentTime(clamped);
    if (hasRecordedMp3 && audioRef.current) {
      audioRef.current.currentTime = clamped;
    } else if (isPlaying) {
      stopAllPlayback();
    }
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (hasRecordedMp3 && audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    } else if (isPlaying) {
      stopAllPlayback();
    }
  };

  return (
    <section
      aria-label={isMarathi ? 'वारसा ऑडिओ वॉक' : 'Heritage Audio Walk'}
      style={{
        borderRadius: 'var(--radius-md, 14px)',
        background: 'var(--surface, #ffffff)',
        border: '1.5px solid var(--border, #e2e8f0)',
        padding: '16px 18px',
        margin: '16px 0',
        boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: 'rgba(217, 119, 6, 0.12)',
              color: '#b45309',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Headphones size={18} />
          </span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--ink, #0f172a)' }}>
                {activeTitle}
              </h3>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: walk.status === 'verified' ? '#dcfce7' : '#fef3c7',
                  color: walk.status === 'verified' ? '#166534' : '#92400e',
                  border: `1px solid ${walk.status === 'verified' ? '#86efac' : '#fcd34d'}`,
                }}
              >
                {walk.status === 'verified'
                  ? audioLang === 'mr'
                    ? 'प्रमाणित ऑडिओ वॉक'
                    : 'Verified Audio Walk'
                  : audioLang === 'mr'
                  ? 'मसुदा — पुनरावलोकन प्रलंबित'
                  : 'Draft — Pending Review'}
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--muted, #64748b)' }}>
              {audioLang === 'mr'
                ? 'अंदाजे २ मिनिटांचा मार्गदर्शित इतिहास वॉक'
                : 'Approx. 2-minute guided heritage walk'}
            </p>
          </div>
        </div>

        {/* Language Toggle */}
        <div
          role="group"
          aria-label={isMarathi ? 'ऑडिओ भाषा निवडा' : 'Select audio language'}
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
            onClick={() => setAudioLang('en')}
            style={{
              padding: '5px 12px',
              fontSize: '12px',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              background: audioLang === 'en' ? '#0f172a' : 'transparent',
              color: audioLang === 'en' ? '#ffffff' : 'var(--ink-secondary, #475569)',
            }}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setAudioLang('mr')}
            style={{
              padding: '5px 12px',
              fontSize: '12px',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              background: audioLang === 'mr' ? '#0f172a' : 'transparent',
              color: audioLang === 'mr' ? '#ffffff' : 'var(--ink-secondary, #475569)',
            }}
          >
            मराठी
          </button>
        </div>
      </div>

      {/* Lazy MP3 element (never preloads until user plays) */}
      {hasRecordedMp3 && (
        <audio
          ref={audioRef}
          src={mp3Url}
          preload="none"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Playback Controls (hidden if no recorded MP3 and no browser voice for selected language) */}
      {canPlayAnyAudio ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 'var(--radius-sm, 10px)',
            background: 'var(--bg, #f8fafc)',
            border: '1px solid var(--border, #e2e8f0)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause audio walk' : 'Play audio walk'}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: 'none',
                background: '#b45309',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {isPlaying ? <Pause size={17} /> : <Play size={17} style={{ marginLeft: 2 }} />}
            </button>

            <button
              type="button"
              onClick={() => handleSeek(0)}
              aria-label="Restart audio walk"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: '1px solid var(--border, #cbd5e1)',
                background: 'var(--surface, #ffffff)',
                color: 'var(--ink-secondary, #475569)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <RotateCcw size={14} />
            </button>

            <div style={{ flex: 1, minWidth: 160, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '11.5px', fontVariantNumeric: 'tabular-nums', color: 'var(--muted, #64748b)' }}>
                {formatSec(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Seek audio walk"
                min={0}
                max={Math.max(1, Math.round(duration))}
                value={Math.min(Math.round(duration), Math.round(currentTime))}
                onChange={(e) => handleSeek(Number(e.target.value))}
                style={{ flex: 1, accentColor: '#b45309', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '11.5px', fontVariantNumeric: 'tabular-nums', color: 'var(--muted, #64748b)' }}>
                {formatSec(duration)}
              </span>
            </div>

            {/* Speed Selector */}
            <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSpeedChange(opt)}
                  style={{
                    padding: '3px 7px',
                    fontSize: '11px',
                    fontWeight: 700,
                    borderRadius: 6,
                    border: '1px solid var(--border, #cbd5e1)',
                    cursor: 'pointer',
                    background: speed === opt ? '#0f172a' : 'var(--surface, #ffffff)',
                    color: speed === opt ? '#ffffff' : 'var(--ink-secondary, #475569)',
                  }}
                >
                  {opt}x
                </button>
              ))}
            </div>
          </div>

          {!hasRecordedMp3 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '11.5px', color: 'var(--muted, #64748b)' }}>
              <Volume2 size={13} />
              <span>
                {audioLang === 'mr'
                  ? 'ब्राउझर व्हॉइस प्रिव्ह्यू सुरू आहे (स्वतःचा MP3 जोडल्यावर थेट चालेल).'
                  : 'Playing via browser voice preview (supports custom MP3 upload when recorded).'}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm, 10px)',
            background: 'var(--bg, #f8fafc)',
            border: '1px dashed var(--border, #cbd5e1)',
            fontSize: '12.5px',
            color: 'var(--ink-secondary, #475569)',
          }}
        >
          {audioLang === 'mr'
            ? 'या डिव्हाइसवर मराठी व्हॉइस उपलब्ध नाही आणि रेकॉर्ड केलेली MP3 फाईल अद्याप जोडलेली नाही. खालील संपूर्ण मराठी लेख वाचा.'
            : 'No recorded MP3 or browser voice is available on this device yet. Read the full transcript below.'}
        </div>
      )}

      {/* Transcript Toggle */}
      <div style={{ marginTop: 10 }}>
        <button
          type="button"
          aria-expanded={showTranscript}
          onClick={() => setShowTranscript((prev) => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 8,
            border: '1px solid var(--border, #cbd5e1)',
            background: 'transparent',
            color: 'var(--ink, #0f172a)',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <FileText size={14} />
          <span>
            {audioLang === 'mr'
              ? showTranscript
                ? 'संपूर्ण लेख (Transcript) लपवा'
                : 'संपूर्ण लेख व संदर्भ पहा'
              : showTranscript
              ? 'Hide Transcript & Sources'
              : 'Read Transcript & Sources'}
          </span>
          {showTranscript ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {showTranscript && (
          <div
            style={{
              marginTop: 10,
              padding: '12px 14px',
              borderRadius: 'var(--radius-sm, 10px)',
              background: 'var(--bg, #f8fafc)',
              border: '1px solid var(--border, #e2e8f0)',
              fontSize: '13.5px',
              lineHeight: 1.7,
              color: 'var(--ink, #1e293b)',
            }}
          >
            <p style={{ margin: '0 0 12px' }}>{activeScript}</p>
            <div
              style={{
                borderTop: '1px solid var(--border, #e2e8f0)',
                paddingTop: 8,
                fontSize: '12px',
                color: 'var(--muted, #64748b)',
              }}
            >
              <strong style={{ color: 'var(--ink-secondary, #334155)' }}>
                {audioLang === 'mr' ? 'संदर्भ स्रोत:' : 'Sources:'}
              </strong>{' '}
              {walk.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && ' · '}
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: '#0284c7',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    <span>{src.name}</span>
                    <ExternalLink size={11} />
                  </a>
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
