import { jsPDF } from 'jspdf';
import type { ItineraryPdfData, ItineraryPdfStop, PdfGenerationOptions } from './generateItineraryPdf';
import { ALL_STRUCTURED_PLACES } from './chatKnowledgeEngine';

export type PdfLanguage = 'en' | 'mr';

interface EnrichedStop extends ItineraryPdfStop {
  hoursText: string;
  feeText: string;
  transitText: string;
  tipText: string;
  gpsText: string;
}

const PLACE_BY_SLUG = new Map(ALL_STRUCTURED_PLACES.map((p) => [p.slug, p]));

function formatDuration(mins: number, isMr: boolean): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (isMr) {
    if (h > 0 && m > 0) return `${h} तास ${m} मि.`;
    if (h > 0) return `${h} तास`;
    return `${m} मि.`;
  }
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function formatModeLabel(mode: string, isMr: boolean): string {
  const m = mode.toLowerCase();
  if (isMr) {
    if (m.includes('public') || m.includes('transit')) return 'पुणे मेट्रो / PMPML बस';
    if (m.includes('walk')) return 'पायी प्रवास';
    if (m.includes('cycl')) return 'सायकल';
    return 'खाजगी वाहन / कॅब';
  }
  if (m.includes('public') || m.includes('transit')) return 'Pune Metro & PMPML';
  if (m.includes('walk')) return 'Walking';
  if (m.includes('cycl')) return 'Cycling';
  return 'Driving / Cab';
}

function enrichStops(data: ItineraryPdfData, lang: PdfLanguage): EnrichedStop[] {
  const isMr = lang === 'mr';
  return data.stops.map((s, idx) => {
    const place = s.placeSlug ? PLACE_BY_SLUG.get(s.placeSlug) : undefined;
    const displayName = isMr
      ? s.nameMr || place?.name_mr || s.name
      : s.name || place?.name || `Stop ${idx + 1}`;

    const hoursFromPlaceHours = Array.isArray(place?.place_hours) && place.place_hours.length > 0
      ? place.place_hours
          .map((h) => (h.is_closed ? `${h.days || 'Closed'}: Closed` : h.opens_at && h.closes_at ? `${h.opens_at} - ${h.closes_at}` : ''))
          .filter(Boolean)
          .join('; ')
      : '';
    const hoursRaw = isMr
      ? (place as any)?.opening_hours_mr || (place as any)?.opening_hours || hoursFromPlaceHours
      : (place as any)?.opening_hours || hoursFromPlaceHours;
    const hoursText = hoursRaw
      ? hoursRaw
      : isMr
        ? 'अधिकृत संकेतस्थळावर वेळ तपासा'
        : 'Check official hours before visiting';

    const feeVal = s.entryCost ?? place?.entry_fee ?? null;
    const feeText =
      feeVal === 0 || place?.fee_status === 'free'
        ? isMr
          ? 'मोफत (Free)'
          : 'Free Entry'
        : feeVal !== null && feeVal !== undefined
          ? `₹${feeVal}`
          : isMr
            ? 'अधिकृत दर तपासा'
            : 'Verify at counter';

    const transitParts: string[] = [];
    if (s.nearestMetro) transitParts.push(s.nearestMetro);
    if (s.nearestBus) transitParts.push(s.nearestBus);
    if (transitParts.length === 0 && s.transitSummary) transitParts.push(s.transitSummary);
    const transitText =
      transitParts.join(' • ') ||
      (isMr ? 'जवळचे PMPML किंवा मेट्रो स्थानक वापरा' : 'Use nearest PMPML stop or Pune Metro');

    const rawDesc = isMr ? place?.description_mr || place?.description || '' : place?.description || '';
    const tipText =
      rawDesc.length > 150 ? `${rawDesc.slice(0, 150).replace(/\s+\S*$/, '')}…` : rawDesc;

    const lat = s.latitude ?? place?.latitude;
    const lng = s.longitude ?? place?.longitude;
    const gpsText =
      typeof lat === 'number' && typeof lng === 'number'
        ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
        : 'Pune, MH';

    return {
      ...s,
      index: idx + 1,
      name: displayName,
      hoursText,
      feeText,
      transitText,
      tipText,
      gpsText,
    };
  });
}

