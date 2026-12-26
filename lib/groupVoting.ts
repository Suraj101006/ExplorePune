import crypto from 'crypto';
import { z } from 'zod';
import { adminDb } from '@/lib/firebaseAdmin';

export type VoteChoice = 'yes' | 'maybe' | 'no';

export const PollStopSchema = z.object({
  placeId: z.string().trim().min(1).max(120),
  placeName: z.string().trim().min(1).max(140),
  placeNameMr: z.string().trim().max(140).optional(),
  category: z.string().trim().max(60).optional(),
  durationMinutes: z.number().int().min(10).max(1440).optional(),
});

export const CreatePollSchema = z.object({
  title: z.string().trim().min(2).max(100),
  stops: z.array(PollStopSchema).min(1).max(20),
  expiresInHours: z.number().int().min(1).max(24 * 30).default(24 * 7),
});

export const SubmitVoteSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((s) => s.replace(/[<>"'`]/g, '').trim()),
  voterId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid voterId format'),
  votes: z.record(z.string().min(1).max(120), z.enum(['yes', 'maybe', 'no'])),
});

export const PatchPollSchema = z.object({
  ownerSecret: z.string().trim().min(16).max(128),
  status: z.enum(['open', 'closed']),
});

export type PollStopInput = z.infer<typeof PollStopSchema>;

export interface StoredVoterBallot {
  voterId: string;
  displayName: string;
  votes: Record<string, VoteChoice>;
  updatedAt: string;
}

export interface StoredPollRecord {
  token: string;
  title: string;
  stops: PollStopInput[];
  status: 'open' | 'closed';
  createdAt: string;
  expiresAt: string;
  ownerSecretHash: string;
  voters: Record<string, StoredVoterBallot>;
}

export interface RankedPollStop extends PollStopInput {
  yesCount: number;
  maybeCount: number;
  noCount: number;
  score: number;
}

export interface PublicPollView {
  token: string;
  title: string;
  stops: PollStopInput[];
  status: 'open' | 'closed';
  isExpired: boolean;
  isAcceptingVotes: boolean;
  createdAt: string;
  expiresAt: string;
  voterCount: number;
  voters: Array<{
    displayName: string;
    votes: Record<string, VoteChoice>;
    updatedAt: string;
  }>;
  rankedStops: RankedPollStop[];
}

export const POLL_TOKEN_REGEX = /^[A-Za-z0-9_-]{24,64}$/;

// In-memory fallback store used ONLY when Firestore Admin credentials are unavailable (e.g. local/CI tests)
const memoryPollStore = new Map<string, StoredPollRecord>();

export function resetMemoryPollStore(): void {
  memoryPollStore.clear();
}

export function generateSecureToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashOwnerSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function verifyOwnerSecret(providedSecret: string, expectedHash: string): boolean {
  if (!providedSecret || !expectedHash) return false;
  const providedHash = hashOwnerSecret(providedSecret);
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function rankPollStops(
  stops: PollStopInput[],
  voters: Record<string, StoredVoterBallot>
): RankedPollStop[] {
  const voterList = Object.values(voters || {});
  const scored = stops.map((stop, index) => {
    let yesCount = 0;
    let maybeCount = 0;
    let noCount = 0;

    for (const v of voterList) {
      const choice = v.votes?.[stop.placeId];
      if (choice === 'yes') yesCount++;
      else if (choice === 'maybe') maybeCount++;
      else if (choice === 'no') noCount++;
    }

    const score = yesCount * 2 + maybeCount - noCount;
    return {
      ...stop,
      yesCount,
      maybeCount,
      noCount,
      score,
      _origIdx: index,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.yesCount !== a.yesCount) return b.yesCount - a.yesCount;
    if (a.noCount !== b.noCount) return a.noCount - b.noCount;
    return a._origIdx - b._origIdx;
  });

  return scored.map(({ _origIdx, ...rest }) => rest);
}

export function toPublicPollView(record: StoredPollRecord, now = new Date()): PublicPollView {
  const expiresMs = Date.parse(record.expiresAt);
  const isExpired = Number.isNaN(expiresMs) || now.getTime() >= expiresMs;
  const isAcceptingVotes = record.status === 'open' && !isExpired;
  const votersMap = record.voters || {};

  return {
    token: record.token,
    title: record.title,
    stops: record.stops,
    status: record.status,
    isExpired,
    isAcceptingVotes,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    voterCount: Object.keys(votersMap).length,
    voters: Object.values(votersMap).map((v) => ({
      displayName: v.displayName,
      votes: v.votes,
      updatedAt: v.updatedAt,
    })),
    rankedStops: rankPollStops(record.stops, votersMap),
  };
}

function canUseFirestoreAdmin(): boolean {
  return Boolean(
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
      process.env.K_SERVICE ||
      process.env.VERCEL
  );
}

export async function savePollRecord(record: StoredPollRecord): Promise<void> {
  memoryPollStore.set(record.token, record);
  if (!canUseFirestoreAdmin()) return;

  try {
    await adminDb.collection('trip_polls').doc(record.token).set(record);
  } catch {
    // Fallback remains active in memoryPollStore if Firestore is unreachable in dev
  }
}

export async function getPollRecord(token: string): Promise<StoredPollRecord | null> {
  if (!POLL_TOKEN_REGEX.test(token)) return null;

  if (canUseFirestoreAdmin()) {
    try {
      const snap = await adminDb.collection('trip_polls').doc(token).get();
      if (snap.exists) {
        const data = snap.data() as StoredPollRecord;
        memoryPollStore.set(token, data);
        return data;
      }
    } catch {
      // Fall back to memory store
    }
  }

  return memoryPollStore.get(token) ?? null;
}

export async function upsertPollVote(
  token: string,
  ballot: StoredVoterBallot
): Promise<StoredPollRecord | null> {
  const existing = await getPollRecord(token);
  if (!existing) return null;

  const updated: StoredPollRecord = {
    ...existing,
    voters: {
      ...(existing.voters || {}),
      [ballot.voterId]: ballot,
    },
  };

  memoryPollStore.set(token, updated);

  if (canUseFirestoreAdmin()) {
    try {
      await adminDb
        .collection('trip_polls')
        .doc(token)
        .update({ [`voters.${ballot.voterId}`]: ballot });
    } catch {
      // Fallback remains in memoryPollStore
    }
  }

  return updated;
}

export async function updatePollStatus(
  token: string,
  status: 'open' | 'closed'
): Promise<StoredPollRecord | null> {
  const existing = await getPollRecord(token);
  if (!existing) return null;

  const updated: StoredPollRecord = {
    ...existing,
    status,
  };

  memoryPollStore.set(token, updated);

  if (canUseFirestoreAdmin()) {
    try {
      await adminDb.collection('trip_polls').doc(token).update({ status });
    } catch {
      // Fallback remains in memoryPollStore
    }
  }

  return updated;
}
