'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { calculateDistanceKm } from '@/lib/publicTransit';

export interface RouteImageStop {
  placeId: string;
  placeName: string;
  placeName_mr?: string;
  latitude?: number;
  longitude?: number;
  travelMinutes?: number;
  visitMinutes?: number;
  arrivalTime?: string;
  departureTime?: string;
  entryCost?: number | null;
  image_url?: string;
}

interface PlannerRouteImageProps {
  startLabel: string;
  startCoords: { lat: number; lng: number };
  stops: RouteImageStop[];
  planTitle: string;
  mode: string;
  totalKm: number;
  totalDurationMinutes: number;
  isMr: boolean;
}

interface PlotNode {
  id: string;
  indexLabel: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  isStart: boolean;
  travelMinutes?: number;
  legKm?: number;
  imageUrl?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

export default function PlannerRouteImage({
  startLabel,
  startCoords,
  stops,
  planTitle,
  mode,
  totalKm,
  totalDurationMinutes,
  isMr,
}: PlannerRouteImageProps) {
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [loadedImages, setLoadedImages] = useState<Record<string, HTMLImageElement>>({});

  // Preload stop thumbnails for crisp circular pins
  useEffect(() => {
    let cancelled = false;
    const urls = stops
      .map((s) => ({ id: s.placeId, url: s.image_url }))
      .filter((item): item is { id: string; url: string } => Boolean(item.url));

    if (urls.length === 0) {
      setLoadedImages({});
      return;
    }

    Promise.all(
      urls.map(async (item) => {
        const img = await loadImageSafe(item.url);
        return { id: item.id, img };
      })
    ).then((results) => {
      if (cancelled) return;
      const map: Record<string, HTMLImageElement> = {};
      for (const r of results) {
        if (r.img) map[r.id] = r.img;
      }
      setLoadedImages(map);
    });

    return () => {
      cancelled = true;
    };
  }, [stops]);

  const nodes = useMemo<PlotNode[]>(() => {
    const raw: Array<{
      id: string;
      indexLabel: string;
      title: string;
      subtitle: string;
      lat: number;
      lng: number;
      isStart: boolean;
      travelMinutes?: number;
      legKm?: number;
      imageUrl?: string;
    }> = [
      {
        id: 'START',
        indexLabel: 'S',
        title: startLabel || (isMr ? 'सुरुवातीचे ठिकाण' : 'Start Point'),
        subtitle: isMr ? 'प्रारंभ बिंदू' : 'Starting Location',
        lat: startCoords.lat,
        lng: startCoords.lng,
        isStart: true,
      },
    ];

    let prevLat = startCoords.lat;
    let prevLng = startCoords.lng;

    stops.forEach((s, idx) => {
      const lat = typeof s.latitude === 'number' && s.latitude !== 0 ? s.latitude : prevLat + 0.008;
      const lng = typeof s.longitude === 'number' && s.longitude !== 0 ? s.longitude : prevLng + 0.012;
      const legKm =
        Math.round(calculateDistanceKm(prevLat, prevLng, lat, lng) * 1.3 * 10) / 10;
      prevLat = lat;
      prevLng = lng;

      const timeStr = s.arrivalTime && s.departureTime ? `${s.arrivalTime} - ${s.departureTime}` : '';
      const feeStr =
        s.entryCost === 0
          ? isMr
            ? 'मोफत'
            : 'Free'
          : typeof s.entryCost === 'number'
            ? `₹${s.entryCost}`
            : '';

      raw.push({
        id: s.placeId,
        indexLabel: String(idx + 1),
        title: isMr && s.placeName_mr ? s.placeName_mr : s.placeName,
        subtitle: [timeStr, feeStr].filter(Boolean).join(' • '),
        lat,
        lng,
        isStart: false,
        travelMinutes: s.travelMinutes,
        legKm,
        imageUrl: s.image_url,
      });
    });

    const minLat = Math.min(...raw.map((n) => n.lat));
    const maxLat = Math.max(...raw.map((n) => n.lat));
    const minLng = Math.min(...raw.map((n) => n.lng));
    const maxLng = Math.max(...raw.map((n) => n.lng));

    const padLeft = 140;
    const padRight = 140;
    const padTop = 155;
    const padBottom = 140;
    const width = 1200;
    const height = 680;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const latSpan = maxLat - minLat;
    const lngSpan = maxLng - minLng;

    const projected: PlotNode[] = raw.map((n, idx) => {
      const x =
        lngSpan > 0.0005
          ? padLeft + ((n.lng - minLng) / lngSpan) * plotW
          : padLeft + (idx / Math.max(1, raw.length - 1)) * plotW;
      const y =
        latSpan > 0.0005
          ? padTop + (1 - (n.lat - minLat) / latSpan) * plotH
          : padTop + plotH * 0.5 + (idx % 2 === 0 ? -45 : 45);

      return { ...n, x, y };
    });

    // Deterministic anti-overlap pass so nearby Pune city spots stay readable
    const minDist = 145;
    for (let iter = 0; iter < 28; iter++) {
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const a = projected[i];
          const b = projected[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.38;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x = Math.max(padLeft, Math.min(width - padRight, a.x - ux * push));
            a.y = Math.max(padTop, Math.min(height - padBottom, a.y - uy * push));
            b.x = Math.max(padLeft, Math.min(width - padRight, b.x + ux * push));
            b.y = Math.max(padTop, Math.min(height - padBottom, b.y + uy * push));
          }
        }
      }
    }

    return projected;
  }, [startLabel, startCoords, stops, isMr]);

  useEffect(() => {
    if (typeof document === 'undefined' || nodes.length === 0) return;

    const width = 1200;
    const height = 680;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Subtle topographic-style light background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#f8fafc');
    bgGrad.addColorStop(1, '#eef6f3');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < width; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, 76);
      ctx.lineTo(gx, height - 44);
      ctx.stroke();
    }
    for (let gy = 84; gy < height - 44; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    // 2. Top Header Bar
    const headerGrad = ctx.createLinearGradient(0, 0, width, 76);
    headerGrad.addColorStop(0, '#064e3b');
    headerGrad.addColorStop(1, '#047857');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, 76);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      isMr ? 'एक्सप्लोर पुणे • सहल मार्ग नकाशा चित्र' : 'EXPLORE PUNE • CONNECTED ROUTE DIAGRAM',
      28,
      26
    );

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, planTitle, 640), 28, 56);

    // Summary pills in header
    const hours = Math.floor(totalDurationMinutes / 60);
    const mins = totalDurationMinutes % 60;
    const modeLabel =
      mode === 'public_transit'
        ? 'Metro + PMPML'
        : mode.charAt(0).toUpperCase() + mode.slice(1);
    const pills = [
      `${stops.length} ${isMr ? 'ठिकाणे' : 'Stops'}`,
      `${totalKm} km`,
      `${hours}h ${mins}m`,
      modeLabel,
    ];
    let pillX = width - 28;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    for (let i = pills.length - 1; i >= 0; i--) {
      const label = pills[i];
      const tw = ctx.measureText(label).width;
      const pw = tw + 24;
      pillX -= pw;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      drawRoundedRect(ctx, pillX, 22, pw, 32, 16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, pillX + 12, 43);
      pillX -= 10;
    }

    // 3. Draw curved connecting lines between consecutive nodes
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const curveOffset = Math.min(34, len * 0.14) * (i % 2 === 0 ? 1 : -1);
      const cx = mx + (-dy / len) * curveOffset;
      const cy = my + (dx / len) * curveOffset;

      // Soft halo path
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Main dashed connector
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.restore();

      // Midpoint distance/time pill (t = 0.5 on quadratic Bezier)
      const qx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
      const qy = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
      const legText = `${b.legKm ?? 0} km${b.travelMinutes ? ` • ${b.travelMinutes}m` : ''}`;
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      const lw = ctx.measureText(legText).width + 16;
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, qx - lw / 2, qy - 11, lw, 22, 11);
      ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#065f46';
      ctx.fillText(legText, qx - lw / 2 + 8, qy + 4);
    }

    // 4. Draw Nodes (Pins + Labels)
    for (const node of nodes) {
      const radius = node.isStart ? 24 : 28;

      // Shadow under pin
      ctx.save();
      ctx.beginPath();
      ctx.arc(node.x, node.y + 3, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fill();
      ctx.restore();

      // Pin circle
      const loadedImg = !node.isStart ? loadedImages[node.id] : null;
      if (loadedImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          loadedImg,
          node.x - radius + 2,
          node.y - radius + 2,
          (radius - 2) * 2,
          (radius - 2) * 2
        );
        ctx.restore();

        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = node.isStart ? '#d97706' : '#059669';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 16px system-ui, -apple-system, sans-serif';
        const txtW = ctx.measureText(node.indexLabel).width;
        ctx.fillText(node.indexLabel, node.x - txtW / 2, node.y + 6);
      }

      // Small numbered corner badge when photo is shown
      if (loadedImg) {
        const bx = node.x + radius - 6;
        const by = node.y - radius + 6;
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#047857';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        const bw = ctx.measureText(node.indexLabel).width;
        ctx.fillText(node.indexLabel, bx - bw / 2, by + 4);
      }

      // Label card below pin (or above if near bottom)
      const cardW = 186;
      const cardH = node.subtitle ? 44 : 28;
      const placeAbove = node.y > height - 185;
      const cardX = Math.max(16, Math.min(width - cardW - 16, node.x - cardW / 2));
      const cardY = placeAbove ? node.y - radius - cardH - 8 : node.y + radius + 8;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 10);
      ctx.fill();
      ctx.strokeStyle = node.isStart ? '#fcd34d' : '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
      const titleText = truncateText(ctx, node.title, cardW - 16);
      ctx.fillText(titleText, cardX + 8, cardY + 18);

      if (node.subtitle) {
        ctx.fillStyle = '#475569';
        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        const subText = truncateText(ctx, node.subtitle, cardW - 16);
        ctx.fillText(subText, cardX + 8, cardY + 34);
      }
    }

    // 5. Footer bar
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, height - 40, width, 40);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 40);
    ctx.lineTo(width, height - 40);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      isMr
        ? 'N ↑  •  पुणे सत्यापित भौगोलिक स्थान व जोडलेला सहल मार्ग'
        : 'N ↑  •  Relative positions plotted from verified Pune coordinates',
      28,
      height - 15
    );

    ctx.fillStyle = '#047857';
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    const brandFoot = 'explorepune-guide.vercel.app';
    ctx.fillText(brandFoot, width - ctx.measureText(brandFoot).width - 28, height - 15);

    setImageDataUrl(canvas.toDataURL('image/png'));
  }, [nodes, loadedImages, planTitle, mode, totalKm, totalDurationMinutes, isMr, stops.length]);

  const handleDownload = () => {
    if (!imageDataUrl) return;
    const link = document.createElement('a');
    link.href = imageDataUrl;
    link.download = 'explore-pune-route-map.png';
    link.click();
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {imageDataUrl ? (
        <img
          src={imageDataUrl}
          alt={
            isMr
              ? `${planTitle} - निवडलेल्या ठिकाणांचा जोडलेला मार्ग`
              : `${planTitle} - Connected Route Diagram`
          }
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            borderRadius: 12,
            border: '1px solid var(--line)',
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
          }}
        />
      ) : (
        <div
          style={{
            height: 260,
            borderRadius: 12,
            background: 'var(--bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--muted)',
            fontSize: 13,
          }}
        >
          {isMr ? 'मार्ग चित्र तयार होत आहे...' : 'Generating route connection image...'}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
          {isMr
            ? 'सुरुवातीपासून सर्व निवडलेल्या ठिकाणांचा जोडलेला मार्ग आणि अंतर.'
            : 'Visual route image connecting your start point and all selected stops in order.'}
        </span>
        {imageDataUrl && (
          <button
            type="button"
            onClick={handleDownload}
            className="btn outline"
            style={{ padding: '6px 12px', fontSize: 12, fontWeight: 700 }}
          >
            🖼️ {isMr ? 'मार्ग चित्र डाउनलोड करा (PNG)' : 'Download Route Image (PNG)'}
          </button>
        )}
      </div>
    </div>
  );
}
