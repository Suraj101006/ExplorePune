import { NextRequest, NextResponse } from 'next/server';
import { isLimited } from '@/lib/rateLimit';
import { isFeatureEnabled } from '@/lib/featureFlags';
import {
  CreatePollSchema,
  generateSecureToken,
  hashOwnerSecret,
  savePollRecord,
  toPublicPollView,
} from '@/lib/groupVoting';

export async function POST(req: NextRequest) {
  if (!isFeatureEnabled('groupVoting')) {
    return NextResponse.json(
      { error: { code: 'FEATURE_DISABLED', message: 'Group voting is currently disabled.' } },
      { status: 404 }
    );
  }

  if (isLimited(req, 'group-poll-create', 15, 3600_000)) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many polls created. Please try again later.' } },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = CreatePollSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '),
        },
      },
      { status: 400 }
    );
  }

  const token = generateSecureToken(24);
  const ownerSecret = generateSecureToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + parsed.data.expiresInHours * 3600_000);

  const record = {
    token,
    title: parsed.data.title,
    stops: parsed.data.stops,
    status: 'open' as const,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    ownerSecretHash: hashOwnerSecret(ownerSecret),
    voters: {},
  };

  await savePollRecord(record);

  return NextResponse.json(
    {
      token,
      ownerSecret,
      sharePath: `/planner/vote/${token}`,
      poll: toPublicPollView(record, now),
    },
    { status: 201 }
  );
}
