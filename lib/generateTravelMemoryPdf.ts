import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { DayJourney } from '@/lib/journeyStorage';
import {
  DestinationVisitRecord,
  MemoryMediaItem,
  resolveVisibility,
} from '@/lib/memoryAlbumStorage';
import { StructuredPlace } from '@/lib/chatKnowledgeEngine';

export type TravelMemoryPdfEdition = 'personal' | 'public';

export interface TravelMemoryPdfInput {
  userName?: string;
  userEmail?: string;
  tagline?: string;
  edition?: TravelMemoryPdfEdition;
  isMr?: boolean;
  journeys: DayJourney[];
  visits: DestinationVisitRecord[];
  memories: MemoryMediaItem[];
  visitedPlaces: StructuredPlace[];
}

const C_EMERALD: [number, number, number] = [6, 95, 70];
const C_TERRACOTTA: [number, number, number] = [194, 65, 12];
const C_SLATE_DARK: [number, number, number] = [15, 23, 42];
const C_SLATE_MUTED: [number, number, number] = [71, 85, 105];
const C_BORDER: [number, number, number] = [226, 217, 204];
const C_IVORY: [number, number, number] = [255, 253, 248];
const C_CARD: [number, number, number] = [255, 255, 255];
const C_AMBER_BG: [number, number, number] = [254, 243, 199];
const C_AMBER_INK: [number, number, number] = [146, 64, 14];
const C_GREEN_BG: [number, number, number] = [236, 253, 245];
const C_GREEN_INK: [number, number, number] = [6, 95, 70];

