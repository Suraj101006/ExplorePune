'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { validateImageFile, isSafeImageUrl } from '@/lib/fileSecurity';
import {
  Camera,
  Heart,
  Search,
  Trash2,
  Plus,
  MapPin,
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Wand2,
  Check,
  ShieldCheck,
  Lock,
  Globe,
  Upload,
  FileDown,
  Navigation,
} from 'lucide-react';
import {
  MemoryMediaItem,
  MemoryVisibility,
  saveMemoryItem,
  deleteMemoryItem,
  toggleFavoriteMemory,
  updateMemoryItem,
  setMemoryVisibility,
  resolveVisibility,
  getJournalDefaultVisibility,
} from '@/lib/memoryAlbumStorage';
import { StructuredPlace } from '@/lib/chatKnowledgeEngine';
import { detectBrowserGps } from '@/lib/userLocation';

interface MyMemoriesViewProps {
  allMemories: MemoryMediaItem[];
  allPlaces: StructuredPlace[];
  isMr: boolean;
  userId?: string | null;
  onOpenCreateReel: () => void;
  onDownloadMemoryPdf?: (edition: 'personal' | 'public') => void;
}

/**
 * Downscales and compresses an uploaded photo client-side so it saves cleanly in localStorage.
 */
async function compressImageFile(file: File, maxDimension = 1080): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read photo file.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function MyMemoriesView({
  allMemories,
  allPlaces,
  isMr,
  userId,
  onOpenCreateReel,
  onDownloadMemoryPdf,
}: MyMemoriesViewProps) {
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [privacyFilter, setPrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Lightbox modal state
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);
  const [isAiInspectorOpen, setIsAiInspectorOpen] = useState(false);
  const [aiCaptionApplied, setAiCaptionApplied] = useState(false);

  // Native <dialog> Upload modal state
  const uploadDialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadSourceTab, setUploadSourceTab] = useState<'file' | 'url'>('file');
  const [uploadUrl, setUploadUrl] = useState('');
  const [uploadPlaceId, setUploadPlaceId] = useState(allPlaces[0]?.id || '');
  const [uploadLocationName, setUploadLocationName] = useState('');
  const [uploadCoords, setUploadCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadDate, setUploadDate] = useState(new Date().toISOString().slice(0, 10));
  const [uploadVisibility, setUploadVisibility] = useState<MemoryVisibility>(() =>
    getJournalDefaultVisibility(userId)
  );
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);

  // Sync native <dialog> modal open/close & light-dismiss fallback
  useEffect(() => {
    const dialog = uploadDialogRef.current;
    if (!dialog) return;

    if (isUploadOpen) {
      setUploadVisibility(getJournalDefaultVisibility(userId));
      const defaultPlace = allPlaces.find((p) => p.id === uploadPlaceId || p.slug === uploadPlaceId) || allPlaces[0];
      if (defaultPlace && !uploadLocationName) {
        setUploadLocationName(defaultPlace.address ? `${defaultPlace.name}, ${defaultPlace.address.split(',')[0]}` : `${defaultPlace.name}, Pune`);
        setUploadCoords({ lat: defaultPlace.latitude, lng: defaultPlace.longitude });
      }
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Safe guard in jsdom/test environments
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isUploadOpen, userId, allPlaces, uploadPlaceId, uploadLocationName]);

  // Light-dismiss fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = uploadDialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        setIsUploadOpen(false);
      }
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Filtered memories list
  const filteredMemories = useMemo(() => {
    return allMemories.filter((item) => {
      const vis = resolveVisibility(item);
      if (privacyFilter !== 'all' && vis !== privacyFilter) return false;
      if (onlyFavorites && !item.isFavorite) return false;
      if (selectedPlaceId !== 'all' && item.placeId !== selectedPlaceId && item.placeSlug !== selectedPlaceId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCap = item.caption ? item.caption.toLowerCase().includes(q) : false;
        const matchPlace = item.placeName ? item.placeName.toLowerCase().includes(q) : false;
        const matchLoc = item.locationName ? item.locationName.toLowerCase().includes(q) : false;
        if (!matchCap && !matchPlace && !matchLoc) return false;
      }
      return true;
    });
  }, [allMemories, privacyFilter, onlyFavorites, selectedPlaceId, searchQuery]);

  const privacyCounts = useMemo(() => {
    let pub = 0;
    let priv = 0;
    for (const m of allMemories) {
      if (resolveVisibility(m) === 'public') pub++;
      else priv++;
    }
    return { public: pub, private: priv };
  }, [allMemories]);

  const activeLightboxItem = activeLightboxIndex !== null ? filteredMemories[activeLightboxIndex] : null;

  // AI Photo Intelligence analysis
  const activeAiAnalysis = useMemo(() => {
    if (!activeLightboxItem) return null;
    const pName = activeLightboxItem.placeName || 'Pune Landmark';
    const seed = activeLightboxItem.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const score = 92 + (seed % 7);

    const suggestedCaptionEn = `Timeless beauty and quiet heritage at ${pName}. Capturing indelible moments across Maharashtra.`;
    const suggestedCaptionMr = `${pName} येथील शांत आणि समृद्ध वारसा. पुण्याच्या संस्कृतीची एक सुंदर आठवण.`;

    const acts = ['Act 1: Cinematic Hook', 'Act 2: Establishing Frame', 'Act 3: Cultural Immersion', 'Act 4: Hero Climax'];
    const suggestedAct = acts[seed % acts.length];
    const cropAdvice =
      seed % 2 === 0
        ? 'Optimal 9:16 vertical balance; center focus intact'
        : 'Slight top headroom; ideal for lower-third caption placement';

    return {
      score,
      suggestedCaptionEn,
      suggestedCaptionMr,
      suggestedAct,
      cropAdvice,
    };
  }, [activeLightboxItem]);

  const handleApplyAiCaption = () => {
    if (!activeLightboxItem || !activeAiAnalysis) return;
    const cap = isMr ? activeAiAnalysis.suggestedCaptionMr : activeAiAnalysis.suggestedCaptionEn;
    updateMemoryItem(activeLightboxItem.id, { caption: cap }, userId);
    setAiCaptionApplied(true);
    setTimeout(() => setAiCaptionApplied(false), 2500);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadBusy(true);
    try {
      const check = await validateImageFile(file);
      if (!check.valid) {
        setUploadError(check.reason || 'Invalid or unsupported photo file.');
        return;
      }
      const compressed = await compressImageFile(file);
      setUploadUrl(compressed);
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to process this photo file.');
    } finally {
      setUploadBusy(false);
    }
  };

  const handleDetectLocationGps = async () => {
    setGpsLoading(true);
    try {
      const res = await detectBrowserGps();
      if (res.success && res.location) {
        setUploadCoords({ lat: res.location.lat, lng: res.location.lng });
        if (!uploadLocationName.trim()) {
          setUploadLocationName(`GPS ${res.location.lat.toFixed(4)}, ${res.location.lng.toFixed(4)}`);
        }
      }
    } finally {
      setGpsLoading(false);
    }
  };

  const handlePlaceChange = (nextPlaceId: string) => {
    setUploadPlaceId(nextPlaceId);
    const p = allPlaces.find((item) => item.id === nextPlaceId || item.slug === nextPlaceId);
    if (p) {
      setUploadLocationName(p.address ? `${p.name}, ${p.address.split(',')[0]}` : `${p.name}, Pune`);
      setUploadCoords({ lat: p.latitude, lng: p.longitude });
    }
  };

  // Handle saving new photo memory
  const handleSaveUpload = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    if (!uploadUrl.trim()) {
      setUploadError(isMr ? 'कृपया फोटो निवडा किंवा URL प्रविष्ट करा.' : 'Please choose a photo file or enter an image URL.');
      return;
    }
    if (!isSafeImageUrl(uploadUrl.trim())) {
      setUploadError(isMr ? 'असुरक्षित किंवा अवैध इमेज URL.' : 'Unsafe or invalid image URL. Use https:// or upload a JPG/PNG/WebP file.');
      return;
    }

    const selectedPlace = allPlaces.find((p) => p.id === uploadPlaceId || p.slug === uploadPlaceId);
    saveMemoryItem({
      placeId: selectedPlace?.id || uploadPlaceId,
      placeSlug: selectedPlace?.slug,
      placeName: selectedPlace?.name || 'Pune Landmark',
      mediaUrl: uploadUrl.trim(),
      url: uploadUrl.trim(),
      type: 'photo',
      mediaType: 'photo',
      caption: uploadCaption.trim() || undefined,
      visitDate: uploadDate,
      capturedDate: uploadDate,
      locationName:
        uploadLocationName.trim() ||
        (selectedPlace?.address ? `${selectedPlace.name}, ${selectedPlace.address.split(',')[0]}` : `${selectedPlace?.name || 'Pune'}, Maharashtra`),
      latitude: uploadCoords?.lat ?? selectedPlace?.latitude,
      longitude: uploadCoords?.lng ?? selectedPlace?.longitude,
      visibility: uploadVisibility,
      isPublic: uploadVisibility === 'public',
      userId: userId || undefined,
    });

    setUploadUrl('');
    setUploadCaption('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsUploadOpen(false);
  };

  const handleNextPhoto = () => {
    if (activeLightboxIndex === null) return;
    setActiveLightboxIndex(activeLightboxIndex < filteredMemories.length - 1 ? activeLightboxIndex + 1 : 0);
  };

  const handlePrevPhoto = () => {
    if (activeLightboxIndex === null) return;
    setActiveLightboxIndex(activeLightboxIndex > 0 ? activeLightboxIndex - 1 : filteredMemories.length - 1);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%' }}>
      {/* Top Header & Actions Bar */}
      <div
        style={{
          background: 'var(--card)',
          borderRadius: 20,
          border: '1px solid var(--border)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0, color: 'var(--ink)' }}>
              {isMr ? 'माझ्या आठवणी (Photo Journal)' : 'Photo Memories (Personal Journal)'}
            </h2>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              {isMr
                ? `एकूण ${allMemories.length} आठवणी (${privacyCounts.public} सार्वजनिक • ${privacyCounts.private} खाजगी)`
                : `${allMemories.length} captured moments • ${privacyCounts.public} Public, ${privacyCounts.private} Private`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {onDownloadMemoryPdf && (
              <button
                type="button"
                onClick={() => onDownloadMemoryPdf(privacyFilter === 'public' ? 'public' : 'personal')}
                style={{
                  padding: '9px 14px',
                  borderRadius: 12,
                  background: 'var(--surface-secondary)',
                  color: 'var(--ink)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <FileDown size={15} color="#059669" />
                <span>{isMr ? 'आठवणी PDF' : 'Memory PDF'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              style={{
                padding: '9px 18px',
                borderRadius: 12,
                background: '#ea580c',
                color: '#ffffff',
                border: 'none',
                fontSize: 13,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(234, 88, 12, 0.3)',
              }}
            >
              <Plus size={16} />
              <span>{isMr ? 'फोटो आठवण जोडा' : 'Add Photo Memory'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Privacy Filter Pills */}
          <div
            style={{
              display: 'inline-flex',
              padding: 3,
              borderRadius: 10,
              background: 'var(--surface-secondary)',
              border: '1px solid var(--border)',
              gap: 3,
            }}
            role="group"
            aria-label="Filter memories by privacy"
          >
            {[
              { key: 'all', labelEn: 'All', labelMr: 'सर्व' },
              { key: 'public', labelEn: `Public (${privacyCounts.public})`, labelMr: `सार्वजनिक (${privacyCounts.public})` },
              { key: 'private', labelEn: `Private (${privacyCounts.private})`, labelMr: `खाजगी (${privacyCounts.private})` },
            ].map((pf) => (
              <button
                key={pf.key}
                type="button"
                onClick={() => setPrivacyFilter(pf.key as any)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: 0,
                  fontSize: 12,
                  fontWeight: privacyFilter === pf.key ? 700 : 500,
                  background: privacyFilter === pf.key ? 'var(--card)' : 'transparent',
                  color: privacyFilter === pf.key ? 'var(--primary)' : 'var(--muted)',
                  cursor: 'pointer',
                  boxShadow: privacyFilter === pf.key ? 'var(--shadow-sm)' : 'none',
                }}
              >
                {isMr ? pf.labelMr : pf.labelEn}
              </button>
            ))}
          </div>

          {/* Destination Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={15} color="var(--muted)" />
            <select
              aria-label="Filter memories by destination"
              value={selectedPlaceId}
              onChange={(e) => setSelectedPlaceId(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                fontSize: 13,
                color: 'var(--ink)',
                background: 'var(--input)',
                outline: 'none',
                maxWidth: 200,
              }}
            >
              <option value="all">{isMr ? 'सर्व ठिकाणे' : 'All Destinations'}</option>
              {allPlaces.map((p) => (
                <option key={p.id} value={p.id}>
                  {isMr && p.name_mr ? p.name_mr : p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Favorites Only Toggle */}
          <button
            type="button"
            onClick={() => setOnlyFavorites(!onlyFavorites)}
            style={{
              padding: '7px 14px',
              borderRadius: 10,
              border: onlyFavorites ? '1px solid #ef4444' : '1px solid var(--border)',
              backgroundColor: onlyFavorites ? 'rgba(239, 68, 68, 0.12)' : 'var(--card)',
              color: onlyFavorites ? '#ef4444' : 'var(--ink-secondary)',
              fontSize: 13,
              fontWeight: onlyFavorites ? 700 : 500,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Heart size={14} fill={onlyFavorites ? '#ef4444' : 'none'} color="#ef4444" />
            <span>{isMr ? 'आवडते' : 'Favorites'}</span>
          </button>

          {/* Search bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface-secondary)',
              marginLeft: 'auto',
            }}
          >
            <Search size={14} color="var(--muted)" />
            <input
              type="text"
              placeholder={isMr ? 'कॅप्शन / ठिकाण शोधा…' : 'Search location or note…'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                fontSize: 12.5,
                color: 'var(--ink)',
                width: 155,
              }}
            />
          </div>
        </div>
      </div>

      {/* Memories Photo Gallery Grid */}
      {filteredMemories.length === 0 ? (
        <div
          style={{
            padding: '50px 24px',
            borderRadius: 20,
            background: 'var(--card)',
            border: '1px dashed var(--border)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Camera size={36} color="var(--muted)" />
          <h3 style={{ margin: 0, fontSize: 16, color: 'var(--ink)' }}>
            {isMr ? 'कोणत्याही फोटो आठवणी सापडल्या नाहीत' : 'No photo memories match this filter'}
          </h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
            {isMr
              ? 'तारीख, ठिकाण आणि गोपनीयता सेटिंगसह तुमचे प्रवासाचे फोटो जतन करा.'
              : 'Upload travel photos tagged with date, Pune location coordinates, and privacy control.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              style={{
                padding: '9px 18px',
                borderRadius: 10,
                background: '#ea580c',
                color: '#ffffff',
                border: 'none',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isMr ? '+ फोटो आठवण जोडा' : '+ Add Photo Memory'}
            </button>
            <button
              type="button"
              onClick={onOpenCreateReel}
              style={{
                padding: '9px 18px',
                borderRadius: 10,
                background: 'var(--surface-secondary)',
                color: 'var(--ink)',
                border: '1px solid var(--border)',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isMr ? 'रील स्टुडिओ उघडा' : 'Open Reel Studio'}
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
            gap: 16,
          }}
        >
          {filteredMemories.map((item, idx) => {
            const vis = resolveVisibility(item);
            const imgSrc = item.mediaUrl || item.url || '/images/places/shaniwar-wada.jpg';
            const displayDate = item.capturedDate || item.visitDate || item.uploadedAt.slice(0, 10);
            const displayLocation =
              item.locationName ||
              item.placeName ||
              (typeof item.latitude === 'number' ? `${item.latitude.toFixed(3)}, ${item.longitude?.toFixed(3)}` : 'Pune');

            return (
              <div
                key={item.id}
                onClick={() => setActiveLightboxIndex(idx)}
                style={{
                  borderRadius: 16,
                  overflow: 'hidden',
                  backgroundColor: '#0f172a',
                  position: 'relative',
                  height: 260,
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-md)',
                  border: '1px solid var(--border)',
                  transition: 'transform 0.18s ease',
                }}
              >
                <img
                  src={imgSrc}
                  alt={item.caption || item.placeName || 'Memory'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  loading="lazy"
                />

                {/* Top Right Action Buttons: Privacy Toggle & Heart Favorite */}
                <div
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    zIndex: 4,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <button
                    type="button"
                    title={
                      vis === 'public'
                        ? isMr
                          ? 'सार्वजनिक (खाजगी करण्यासाठी क्लिक करा)'
                          : 'Public memory — click to make Private'
                        : isMr
                        ? 'खाजगी (सार्वजनिक करण्यासाठी क्लिक करा)'
                        : 'Private memory — click to make Public'
                    }
                    aria-label={vis === 'public' ? 'Set memory private' : 'Set memory public'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMemoryVisibility(item.id, vis === 'public' ? 'private' : 'public', userId);
                    }}
                    style={{
                      height: 30,
                      padding: '0 9px',
                      borderRadius: 15,
                      backgroundColor: vis === 'public' ? 'rgba(5, 150, 105, 0.88)' : 'rgba(15, 23, 42, 0.82)',
                      backdropFilter: 'blur(4px)',
                      border: '1px solid rgba(255,255,255,0.22)',
                      color: '#ffffff',
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      cursor: 'pointer',
                    }}
                  >
                    {vis === 'public' ? <Globe size={11} /> : <Lock size={11} />}
                    <span>{vis === 'public' ? (isMr ? 'सार्वजनिक' : 'Public') : (isMr ? 'खाजगी' : 'Private')}</span>
                  </button>

                  <button
                    type="button"
                    aria-label={item.isFavorite ? 'Remove favorite' : 'Favorite memory'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavoriteMemory(item.id, userId);
                    }}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: 'rgba(0,0,0,0.55)',
                      backdropFilter: 'blur(4px)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Heart
                      size={15}
                      color={item.isFavorite ? '#ef4444' : '#ffffff'}
                      fill={item.isFavorite ? '#ef4444' : 'none'}
                    />
                  </button>
                </div>

                {/* Place Name Tag */}
                {item.placeName && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      zIndex: 4,
                      padding: '4px 9px',
                      borderRadius: 8,
                      background: 'rgba(15, 23, 42, 0.8)',
                      backdropFilter: 'blur(4px)',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 700,
                      maxWidth: '52%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.placeName}
                  </div>
                )}

                {/* Caption, Date & Location Overlay */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to top, rgba(2, 6, 23, 0.9) 0%, rgba(2, 6, 23, 0.25) 45%, transparent 70%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    padding: 12,
                    color: '#ffffff',
                  }}
                >
                  {item.caption && (
                    <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>
                      {item.caption}
                    </span>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11, color: '#cbd5e1', marginTop: 5 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={11} />
                      <span>{displayDate}</span>
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '58%',
                      }}
                    >
                      <MapPin size={11} color="#fb923c" />
                      <span>{displayLocation}</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Native Accessible Light-Dismiss <dialog> for Adding Photo Memory */}
      <dialog
        ref={uploadDialogRef}
        closedby="any"
        aria-labelledby="add-memory-dialog-title"
        onClose={() => setIsUploadOpen(false)}
        style={{
          margin: 'auto',
          width: 'min(94vw, 520px)',
          maxHeight: '92vh',
          borderRadius: 20,
          border: '1px solid var(--border)',
          background: 'var(--card)',
          color: 'var(--ink)',
          padding: 0,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        <form onSubmit={handleSaveUpload} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', maxHeight: '90vh' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
            <h3 id="add-memory-dialog-title" style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
              {isMr ? 'नवीन फोटो आठवण जतन करा' : 'Add Travel Photo Memory'}
            </h3>
            <button
              type="button"
              onClick={() => setIsUploadOpen(false)}
              aria-label="Close"
              style={{ border: 'none', background: 'var(--surface-secondary)', borderRadius: 8, width: 32, height: 32, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--ink)' }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Photo Source Switcher: Device File Upload vs URL */}
          <div style={{ display: 'flex', gap: 6, background: 'var(--surface-secondary)', padding: 4, borderRadius: 10 }}>
            <button
              type="button"
              onClick={() => setUploadSourceTab('file')}
              style={{
                flex: 1,
                padding: '7px 10px',
                borderRadius: 8,
                border: 0,
                fontSize: 12.5,
                fontWeight: 700,
                background: uploadSourceTab === 'file' ? 'var(--card)' : 'transparent',
                color: uploadSourceTab === 'file' ? 'var(--primary)' : 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              {isMr ? '📷 डिव्हाइसमधून फोटो निवडा' : '📷 Upload Photo File'}
            </button>
            <button
              type="button"
              onClick={() => setUploadSourceTab('url')}
              style={{
                flex: 1,
                padding: '7px 10px',
                borderRadius: 8,
                border: 0,
                fontSize: 12.5,
                fontWeight: 700,
                background: uploadSourceTab === 'url' ? 'var(--card)' : 'transparent',
                color: uploadSourceTab === 'url' ? 'var(--primary)' : 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              {isMr ? '🔗 फोटो लिंक पेस्ट करा' : '🔗 Paste Image URL'}
            </button>
          </div>

          {uploadSourceTab === 'file' ? (
            <div>
              <label
                htmlFor="memory-photo-file-input"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '18px 14px',
                  borderRadius: 14,
                  border: '2px dashed var(--border)',
                  background: 'var(--surface-secondary)',
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              >
                <Upload size={22} color="#ea580c" />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                  {uploadBusy
                    ? isMr ? 'फोटो तयार होत आहे…' : 'Optimizing photo…'
                    : isMr ? 'फोटो अपलोड करण्यासाठी क्लिक करा (JPG / PNG / WebP)' : 'Click to choose a photo from your device'}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {isMr ? 'स्वयंचलित कॉम्प्रेशनसह सुरक्षितपणे साठवले जाईल' : 'Auto-compressed client-side for instant offline & PDF access'}
                </span>
                <input
                  ref={fileInputRef}
                  id="memory-photo-file-input"
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelected}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          ) : (
            <div>
              <label htmlFor="memory-photo-url-input" style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
                {isMr ? 'फोटो लिंक (URL)' : 'Photo Image URL'}
              </label>
              <input
                id="memory-photo-url-input"
                type="text"
                placeholder="https://... or /images/places/..."
                value={uploadUrl}
                onChange={(e) => setUploadUrl(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--input)',
                  color: 'var(--ink)',
                  fontSize: 13.5,
                }}
              />
            </div>
          )}

          {/* Live Preview */}
          {uploadUrl && (
            <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', maxHeight: 160, display: 'flex', justifyContent: 'center', background: '#0f172a' }}>
              <img src={uploadUrl} alt="Upload preview" style={{ maxHeight: 160, width: '100%', objectFit: 'cover' }} />
            </div>
          )}

          {/* Destination & Date */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 10 }}>
            <div>
              <label htmlFor="memory-place-select" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
                {isMr ? 'पुण्यातील ठिकाण' : 'Destination'}
              </label>
              <select
                id="memory-place-select"
                value={uploadPlaceId}
                onChange={(e) => handlePlaceChange(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  fontSize: 13,
                  background: 'var(--input)',
                  color: 'var(--ink)',
                }}
              >
                {allPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isMr && p.name_mr ? p.name_mr : p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="memory-date-input" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
                {isMr ? 'तारीख' : 'Date Taken'}
              </label>
              <input
                id="memory-date-input"
                type="date"
                value={uploadDate}
                onChange={(e) => setUploadDate(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  fontSize: 13,
                  background: 'var(--input)',
                  color: 'var(--ink)',
                }}
              />
            </div>
          </div>

          {/* Location Tag + GPS Coordinates */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label htmlFor="memory-location-input" style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                {isMr ? 'स्थान / परिसर (Location Tag)' : 'Location & Area Tag'}
              </label>
              <button
                type="button"
                onClick={handleDetectLocationGps}
                disabled={gpsLoading}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'var(--primary)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Navigation size={11} />
                <span>{gpsLoading ? 'Locating…' : isMr ? 'GPS स्थान मिळवा' : 'Tag Current GPS'}</span>
              </button>
            </div>
            <input
              id="memory-location-input"
              type="text"
              placeholder="e.g. Kalyan Darwaza, Sinhagad Fort"
              value={uploadLocationName}
              onChange={(e) => setUploadLocationName(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--input)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
            {uploadCoords && (
              <span style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginTop: 3 }}>
                Coordinates: {uploadCoords.lat.toFixed(4)}° N, {uploadCoords.lng.toFixed(4)}° E
              </span>
            )}
          </div>

          {/* Caption */}
          <div>
            <label htmlFor="memory-caption-input" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
              {isMr ? 'प्रवास नोंद / कॅप्शन' : 'Memory Caption / Note'}
            </label>
            <input
              id="memory-caption-input"
              type="text"
              placeholder={isMr ? 'उदा. सकाळच्या धुक्यातील सिंहगडाचे सौंदर्य' : 'e.g., Sunrise trek above the clouds at Sinhagad'}
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--input)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
          </div>

          {/* Privacy Visibility Selector */}
          <div>
            <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 6 }}>
              {isMr ? 'गोपनीयता नियंत्रण (Privacy Control)' : 'Memory Privacy Setting'}
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                onClick={() => setUploadVisibility('private')}
                style={{
                  padding: '9px 10px',
                  borderRadius: 10,
                  border: uploadVisibility === 'private' ? '2px solid #ea580c' : '1px solid var(--border)',
                  background: uploadVisibility === 'private' ? 'rgba(234, 88, 12, 0.12)' : 'var(--surface-secondary)',
                  color: uploadVisibility === 'private' ? '#ea580c' : 'var(--ink)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Lock size={14} />
                <span>{isMr ? 'खाजगी (फक्त मी)' : 'Private (Only Me)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setUploadVisibility('public')}
                style={{
                  padding: '9px 10px',
                  borderRadius: 10,
                  border: uploadVisibility === 'public' ? '2px solid #059669' : '1px solid var(--border)',
                  background: uploadVisibility === 'public' ? 'rgba(5, 150, 105, 0.12)' : 'var(--surface-secondary)',
                  color: uploadVisibility === 'public' ? '#059669' : 'var(--ink)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Globe size={14} />
                <span>{isMr ? 'सार्वजनिक (शेअर करण्यायोग्य)' : 'Public (Shareable)'}</span>
              </button>
            </div>
          </div>

          {uploadError && (
            <p className="note err" role="alert" style={{ margin: 0, padding: '8px 12px', fontSize: 12.5 }}>
              {uploadError}
            </p>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
            <button
              type="button"
              onClick={() => setIsUploadOpen(false)}
              style={{
                padding: '9px 16px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'transparent',
                color: 'var(--muted)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {isMr ? 'रद्द करा' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={uploadBusy}
              style={{
                padding: '9px 20px',
                borderRadius: 10,
                border: 'none',
                background: '#ea580c',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isMr ? 'आठवण जतन करा' : 'Save Memory'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Fullscreen Lightbox Modal */}
      {activeLightboxItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.92)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          {/* Top Controls */}
          <div
            style={{
              position: 'absolute',
              top: 20,
              left: 24,
              right: 24,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              color: '#ffffff',
            }}
          >
            <div>
              <strong style={{ fontSize: 16 }}>{activeLightboxItem.placeName || 'Pune Memory'}</strong>
              <span style={{ fontSize: 12, color: '#94a3b8', display: 'block' }}>
                {activeLightboxItem.capturedDate || activeLightboxItem.visitDate}
                {activeLightboxItem.locationName ? ` • ${activeLightboxItem.locationName}` : ''}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  const next = resolveVisibility(activeLightboxItem) === 'public' ? 'private' : 'public';
                  setMemoryVisibility(activeLightboxItem.id, next, userId);
                }}
                style={{
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  background: resolveVisibility(activeLightboxItem) === 'public' ? 'rgba(5, 150, 105, 0.7)' : 'rgba(255, 255, 255, 0.1)',
                  padding: '6px 12px',
                  borderRadius: 10,
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {resolveVisibility(activeLightboxItem) === 'public' ? <Globe size={14} /> : <Lock size={14} />}
                <span>
                  {resolveVisibility(activeLightboxItem) === 'public'
                    ? isMr ? 'सार्वजनिक' : 'Public'
                    : isMr ? 'खाजगी' : 'Private'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsAiInspectorOpen(!isAiInspectorOpen)}
                style={{
                  border: isAiInspectorOpen ? '1px solid #c084fc' : '1px solid rgba(255, 255, 255, 0.25)',
                  background: isAiInspectorOpen ? 'rgba(124, 58, 237, 0.4)' : 'rgba(255, 255, 255, 0.1)',
                  padding: '6px 12px',
                  borderRadius: 10,
                  color: '#ffffff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkles size={15} color="#c084fc" />
                <span>{isMr ? 'AI फोटो विश्लेषण' : 'AI Photo Intel'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFavoriteMemory(activeLightboxItem.id, userId)}
                style={{ border: 'none', background: 'transparent', color: '#ffffff', cursor: 'pointer' }}
              >
                <Heart
                  size={20}
                  color={activeLightboxItem.isFavorite ? '#ef4444' : '#ffffff'}
                  fill={activeLightboxItem.isFavorite ? '#ef4444' : 'none'}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  deleteMemoryItem(activeLightboxItem.id, userId);
                  setActiveLightboxIndex(null);
                }}
                style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer' }}
              >
                <Trash2 size={20} />
              </button>

              <button
                type="button"
                onClick={() => setActiveLightboxIndex(null)}
                style={{ border: 'none', background: 'transparent', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={24} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrevPhoto}
            style={{
              position: 'absolute',
              left: 20,
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronLeft size={24} />
          </button>

          <div style={{ maxWidth: '85vw', maxHeight: '75vh', display: 'flex', justifyContent: 'center' }}>
            <img
              src={activeLightboxItem.mediaUrl || activeLightboxItem.url}
              alt={activeLightboxItem.caption || 'Memory'}
              style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 8 }}
            />
          </div>

          <button
            type="button"
            onClick={handleNextPhoto}
            style={{
              position: 'absolute',
              right: 20,
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronRight size={24} />
          </button>

          {/* AI Photo Intelligence Inspector Panel */}
          {isAiInspectorOpen && activeAiAnalysis && (
            <div
              style={{
                position: 'absolute',
                bottom: 80,
                maxWidth: 480,
                width: '90%',
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                backdropFilter: 'blur(12px)',
                borderRadius: 18,
                border: '1.5px solid #a855f7',
                padding: '16px 20px',
                color: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                boxShadow: '0 16px 36px rgba(0, 0, 0, 0.6)',
                zIndex: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={18} color="#c084fc" />
                  <strong style={{ fontSize: 13.5, color: '#f3e8ff' }}>
                    {isMr ? 'AI फोटो गुणवत्ता व रील विश्लेषण' : 'AI Photo Intelligence & Reel Curation'}
                  </strong>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 8, background: '#059669', color: '#ffffff' }}>
                  Score: {activeAiAnalysis.score}/100
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: '#cbd5e1' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span style={{ color: '#c084fc', fontWeight: 700 }}>9:16 Crop:</span>
                  <span>{activeAiAnalysis.cropAdvice}</span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span style={{ color: '#c084fc', fontWeight: 700 }}>Reel Placement:</span>
                  <span style={{ color: '#fcd34d', fontWeight: 600 }}>{activeAiAnalysis.suggestedAct}</span>
                </div>
              </div>

              <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.15)' }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: '#c084fc', display: 'block', marginBottom: 4 }}>
                  {isMr ? 'AI सुचवलेले कॅप्शन' : 'AI Suggested Caption'}
                </span>
                <p style={{ margin: 0, fontSize: 12.5, color: '#f8fafc', lineHeight: 1.4, fontStyle: 'italic' }}>
                  {isMr ? activeAiAnalysis.suggestedCaptionMr : activeAiAnalysis.suggestedCaptionEn}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                {aiCaptionApplied ? (
                  <span style={{ fontSize: 12, color: '#34d399', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Check size={14} /> {isMr ? 'कॅप्शन लागू झाले!' : 'Caption Applied!'}
                  </span>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={handleApplyAiCaption}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    background: '#a855f7',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Wand2 size={13} />
                  <span>{isMr ? 'हे कॅप्शन फोटोला जोडा' : 'Apply AI Caption'}</span>
                </button>
              </div>
            </div>
          )}

          {activeLightboxItem.caption && (
            <div
              style={{
                position: 'absolute',
                bottom: 24,
                padding: '8px 16px',
                borderRadius: 20,
                backgroundColor: 'rgba(15, 23, 42, 0.8)',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {activeLightboxItem.caption}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
