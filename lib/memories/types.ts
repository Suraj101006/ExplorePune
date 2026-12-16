export type MemoryCategory = 'place' | 'day_trip' | 'monthly' | 'yearly';

export type MemorySizeKey = 'portrait' | 'square' | 'landscape';

export interface MemoryDimensions {
  width: number;
  height: number;
  label: string;
}

export const MEMORY_SIZES: Record<MemorySizeKey, MemoryDimensions> = {
  portrait: { width: 1080, height: 1350, label: 'Portrait (1080×1350)' },
  square: { width: 1080, height: 1080, label: 'Square (1080×1080)' },
  landscape: { width: 1920, height: 1080, label: 'Landscape (1920×1080)' },
};

export interface PhotoCrop {
  x: number; // -1 to 1 normalized pan
  y: number; // -1 to 1 normalized pan
  zoom: number; // 1.0 to 3.0
}

export interface MemoryPhotoRecord {
  id: string;
  user_id: string;
  destination_id: string; // place slug
  visit_date: string; // YYYY-MM-DD in Asia/Kolkata
  storage_path: string;
  data_url: string; // compressed, EXIF-stripped JPEG/WebP
  source_credit?: string;
  crop: PhotoCrop;
  created_at: string;
}

export interface MemoryRenderSettings {
  customTitle?: string;
  customDateText?: string;
  fontChoice: 'editorial' | 'modern' | 'heritage' | 'script';
  accentColor: string;
  paperTone: 'ivory' | 'sand' | 'charcoal' | 'sage';
  selectedPhotoIds?: string[];
  photoCrop: PhotoCrop;
  collageSeed?: number;
}

export interface MemoryRecord {
  id: string;
  user_id: string;
  category: MemoryCategory;
  period_key: string; // e.g. 'sinhagad-fort' | '2026-12-16' | '2026-12' | '2026'
  destination_id: string | null;
  settings: MemoryRenderSettings;
  image_path: string | null;
  updated_at: string;
}

export type LayoutVariant =
  | 'postcard-tilt'
  | 'archival-stamp'
  | 'polaroid-strip'
  | 'editorial-split'
  | 'monument-frame'
  | 'botanical-journal';

export type MotifType =
  | 'fort-wall'
  | 'temple-spire'
  | 'waves'
  | 'leaves'
  | 'arches'
  | 'compass-rose'
  | 'pillar'
  | 'mountain-ridge';

export type TypePairing =
  | 'serif-sans'
  | 'display-mono'
  | 'classic-humanist'
  | 'editorial-slab';

export interface PlaceTheme {
  slug: string;
  name: string;
  category: string;
  layoutVariant: LayoutVariant;
  palette: {
    paper: string;
    ink: string;
    accent: string;
    muted: string;
    border: string;
  };
  typePairing: TypePairing;
  motif: MotifType;
  caption: string;
}