function safePdfText(str?: string | null, fallback = ''): string {
  if (!str) return fallback;
  let text = str;

  const translitMap: [RegExp, string][] = [
    [/शनिवार वाडा/g, 'Shaniwar Wada'],
    [/सिंहगड किल्ला/g, 'Sinhagad Fort'],
    [/सिंहगड/g, 'Sinhagad'],
    [/दगडूशेठ गणपती/g, 'Dagdusheth Ganpati'],
    [/दगडूशेठ/g, 'Dagdusheth'],
    [/आगाखान पॅलेस/g, 'Aga Khan Palace'],
    [/पाताळेश्वर/g, 'Pataleshwar'],
    [/लाल महाल/g, 'Lal Mahal'],
    [/पुणे/g, 'Pune'],
    [/किल्ला/g, 'Fort'],
    [/सह्याद्री/g, 'Sahyadri'],
  ];
  for (const [rx, repl] of translitMap) {
    text = text.replace(rx, repl);
  }

  // Strip non-Latin-1 characters that Helvetica cannot encode cleanly
  const cleaned = text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

async function resolveImageDataUrl(src?: string | null): Promise<string | null> {
  if (!src || typeof window === 'undefined') return null;
  if (src.startsWith('data:image/')) return src;

  try {
    const absUrl = src.startsWith('/') ? `${window.location.origin}${src}` : src;
    const response = await fetch(absUrl, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();

    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function buildTravelMemoryPdfDocument(input: TravelMemoryPdfInput): Promise<jsPDF> {
  const edition: TravelMemoryPdfEdition = input.edition || 'personal';
  const traveler = safePdfText(input.userName, 'Pune Explorer');
  const tagline = safePdfText(input.tagline, 'Sahyadri & Pune Heritage Explorer');

  // Filter records according to selected privacy edition
  const filteredVisits =
    edition === 'public'
      ? input.visits.filter((v) => resolveVisibility(v) === 'public')
      : input.visits;

  const filteredMemories =
    edition === 'public'
      ? input.memories.filter((m) => resolveVisibility(m) === 'public')
      : input.memories;

  const filteredJourneys =
    edition === 'public'
      ? input.journeys.filter((j) => (j.visibility || 'public') !== 'private')
      : input.journeys;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = margin;

  const paintBackground = () => {
    doc.setFillColor(...C_IVORY);
    doc.rect(0, 0, pageW, pageH, 'F');
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 16) {
      doc.addPage();
      paintBackground();
      y = margin;
    }
  };

  paintBackground();

  // =========================================================================
  // 1. COVER HEADER BANNER
  // =========================================================================
  doc.setFillColor(...C_EMERALD);
  doc.roundedRect(margin, y, contentW, 44, 4, 4, 'F');

  // Subtle decorative stripe
  doc.setFillColor(...C_TERRACOTTA);
  doc.rect(margin, y + 40, contentW, 4, 'F');

  doc.setTextColor(167, 243, 208);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    edition === 'public'
      ? 'EXPLORE PUNE • SHAREABLE PUBLIC TRAVEL JOURNAL'
      : 'EXPLORE PUNE • PERSONAL TRAVEL MEMORY BOOK',
    margin + 7,
    y + 10
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(`${traveler}'s Pune Travel Journal`, margin + 7, y + 21);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(tagline, margin + 7, y + 28);

  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.setFontSize(8.5);
  doc.setTextColor(209, 250, 229);
  doc.text(`Generated on ${generatedDate}`, margin + 7, y + 36);

  // Add QR code on right side of banner
  try {
    const qrDataUrl = await QRCode.toDataURL('https://explorepune-guide.vercel.app/journey', {
      width: 140,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    });
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin + contentW - 34, y + 5, 29, 29, 2, 2, 'F');
    doc.addImage(qrDataUrl, 'PNG', margin + contentW - 32.5, y + 6.5, 26, 26);
  } catch {
    // Graceful skip if QR fails
  }

  y += 52;

  // =========================================================================
  // 2. SUMMARY METRICS STRIP
  // =========================================================================
  const totalDistance = Math.round(
    filteredJourneys.reduce((acc, j) => acc + (j.totalDistanceKm || 0), 0) * 10
  ) / 10;

  const stats = [
    { label: 'PLACES EXPLORED', value: String(input.visitedPlaces.length) },
    { label: 'CHECK-INS LOGGED', value: String(filteredVisits.length) },
    { label: 'PHOTO MEMORIES', value: String(filteredMemories.length) },
    { label: 'DISTANCE COVERED', value: `${totalDistance} km` },
  ];

  const boxW = (contentW - 9) / 4;
  stats.forEach((stat, idx) => {
    const bx = margin + idx * (boxW + 3);
    doc.setFillColor(...C_CARD);
    doc.setDrawColor(...C_BORDER);
    doc.roundedRect(bx, y, boxW, 18, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C_SLATE_MUTED);
    doc.text(stat.label, bx + 4, y + 6);

    doc.setFontSize(14);
    doc.setTextColor(...C_EMERALD);
    doc.text(stat.value, bx + 4, y + 14);
  });

  y += 26;

  // =========================================================================
  // 3. VISITED PLACES CHRONOLOGICAL TIMELINE
  // =========================================================================
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...C_SLATE_DARK);
  doc.text(`1. Visited Places Timeline (${filteredVisits.length})`, margin, y);
  y += 6;

  const sortedVisits = [...filteredVisits].sort((a, b) =>
    (b.visitDate || b.visitedDate || '').localeCompare(a.visitDate || a.visitedDate || '')
  );

  if (sortedVisits.length === 0) {
    doc.setFillColor(...C_CARD);
    doc.setDrawColor(...C_BORDER);
    doc.roundedRect(margin, y, contentW, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...C_SLATE_MUTED);
    doc.text(
      edition === 'public'
        ? 'No public visit entries included in this edition.'
        : 'No visits logged yet. Check in at any Pune landmark to start your journal timeline.',
      margin + 5,
      y + 9
    );
    y += 20;
  } else {
    for (const v of sortedVisits.slice(0, 25)) {
      const noteText = safePdfText(v.notes, '');
      const cardH = noteText ? 22 : 15;
      ensureSpace(cardH + 4);

      doc.setFillColor(...C_CARD);
      doc.setDrawColor(...C_BORDER);
      doc.roundedRect(margin, y, contentW, cardH, 2.5, 2.5, 'FD');

      // Timeline accent bar
      const vis = resolveVisibility(v);
      doc.setFillColor(...(vis === 'public' ? C_EMERALD : C_TERRACOTTA));
      doc.rect(margin, y, 2.5, cardH, 'F');

      // Title + Date
      const placeTitle = safePdfText(v.placeName, 'Pune Landmark');
      const vDate = safePdfText(v.visitDate || v.visitedDate, '');
      const ratingStr = v.rating ? `  [${'*'.repeat(v.rating)}]` : '';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...C_SLATE_DARK);
      doc.text(`${placeTitle}${ratingStr}`, margin + 6, y + 6.5);

      // Privacy & date badge on right
      const badgeLabel = `${vDate}  |  ${vis === 'public' ? 'PUBLIC' : 'PRIVATE'}`;
      doc.setFontSize(8);
      doc.setTextColor(...(vis === 'public' ? C_GREEN_INK : C_AMBER_INK));
      doc.text(badgeLabel, margin + contentW - 5, y + 6.5, { align: 'right' });

      if (v.locationName) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...C_SLATE_MUTED);
        doc.text(safePdfText(v.locationName), margin + 6, y + 11.5);
      }

      if (noteText) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(...C_SLATE_MUTED);
        const lines = doc.splitTextToSize(`"${noteText}"`, contentW - 14);
        doc.text(lines[0], margin + 6, y + 17.5);
      }

      y += cardH + 3.5;
    }
  }

  y += 6;

  // =========================================================================
  // 4. PHOTO MEMORIES WITH DATE & LOCATION
  // =========================================================================
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...C_SLATE_DARK);
  doc.text(`2. Captured Photo Memories (${filteredMemories.length})`, margin, y);
  y += 7;

  if (filteredMemories.length === 0) {
    doc.setFillColor(...C_CARD);
    doc.setDrawColor(...C_BORDER);
    doc.roundedRect(margin, y, contentW, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...C_SLATE_MUTED);
    doc.text(
      edition === 'public'
        ? 'No public photo memories included in this edition.'
        : 'No photo memories saved yet. Upload travel photos in My Memories to feature them here.',
      margin + 5,
      y + 9
    );
    y += 20;
  } else {
    const colW = (contentW - 6) / 2;
    const cardH = 66;
    const items = filteredMemories.slice(0, 16);

    for (let i = 0; i < items.length; i += 2) {
      ensureSpace(cardH + 6);
      const pair = items.slice(i, i + 2);

      for (let c = 0; c < pair.length; c++) {
        const mem = pair[c];
        const cx = margin + c * (colW + 6);
        const vis = resolveVisibility(mem);

        doc.setFillColor(...C_CARD);
        doc.setDrawColor(...C_BORDER);
        doc.roundedRect(cx, y, colW, cardH, 3, 3, 'FD');

        // Image area
        const imgUrl = mem.mediaUrl || mem.url;
        const base64 = await resolveImageDataUrl(imgUrl);
        if (base64) {
          try {
            const imgFmt = base64.startsWith('data:image/png') ? 'PNG' : 'JPEG';
            doc.addImage(base64, imgFmt, cx + 3, y + 3, colW - 6, 36);
          } catch {
            doc.setFillColor(241, 245, 249);
            doc.rect(cx + 3, y + 3, colW - 6, 36, 'F');
          }
        } else {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx + 3, y + 3, colW - 6, 36, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(...C_SLATE_MUTED);
          doc.text('TRAVEL PHOTO MEMORY', cx + colW / 2, y + 22, { align: 'center' });
        }

        // Metadata below photo
        const placeStr = safePdfText(mem.placeName, 'Pune Landmark');
        const dateStr = safePdfText(mem.capturedDate || mem.visitDate, '');
        const locStr = safePdfText(
          mem.locationName ||
            (typeof mem.latitude === 'number' && typeof mem.longitude === 'number'
              ? `${mem.latitude.toFixed(4)}, ${mem.longitude.toFixed(4)}`
              : 'Pune, Maharashtra'),
          'Pune, Maharashtra'
        );
        const capStr = safePdfText(mem.caption, 'Captured travel memory');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...C_SLATE_DARK);
        doc.text(placeStr.slice(0, 32), cx + 4, y + 44.5);

        // Privacy pill
        doc.setFillColor(...(vis === 'public' ? C_GREEN_BG : C_AMBER_BG));
        doc.roundedRect(cx + colW - 21, y + 40.5, 17, 5, 1.5, 1.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(...(vis === 'public' ? C_GREEN_INK : C_AMBER_INK));
        doc.text(vis === 'public' ? 'PUBLIC' : 'PRIVATE', cx + colW - 12.5, y + 44, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...C_TERRACOTTA);
        doc.text(`${dateStr}  |  ${locStr.slice(0, 28)}`, cx + 4, y + 49.5);

        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(...C_SLATE_MUTED);
        const capLines = doc.splitTextToSize(capStr, colW - 8);
        doc.text(capLines.slice(0, 2), cx + 4, y + 55);
      }

      y += cardH + 5;
    }
  }

  y += 4;

  // =========================================================================
  // 5. DAY JOURNEY LOG RECAP
  // =========================================================================
  if (filteredJourneys.length > 0) {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...C_SLATE_DARK);
    doc.text(`3. Recorded Day Journeys (${filteredJourneys.length})`, margin, y);
    y += 6;

    for (const j of filteredJourneys.slice(0, 10)) {
      ensureSpace(18);
      doc.setFillColor(...C_CARD);
      doc.setDrawColor(...C_BORDER);
      doc.roundedRect(margin, y, contentW, 14, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...C_SLATE_DARK);
      doc.text(safePdfText(j.title, `Pune Journey • ${j.date}`), margin + 5, y + 6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C_SLATE_MUTED);
      const stopsList = j.places.map((p) => safePdfText(p.placeName)).filter(Boolean).join(' -> ');
      doc.text(
        `${j.date}  |  ${j.places.length} stops  |  ${j.totalDistanceKm || 0} km  |  ${stopsList}`.slice(0, 95),
        margin + 5,
        y + 11
      );

      y += 17;
    }
  }

  // Page footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...C_SLATE_MUTED);
    doc.text(
      `Explore Pune • Personal Travel Journal (${edition.toUpperCase()} EDITION)`,
      margin,
      pageH - 7
    );
    doc.text(`Page ${p} of ${pageCount}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  return doc;
}

export async function downloadTravelMemoryPdf(input: TravelMemoryPdfInput): Promise<void> {
  const doc = await buildTravelMemoryPdfDocument(input);
  const slugName = safePdfText(input.userName, 'explorer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const ed = input.edition || 'personal';
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.save(`pune-travel-journal-${slugName || 'explorer'}-${ed}-${dateStr}.pdf`);
}
