import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { refreshAllMonitoredDestinationsStatus } from '@/lib/liveStatusService';
import { logSecurityEvent } from '@/lib/securityLogger';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isAuthorizedCron(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authHeader) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !isAuthorizedCron(request.headers.get('authorization'), cronSecret)) {
    logSecurityEvent('CRON_UNAUTHORIZED', 'warn', {
      route: '/api/v1/cron/refresh-status',
      reason: cronSecret ? 'invalid_token' : 'missing_cron_secret',
    });
    return NextResponse.json(
      { error: 'Unauthorized cron trigger.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const slugParam = request.nextUrl.searchParams.get('slugs');
  const targetSlugs = slugParam
    ? slugParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  try {
    const report = await refreshAllMonitoredDestinationsStatus(targetSlugs);
    return NextResponse.json(
      {
        ok: true,
        ...report,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err) {
    console.error('[Cron RefreshStatus] Error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to refresh monitored destination news & status.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
