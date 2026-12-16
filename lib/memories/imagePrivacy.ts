/**
 * Client-side privacy-preserving image compression & EXIF/GPS metadata stripper.
 * Re-encodes uploaded images through an offscreen HTML5 Canvas (max longest side 2000px),
 * which removes all EXIF, XMP, IPTC, and GPS location tags.
 */

export const MAX_LONGEST_SIDE_PX = 2000;

export interface CompressedUploadResult {
  dataUrl: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  byteSize: number;
}

/**
 * Computes scaled dimensions preserving aspect ratio with longest side <= maxSide.
 */
export function computeConstrainedDimensions(
  width: number,
  height: number,
  maxSide = MAX_LONGEST_SIDE_PX
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1080, height: 1080 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxSide) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Compresses an uploaded File in the browser (<= 2000px longest side) and strips
 * all EXIF/GPS metadata by drawing to a fresh Canvas and exporting clean JPEG.
 */
export async function compressAndStripMetadata(
  file: File,
  quality = 0.86
): Promise<CompressedUploadResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('compressAndStripMetadata must run in a browser environment');
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  if (file.type && !allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('Unsupported image format. Please upload JPG, PNG, or WebP.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode uploaded image.'));
      el.src = objectUrl;
    });

    const dims = computeConstrainedDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dims.width, dims.height);
    ctx.drawImage(img, 0, 0, dims.width, dims.height);

    // Canvas toDataURL creates a brand-new JPEG stream with zero EXIF/GPS tags
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64Len = dataUrl.split(',')[1]?.length || 0;
    const byteSize = Math.floor((base64Len * 3) / 4);

    return {
      dataUrl,
      width: dims.width,
      height: dims.height,
      mimeType: 'image/jpeg',
      byteSize,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