function getSlugImage(stop: ItineraryPdfStop, imageMap?: Record<string, string>): string | null {
  if (!imageMap) return null;
  if (stop.image_url && imageMap[stop.image_url]) return imageMap[stop.image_url];
  if (stop.placeSlug && imageMap[stop.placeSlug]) return imageMap[stop.placeSlug];
  if (stop.placeSlug && imageMap[`/images/places/${stop.placeSlug}.jpg`]) {
    return imageMap[`/images/places/${stop.placeSlug}.jpg`];
  }
  return null;
}

/**
 * English Clean Vector A4 PDF Builder (jsPDF)
 */
function buildEnglishVectorPdf(
  data: ItineraryPdfData,
  stops: EnrichedStop[],
  options?: PdfGenerationOptions
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const M = 14;
  const CW = W - M * 2;

  const drawHeader = (pageNum: number, totalPages: number) => {
    doc.setFillColor(4, 120, 87); // #047857
    doc.rect(0, 0, W, 16, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('EXPLORE PUNE  |  TRIP ITINERARY (ENGLISH)', M, 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Page ${pageNum} of ${totalPages}`, W - M, 10.5, { align: 'right' });
  };

  const drawFooter = () => {
    doc.setDrawColor(226, 232, 240);
    doc.line(M, H - 14, W - M, H - 14);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      'Emergency Helplines: 112 (Police) • 108 (Ambulance) • 1926 (Forest)  |  explorepune-guide.vercel.app',
      M,
      H - 8.5
    );
  };

  const stopPages = Math.ceil(stops.length / 3);
  const totalPages = 1 + Math.max(0, stopPages);

  // PAGE 1: Summary & Schedule Table
  drawHeader(1, totalPages);

  let y = 26;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  const titleLines = doc.splitTextToSize(data.planTitle || 'Explore Pune Trip Plan', CW);
  doc.text(titleLines, M, y);
  y += titleLines.length * 7.5 + 2;

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const subLines = doc.splitTextToSize(
    `${data.planTheme || 'Curated Pune Heritage & Transit Route'}${data.userName ? `  •  Prepared for ${data.userName}` : ''}`,
    CW
  );
  doc.text(subLines, M, y);
  y += subLines.length * 5 + 6;

  // 4-Box Summary Strip
  const boxW = (CW - 9) / 4;
  const boxes = [
    { label: 'START', val: `${data.startTime} • ${data.startLocationName}` },
    { label: 'DURATION', val: formatDuration(data.totalDurationMinutes, false) },
    { label: 'TRANSIT & DIST', val: `${formatModeLabel(data.travelMode, false)}${data.totalDistanceKm ? ` (${data.totalDistanceKm} km)` : ''}` },
    { label: 'EST. ENTRY COST', val: `Rs. ${data.estimatedCost || 0} (${stops.length} stops)` },
  ];

  boxes.forEach((b, i) => {
    const bx = M + i * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 20, 2.5, 2.5, 'FD');
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(b.label, bx + 3, y + 6);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const vLines = doc.splitTextToSize(b.val, boxW - 6).slice(0, 2);
    doc.text(vLines, bx + 3, y + 12);
  });

  y += 28;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Day Schedule Overview', M, y);
  y += 5;

  // Clean Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(M, y, CW, 8, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('#', M + 3, y + 5.5);
  doc.text('Time', M + 12, y + 5.5);
  doc.text('Destination', M + 46, y + 5.5);
  doc.text('Visit', M + 132, y + 5.5);
  doc.text('Entry', M + 156, y + 5.5);
  y += 9;

  stops.forEach((s, idx) => {
    if (y > H - 28) return;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(M, y - 1, CW, 10, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(4, 120, 87);
    doc.text(String(s.index), M + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(8.5);
    const timeStr = s.arrivalTime && s.departureTime ? `${s.arrivalTime} - ${s.departureTime}` : s.arrivalTime || `${s.visitMinutes}m`;
    doc.text(timeStr.slice(0, 19), M + 12, y + 5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(s.name, 82)[0] || s.name, M + 46, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${s.visitMinutes} min`, M + 132, y + 5);
    doc.text(s.feeText.replace('₹', 'Rs. ').slice(0, 14), M + 156, y + 5);
    y += 10;
  });

  if (data.warnings && data.warnings.length > 0 && y < H - 36) {
    y += 6;
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(253, 230, 138);
    doc.roundedRect(M, y, CW, 18, 2, 2, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('TRAVEL NOTE:', M + 4, y + 6);
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(data.warnings[0], CW - 8).slice(0, 2);
    doc.text(noteLines, M + 4, y + 11);
  }

  drawFooter();

  // PAGES 2+: 3 Clean Practical Stop Cards per Page
  for (let p = 0; p < stopPages; p++) {
    doc.addPage();
    drawHeader(2 + p, totalPages);
    let cy = 24;
    const chunk = stops.slice(p * 3, p * 3 + 3);

    for (const s of chunk) {
      const cardH = 80;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(M, cy, CW, cardH, 3, 3, 'FD');

      const imgData = getSlugImage(s, options?.imageMap);
      const textX = imgData ? M + 52 : M + 6;
      const textW = imgData ? CW - 58 : CW - 12;

      if (imgData) {
        try {
          doc.addImage(imgData, 'JPEG', M + 4, cy + 5, 44, 34);
        } catch {
          // Ignore invalid image
        }
      }

      doc.setTextColor(4, 120, 87);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(
        `STOP #${s.index}${s.arrivalTime ? `  •  ${s.arrivalTime}` : ''}  •  ${s.visitMinutes} MIN`,
        textX,
        cy + 9
      );

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(doc.splitTextToSize(s.name, textW)[0] || s.name, textX, cy + 16);

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      if (s.tipText) {
        const descLines = doc.splitTextToSize(s.tipText, textW).slice(0, 3);
        doc.text(descLines, textX, cy + 23);
      }

      // 4-Line Clean Metadata Grid at Bottom of Card
      const metaY = cy + 44;
      doc.setDrawColor(241, 245, 249);
      doc.line(M + 4, metaY - 3, W - M - 4, metaY - 3);

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('Hours:', M + 5, metaY + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(s.hoursText, 78)[0], M + 20, metaY + 3);

      doc.setFont('helvetica', 'bold');
      doc.text('Entry Fee:', M + 104, metaY + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(s.feeText.replace('₹', 'Rs. '), M + 123, metaY + 3);

      doc.setFont('helvetica', 'bold');
      doc.text('Transit:', M + 5, metaY + 11);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(s.transitText, CW - 26)[0], M + 20, metaY + 11);

      doc.setFont('helvetica', 'bold');
      doc.text('GPS:', M + 5, metaY + 19);
      doc.setFont('helvetica', 'normal');
      doc.text(s.gpsText, M + 20, metaY + 19);

      cy += cardH + 6;
    }

    drawFooter();
  }

  return doc;
}

/**
 * Draws wrapped text on Canvas 2D and returns total height consumed.
 */
function drawCanvasWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let curr = '';
  for (const w of words) {
    const test = curr ? `${curr} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      curr = test;
    } else {
      if (curr) lines.push(curr);
      curr = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return Math.max(1, lines.length) * lineHeight;
}

async function loadCanvasImg(src: string | null): Promise<HTMLImageElement | null> {
  if (!src || typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Marathi (Devanagari) Clean A4 PDF Builder using Canvas 2D shaping -> jsPDF
 * Ensures 100% accurate Marathi Devanagari rendering without broken glyphs or transliteration.
 */
async function buildMarathiCanvasPdf(
  data: ItineraryPdfData,
  stops: EnrichedStop[],
  options?: PdfGenerationOptions
): Promise<jsPDF> {
  if (typeof document === 'undefined') {
    // Node/SSR test fallback
    return buildEnglishVectorPdf(data, stops, options);
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 1240;
  const PH = 1754;
  const M = 76;
  const CW = PW - M * 2;
  const FONT_MR = '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Segoe UI", sans-serif';

  const stopPages = Math.ceil(stops.length / 3);
  const totalPages = 1 + Math.max(0, stopPages);

  const createPageCanvas = (pageNum: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = PW;
    canvas.height = PH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PW, PH);

    // Header
    ctx.fillStyle = '#047857';
    ctx.fillRect(0, 0, PW, 92);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 26px ${FONT_MR}`;
    ctx.fillText('एक्सप्लोर पुणे (Explore Pune)  |  प्रवास आराखडा (मराठी)', M, 56);
    ctx.font = `500 22px ${FONT_MR}`;
    ctx.textAlign = 'right';
    ctx.fillText(`पान ${pageNum} / ${totalPages}`, PW - M, 56);
    ctx.textAlign = 'left';

    // Footer
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, PH - 78);
    ctx.lineTo(PW - M, PH - 78);
    ctx.stroke();
    ctx.fillStyle = '#64748B';
    ctx.font = `500 20px ${FONT_MR}`;
    ctx.fillText(
      'आपत्कालीन मदत: ११२ (पोलीस) • १०८ (रुग्णवाहिका) • १९२६ (वन विभाग)  |  explorepune-guide.vercel.app',
      M,
      PH - 40
    );

    return { canvas, ctx };
  };

  // PAGE 1: Marathi Summary & Schedule
  const p1 = createPageCanvas(1);
  let y = 152;
  p1.ctx.fillStyle = '#0F172A';
  p1.ctx.font = `800 44px ${FONT_MR}`;
  const titleText = data.planTitleMr || data.planTitle || 'पुणे प्रवास आराखडा';
  y += drawCanvasWrapped(p1.ctx, titleText, M, y, CW, 56, 2);

  p1.ctx.fillStyle = '#475569';
  p1.ctx.font = `500 25px ${FONT_MR}`;
  const subText = `${data.planThemeMr || data.planTheme || 'पुणे ऐतिहासिक व सांस्कृतिक सहल'}${data.userName ? `  •  प्रवासी: ${data.userName}` : ''}`;
  y += drawCanvasWrapped(p1.ctx, subText, M, y + 8, CW, 34, 2) + 26;

  // 4 Summary Boxes
  const boxW = (CW - 48) / 4;
  const boxes = [
    { label: 'सुरुवात', val: `${data.startTime} • ${data.startLocationName}` },
    { label: 'एकूण वेळ', val: formatDuration(data.totalDurationMinutes, true) },
    { label: 'प्रवास माध्यम', val: formatModeLabel(data.travelMode, true) },
    { label: 'अंदाजे प्रवेश खर्च', val: `₹${data.estimatedCost || 0} (${stops.length} ठिकाणे)` },
  ];
  boxes.forEach((b, i) => {
    const bx = M + i * (boxW + 16);
    p1.ctx.fillStyle = '#F8FAFC';
    p1.ctx.strokeStyle = '#CBD5E1';
    p1.ctx.lineWidth = 2;
    p1.ctx.fillRect(bx, y, boxW, 124);
    p1.ctx.strokeRect(bx, y, boxW, 124);

    p1.ctx.fillStyle = '#047857';
    p1.ctx.font = `700 20px ${FONT_MR}`;
    p1.ctx.fillText(b.label, bx + 16, y + 36);

    p1.ctx.fillStyle = '#0F172A';
    p1.ctx.font = `700 22px ${FONT_MR}`;
    drawCanvasWrapped(p1.ctx, b.val, bx + 16, y + 72, boxW - 32, 28, 2);
  });

  y += 168;
  p1.ctx.fillStyle = '#0F172A';
  p1.ctx.font = `800 32px ${FONT_MR}`;
  p1.ctx.fillText('दिवसाचे वेळापत्रक', M, y);
  y += 22;

  // Table Header
  p1.ctx.fillStyle = '#F1F5F9';
  p1.ctx.fillRect(M, y, CW, 50);
  p1.ctx.fillStyle = '#334155';
  p1.ctx.font = `700 22px ${FONT_MR}`;
  p1.ctx.fillText('क्र.', M + 14, y + 32);
  p1.ctx.fillText('वेळ', M + 74, y + 32);
  p1.ctx.fillText('ठिकाण', M + 280, y + 32);
  p1.ctx.fillText('कालावधी', M + 790, y + 32);
  p1.ctx.fillText('प्रवेश शुल्क', M + 935, y + 32);
  y += 56;

  stops.forEach((s, idx) => {
    if (y > PH - 140) return;
    if (idx % 2 === 1) {
      p1.ctx.fillStyle = '#F8FAFC';
      p1.ctx.fillRect(M, y, CW, 58);
    }
    p1.ctx.fillStyle = '#047857';
    p1.ctx.font = `800 22px ${FONT_MR}`;
    p1.ctx.fillText(String(s.index), M + 16, y + 37);

    p1.ctx.fillStyle = '#334155';
    p1.ctx.font = `500 21px ${FONT_MR}`;
    const timeStr = s.arrivalTime && s.departureTime ? `${s.arrivalTime} - ${s.departureTime}` : s.arrivalTime || `${s.visitMinutes} मि.`;
    p1.ctx.fillText(timeStr, M + 74, y + 37);

    p1.ctx.fillStyle = '#0F172A';
    p1.ctx.font = `700 22px ${FONT_MR}`;
    drawCanvasWrapped(p1.ctx, s.name, M + 280, y + 37, 490, 28, 1);

    p1.ctx.fillStyle = '#475569';
    p1.ctx.font = `500 21px ${FONT_MR}`;
    p1.ctx.fillText(`${s.visitMinutes} मि.`, M + 790, y + 37);
    p1.ctx.fillText(s.feeText, M + 935, y + 37);
    y += 58;
  });

  doc.addImage(p1.canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);

  // PAGES 2+: 3 Clean Marathi Cards per Page
  for (let p = 0; p < stopPages; p++) {
    doc.addPage();
    const pg = createPageCanvas(2 + p);
    const ctx = pg.ctx;
    let cy = 132;
    const chunk = stops.slice(p * 3, p * 3 + 3);

    for (const s of chunk) {
      const cardH = 472;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.fillRect(M, cy, CW, cardH);
      ctx.strokeRect(M, cy, CW, cardH);

      const imgUrl = getSlugImage(s, options?.imageMap) || s.image_url || null;
      const imgEl = await loadCanvasImg(imgUrl);
      const textX = imgEl ? M + 300 : M + 32;
      const textW = imgEl ? CW - 332 : CW - 64;

      if (imgEl) {
        ctx.drawImage(imgEl, M + 24, cy + 28, 250, 190);
      }

      ctx.fillStyle = '#047857';
      ctx.font = `700 22px ${FONT_MR}`;
      ctx.fillText(
        `ठिकाण #${s.index}${s.arrivalTime ? `  •  ${s.arrivalTime}` : ''}  •  ${s.visitMinutes} मिनिटे`,
        textX,
        cy + 52
      );

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 32px ${FONT_MR}`;
      drawCanvasWrapped(ctx, s.name, textX, cy + 96, textW, 40, 1);

      ctx.fillStyle = '#475569';
      ctx.font = `500 22px ${FONT_MR}`;
      if (s.tipText) {
        drawCanvasWrapped(ctx, s.tipText, textX, cy + 142, textW, 30, 3);
      }

      const metaY = cy + 258;
      ctx.strokeStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.moveTo(M + 24, metaY - 18);
      ctx.lineTo(PW - M - 24, metaY - 18);
      ctx.stroke();

      ctx.font = `700 22px ${FONT_MR}`;
      ctx.fillStyle = '#0F172A';
      ctx.fillText('वेळ:', M + 28, metaY + 18);
      ctx.font = `500 22px ${FONT_MR}`;
      drawCanvasWrapped(ctx, s.hoursText, M + 130, metaY + 18, 430, 28, 1);

      ctx.font = `700 22px ${FONT_MR}`;
      ctx.fillText('प्रवेश शुल्क:', M + 600, metaY + 18);
      ctx.font = `500 22px ${FONT_MR}`;
      ctx.fillText(s.feeText, M + 735, metaY + 18);

      ctx.font = `700 22px ${FONT_MR}`;
      ctx.fillText('प्रवास मार्ग:', M + 28, metaY + 72);
      ctx.font = `500 22px ${FONT_MR}`;
      drawCanvasWrapped(ctx, s.transitText, M + 160, metaY + 72, CW - 190, 28, 2);

      ctx.font = `700 22px ${FONT_MR}`;
      ctx.fillText('GPS स्थान:', M + 28, metaY + 146);
      ctx.font = `500 22px ${FONT_MR}`;
      ctx.fillText(s.gpsText, M + 160, metaY + 146);

      cy += cardH + 34;
    }

    doc.addImage(pg.canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
  }

  return doc;
}

/**
 * Generates a clean, uncluttered A4 PDF in either English ('en') or Marathi ('mr').
 */
export async function generateCleanItineraryPdf(
  data: ItineraryPdfData,
  lang: PdfLanguage,
  options?: PdfGenerationOptions
): Promise<jsPDF> {
  const stops = enrichStops(data, lang);
  if (lang === 'mr') {
    return buildMarathiCanvasPdf(data, stops, options);
  }
  return buildEnglishVectorPdf(data, stops, options);
}

/**
 * Triggers a clean browser download for the requested language ('en' or 'mr').
 */
export async function downloadCleanItineraryPdf(
  data: ItineraryPdfData,
  lang: PdfLanguage,
  options?: PdfGenerationOptions
): Promise<void> {
  const doc = await generateCleanItineraryPdf(data, lang, options);
  const baseSlug = (data.planTitle || 'pune-itinerary')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
  const filename = `explore-pune-${baseSlug || 'itinerary'}-${lang}.pdf`;
  doc.save(filename);
}
