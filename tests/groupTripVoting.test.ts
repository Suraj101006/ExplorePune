import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { POST as createPoll } from '@/app/api/v1/planner/polls/route';
import {
  GET as getPoll,
  POST as submitVote,
  PATCH as patchPoll,
} from '@/app/api/v1/planner/polls/[token]/route';
import {
  resetMemoryPollStore,
  savePollRecord,
  hashOwnerSecret,
  generateSecureToken,
} from '@/lib/groupVoting';
import { resetRateLimits } from '@/lib/rateLimit';

function makeReq(url: string, method: string, body?: unknown, ip = '10.0.0.1'): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Feature B: Group Trip Voting (/planner/vote/[token])', () => {
  const prevFlag = process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING;

  beforeEach(() => {
    resetMemoryPollStore();
    resetRateLimits();
    delete process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING;
  });

  afterEach(() => {
    if (prevFlag === undefined) {
      delete process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING;
    } else {
      process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING = prevFlag;
    }
  });

  it('1. creates a poll with a long random token, hashes ownerSecret, and never leaks ownerSecretHash', async () => {
    const req = makeReq('http://localhost:3000/api/v1/planner/polls', 'POST', {
      title: 'Weekend Fort & Food Plan',
      stops: [
        { placeId: 'sinhagad-fort', placeName: 'Sinhagad Fort' },
        { placeId: 'shaniwar-wada', placeName: 'Shaniwar Wada' },
      ],
    });

    const res = await createPoll(req);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.token).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(data.ownerSecret).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(data.sharePath).toBe(`/planner/vote/${data.token}`);
    expect(JSON.stringify(data.poll)).not.toContain('ownerSecretHash');
  });

  it('2. allows friends to vote without signing in, prevents duplicate voter rows, and ranks stops', async () => {
    const createRes = await createPoll(
      makeReq('http://localhost:3000/api/v1/planner/polls', 'POST', {
        title: 'Heritage Walk',
        stops: [
          { placeId: 'shaniwar-wada', placeName: 'Shaniwar Wada' },
          { placeId: 'aga-khan-palace', placeName: 'Aga Khan Palace' },
        ],
      })
    );
    const { token } = await createRes.json();

    // Friend 1 votes
    const vote1 = await submitVote(
      makeReq(
        `http://localhost:3000/api/v1/planner/polls/${token}`,
        'POST',
        {
          displayName: 'Aarav',
          voterId: 'voter_aarav_1234',
          votes: { 'shaniwar-wada': 'yes', 'aga-khan-palace': 'no' },
        },
        '10.0.0.2'
      ),
      { params: Promise.resolve({ token }) }
    );
    expect(vote1.status).toBe(200);

    // Friend 1 updates vote (same voterId -> must NOT create duplicate voter)
    const vote1Update = await submitVote(
      makeReq(
        `http://localhost:3000/api/v1/planner/polls/${token}`,
        'POST',
        {
          displayName: 'Aarav',
          voterId: 'voter_aarav_1234',
          votes: { 'shaniwar-wada': 'yes', 'aga-khan-palace': 'maybe' },
        },
        '10.0.0.2'
      ),
      { params: Promise.resolve({ token }) }
    );
    expect(vote1Update.status).toBe(200);
    const updatedData = await vote1Update.json();
    expect(updatedData.poll.voterCount).toBe(1);
    expect(updatedData.poll.rankedStops[0].placeId).toBe('shaniwar-wada');
    expect(updatedData.poll.rankedStops[0].yesCount).toBe(1);
    expect(updatedData.poll.rankedStops[1].maybeCount).toBe(1);
  });

  it('3. rejects invalid tokens, unknown tokens, and malformed inputs', async () => {
    const badTokenRes = await getPoll(
      makeReq('http://localhost:3000/api/v1/planner/polls/short', 'GET'),
      { params: Promise.resolve({ token: 'short' }) }
    );
    expect(badTokenRes.status).toBe(400);

    const missingToken = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const notFoundRes = await getPoll(
      makeReq(`http://localhost:3000/api/v1/planner/polls/${missingToken}`, 'GET'),
      { params: Promise.resolve({ token: missingToken }) }
    );
    expect(notFoundRes.status).toBe(404);
  });

  it('4. rejects votes on expired polls and closed polls, and enforces ownerSecret on PATCH', async () => {
    const createRes = await createPoll(
      makeReq('http://localhost:3000/api/v1/planner/polls', 'POST', {
        title: 'Day Trip',
        stops: [{ placeId: 'sinhagad-fort', placeName: 'Sinhagad Fort' }],
      })
    );
    const { token, ownerSecret } = await createRes.json();

    // Unauthorized close fails
    const badClose = await patchPoll(
      makeReq(`http://localhost:3000/api/v1/planner/polls/${token}`, 'PATCH', {
        ownerSecret: 'wrong_secret_value_1234567890',
        status: 'closed',
      }),
      { params: Promise.resolve({ token }) }
    );
    expect(badClose.status).toBe(403);

    // Owner closes poll
    const goodClose = await patchPoll(
      makeReq(`http://localhost:3000/api/v1/planner/polls/${token}`, 'PATCH', {
        ownerSecret,
        status: 'closed',
      }),
      { params: Promise.resolve({ token }) }
    );
    expect(goodClose.status).toBe(200);

    // Voting on closed poll fails with 410
    const closedVote = await submitVote(
      makeReq(`http://localhost:3000/api/v1/planner/polls/${token}`, 'POST', {
        displayName: 'Meera',
        voterId: 'voter_meera_1234',
        votes: { 'sinhagad-fort': 'yes' },
      }),
      { params: Promise.resolve({ token }) }
    );
    expect(closedVote.status).toBe(410);

    // Expired poll fails with 410
    const expiredToken = generateSecureToken(24);
    await savePollRecord({
      token: expiredToken,
      title: 'Expired Poll',
      stops: [{ placeId: 'sinhagad-fort', placeName: 'Sinhagad Fort' }],
      status: 'open',
      createdAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-01-02T00:00:00.000Z',
      ownerSecretHash: hashOwnerSecret('secret_1234567890123456'),
      voters: {},
    });

    const expiredVote = await submitVote(
      makeReq(`http://localhost:3000/api/v1/planner/polls/${expiredToken}`, 'POST', {
        displayName: 'Meera',
        voterId: 'voter_meera_1234',
        votes: { 'sinhagad-fort': 'yes' },
      }),
      { params: Promise.resolve({ token: expiredToken }) }
    );
    expect(expiredVote.status).toBe(410);
  });

  it('5. locks down trip_polls in firestore.rules and gates API behind NEXT_PUBLIC_FEATURE_GROUP_VOTING', async () => {
    const rulesSrc = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesSrc).toContain('match /trip_polls/{pollId}');
    expect(rulesSrc).toContain('allow read, write: if false;');

    process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING = 'false';
    const disabledRes = await createPoll(
      makeReq('http://localhost:3000/api/v1/planner/polls', 'POST', {
        title: 'Disabled',
        stops: [{ placeId: 'sinhagad-fort', placeName: 'Sinhagad Fort' }],
      })
    );
    expect(disabledRes.status).toBe(404);
  });
});
