/**
 * Client & Server File/Media Security Validation
 * Validates image MIME types, extensions, file sizes, magic-byte signatures,
 * safe filenames, and URL schemes to prevent SVG XSS, executable uploads, and path traversal.
 */

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif']);

/**
 * Sanitizes a user-supplied filename to strip path traversal sequences and special characters.
 */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || 'upload';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '');
  return cleaned.slice(0, 120) || 'upload.jpg';
}

/**
 * Validates that a pasted or stored image URL uses a safe scheme (https:, http:, relative /, or safe raster data:image/*).
 * Rejects javascript:, vbscript:, data:text/html, and data:image/svg+xml (XSS risk).
 */
export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Verifies file magic bytes (header signature) for JPEG, PNG, GIF, and WebP.
 * Allows HEIC/HEIF by ftyp box signature. Rejects disguised executables, HTML, or SVG scripts.
 */
export function hasValidImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }

  // GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }

  // HEIC / HEIF ISO BMFF: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return true;

  return false;
}

export interface FileValidationResult {
  valid: boolean;
  safeName: string;
  reason?: string;
}

/**
 * Full image file validation: size, extension, MIME type (excluding SVG), and magic-byte signature.
 */
export async function validateImageFile(
  file: File,
  maxBytes: number = MAX_IMAGE_UPLOAD_BYTES
): Promise<FileValidationResult> {
  const safeName = sanitizeFilename(file.name || 'photo.jpg');
  const ext = (safeName.split('.').pop() || '').toLowerCase();

  if (file.size <= 0) {
    return { valid: false, safeName, reason: 'Selected file is empty.' };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      safeName,
      reason: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
    };
  }
  if (file.type === 'image/svg+xml' || ext === 'svg') {
    return { valid: false, safeName, reason: 'SVG files are blocked for security reasons.' };
  }
  if (file.type && !ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
    return { valid: false, safeName, reason: 'Unsupported image MIME type. Use JPG, PNG, WebP, or HEIC.' };
  }
  if (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return { valid: false, safeName, reason: 'Unsupported file extension. Use .jpg, .png, .webp, or .heic.' };
  }

  try {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    if (!hasValidImageMagicBytes(bytes)) {
      return { valid: false, safeName, reason: 'File signature does not match a valid image format.' };
    }
  } catch {
    return { valid: false, safeName, reason: 'Could not verify file signature.' };
  }

  return { valid: true, safeName };
}
