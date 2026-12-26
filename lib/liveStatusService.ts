/**
 * Live Destination Status & Safety Alert Service
 * Server-side fetching, trusted-source verification, anti-rumor filtering,
 * strict retention windows (1-day for restrictions/closures, 3-day for helpful tourism updates),
 * latest-first sorting, and daily/regular cache revalidation.
 */

import {
  DestinationStatusType,
  DestinationAlert,
  DestinationLiveStatusSummary,
  DESTINATION_PROFILES,
  OFFICIAL_STANDING_REGULATIONS,
  isAlertExpired,
  formatIstTimestamp,
  formatIstDateKey,
  isSameIstDay,
  getIstEndOfDayIso,
  DestinationKeywordsProfile,
} from './liveStatus';
import { ALL_STRUCTURED_PLACES } from './chatKnowledgeEngine';

interface CachedStatusEntry {
  summary: DestinationLiveStatusSummary;
  timestamp: number;
  istDayKey: string;
}

// In-memory cache with 15-minute TTL + automatic IST calendar-day rollover invalidation
const STATUS_CACHE = new Map<string, CachedStatusEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const TOURISM_NEWS_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days (72 hours)

/**
 * Official Indian Government / Municipal / Civic / Heritage authority domains.
 */
export const TRUSTED_OFFICIAL_DOMAINS = [
  '.gov.in',
  '.nic.in',
  'pune.gov.in',
  'pmc.gov.in',
  'pcmcindia.gov.in',
  'mahaforest.gov.in',
  'maharashtra.gov.in',
  'maharashtratourism.gov.in',
  'asi.nic.in',
  'imd.gov.in',
  'mausam.imd.gov.in',
  'pib.gov.in',
  'punepolice.gov.in',
  'punemetrorail.org',
  'pmpml.org',
  'dagdushethganpati.com',
  'alanditemple.org',
  'bhimashankar.in',
] as const;

/**
 * Verified trusted national, Maharashtra, and Pune news publishers & wire agencies.
 * Unlisted blogs, anonymous aggregators, and rumor mills are rejected.
 */
export const TRUSTED_PRESS_DOMAINS = [
  'thehindu.com',
  'indianexpress.com',
  'hindustantimes.com',
  'timesofindia.indiatimes.com',
  'timesofindia.com',
  'punemirror.com',
  'esakal.com',
  'sakaltimes.com',
  'lokmat.com',
  'loksatta.com',
  'maharashtratimes.com',
  'pudhari.news',
  'deccanherald.com',
  'ndtv.com',
  'business-standard.com',
  'freepressjournal.in',
  'mid-day.com',
  'theprint.in',
  'scroll.in',
  'news18.com',
  'abplive.com',
  'tv9marathi.com',
  'zeenews.india.com',
  'ptinews.com',
  'aninews.in',
  'livemint.com',
  'punekarnews.in',
  'mypunepulse.com',
] as const;

export const TRUSTED_PUBLISHER_NAMES = [
  'the hindu',
  'the indian express',
  'indian express',
  'hindustan times',
  'the times of india',
  'times of india',
  'toi',
  'pune mirror',
  'sakal',
  'esakal',
  'sakal times',
  'lokmat',
  'loksatta',
  'maharashtra times',
  'pudhari',
  'deccan herald',
  'ndtv',
  'business standard',
  'the free press journal',
  'free press journal',
  'mid-day',
  'theprint',
  'the print',
  'scroll.in',
  'news18',
  'cnn-news18',
  'abp majha',
  'abp live',
  'tv9 marathi',
  'zee 24 taas',
  'saam tv',
  'press trust of india',
  'pti',
  'ani',
  'dd news',
  'pib',
  'mint',
  'livemint',
  'punekar news',
  'pune pulse',
] as const;

const RUMOR_AND_CLICKBAIT_PATTERNS = [
  'rumour',
  'rumor',
  'unconfirmed',
  'hoax',
  'fake news',
  'viral claim',
  'viral forward',
  'whatsapp forward',
  'netizens claim',
  'gossip',
  'prank',
  'morphed',
  'misleading claim',
  'unverified',
  'speculation',
  'allegedly',
  'horoscope',
  'astrology',
  'bigg boss',
  'box office',
  'share price',
  'stock market',
  'cricket score',
];

