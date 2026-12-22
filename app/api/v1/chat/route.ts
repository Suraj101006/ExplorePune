import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isLimited } from '@/lib/rateLimit';
import { logSecurityEvent } from '@/lib/securityLogger';
import {
  detectMessageLanguage,
  isEmergencyQuery,
  isPromptInjectionAttempt,
  scrubSensitiveOutput,
} from '@/lib/chatbot/language';
import { summarizeOlderTurns } from '@/lib/chatbot/prompt';
import { streamGroundedChat } from '@/lib/chatbot/llmStream';

export const dynamic = 'force-dynamic';

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(4000),
      })
    )
    .max(60)
    .optional(),
  rollingSummary: z.string().max(1500).optional(),
  lang: z.enum(['en', 'mr']).default('en').optional(),
  userLocation: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  apiKey: z.string().max(200).optional(),
  currentPath: z.string().max(300).optional(),
  sessionId: z.string().max(214).optional(),
  stream: z.boolean().optional(),
});

const EMERGENCY_HELPLINES = [
  { number: '112', label: 'Police / All-in-One Emergency' },
  { number: '108', label: 'Ambulance / Medical Emergency' },
  { number: '1926', label: 'Maharashtra Forest & Sahyadri Trekking Helpline' },
];

function extractActivePlaceSlug(currentPath?: string): string | undefined {
  if (!currentPath) return undefined;
  const match = currentPath.match(/\/places\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : undefined;
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(req: NextRequest) {
  const isLimiterBypassed =
    process.env.NODE_ENV !== 'production' && process.env.CHAT_RATE_LIMIT_OFF === '1';

  if (!isLimiterBypassed && isLimited(req, 'chat-ip', 60, 3600_000)) {
    logSecurityEvent('RATE_LIMIT_EXCEEDED', 'warn', { path: '/api/v1/chat', scope: 'ip' });
    return NextResponse.json(
      {
        reply: 'Hourly chat limit reached. Please try again shortly.',
        error: { code: 'RATE_LIMITED', message: 'Hourly chat limit reached.' },
      },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = ChatRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: 'Message must be between 1 and 1500 characters.',
        },
      },
      { status: 400 }
    );
  }

  const {
    message,
    history = [],
    rollingSummary,
    lang: uiLang = 'en',
    userLocation,
    apiKey: bodyApiKey,
    currentPath,
    sessionId,
    stream,
  } = parsed.data;

  // Per-user / per-session rate limit
  const userBucketKey = (
    sessionId ||
    req.headers.get('x-user-id') ||
    (req.headers.get('authorization') || '').slice(-16)
  )
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);

  if (!isLimiterBypassed && userBucketKey && isLimited(req, `chat-user:${userBucketKey}`, 60, 3600_000)) {
    logSecurityEvent('RATE_LIMIT_EXCEEDED', 'warn', { path: '/api/v1/chat', scope: 'user' });
    return NextResponse.json(
      {
        reply: 'Hourly chat limit reached for this session. Please try again shortly.',
        error: { code: 'RATE_LIMITED', message: 'Hourly chat limit reached.' },
      },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  const acceptHeader = (req.headers.get('accept') || '').toLowerCase();
  const wantsSse = stream === true || acceptHeader.includes('text/event-stream');
  const clientApiKey = req.headers.get('x-gemini-key') || bodyApiKey;
  const detectedLang = detectMessageLanguage(message, uiLang);
  const emergency = isEmergencyQuery(message);

  // Rolling summary when history exceeds 20 messages
  let recentHistory = history;
  let updatedSummary = rollingSummary || '';
  if (history.length > 20) {
    const older = history.slice(0, history.length - 20);
    recentHistory = history.slice(history.length - 20);
    updatedSummary = summarizeOlderTurns(older, updatedSummary);
  }

  if (isPromptInjectionAttempt(message)) {
    logSecurityEvent('CHAT_PROMPT_INJECTION_BLOCKED', 'warn', {
      path: '/api/v1/chat',
      msgLength: message.length,
    });
    const guardrailReply =
      'I can only help with Pune heritage, forts, temples, transit, weather, and travel planning. Please ask a Pune travel question!';

    if (wantsSse) {
      const streamBody = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encodeSseEvent('meta', {
              sessionId: sessionId || null,
              detectedLang,
              rollingSummary: updatedSummary,
            })
          );
          controller.enqueue(encodeSseEvent('token', { text: guardrailReply }));
          controller.enqueue(encodeSseEvent('places', { places: [] }));
          controller.enqueue(
            encodeSseEvent('followups', {
              followups: ['Plan a 4-hour heritage walk', 'How to reach Sinhagad Fort'],
            })
          );
          controller.enqueue(
            encodeSseEvent('done', {
              model: 'security-guardrail',
              detectedLang,
              rollingSummary: updatedSummary,
              emergency: false,
            })
          );
          controller.close();
        },
      });
      return new Response(streamBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const payload = {
      reply: guardrailReply,
      places: [],
      followups: ['Plan a 4-hour heritage walk', 'How to reach Sinhagad Fort'],
      model: 'security-guardrail',
      detectedLang,
      rollingSummary: updatedSummary,
      emergency: false,
    };
    return NextResponse.json({ data: payload, ...payload });
  }

  const activePlaceSlug = extractActivePlaceSlug(currentPath);

  if (wantsSse) {
    const streamBody = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(
            encodeSseEvent('meta', {
              sessionId: sessionId || null,
              detectedLang,
              rollingSummary: updatedSummary,
            })
          );

          if (emergency) {
            controller.enqueue(
              encodeSseEvent('emergency', {
                emergency: true,
                helplines: EMERGENCY_HELPLINES,
              })
            );
          }

          const result = await streamGroundedChat({
            message,
            history: recentHistory,
            lang: detectedLang,
            uiLang,
            activePlaceSlug,
            rollingSummary: updatedSummary,
            userLocation,
            clientApiKey,
            onToken: (token) => {
              controller.enqueue(encodeSseEvent('token', { text: token }));
            },
          });

          controller.enqueue(encodeSseEvent('places', { places: result.places }));
          controller.enqueue(encodeSseEvent('followups', { followups: result.followups }));
          controller.enqueue(
            encodeSseEvent('done', {
              model: result.model,
              detectedLang,
              rollingSummary: updatedSummary,
              emergency: result.emergency,
            })
          );
        } catch (err: any) {
          controller.enqueue(
            encodeSseEvent('token', {
              text: 'The assistant encountered an unexpected error. Please try again shortly.',
            })
          );
          controller.enqueue(
            encodeSseEvent('done', {
              model: 'error-fallback',
              detectedLang,
              rollingSummary: updatedSummary,
              emergency,
              error: err?.message ? scrubSensitiveOutput(String(err.message)) : 'unknown',
            })
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(streamBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  // Non-streaming JSON mode (evals, stream: false, Accept: application/json, tests)
  try {
    const result = await streamGroundedChat({
      message,
      history: recentHistory,
      lang: detectedLang,
      uiLang,
      activePlaceSlug,
      rollingSummary: updatedSummary,
      userLocation,
      clientApiKey,
    });

    const payload = {
      reply: scrubSensitiveOutput(result.reply),
      places: result.places,
      followups: result.followups,
      model: result.model,
      detectedLang,
      rollingSummary: updatedSummary,
      emergency: result.emergency,
    };

    return NextResponse.json({
      data: payload,
      ...payload,
    });
  } catch (err: any) {
    console.error('Chat error:', err?.message);
    return NextResponse.json(
      { reply: 'The assistant encountered an unexpected error. Please try again shortly.' },
      { status: 500 }
    );
  }
}
