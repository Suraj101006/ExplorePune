import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { ALL_STRUCTURED_PLACES } from '@/lib/chatKnowledgeEngine';
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { isLimited } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

function isAuthorizedIndexNow(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (!secret || !authHeader) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const INDEXNOW_KEY = '404a71b2d7fc4f2b9b7342813589b21e';
const HOST = 'explorepune-guide.vercel.app';
const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`;

const CORE_STATIC_ROUTES = [
  `https://${HOST}/`,
  `https://${HOST}/experience`,
  `https://${HOST}/experience/sinhagad`,
  `https://${HOST}/sinhagad`,
  `https://${HOST}/pmpml`,
  `https://${HOST}/destinations`,
  `https://${HOST}/destinations/forts`,
  `https://${HOST}/destinations/heritage`,
  `https://${HOST}/destinations/temples`,
  `https://${HOST}/destinations/museums`,
  `https://${HOST}/destinations/nature`,
  `https://${HOST}/destinations/parks`,
  `https://${HOST}/destinations/food`,
  `https://${HOST}/destinations/free`,
  `https://${HOST}/planner`,
  `https://${HOST}/help`,
  `https://${HOST}/help/website-guide`,
  `https://${HOST}/play-metro-transit.html`,
  `https://${HOST}/community`,
  `https://${HOST}/blogs`,
  `https://${HOST}/about`,
  `https://${HOST}/data`,
  `https://${HOST}/milestones`,
  `https://${HOST}/privacy`,
  `https://${HOST}/cookies`,
  `https://${HOST}/terms`,
];

async function getAllCatalogUrls(): Promise<string[]> {
  const urlSet = new Set<string>(CORE_STATIC_ROUTES);

  // Try fetching live published places from Firestore with a 1200ms timeout to prevent stalls
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error('Firestore timeout')), 1200);
    });
    timeoutPromise.catch(() => {});
    const snap = await Promise.race([
      getDocs(collection(db, 'places')),
      timeoutPromise,
    ]);
    snap.docs.forEach((d) => {
      const data = d.data();
      if (data.status === 'published' && data.slug) {
        urlSet.add(`https://${HOST}/places/${encodeURIComponent(data.slug)}`);
      }
    });
  } catch (err) {
    // Fallback cleanly to verified structured places
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  // Baseline structured catalog
  if (Array.isArray(ALL_STRUCTURED_PLACES)) {
    for (const place of ALL_STRUCTURED_PLACES) {
      const slug = place.slug || place.id;
      if (slug) {
        urlSet.add(`https://${HOST}/places/${encodeURIComponent(slug)}`);
      }
    }
  }

  return Array.from(urlSet);
}

async function submitToIndexNow(urls: string[]) {
  // IndexNow allows batches up to 10,000 URLs per POST
  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList: urls,
  };

  const results: Record<string, { status: number; message: string }> = {};

  const endpoints = [
    { name: 'IndexNow (Universal)', url: 'https://api.indexnow.org/indexnow' },
    { name: 'Bing', url: 'https://www.bing.com/indexnow' },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
      });

      results[ep.name] = {
        status: res.status,
        message:
          res.status === 200 || res.status === 202
            ? 'URLs submitted successfully for instant indexing.'
            : `Search engine returned HTTP ${res.status}.`,
      };
    } catch (err: any) {
      results[ep.name] = {
        status: 500,
        message: err?.message || 'Submission failed.',
      };
    }
  }

  return results;
}

function filterAllowedHostUrls(urls: string[]): string[] {
  return urls.filter((u) => {
    try {
      const parsed = new URL(u);
      return parsed.protocol === 'https:' && parsed.host === HOST;
    } catch {
      return false;
    }
  });
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedIndexNow(request)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized.' },
      { status: 401 }
    );
  }
  if (isLimited(request, 'indexnow-api', 15, 3600_000)) {
    return NextResponse.json(
      { success: false, error: 'Too many IndexNow submissions. Please try again later.' },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  const { searchParams } = new URL(request.url);
  const singleUrl = searchParams.get('url');

  const urlsToSubmit = singleUrl
    ? filterAllowedHostUrls([singleUrl])
    : await getAllCatalogUrls();

  if (singleUrl && urlsToSubmit.length === 0) {
    return NextResponse.json(
      { success: false, error: 'URL must belong to the verified Explore Pune host.' },
      { status: 400 }
    );
  }

  const results = await submitToIndexNow(urlsToSubmit);

  return NextResponse.json({
    success: true,
    mode: singleUrl ? 'single' : 'full-catalog',
    submittedCount: urlsToSubmit.length,
    sampleUrls: urlsToSubmit.slice(0, 5),
    timestamp: new Date().toISOString(),
    results,
  });
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedIndexNow(request)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized.' },
      { status: 401 }
    );
  }
  if (isLimited(request, 'indexnow-api', 15, 3600_000)) {
    return NextResponse.json(
      { success: false, error: 'Too many IndexNow submissions. Please try again later.' },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  let urlsToSubmit: string[] = [];

  try {
    const body = await request.json().catch(() => null);
    if (body?.urls && Array.isArray(body.urls) && body.urls.length > 0) {
      urlsToSubmit = filterAllowedHostUrls(body.urls.slice(0, 500));
    } else if (body?.url && typeof body.url === 'string') {
      urlsToSubmit = filterAllowedHostUrls([body.url]);
    }
  } catch {
    // fallback to full catalog
  }

  if (urlsToSubmit.length === 0) {
    urlsToSubmit = await getAllCatalogUrls();
  }

  const results = await submitToIndexNow(urlsToSubmit);

  return NextResponse.json({
    success: true,
    mode: urlsToSubmit.length === 1 ? 'single' : urlsToSubmit.length < 20 ? 'custom' : 'full-catalog',
    submittedCount: urlsToSubmit.length,
    sampleUrls: urlsToSubmit.slice(0, 5),
    timestamp: new Date().toISOString(),
    results,
  });
}
