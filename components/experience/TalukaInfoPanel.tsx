'use client';

/* eslint-disable @next/next/no-img-element */
import React from 'react';
import Link from 'next/link';
import {
  X,
  ArrowLeft,
  Compass,
  MapPin,
  Sparkles,
  Waves,
  Mountain,
  Trees,
  Film,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { EnrichedTalukaDetails } from '@/lib/experience/talukaShowcaseData';
import { ExperiencePlace } from '@/lib/experience/types';

interface TalukaInfoPanelProps {
  details: EnrichedTalukaDetails | null;
  onClose: () => void;
  onSelectPlace: (place: ExperiencePlace) => void;
  lang?: string;
}

export default function TalukaInfoPanel({
  details,
  onClose,
  onSelectPlace,
  lang = 'en',
}: TalukaInfoPanelProps) {
  if (!details) return null;

  const isMr = lang === 'mr';
  const { taluka, geo, destinations, mostVisited, centreOfAttraction } = details;
  const talukaName = isMr ? taluka.nameMr : `${taluka.nameEn} Taluka`;

  return (
    <aside
      aria-label={`${taluka.nameEn} Taluka Information`}
      className="absolute top-14 left-3.5 bottom-4 z-30 w-[min(92vw,410px)] rounded-2xl bg-zinc-950/92 backdrop-blur-xl border border-amber-400/35 shadow-[0_24px_60px_rgba(0,0,0,0.85)] text-white flex flex-col overflow-hidden"
    >
      {/* Top Breadcrumb & Return Header */}
      <div className="px-4 py-3 border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-zinc-900/90 to-zinc-950 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-300 hover:text-amber-200 transition-colors"
          >
            <ArrowLeft size={12} />
            <span>{isMr ? 'पुणे जिल्हा नकाशाकडे परत' : 'Pune District'}</span>
            <span className="text-white/40">→</span>
            <span className="text-white/80 truncate">{isMr ? taluka.nameMr : taluka.nameEn}</span>
          </button>
          <h2 className="text-base font-extrabold text-white tracking-tight truncate mt-0.5">
            {talukaName}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Taluka Panel"
          className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors flex-shrink-0"
        >
          <X size={15} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-5 text-xs">
        {/* A. TALUKA OVERVIEW */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Compass size={13} />
              <span>{isMr ? 'अ. तालुका आढावा' : 'A. Taluka Overview'}</span>
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[10px] font-mono font-bold text-amber-200">
              {destinations.length} {isMr ? 'ठिकाणे' : 'Places'} • {taluka.areaSqKm} km²
            </span>
          </div>

          <p className="text-white/85 leading-relaxed text-[12.5px]">
            {isMr ? taluka.significanceMr : taluka.significanceEn}
          </p>

          <div className="grid grid-cols-1 gap-2 rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div>
              <span className="text-[10px] font-mono uppercase text-white/50 block">
                {isMr ? 'प्रमुख शहरे व गावे' : 'Important Towns'}
              </span>
              <span className="text-white/90 font-semibold">
                {(isMr ? geo.importantTownsMr : geo.importantTownsEn).join(' • ')}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase text-white/50 block">
                {isMr ? 'सांस्कृतिक ओळख' : 'Cultural Identity'}
              </span>
              <span className="text-white/80 leading-relaxed">
                {isMr ? geo.culturalIdentityMr : geo.culturalIdentityEn}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase text-white/50 block">
                {isMr ? 'नैसर्गिक भूरचना' : 'Natural Landscape'}
              </span>
              <span className="text-white/80 leading-relaxed">
                {isMr ? geo.naturalLandscapeMr : geo.naturalLandscapeEn}
              </span>
            </div>
          </div>
        </section>

        {/* B. CENTRE OF ATTRACTION */}
        {centreOfAttraction && (
          <section className="space-y-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>{isMr ? 'ब. प्रमुख आकर्षण केंद्र' : 'B. Centre of Attraction'}</span>
            </h3>

            <div className="rounded-xl overflow-hidden border border-amber-400/40 bg-zinc-900">
              <div className="relative h-36 w-full bg-zinc-800">
                <img
                  src={centreOfAttraction.image_url || '/images/hero-shaniwar-wada.webp'}
                  alt={isMr && centreOfAttraction.name_mr ? centreOfAttraction.name_mr : centreOfAttraction.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-mono font-extrabold uppercase">
                  {isMr ? 'प्रमुख ओळख' : 'Signature Landmark'}
                </span>
                <div className="absolute bottom-2 left-3 right-3">
                  <div className="text-sm font-extrabold text-white leading-tight">
                    {isMr && centreOfAttraction.name_mr ? centreOfAttraction.name_mr : centreOfAttraction.name}
                  </div>
                </div>
              </div>
              <div className="p-3 space-y-2">
                {centreOfAttraction.description && (
                  <p className="text-white/75 text-[12px] leading-relaxed line-clamp-3">
                    {isMr && centreOfAttraction.description_mr
                      ? centreOfAttraction.description_mr
                      : centreOfAttraction.description}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectPlace(centreOfAttraction)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition-colors"
                  >
                    {isMr ? '३डी नकाशात पहा' : 'Explore on 3D Model'}
                  </button>
                  <Link
                    href={`/places/${centreOfAttraction.slug}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors"
                  >
                    <span>{isMr ? 'मार्गदर्शक' : 'Guide'}</span>
                    <ExternalLink size={11} />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* C. MOST VISITED PLACES */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <MapPin size={13} />
              <span>{isMr ? 'क. लोकप्रिय पर्यटन स्थळे' : 'C. Most Visited Places'}</span>
            </h3>
            <span className="text-[10px] font-mono text-white/50">
              {isMr ? 'संपादकीय क्रमवारी' : 'Editorial Popularity List'}
            </span>
          </div>

          {mostVisited.length === 0 ? (
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-white/60 text-xs">
              {isMr
                ? 'या तालुक्यासाठी अद्याप ठिकाणे नोंदवलेली नाहीत.'
                : 'No curated destinations indexed for this taluka yet.'}
            </div>
          ) : (
            <div className="space-y-2">
              {mostVisited.map((place) => (
                <div
                  key={place.slug}
                  className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors"
                >
                  <img
                    src={place.image_url || '/images/hero-shaniwar-wada.webp'}
                    alt={place.name}
                    loading="lazy"
                    className="w-14 h-14 rounded-lg object-cover flex-shrink-0 bg-zinc-800"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-white text-xs truncate">
                      {isMr && place.name_mr ? place.name_mr : place.name}
                    </div>
                    <div className="text-[10px] text-amber-300/90 font-mono uppercase truncate">
                      {place.category}
                    </div>
                    {place.address && (
                      <div className="text-[10.5px] text-white/55 truncate mt-0.5">
                        {place.address}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-400/30 font-bold text-[11px] transition-colors flex-shrink-0"
                  >
                    {isMr ? 'पहा' : 'Explore'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* D. GEOGRAPHICAL HIGHLIGHTS */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Mountain size={13} />
            <span>{isMr ? 'ड. भौगोलिक वैशिष्ट्ये' : 'D. Geographical Highlights'}</span>
          </h3>

          <div className="grid grid-cols-1 gap-2 rounded-xl bg-white/[0.04] border border-white/10 p-3 text-[11.5px]">
            <div className="flex items-start gap-2">
              <Waves size={13} className="text-sky-400 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-white/55 font-semibold">{isMr ? 'नद्या:' : 'Rivers:'} </span>
                <span className="text-white/90">{geo.rivers.join(', ')}</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Mountain size={13} className="text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-white/55 font-semibold">{isMr ? 'डोंगररांगा व घाट:' : 'Ranges & Hills:'} </span>
                <span className="text-white/90">{geo.mountainRanges.join(', ')}</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Waves size={13} className="text-teal-400 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-white/55 font-semibold">{isMr ? 'धरणे व तलाव:' : 'Lakes & Dams:'} </span>
                <span className="text-white/90">{geo.lakesAndDams.join(', ')}</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Trees size={13} className="text-emerald-400 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-white/55 font-semibold">{isMr ? 'वनक्षेत्र:' : 'Forest Areas:'} </span>
                <span className="text-white/90">{geo.forestAreas.join(', ')}</span>
              </div>
            </div>
          </div>
        </section>

        {/* E. STORIES OF THIS LAND (VIDEO SECTION) */}
        <section className="space-y-2 pb-2">
          <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Film size={13} />
            <span>{isMr ? 'ई. या भूमीच्या कथा' : 'Stories of This Land'}</span>
          </h3>

          <div className="rounded-xl overflow-hidden border border-white/15 bg-zinc-900">
            <div className="relative aspect-video w-full bg-zinc-950 flex flex-col items-center justify-center p-4 text-center">
              {centreOfAttraction?.image_url && (
                <img
                  src={centreOfAttraction.image_url}
                  alt={geo.video.titleEn}
                  className="absolute inset-0 w-full h-full object-cover opacity-25"
                />
              )}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-[10px] font-bold uppercase">
                  <Clock size={11} />
                  <span>{isMr ? 'लवकरच व्हिडिओ उपलब्ध होईल' : 'Video coming soon'}</span>
                </span>
                <div className="text-xs font-bold text-white max-w-[280px]">
                  {isMr ? geo.video.titleMr : geo.video.titleEn}
                </div>
              </div>
            </div>
            <div className="p-3 text-[11.5px] text-white/70 leading-relaxed">
              {isMr ? geo.video.descriptionMr : geo.video.descriptionEn}
            </div>
            {mostVisited.length > 0 && (
              <div className="px-3 pb-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300/80 mb-1.5">
                  {isMr ? 'निवडक छायाचित्रे' : 'Curated Taluka Gallery'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {mostVisited.slice(0, 3).map((p) => (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() => onSelectPlace(p)}
                      className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-white/10"
                      title={p.name}
                    >
                      <img
                        src={p.image_url || '/images/hero-shaniwar-wada.webp'}
                        alt={p.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
