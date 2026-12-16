import placesCatalog from '@/data/pune_places_106.json';
import type { LayoutVariant, MotifType, PlaceTheme, TypePairing } from './types';

export const LAYOUT_VARIANTS: LayoutVariant[] = [
  'postcard-tilt',
  'archival-stamp',
  'polaroid-strip',
  'editorial-split',
  'monument-frame',
  'botanical-journal',
];

export const MOTIF_TYPES: MotifType[] = [
  'fort-wall',
  'temple-spire',
  'waves',
  'leaves',
  'arches',
  'compass-rose',
  'pillar',
  'mountain-ridge',
];

export const TYPE_PAIRINGS: TypePairing[] = [
  'serif-sans',
  'display-mono',
  'classic-humanist',
  'editorial-slab',
];

const CURATED_PALETTES = [
  { paper: '#F6F1E7', ink: '#1F1A14', accent: '#B45309', muted: '#6B5E4E', border: '#D6C7B2' }, // Sahyadri ochre
  { paper: '#FAF5EE', ink: '#1C1917', accent: '#991B1B', muted: '#57534E', border: '#E7D8C9' }, // Peshwa crimson
  { paper: '#FFFBEB', ink: '#291D0E', accent: '#D97706', muted: '#785A3A', border: '#FDE68A' }, // Marigold gold
  { paper: '#F4F7F5', ink: '#13201A', accent: '#047857', muted: '#4B6358', border: '#C6DDD1' }, // Lawn emerald
  { paper: '#F1F2F4', ink: '#18181B', accent: '#475569', muted: '#52525B', border: '#CBD5E1' }, // Deccan basalt
  { paper: '#F0F6FA', ink: '#0F172A', accent: '#0369A1', muted: '#475569', border: '#BAE6FD' }, // Reservoir cerulean
  { paper: '#FDF4F5', ink: '#2B1217', accent: '#BE123C', muted: '#6E454E', border: '#FECDD3' }, // Rose heritage
  { paper: '#F5F3FF', ink: '#1E1B4B', accent: '#6D28D9', muted: '#5B5582', border: '#DDD6FE' }, // Twilight plum
  { paper: '#ECFDF5', ink: '#064E3B', accent: '#0F766E', muted: '#3B6E63', border: '#A7F3D0' }, // Monsoon teal
  { paper: '#FEFCE8', ink: '#27230F', accent: '#A16207', muted: '#6D6538', border: '#FEF08A' }, // Sandstone amber
  { paper: '#F8FAFC', ink: '#0F172A', accent: '#1D4ED8', muted: '#475569', border: '#BFDBFE' }, // Sky indigo
  { paper: '#FAF7F5', ink: '#29201B', accent: '#9A3412', muted: '#6B564B', border: '#FED7AA' }, // Terracotta clay
];

/**
 * Approved 6 sample place themes.
 */
export const SAMPLE_SIX_PLACE_THEMES: PlaceTheme[] = [
  {
    slug: 'sinhagad-fort',
    name: "Sinhagad Fort (Lion's Fort)",
    category: 'forts',
    layoutVariant: 'monument-frame',
    palette: CURATED_PALETTES[0],
    typePairing: 'display-mono',
    motif: 'fort-wall',
    caption: 'Sahyadri ridge stronghold overlooking Pune since the Maratha era.',
  },
  {
    slug: 'shaniwar-wada',
    name: 'Shaniwar Wada',
    category: 'heritage',
    layoutVariant: 'archival-stamp',
    palette: CURATED_PALETTES[1],
    typePairing: 'serif-sans',
    motif: 'arches',
    caption: '18th-century Peshwa citadel in the historic heart of Kasba Peth.',
  },
  {
    slug: 'shreemant-dagdusheth-halwai-ganpati',
    name: 'Shreemant Dagdusheth Halwai Ganpati',
    category: 'temples',
    layoutVariant: 'postcard-tilt',
    palette: CURATED_PALETTES[2],
    typePairing: 'classic-humanist',
    motif: 'temple-spire',
    caption: 'Beloved Budhwar Peth shrine glowing with marigold & devotion.',
  },
  {
    slug: 'aga-khan-palace',
    name: 'Aga Khan Palace',
    category: 'heritage',
    layoutVariant: 'editorial-split',
    palette: CURATED_PALETTES[3],
    typePairing: 'editorial-slab',
    motif: 'pillar',
    caption: 'Italianate arches & quiet memorial gardens along the Mula-Mutha.',
  },
  {
    slug: 'pataleshwar-cave-temple',
    name: 'Pataleshwar Cave Temple',
    category: 'caves',
    layoutVariant: 'polaroid-strip',
    palette: CURATED_PALETTES[4],
    typePairing: 'display-mono',
    motif: 'mountain-ridge',
    caption: '8th-century Rashtrakuta rock-cut sanctuary carved from single basalt.',
  },
  {
    slug: 'khadakwasla-dam',
    name: 'Khadakwasla Dam',
    category: 'nature',
    layoutVariant: 'botanical-journal',
    palette: CURATED_PALETTES[5],
    typePairing: 'classic-humanist',
    motif: 'waves',
    caption: 'Breezy Mutha reservoir road leading toward Sinhagad foothills.',
  },
];

