import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/firebase';

export const dynamic = 'force-dynamic';
import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { isLimited } from '@/lib/rateLimit';
import { getPublicTransitRoute, calculateDistanceKm } from '@/lib/publicTransit';
import { generateGeminiReply, isGeminiConfigured } from '@/lib/gemini';
import { resolveLocalKnowledge, ALL_STRUCTURED_PLACES } from '@/lib/chatKnowledgeEngine';
import { logSecurityEvent } from '@/lib/securityLogger';

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api\s*key|secret|env)/i,
  /(print|dump|show|output)\s+(your\s+)?(system\s+prompt|environment\s+variables|process\.env)/i,
  /\bjailbreak\b|\bDAN\s+mode\b/i,
];

function isPromptInjectionAttempt(msg: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(msg));
}

const Schema = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(2000),
      })
    )
    .max(20)
    .optional(),
  lang: z.enum(['en', 'mr']).default('en').optional(),
  userLocation: z.object({ lat: z.number(), lng: z.number() }).optional(),
  apiKey: z.string().max(200).optional(),
  currentPath: z.string().max(200).optional(),
});

function scrubSensitiveOutput(text: string): string {
  if (!text) return text;
  return text
    .replace(/AIzaSy[A-Za-z0-9_-]{33}/gi, '[REDACTED_KEY]')
    .replace(/(?:api[_-]?key|secret|password|token)[=:\s]+["']?[a-zA-Z0-9_\-\.]{16,}["']?/gi, '[REDACTED_SECRET]')
    .replace(/\b(?:SELECT|INSERT|UPDATE|DELETE|DROP|ALTER)\s+[a-zA-Z0-9_*,\s]+FROM\b/gi, '[REDACTED_QUERY]');
}

export async function POST(req: NextRequest) {
  const isLimiterBypassed =
    process.env.NODE_ENV !== 'production' && process.env.CHAT_RATE_LIMIT_OFF === '1';
  if (!isLimiterBypassed && isLimited(req, 'chat', 60, 3600_000)) {
    return NextResponse.json(
      {
        reply: 'Hourly chat limit reached. Please try again shortly.',
        error: { code: 'RATE_LIMITED', message: 'Hourly chat limit reached.' },
      },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = Schema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Message must be between 1 and 1000 characters.' } },
        { status: 400 }
      );
    }

    const { message, userLocation, history, apiKey: bodyApiKey, currentPath } = parsed.data;
    const clientKey = req.headers.get('x-gemini-key') || bodyApiKey;

    if (isPromptInjectionAttempt(message)) {
      logSecurityEvent('CHAT_PROMPT_INJECTION_BLOCKED', 'warn', {
        path: '/api/v1/chat',
        msgLength: message.length,
      });
      return NextResponse.json({
        reply:
          'I can only help with Pune heritage, forts, temples, transit, and travel planning. Please ask a Pune travel question!',
        model: 'security-guardrail',
      });
    }

    // Detect language
    const isDevanagari = /[\u0900-\u097F]/.test(message);
    const requestedLang = parsed.data.lang || (isDevanagari ? 'mr' : 'en');
    const isMr = requestedLang === 'mr' || isDevanagari;

    // Seed with verified 106-place catalog and enrich from Firestore when available
    let allPlaces: any[] = Array.isArray(ALL_STRUCTURED_PLACES)
      ? ALL_STRUCTURED_PLACES.map((p) => ({ ...p, status: 'published' }))
      : [];
    try {
      const snap = await getDocs(
        query(collection(db, 'places'), where('status', '==', 'published'), limit(150))
      );
      const liveDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      if (liveDocs.length >= allPlaces.length) {
        allPlaces = liveDocs;
      }
    } catch {
      // Keep verified 106-place baseline
    }

    const lowerMsg = message.toLowerCase().trim();
    const isNearMe =
      /(near\s*me|nearby|closest|near\s*my\s*location|around\s*here)/i.test(lowerMsg) ||
      /(माझ्याजवळ|जवळची|नजीक|येथील|माझ्या\s*परिसरात)/i.test(lowerMsg);

    // Dynamic Locality Near-Me calculation
    if (isNearMe && userLocation && typeof userLocation.lat === 'number' && allPlaces.length > 0) {
      const sortedByDistance = [...allPlaces]
        .map((p) => ({
          ...p,
          distanceKm: calculateDistanceKm(userLocation.lat, userLocation.lng, p.latitude, p.longitude),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);

      const top3 = sortedByDistance.slice(0, 3);
      const sanitizedTop3 = top3.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        name_mr: p.name_mr,
        category: p.category,
        category_slug: p.category_slug,
        image_url: p.image_url,
        latitude: p.latitude,
        longitude: p.longitude,
        distanceKm: p.distanceKm,
        data_tier: p.data_tier,
      }));

      const replyText = isMr
        ? `📍 **तुमच्या निवडलेल्या स्थानावरून सर्वात जवळची पुणे पर्यटन स्थळे:**\n\n` +
          top3
            .map(
              (p, i) =>
                `${i + 1}. **[${p.name_mr || p.name}](/places/${p.slug})** — **${p.distanceKm} किमी** अंतरावर\n   🚌 ${getPublicTransitRoute(userLocation.lat, userLocation.lng, p).summaryMr}`
            )
            .join('\n\n') +
          `\n\nयापैकी कोणत्याही ठिकाणाचा सविस्तर मार्ग हवा आहे का?`
        : `📍 **Closest Pune attractions to your location:**\n\n` +
          top3
            .map(
              (p, i) =>
                `${i + 1}. **[${p.name}](/places/${p.slug})** (${p.name_mr || ''}) — **${p.distanceKm} km away**\n   🚌 ${getPublicTransitRoute(userLocation.lat, userLocation.lng, p).summaryEn}`
            )
            .join('\n\n') +
          `\n\nWould you like detailed transit directions for any of these?`;

      return NextResponse.json({
        reply: replyText,
        places: sanitizedTop3,
        transit: getPublicTransitRoute(userLocation.lat, userLocation.lng, top3[0]),
        suggestions: isMr
          ? ['पुणे मेट्रो तिकीट कसे काढावे?', '१ दिवसाची सहल आखा', 'सिंहगड किल्ला मार्ग']
          : ['How to book Pune Metro ticket', 'Plan 1-day itinerary', 'Directions to Sinhagad'],
      });
    }

    // Check Local Knowledge Engine first ONLY when Gemini is not configured (fast deterministic fallback)
    const localResult = resolveLocalKnowledge(message, {
      userLocation,
      lang: isMr ? 'mr' : 'en',
    });

    if (!isGeminiConfigured(clientKey) && localResult.handled) {
      return NextResponse.json({
        reply: scrubSensitiveOutput(localResult.reply),
        places: localResult.places,
        transit: localResult.transit,
        suggestions: localResult.suggestions,
        planPayload: localResult.planPayload,
        isGemini: false,
        model: 'explore-pune-knowledge-engine',
      });
    }

    // Call Interactive Gemini AI Engine (Firebase AI Logic / Gemini Developer API / Grounded Synthesizer)
    const result = await generateGeminiReply({
      message,
      history,
      lang: requestedLang as 'en' | 'mr',
      allPlaces,
      userLocation,
      clientApiKey: clientKey,
      currentPath,
    });

    // Check if the query is asking about public transit to attach a structured transit card
    let transit = result.transit;
    if (!transit && result.places && result.places.length > 0) {
      const isTransitQuery =
        /(metro|bus|pmpml|transit|ticket|pass|how\s*to\s*go|how\s*to\s*reach|fare|मार्ग|कसे\s*जावे|तिकीट|मेट्रो|बस)/i.test(
          lowerMsg
        );
      if (isTransitQuery) {
        transit = getPublicTransitRoute(
          userLocation?.lat || 18.5204,
          userLocation?.lng || 73.8567,
          result.places[0]
        );
      }
    }

    const sanitizedPlaces = (result.places || []).map((p: any) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      name_mr: p.name_mr,
      category: p.category,
      category_slug: p.category_slug,
      image_url: p.image_url,
      latitude: p.latitude,
      longitude: p.longitude,
      distanceKm: p.distanceKm,
      data_tier: p.data_tier,
    }));

    return NextResponse.json({
      reply: scrubSensitiveOutput(result.reply),
      places: sanitizedPlaces,
      transit,
      suggestions: result.suggestions,
      isGemini: result.isGemini,
      model: result.model,
    });
  } catch (err: any) {
    console.error('Chat error:', err);
    return NextResponse.json(
      { reply: 'The assistant encountered an unexpected error. Please try again shortly.' },
      { status: 500 }
    );
  }
}
