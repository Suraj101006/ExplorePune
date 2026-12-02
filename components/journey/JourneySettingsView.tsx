'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useState, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  Settings,
  Download,
  Lock,
  Globe,
  FileDown,
  ShieldCheck,
} from 'lucide-react';
import {
  getAllMemories,
  getAllDestinationVisits,
  getAllProjectDrafts,
  getAllRenderedExports,
  getJournalDefaultVisibility,
  setJournalDefaultVisibility,
  bulkSetJournalPrivacy,
  resolveVisibility,
  MemoryVisibility,
} from '@/lib/memoryAlbumStorage';

interface JourneySettingsViewProps {
  user: User | null;
  isMr: boolean;
  onDownloadMemoryPdf?: (edition: 'personal' | 'public') => void;
}

export default function JourneySettingsView({
  user,
  isMr,
  onDownloadMemoryPdf,
}: JourneySettingsViewProps) {
  const [preferredLanguage, setPreferredLanguage] = useState<'mr' | 'en'>(isMr ? 'mr' : 'en');
  const [defaultQuality, setDefaultQuality] = useState<'1080p' | '720p'>('720p');
  const [tagline, setTagline] = useState('Passionate Sahyadri Wanderer & Puneri Storyteller');
  const [defaultVisibility, setDefaultVisibility] = useState<MemoryVisibility>(() =>
    getJournalDefaultVisibility(user?.uid)
  );
  const [savedToast, setSavedToast] = useState(false);
  const [privacyStatusMsg, setPrivacyStatusMsg] = useState('');

  const privacyStats = useMemo(() => {
    const memories = getAllMemories(user?.uid);
    const visits = getAllDestinationVisits(user?.uid);
    const pubMem = memories.filter((m) => resolveVisibility(m) === 'public').length;
    const privMem = memories.length - pubMem;
    const pubVisits = visits.filter((v) => resolveVisibility(v) === 'public').length;
    const privVisits = visits.length - pubVisits;
    return { pubMem, privMem, pubVisits, privVisits };
  }, [user?.uid, privacyStatusMsg]);

  const handleDefaultVisibilityChange = (nextVis: MemoryVisibility) => {
    setDefaultVisibility(nextVis);
    setJournalDefaultVisibility(nextVis, user?.uid);
    setPrivacyStatusMsg(
      nextVis === 'private'
        ? isMr
          ? 'डीफॉल्ट गोपनीयता "खाजगी (Private)" वर सेट केली आहे.'
          : 'Default journal privacy set to Private (Only Me).'
        : isMr
        ? 'डीफॉल्ट गोपनीयता "सार्वजनिक (Public)" वर सेट केली आहे.'
        : 'Default journal privacy set to Public (Shareable).'
    );
    setTimeout(() => setPrivacyStatusMsg(''), 3000);
  };

  const handleBulkPrivacy = (vis: MemoryVisibility) => {
    const res = bulkSetJournalPrivacy(vis, user?.uid);
    setDefaultVisibility(vis);
    setPrivacyStatusMsg(
      isMr
        ? `${res.memoriesUpdated} फोटो व ${res.visitsUpdated} भेटी "${vis === 'private' ? 'खाजगी' : 'सार्वजनिक'}" केल्या.`
        : `Updated ${res.memoriesUpdated} photo memories & ${res.visitsUpdated} visits to ${vis.toUpperCase()}.`
    );
    setTimeout(() => setPrivacyStatusMsg(''), 3500);
  };

  // Handle Export Backup JSON
  const handleExportAllData = () => {
    const backupData = {
      exportedAt: new Date().toISOString(),
      user: user ? { uid: user.uid, email: user.email, displayName: user.displayName } : 'guest',
      defaultVisibility,
      memories: getAllMemories(user?.uid),
      visits: getAllDestinationVisits(user?.uid),
      drafts: getAllProjectDrafts(user?.uid),
      renderedExports: getAllRenderedExports(user?.uid),
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `explore-pune-journey-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePreferences = () => {
    setJournalDefaultVisibility(defaultVisibility, user?.uid);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, width: '100%' }}>
      {/* Header */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: 'var(--surface-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Settings size={22} color="var(--muted)" />
        </div>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0, color: 'var(--ink)' }}>
            {isMr ? 'प्रवास सेटिंग्ज, गोपनीयता व PDF' : 'Journal Privacy, Profile & Exports'}
          </h2>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>
            {isMr
              ? 'तुमची गोपनीयता नियंत्रणे, प्रवास PDF आणि वैयक्तिक माहिती'
              : 'Manage private/public memory visibility, PDF travel journal exports, and preferences.'}
          </span>
        </div>
      </div>

      {/* Privacy Controls Card */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color="#059669" />
            <span>{isMr ? '१. खाजगी व सार्वजनिक आठवणींचे नियंत्रण' : '1. Privacy Controls (Private & Public Memories)'}</span>
          </h3>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)', border: '1px solid var(--primary-border)', padding: '3px 10px', borderRadius: 999 }}>
            {privacyStats.privMem + privacyStats.privVisits} Private • {privacyStats.pubMem + privacyStats.pubVisits} Public
          </span>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
          {isMr
            ? 'तुमचे नवीन फोटो व भेटी डीफॉल्टपणे खाजगी ठेवायच्या की सार्वजनिक ते निवडा. खाजगी आठवणी शेअर कार्ड आणि सार्वजनिक PDF मध्ये कधीही दिसत नाहीत.'
            : 'Choose default visibility for new photos and check-ins. Private memories stay strictly on your device and are automatically excluded from Share Cards & Public PDF editions.'}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <button
            type="button"
            onClick={() => handleDefaultVisibilityChange('private')}
            style={{
              padding: '14px 16px',
              borderRadius: 14,
              border: defaultVisibility === 'private' ? '2px solid #ea580c' : '1px solid var(--border)',
              background: defaultVisibility === 'private' ? 'rgba(234, 88, 12, 0.12)' : 'var(--surface-secondary)',
              color: 'var(--ink)',
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <Lock size={18} color="#ea580c" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ display: 'block', fontSize: 13.5 }}>
                {isMr ? 'डीफॉल्ट: खाजगी (Only Me)' : 'Default: Private (Only Me)'}
              </strong>
              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                {isMr ? 'फक्त तुम्हाला दिसणारे सुरक्षित जर्नल' : 'Visible only to you across all timelines'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleDefaultVisibilityChange('public')}
            style={{
              padding: '14px 16px',
              borderRadius: 14,
              border: defaultVisibility === 'public' ? '2px solid #059669' : '1px solid var(--border)',
              background: defaultVisibility === 'public' ? 'rgba(5, 150, 105, 0.12)' : 'var(--surface-secondary)',
              color: 'var(--ink)',
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <Globe size={18} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ display: 'block', fontSize: 13.5 }}>
                {isMr ? 'डीफॉल्ट: सार्वजनिक (Shareable)' : 'Default: Public (Shareable)'}
              </strong>
              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                {isMr ? 'शेअर कार्ड्स आणि सार्वजनिक PDF साठी सज्ज' : 'Ready for journey share cards & public PDFs'}
              </span>
            </div>
          </button>
        </div>

        {/* Bulk Privacy Overrides */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
          <button
            type="button"
            onClick={() => handleBulkPrivacy('private')}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface-secondary)',
              color: 'var(--ink)',
              fontSize: 12.5,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Lock size={13} color="#ea580c" />
            <span>{isMr ? 'सर्व आठवणी खाजगी करा' : 'Lock All Memories Private'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleBulkPrivacy('public')}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface-secondary)',
              color: 'var(--ink)',
              fontSize: 12.5,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Globe size={13} color="#059669" />
            <span>{isMr ? 'सर्व आठवणी सार्वजनिक करा' : 'Make All Memories Public'}</span>
          </button>
        </div>

        {privacyStatusMsg && (
          <p className="note" role="status" style={{ margin: 0, padding: '8px 12px', fontSize: 12.5, background: 'var(--sage-bg)', color: 'var(--sage-ink)', borderColor: 'var(--sage-border)' }}>
            ✓ {privacyStatusMsg}
          </p>
        )}
      </div>

      {/* User Profile Card */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
          {isMr ? '२. प्रवासी प्रोफाईल' : '2. Traveler Profile'}
        </h3>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: '#ea580c',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              fontWeight: 800,
            }}
          >
            {user?.displayName ? user.displayName.slice(0, 1).toUpperCase() : 'P'}
          </div>

          <div>
            <strong style={{ fontSize: 16, color: 'var(--ink)', display: 'block' }}>
              {user?.displayName || (isMr ? 'पुणेकर प्रवासी' : 'Pune Explorer')}
            </strong>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              {user?.email || 'Guest Explorer'}
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="journal-tagline-input" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
            {isMr ? 'प्रवासी घोषवाक्य (Traveler Tagline)' : 'Traveler Bio & Tagline'}
          </label>
          <input
            id="journal-tagline-input"
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--input)',
              color: 'var(--ink)',
              fontSize: 13,
              outline: 'none',
            }}
          />
        </div>
      </div>

      {/* Preferences Card */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
          {isMr ? '३. रील स्टुडिओ पसंती' : '3. Studio & Generation Preferences'}
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div>
            <label htmlFor="pref-lang-select" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
              {isMr ? 'रील भाषा' : 'Default Reel Language'}
            </label>
            <select
              id="pref-lang-select"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as any)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                fontSize: 13,
                background: 'var(--input)',
                color: 'var(--ink)',
                outline: 'none',
              }}
            >
              <option value="mr">मराठी (Marathi - अस्सल पुणेरी भाषा)</option>
              <option value="en">English (Universal Travelogue)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-quality-select" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
              {isMr ? 'डीफॉल्ट व्हिडिओ रिझोल्यूशन' : 'Default Video Resolution'}
            </label>
            <select
              id="pref-quality-select"
              value={defaultQuality}
              onChange={(e) => setDefaultQuality(e.target.value as any)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                fontSize: 13,
                background: 'var(--input)',
                color: 'var(--ink)',
                outline: 'none',
              }}
            >
              <option value="720p">720x1280 (HD - Quick Rendering)</option>
              <option value="1080p">1080x1920 (Full HD - Cinema Grade)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button
            type="button"
            onClick={handleSavePreferences}
            style={{
              padding: '8px 18px',
              borderRadius: 10,
              background: '#ea580c',
              color: '#ffffff',
              border: 'none',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {savedToast ? (isMr ? 'पसंती जतन झाली!' : 'Preferences Saved!') : (isMr ? 'पसंती जतन करा' : 'Save Preferences')}
          </button>
        </div>
      </div>

      {/* Data Management, Travel Memory PDF & Backup */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
          {isMr ? '४. प्रवास दैनंदिनी PDF व डेटा बॅकअप' : '4. Travel Memory PDF & Safe Backup'}
        </h3>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
          {isMr
            ? 'तुमचा संपूर्ण प्रवास व फोटो आठवणींची सुबक PDF प्रत किंवा ऑफलाइन JSON बॅकअप डाउनलोड करा.'
            : 'Download a printable Travel Memory Book PDF (Personal or Public edition) or export your raw JSON archive.'}
        </p>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {onDownloadMemoryPdf && (
            <>
              <button
                type="button"
                onClick={() => onDownloadMemoryPdf('personal')}
                style={{
                  padding: '10px 18px',
                  borderRadius: 12,
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                <FileDown size={16} />
                <span>{isMr ? 'संपूर्ण प्रवास PDF (खाजगीसह)' : 'Download Personal Memory PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => onDownloadMemoryPdf('public')}
                style={{
                  padding: '10px 18px',
                  borderRadius: 12,
                  background: 'var(--surface-secondary)',
                  color: 'var(--ink)',
                  border: '1px solid var(--border)',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                <Globe size={15} color="#059669" />
                <span>{isMr ? 'सार्वजनिक प्रवास PDF' : 'Download Public Edition PDF'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportAllData}
            style={{
              padding: '10px 20px',
              borderRadius: 12,
              background: '#0f172a',
              color: '#ffffff',
              border: 'none',
              fontSize: 13,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <Download size={16} />
            <span>{isMr ? 'संपूर्ण डेटा (JSON)' : 'Download Archive (JSON)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