function preferredMotifForCategory(category: string): MotifType {
  const c = category.toLowerCase();
  if (c.includes('fort')) return 'fort-wall';
  if (c.includes('temple') || c.includes('shrine')) return 'temple-spire';
  if (c.includes('lake') || c.includes('dam') || c.includes('water')) return 'waves';
  if (c.includes('nature') || c.includes('garden') || c.includes('park') || c.includes('tekdi')) return 'leaves';
  if (c.includes('cave') || c.includes('hill') || c.includes('ghat')) return 'mountain-ridge';
  if (c.includes('museum')) return 'pillar';
  if (c.includes('food') || c.includes('culinary')) return 'compass-rose';
  return 'arches';
}

function buildCaptionFromPlace(place: { name: string; address?: string; description?: string; category_slug?: string }): string {
  if (place.description) {
    const firstSentence = place.description.split(/[.!?]/)[0]?.trim() || '';
    if (firstSentence.length >= 20 && firstSentence.length <= 92) {
      return `${firstSentence}.`;
    }
    if (firstSentence.length > 92) {
      return `${firstSentence.slice(0, 88).replace(/\s+\S*$/, '')}…`;
    }
  }
  return place.address ? `Captured in ${place.address}.` : `Pune memory from ${place.name}.`;
}

export function themeSignature(t: Pick<PlaceTheme, 'layoutVariant' | 'typePairing' | 'motif' | 'palette'>): string {
  return `${t.layoutVariant}|${t.palette.accent}|${t.typePairing}|${t.motif}`;
}

function buildAllPlaceThemes(): PlaceTheme[] {
  const approvedBySlug = new Map(SAMPLE_SIX_PLACE_THEMES.map((t) => [t.slug, t]));
  const usedSignatures = new Set<string>(SAMPLE_SIX_PLACE_THEMES.map(themeSignature));
  const result: PlaceTheme[] = [];

  for (let idx = 0; idx < placesCatalog.length; idx++) {
    const raw = placesCatalog[idx] as any;
    const slug: string = raw.slug;
    const approved = approvedBySlug.get(slug);
    if (approved) {
      result.push(approved);
      continue;
    }

    const category = String(raw.category_slug || raw.category || 'heritage');
    const baseMotif = preferredMotifForCategory(category);
    const motifStart = MOTIF_TYPES.indexOf(baseMotif);

    let chosen: PlaceTheme | null = null;
    // Iterate deterministically across palette -> layout -> typePairing -> motif until unique
    outer: for (let pOff = 0; pOff < CURATED_PALETTES.length; pOff++) {
      const palette = CURATED_PALETTES[(idx + pOff) % CURATED_PALETTES.length];
      for (let lOff = 0; lOff < LAYOUT_VARIANTS.length; lOff++) {
        const layoutVariant = LAYOUT_VARIANTS[(idx + lOff) % LAYOUT_VARIANTS.length];
        for (let tOff = 0; tOff < TYPE_PAIRINGS.length; tOff++) {
          const typePairing = TYPE_PAIRINGS[(idx + tOff) % TYPE_PAIRINGS.length];
          for (let mOff = 0; mOff < MOTIF_TYPES.length; mOff++) {
            const motif = MOTIF_TYPES[(Math.max(0, motifStart) + mOff) % MOTIF_TYPES.length];
            const candidate: PlaceTheme = {
              slug,
              name: raw.name,
              category,
              layoutVariant,
              palette,
              typePairing,
              motif,
              caption: buildCaptionFromPlace(raw),
            };
            const sig = themeSignature(candidate);
            if (!usedSignatures.has(sig)) {
              usedSignatures.add(sig);
              chosen = candidate;
              break outer;
            }
          }
        }
      }
    }

    if (chosen) {
      result.push(chosen);
    }
  }

  return result;
}

export const ALL_PLACE_THEMES: PlaceTheme[] = buildAllPlaceThemes();
const THEME_MAP = new Map(ALL_PLACE_THEMES.map((t) => [t.slug, t]));

export function getPlaceTheme(slug: string): PlaceTheme {
  return THEME_MAP.get(slug) || SAMPLE_SIX_PLACE_THEMES[0];
}
