import { NextRequest, NextResponse } from 'next/server';
import { isLimited } from '@/lib/rateLimit';
import { isFeatureEnabled } from '@/lib/featureFlags';
import {
  POLL_TOKEN_REGEX,
  PatchPollSchema,
  SubmitVoteSchema,
  VoteChoice,
  getPollRecord,
  toPublicPollView,
  updatePollStatus,
  upsertPollVote,
  verifyOwnerSecret,
} from '@/lib/groupVoting';

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  if (!isFeatureEnabled('groupVoting')) {
    return NextResponse.json(
      { error: { code: 'FEATURE_DISABLED', message: 'Group voting is currently disabled.' } },
      { status: 404 }
    );
  }

  if (isLimited(req, 'group-poll-read', 120, 60_000)) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many poll refreshes. Slow down slightly.' } },
      { status: 429, headers: { 'Retry-After': '30' } }
    );
  }

  const { token } = await context.params;
  if (!POLL_TOKEN_REGEX.test(token)) {
    return NextResponse.json(
      { error: { code: 'INVALID_TOKEN', message: 'Invalid poll link.' } },
      { status: 400 }
    );
  }

  const record = await getPollRecord(token);
  if (!record) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Poll not found or expired.' } },
      { status: 404 }
    );
  }

  return NextResponse.json({ poll: toPublicPollView(record) });
}

export async function POST(req: NextRequest, context: RouteContext) {
  if (!isFeatureEnabled('groupVoting')) {
    return NextResponse.json(
      { error: { code: 'FEATURE_DISABLED', message: 'Group voting is currently disabled.' } },
      { status: 404 }
    );
  }

  if (isLimited(req, 'group-poll-vote', 30, 60_000)) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many vote attempts. Please wait a minute.' } },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const { token } = await context.params;
  if (!POLL_TOKEN_REGEX.test(token)) {
    return NextResponse.json(
      { error: { code: 'INVALID_TOKEN', message: 'Invalid poll link.' } },
      { status: 400 }
    );
  }

  const record = await getPollRecord(token);
  if (!record) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Poll not found.' } },
      { status: 404 }
    );
  }

  const publicBefore = toPublicPollView(record);
  if (!publicBefore.isAcceptingVotes) {
    return NextResponse.json(
      {
        error: {
          code: publicBefore.isExpired ? 'POLL_EXPIRED' : 'POLL_CLOSED',
          message: publicBefore.isExpired
            ? 'This voting poll has expired.'
            : 'This voting poll has been closed by the organizer.',
        },
      },
      { status: 410 }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = SubmitVoteSchema.safeParse(raw);
  if (!parsed.success || parsed.data.displayName.length < 2) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.success
            ? 'Display name must be at least 2 characters.'
            : parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '),
        },
      },
      { status: 400 }
    );
  }

  const allowedStopIds = new Set(record.stops.map((s) => s.placeId));
  const filteredVotes: Record<string, VoteChoice> = {};
  for (const [stopId, choice] of Object.entries(parsed.data.votes)) {
    if (allowedStopIds.has(stopId)) {
      filteredVotes[stopId] = choice;
    }
  }

  if (Object.keys(filteredVotes).length === 0) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Please cast at least one vote for a listed stop.' } },
      { status: 400 }
    );
  }

  const updated = await upsertPollVote(token, {
    voterId: parsed.data.voterId,
    displayName: parsed.data.displayName,
    votes: filteredVotes,
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Poll not found.' } },
      { status: 404 }
    );
  }

  return NextResponse.json({ poll: toPublicPollView(updated) });
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  if (!isFeatureEnabled('groupVoting')) {
    return NextResponse.json(
      { error: { code: 'FEATURE_DISABLED', message: 'Group voting is currently disabled.' } },
      { status: 404 }
    );
  }

  if (isLimited(req, 'group-poll-owner', 20, 60_000)) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many organizer updates.' } },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const { token } = await context.params;
  if (!POLL_TOKEN_REGEX.test(token)) {
    return NextResponse.json(
      { error: { code: 'INVALID_TOKEN', message: 'Invalid poll link.' } },
      { status: 400 }
    );
  }

  const record = await getPollRecord(token);
  if (!record) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Poll not found.' } },
      { status: 404 }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = PatchPollSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Missing or invalid organizer credentials.' } },
      { status: 400 }
    );
  }

  if (!verifyOwnerSecret(parsed.data.ownerSecret, record.ownerSecretHash)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Only the trip organizer can close or reopen this poll.' } },
      { status: 403 }
    );
  }

  const updated = await updatePollStatus(token, parsed.data.status);
  if (!updated) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Poll not found.' } },
      { status: 404 }
    );
  }

  return NextResponse.json({ poll: toPublicPollView(updated) });
}
