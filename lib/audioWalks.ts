import audioWalksJson from '@/data/heritage_audio_walks.json';

export interface AudioWalkSource {
  name: string;
  url: string;
}

export interface HeritageAudioWalk {
  slug: string;
  titleEn: string;
  titleMr: string;
  status: 'draft' | 'verified';
  estimatedDurationSec: number;
  audioFiles: {
    en: string;
    mr: string;
    hasRecordedEn: boolean;
    hasRecordedMr: boolean;
  };
  scriptEn: string;
  scriptMr: string;
  sources: AudioWalkSource[];
}

const WALKS = audioWalksJson as HeritageAudioWalk[];

export function getAllAudioWalks(): HeritageAudioWalk[] {
  return WALKS;
}

export function getAudioWalkBySlug(slug?: string | null): HeritageAudioWalk | null {
  if (!slug) return null;
  const clean = slug.toLowerCase().trim();
  return WALKS.find((w) => w.slug === clean) ?? null;
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}