const HELPFUL_TOURISM_PATTERNS = [
  'open',
  'reopen',
  'festival',
  'utsav',
  'fair',
  'exhibition',
  'timing',
  'timings',
  'schedule',
  'ticket',
  'darshan',
  'heritage',
  'tourism',
  'tourist',
  'visitors',
  'trek',
  'trekking',
  'trail',
  'light and sound',
  'event',
  'bus',
  'metro',
  'shuttle',
  'parking',
  'facility',
  'restoration',
  'conserve',
  'guide',
  'monsoon',
  'winter',
  'sunrise',
  'travel',
  'yatra',
  'aarti',
  'darshan',
  'palkhi',
  'ganeshotsav',
  'tourism advisory',
];

/**
 * Decode common HTML entities from RSS text.
 */
function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]*>/g, '') // strip any residual HTML tags
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RawRssItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  sourceUrlAttr?: string;
  description: string;
}

/**
 * Fast, lightweight, zero-dependency XML/RSS Item Parser.
 * Extracts <source url="..."> attribute when provided by Google News RSS.
 */
export function parseRssXml(xml: string): RawRssItem[] {
  const items: RawRssItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];

    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
    const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    const sourceMatch = block.match(/<source([^>]*)>([\s\S]*?)<\/source>/);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/);

    const sourceAttrs = sourceMatch ? sourceMatch[1] : '';
    const sourceHrefMatch = sourceAttrs.match(/url=["']([^"']+)["']/i);
    const sourceUrlAttr = sourceHrefMatch ? sourceHrefMatch[1].trim() : undefined;

    const title = decodeHtmlEntities(titleMatch ? titleMatch[1] : '');
    const link = linkMatch ? decodeHtmlEntities(linkMatch[1]) : '';
    const pubDate = pubDateMatch ? pubDateMatch[1].trim() : '';
    const source = decodeHtmlEntities(sourceMatch ? sourceMatch[2] : '');
    const description = decodeHtmlEntities(descMatch ? descMatch[1] : '');

    if (title && link) {
      items.push({ title, link, pubDate, source, sourceUrlAttr, description });
    }
  }

  return items;
}

/**
 * Extract normalized hostname from a URL safely.
 */
function extractHostname(urlStr?: string): string {
  if (!urlStr) return '';
  try {
    return new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Verify that an RSS item comes from an official authority or trusted press outlet (anti-rumor check).
 */
export function isTrustedNewsSource(item: Pick<RawRssItem, 'source' | 'sourceUrlAttr' | 'link'>): {
  trusted: boolean;
  tier: 'official_govt' | 'trusted_press' | 'untrusted';
  domain: string;
} {
  const attrHost = extractHostname(item.sourceUrlAttr);
  const linkHost = extractHostname(item.link);
  const candidateHost = attrHost || (linkHost !== 'news.google.com' ? linkHost : '');

  // 1. Official Government / Municipal / Civic / Heritage domains
  if (
    candidateHost &&
    TRUSTED_OFFICIAL_DOMAINS.some((d) =>
      d.startsWith('.') ? candidateHost.endsWith(d) : candidateHost === d || candidateHost.endsWith(`.${d}`)
    )
  ) {
    return { trusted: true, tier: 'official_govt', domain: candidateHost };
  }

  // 2. Trusted National / Pune Press Domains
  if (
    candidateHost &&
    TRUSTED_PRESS_DOMAINS.some((d) => candidateHost === d || candidateHost.endsWith(`.${d}`))
  ) {
    return { trusted: true, tier: 'trusted_press', domain: candidateHost };
  }

  // 3. Publisher Display Name verification (strict match / prefix / suffix with word boundary)
  const cleanSource = (item.source || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .trim();

  if (
    cleanSource &&
    TRUSTED_PUBLISHER_NAMES.some(
      (pub) => cleanSource === pub || cleanSource.startsWith(`${pub} `) || cleanSource.endsWith(` ${pub}`)
    )
  ) {
    return { trusted: true, tier: 'trusted_press', domain: candidateHost || cleanSource };
  }

  return { trusted: false, tier: 'untrusted', domain: candidateHost || cleanSource || 'unknown' };
}

/**
 * Reject rumors, clickbait, gossip, and unverified social claims.
 */
export function isLikelyRumorOrClickbait(text: string): boolean {
  const lower = text.toLowerCase();
  return RUMOR_AND_CLICKBAIT_PATTERNS.some((pat) => lower.includes(pat));
}

/**
 * Strict destination relevance filter.
 * Ensures an alert or news item only attaches to the exact matched destination.
 */
function isItemRelevantToDestination(text: string, profile: DestinationKeywordsProfile): boolean {
  const lower = text.toLowerCase();

  // 1. Negative matching: Reject if another distinct destination is the primary subject
  if (profile.negativeMatchKeywords && profile.negativeMatchKeywords.length > 0) {
    for (const neg of profile.negativeMatchKeywords) {
      if (lower.includes(neg.toLowerCase())) {
        const hasSelf =
          profile.aliases.some((a) => lower.includes(a.toLowerCase())) ||
          profile.marathiKeywords.some((mk) => text.includes(mk));
        if (!hasSelf) return false;
      }
    }
  }

  // 2. Direct match against aliases or Marathi keywords
  if (profile.aliases.some((alias) => lower.includes(alias.toLowerCase()))) return true;
  if (profile.marathiKeywords.some((mk) => text.includes(mk))) return true;
  if (profile.keywords.some((kw) => lower.includes(kw.toLowerCase()))) return true;

  return false;
}

export interface EvaluatedNewsResult {
  accepted: boolean;
  reason?: 'untrusted_source' | 'rumor_or_clickbait' | 'not_relevant' | 'expired_window' | 'not_tourism_relevant';
  kind?: 'alert' | 'tourism_news';
  alert?: DestinationAlert;
}

/**
 * Evaluates a single news item against:
 * 1. Trusted source verification (no rumors / random blogs)
 * 2. Anti-rumor & anti-clickbait filter
 * 3. Destination relevance match
 * 4. Retention policy:
 *    - High-priority restriction / closure / hazard ("closed", "restricted", safety emergency):
 *      ONLY active on the SAME IST calendar day ("today_only"). Older closures auto-expire at midnight IST.
 *    - Helpful tourism news (timings, festivals, heritage, transit, travel info):
 *      Retained for up to 3 days / 72 hours ("three_days").
 */
export function evaluateNewsArticle(
  item: RawRssItem,
  profile: DestinationKeywordsProfile,
  now: Date = new Date()
): EvaluatedNewsResult {
  // 1. Trusted Source Gate
  const sourceCheck = isTrustedNewsSource(item);
  if (!sourceCheck.trusted) {
    return { accepted: false, reason: 'untrusted_source' };
  }

  const combinedText = `${item.title} ${item.description}`.trim();

  // 2. Anti-Rumor & Clickbait Filter
  if (isLikelyRumorOrClickbait(combinedText)) {
    return { accepted: false, reason: 'rumor_or_clickbait' };
  }

  // 2b. Non-Tourism Civic/Crime/Court/Medical/Political Exclusion Filter
  const nonTourismExclusions = [
    'medical college',
    'ed probe',
    'enforcement directorate',
    'high court',
    'supreme court',
    'bail plea',
    'murder',
    'robbery',
    'bribe',
    'scam',
    'neet',
    'jee',
    'upsc',
    'mpsc',
    'exam result',
    'stock market',
    'ipl',
    'election',
    'bjp',
    'congress',
    'shiv sena',
  ];
  const combinedTextLower = combinedText.toLowerCase();
  if (nonTourismExclusions.some((term) => combinedTextLower.includes(term))) {
    return { accepted: false, reason: 'not_tourism_relevant' };
  }

  // 3. Exact Destination Relevance
  if (!isItemRelevantToDestination(combinedText, profile)) {
    return { accepted: false, reason: 'not_relevant' };
  }

  // 4. Publication timestamp check
  const pubDateObj = new Date(item.pubDate);
  if (isNaN(pubDateObj.getTime())) {
    return { accepted: false, reason: 'expired_window' };
  }

  const ageMs = now.getTime() - pubDateObj.getTime();
  // Reject wildly future-dated items (> 2 hours)
  if (ageMs < -2 * 3600 * 1000) {
    return { accepted: false, reason: 'expired_window' };
  }

  const combinedLower = combinedText.toLowerCase();

  // High-priority restriction / closure indicators
  const explicitClosurePhrases = [
    'closed for tourists',
    'closed for visitors',
    'closed today',
    'shut for visitors',
    'prohibits entry',
    'ban on entry',
    'entry banned',
    'entry restricted',
    'restricted entry',
    'no entry',
    'section 144',
    'curfew',
    'temporarily closed',
    'temporarily shut',
    'public entry barred',
    'shut to public',
    'प्रवेश बंद',
    'बंद राहणार',
  ];
  const strongRestrictionSignals = ['closed', 'shut', 'banned', 'restricted'];
  const corroboratingAuthorityOrCivic = [
    'forest department',
    'police',
    'district collector',
    'collector',
    'administration',
    'asi',
    'archaeological survey',
    'trust',
    'pmc',
    'pcmc',
    'pwd',
    'imd',
    'red alert',
    'orange alert',
    'order',
    'advisory',
    'notice',
    'traffic',
    'maintenance',
  ];
  const hazardKeywords = [
    'landslide',
    'flash flood',
    'red alert',
    'heavy rain',
    'leopard',
    'drowning',
    'road collapse',
    'boulder',
    'fog warning',
  ];

  const hasCorroboration =
    sourceCheck.tier === 'official_govt' ||
    corroboratingAuthorityOrCivic.some((k) => combinedLower.includes(k));

  const isConfirmedClosure =
    explicitClosurePhrases.some((p) => combinedLower.includes(p)) ||
    (strongRestrictionSignals.some((k) => combinedLower.includes(k)) && hasCorroboration);

  const isUrgentHazard = hazardKeywords.some((k) => combinedLower.includes(k));

  const safePubIso = pubDateObj.toISOString();
  const baseId = Buffer.from(item.link).toString('base64').slice(0, 16);

  // HIGH-PRIORITY CLOSURE / RESTRICTION / HAZARD -> TODAY ONLY (Same IST calendar day)
  if (isConfirmedClosure || isUrgentHazard) {
    if (!isSameIstDay(pubDateObj, now)) {
      // Yesterday's or older restriction/closure news must NOT mark the place closed today!
      return { accepted: false, reason: 'expired_window' };
    }

    const fullyClosed =
      explicitClosurePhrases.some((p) => combinedLower.includes(p)) &&
      (combinedLower.includes('closed') || combinedLower.includes('prohibits entry') || combinedLower.includes('ban on entry') || combinedLower.includes('प्रवेश बंद'));

    const statusImpact: DestinationStatusType = fullyClosed ? 'closed' : isConfirmedClosure ? 'restricted' : 'warning';
    const severity: DestinationAlert['severity'] = fullyClosed || isUrgentHazard ? 'urgent' : 'moderate';
    const endOfDayIso = getIstEndOfDayIso(pubDateObj);

    const alert: DestinationAlert = {
      id: `news-alert-${baseId}`,
      destinationSlug: profile.slug,
      destinationName: profile.primaryNameEn,
      destinationNameMr: profile.primaryNameMr,
      title: item.title,
      severity,
      category: isConfirmedClosure ? 'closure' : 'weather',
      sourceType: sourceCheck.tier === 'official_govt' ? 'official_order' : hasCorroboration ? 'authority_advisory' : 'news_report',
      isOfficialOrder: sourceCheck.tier === 'official_govt',
      statusImpact,
      summary: item.description || item.title,
      canEnter: fullyClosed ? false : true,
      canTrek: fullyClosed ? false : null,
      canDarshan: fullyClosed ? false : null,
      effectiveFrom: safePubIso,
      effectiveUntil: endOfDayIso, // Strictly expires at 23:59:59 IST today
      issuingAuthority:
        sourceCheck.tier === 'official_govt'
          ? item.source || profile.administrativeBody
          : `${item.source || sourceCheck.domain} (Verified Press Report)`,
      authorityType: sourceCheck.tier === 'official_govt' ? 'district_admin' : 'news_publisher',
      sourceName: item.source || sourceCheck.domain,
      sourceUrl: item.link,
      sourceDomain: sourceCheck.domain,
      isTrustedSource: true,
      retentionPolicy: 'today_only',
      verifiedAt: now.toISOString(),
      isExpired: false,
    };

    return { accepted: true, kind: 'alert', alert };
  }

  // HELPFUL TOURISM NEWS -> 3 DAYS (72 HOURS) MAX RETENTION
  if (ageMs > TOURISM_NEWS_MAX_AGE_MS) {
    return { accepted: false, reason: 'expired_window' };
  }

  const isHelpfulTourismInfo =
    sourceCheck.tier === 'official_govt' ||
    HELPFUL_TOURISM_PATTERNS.some((p) => combinedLower.includes(p)) ||
    isItemRelevantToDestination(item.title, profile);

  if (!isHelpfulTourismInfo) {
    return { accepted: false, reason: 'not_tourism_relevant' };
  }

  const threeDayExpiryIso = new Date(pubDateObj.getTime() + TOURISM_NEWS_MAX_AGE_MS).toISOString();

  const newsAlert: DestinationAlert = {
    id: `news-${baseId}`,
    destinationSlug: profile.slug,
    destinationName: profile.primaryNameEn,
    destinationNameMr: profile.primaryNameMr,
    title: item.title,
    severity: 'advisory',
    category: 'general',
    sourceType: sourceCheck.tier === 'official_govt' ? 'authority_advisory' : 'news_report',
    isOfficialOrder: sourceCheck.tier === 'official_govt',
    statusImpact: 'open',
    summary: item.description || item.title,
    canEnter: null,
    canTrek: null,
    canDarshan: null,
    effectiveFrom: safePubIso,
    effectiveUntil: threeDayExpiryIso, // Strictly 3-day tourism news window
    issuingAuthority: item.source || sourceCheck.domain,
    authorityType: sourceCheck.tier === 'official_govt' ? 'district_admin' : 'news_publisher',
    sourceName: item.source || sourceCheck.domain,
    sourceUrl: item.link,
    sourceDomain: sourceCheck.domain,
    isTrustedSource: true,
    retentionPolicy: 'three_days',
    verifiedAt: now.toISOString(),
    isExpired: false,
  };

  return { accepted: true, kind: 'tourism_news', alert: newsAlert };
}

/**
 * Fetch live recent news (last 3 days) for a destination from Google News RSS with timeout protection.
 */
async function fetchDestinationNewsRss(profile: DestinationKeywordsProfile): Promise<RawRssItem[]> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2600); // 2.6s safety timeout

    // Query strictly for the last 3 days so outdated incidents never flood results
    const mainName = profile.aliases[0] || profile.primaryNameEn.split(' (')[0];
    const queryStr = `"${mainName}" Pune when:3d`;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(queryStr)}&hl=en-IN&gl=IN&ceid=IN:en`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ExplorePune-SafetyMonitor/3.0 (Pune Tourism Verified News Engine)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
      next: { revalidate: 900 }, // 15 minutes Next.js ISR cache
    });

    clearTimeout(timeout);

    if (!res.ok) {
      return [];
    }

    const xml = await res.text();
    return parseRssXml(xml);
  } catch (err) {
    console.warn(`[liveStatusService] RSS fetch skipped or timed out for ${profile.slug}:`, (err as any)?.message);
    return [];
  }
}

/**
 * Find or create a keyword profile for any destination slug.
 */
export function getOrCreateDestinationProfile(slug: string): DestinationKeywordsProfile {
  const cleanSlug = slug.toLowerCase().trim();
  const normalized = cleanSlug.replace(/[-_]/g, ' ');

  if (DESTINATION_PROFILES[cleanSlug]) {
    return DESTINATION_PROFILES[cleanSlug];
  }

  for (const prof of Object.values(DESTINATION_PROFILES)) {
    if (
      prof.slug === cleanSlug ||
      prof.aliases.some((a) => {
        const aNorm = a.toLowerCase().trim().replace(/[-_]/g, ' ');
        return aNorm === normalized || a.toLowerCase().trim() === cleanSlug;
      })
    ) {
      return prof;
    }
  }

  const place = ALL_STRUCTURED_PLACES.find(
    (p) =>
      p.slug === cleanSlug ||
      p.id === cleanSlug ||
      p.name.toLowerCase().trim().replace(/[-_]/g, ' ') === normalized
  );
  const primaryNameEn = place ? place.name : cleanSlug.replace(/-/g, ' ');
  const primaryNameMr = place?.name_mr || primaryNameEn;
  const category = place?.category_slug || place?.category || 'general';

  const cleanName = primaryNameEn.split(' (')[0].trim();
  const aliases = [cleanName.toLowerCase(), cleanSlug.replace(/-/g, ' ')];

  return {
    slug: cleanSlug,
    primaryNameEn,
    primaryNameMr,
    category,
    aliases,
    keywords: [cleanName.toLowerCase()],
    marathiKeywords: primaryNameMr ? [primaryNameMr] : [],
    locality: place?.address || 'Pune District',
    administrativeBody: 'Pune District Administration',
    administrativeBodyMr: 'पुणे जिल्हा प्रशासन',
    officialPortalUrl: 'https://pune.gov.in/',
  };
}

/**
 * Evaluates the overall Live Destination Status for today (IST).
 * Automatically invalidates cache across IST midnight rollover or after 15 minutes.
 */
export async function getDestinationLiveStatus(
  slug: string,
  forceRefresh = false,
  nowOverride?: Date
): Promise<DestinationLiveStatusSummary> {
  const cleanSlug = slug.toLowerCase().trim();
  const profile = getOrCreateDestinationProfile(cleanSlug);
  const nowDate = nowOverride || new Date();
  const nowMs = nowDate.getTime();
  const todayIstKey = formatIstDateKey(nowDate);

  // Check cache unless forceRefresh OR IST calendar day rolled over since cache entry
  if (!forceRefresh) {
    const cached = STATUS_CACHE.get(profile.slug) || STATUS_CACHE.get(cleanSlug);
    if (cached && nowMs - cached.timestamp < CACHE_TTL_MS && cached.istDayKey === todayIstKey) {
      return cached.summary;
    }
  }

  // 1. Collect Standing Official Orders strictly for this destination
  const standingOrders = OFFICIAL_STANDING_REGULATIONS.filter((alert) => {
    if (alert.destinationSlug !== profile.slug && alert.destinationSlug !== cleanSlug) return false;
    return !isAlertExpired(alert, nowDate);
  }).map((order) => ({
    ...order,
    isTrustedSource: true,
    retentionPolicy: order.effectiveUntil ? ('three_days' as const) : ('standing_order' as const),
  }));

  // 2. Fetch live news & apply Trusted-Source, Anti-Rumor, and 1-Day / 3-Day Window Rules
  let rawNewsItems: RawRssItem[] = [];
  let rssFetchSucceeded = false;
  try {
    rawNewsItems = await fetchDestinationNewsRss(profile);
    rssFetchSucceeded = rawNewsItems.length > 0;
  } catch {
    rssFetchSucceeded = false;
  }

  const activeAlerts: DestinationAlert[] = [...standingOrders];
  const newsUpdates: DestinationAlert[] = [];

  for (const item of rawNewsItems) {
    const evaluation = evaluateNewsArticle(item, profile, nowDate);
    if (!evaluation.accepted || !evaluation.alert) continue;

    if (evaluation.kind === 'alert') {
      activeAlerts.push(evaluation.alert);
    } else {
      newsUpdates.push(evaluation.alert);
    }
  }

  // Deduplicate by URL & normalized title
  const seenAlertUrls = new Set<string>();
  const seenAlertTitles = new Set<string>();
  const dedupedAlerts = activeAlerts.filter((a) => {
    const normTitle = a.title.toLowerCase().trim();
    if (seenAlertUrls.has(a.sourceUrl) || seenAlertTitles.has(normTitle)) return false;
    seenAlertUrls.add(a.sourceUrl);
    seenAlertTitles.add(normTitle);
    return true;
  });

  const seenNewsKeys = new Set<string>();
  const dedupedNews = newsUpdates
    .filter((n) => {
      const normTitle = n.title.toLowerCase().trim();
      if (seenNewsKeys.has(n.sourceUrl) || seenNewsKeys.has(normTitle)) return false;
      seenNewsKeys.add(n.sourceUrl);
      seenNewsKeys.add(normTitle);
      return true;
    })
    // Latest news always appears first
    .sort((a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime());

  // Sort active alerts: urgent > moderate > advisory, then newest first
  const severityScore: Record<DestinationAlert['severity'], number> = { urgent: 3, moderate: 2, advisory: 1 };
  dedupedAlerts.sort((a, b) => {
    const diff = severityScore[b.severity] - severityScore[a.severity];
    if (diff !== 0) return diff;
    return new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime();
  });

  // 3. Determine Overall Status
  let overallStatus: DestinationStatusType = 'open';
  let badgeClass = 'status-open';
  let statusLabelEn = 'Open — No active restriction found';
  let statusLabelMr = 'सुरू — कोणताही सक्रिय निर्बंध नाही';
  let headlineEn = 'Normal operations verified in latest sources.';
  let headlineMr = 'ताज्या उपलब्ध माहितीनुसार नियमित सुरू आहे.';

  let canEnter: boolean | null = true;
  let canTrek: boolean | null = profile.category === 'forts' ? true : null;
  let canDarshan: boolean | null = profile.category === 'temples' ? true : null;

  const hasClosure = dedupedAlerts.some((a) => a.statusImpact === 'closed');
  const hasRestricted = dedupedAlerts.some((a) => a.statusImpact === 'restricted');
  const hasWarning = dedupedAlerts.some((a) => a.statusImpact === 'warning');

  if (hasClosure) {
    overallStatus = 'closed';
    badgeClass = 'status-closed';
    statusLabelEn = 'Closed';
    statusLabelMr = 'सध्या बंद';
    const closureAlert = dedupedAlerts.find((a) => a.statusImpact === 'closed');
    headlineEn = closureAlert ? closureAlert.title : 'Authoritative source confirms current closure.';
    headlineMr = closureAlert?.titleMr || 'अधिकृत आदेशानुसार सध्या प्रवेश बंद आहे.';
    canEnter = false;
    if (canTrek !== null) canTrek = false;
    if (canDarshan !== null) canDarshan = false;
  } else if (hasRestricted) {
    overallStatus = 'restricted';
    badgeClass = 'status-restricted';
    statusLabelEn = 'Restricted Entry';
    statusLabelMr = 'मर्यादित प्रवेश / नियम लागू';
    const restrAlert = dedupedAlerts.find((a) => a.statusImpact === 'restricted');
    headlineEn = restrAlert ? restrAlert.title : 'Entry or trekking is limited under official regulations.';
    headlineMr = restrAlert?.titleMr || 'अधिकृत नियमांनुसार वेळ किंवा ट्रेकिंग मर्यादित आहे.';
    if (restrAlert?.canEnter !== undefined) canEnter = restrAlert.canEnter;
    if (restrAlert?.canTrek !== undefined) canTrek = restrAlert.canTrek;
    if (restrAlert?.canDarshan !== undefined) canDarshan = restrAlert.canDarshan;
  } else if (hasWarning) {
    overallStatus = 'warning';
    badgeClass = 'status-warning';
    statusLabelEn = 'Safety Warning';
    statusLabelMr = 'सुरक्षा सतर्कता सूचना';
    const warnAlert = dedupedAlerts.find((a) => a.statusImpact === 'warning');
    headlineEn = warnAlert ? warnAlert.title : 'Official hazard or safety advisory is active.';
    headlineMr = warnAlert?.titleMr || 'प्रशासनाकडून सावधगिरीचा इशारा देण्यात आला आहे.';
    if (warnAlert?.canEnter !== undefined) canEnter = warnAlert.canEnter;
    if (warnAlert?.canTrek !== undefined) canTrek = warnAlert.canTrek;
  } else if (!rssFetchSucceeded) {
    overallStatus = 'unconfirmed';
    badgeClass = 'status-unconfirmed';
    statusLabelEn = 'Advisory Check Unavailable';
    statusLabelMr = 'ताजी सूचना तपासणी अनुपलब्ध';
    headlineEn = 'Live advisory feeds could not be reached right now; confirm locally before visiting.';
    headlineMr = 'ताज्या अधिकृत सूचना तपासता आल्या नाहीत; भेटीपूर्वी स्थानिक पातळीवर खात्री करा.';
    canEnter = null;
    canTrek = null;
    canDarshan = null;
  } else {
    overallStatus = 'open';
    badgeClass = 'status-open';
    statusLabelEn = 'No active restriction in latest feed';
    statusLabelMr = 'ताज्या नोंदींमध्ये सक्रिय निर्बंध आढळला नाही';
    headlineEn = 'No closure or restriction reported in the latest fetched sources.';
    headlineMr = 'ताज्या तपासलेल्या स्रोतांमध्ये कोणताही बंद किंवा निर्बंध आढळलेला नाही.';
  }

  const lastVerifiedIso = nowDate.toISOString();
  const lastVerifiedAt = formatIstTimestamp(lastVerifiedIso);

  const summary: DestinationLiveStatusSummary = {
    destinationSlug: profile.slug,
    destinationName: profile.primaryNameEn,
    destinationNameMr: profile.primaryNameMr,
    status: overallStatus,
    statusLabelEn,
    statusLabelMr,
    badgeClass,
    headlineEn,
    headlineMr,
    canEnter,
    canTrek,
    canDarshan,
    activeAlerts: dedupedAlerts,
    newsUpdates: dedupedNews.slice(0, 5), // top 5 latest verified tourism news items
    lastVerifiedAt,
    lastVerifiedIso,
    sourceCount: dedupedAlerts.length + Math.min(dedupedNews.length, 5),
    isStale: !rssFetchSucceeded,
  };

  if (!nowOverride) {
    STATUS_CACHE.set(profile.slug, { summary, timestamp: nowMs, istDayKey: todayIstKey });
    if (cleanSlug !== profile.slug) {
      STATUS_CACHE.set(cleanSlug, { summary, timestamp: nowMs, istDayKey: todayIstKey });
    }
  }

  return summary;
}

/**
 * Clears in-memory status cache (used by daily cron or test resets).
 */
export function clearStatusCache(): void {
  STATUS_CACHE.clear();
}

/**
 * Refreshes live status & trusted news across all monitored destination profiles.
 * Designed to run daily/regularly via scheduled cron and background checks.
 */
export async function refreshAllMonitoredDestinationsStatus(
  targetSlugs?: string[]
): Promise<{
  checkedAtIst: string;
  istDayKey: string;
  refreshedCount: number;
  flaggedCount: number;
  results: Array<{
    slug: string;
    status: DestinationStatusType;
    alerts: number;
    newsCount: number;
  }>;
}> {
  const slugs = targetSlugs && targetSlugs.length > 0 ? targetSlugs : Object.keys(DESTINATION_PROFILES);
  const now = new Date();
  const results = await Promise.all(
    slugs.map(async (s) => {
      const summary = await getDestinationLiveStatus(s, true);
      return {
        slug: summary.destinationSlug,
        status: summary.status,
        alerts: summary.activeAlerts.length,
        newsCount: summary.newsUpdates.length,
      };
    })
  );

  return {
    checkedAtIst: formatIstTimestamp(now.toISOString()),
    istDayKey: formatIstDateKey(now),
    refreshedCount: results.length,
    flaggedCount: results.filter((r) => r.status === 'closed' || r.status === 'restricted' || r.status === 'warning').length,
    results,
  };
}
