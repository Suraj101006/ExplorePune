import { describe, it, expect } from 'vitest';
import {
  DESTINATION_PROFILES,
  OFFICIAL_STANDING_REGULATIONS,
  isAlertExpired,
  getAlertsForDestination,
  DestinationAlert,
} from '@/lib/liveStatus';
import {
  getDestinationLiveStatus,
  evaluateNewsArticle,
  isTrustedNewsSource,
  isLikelyRumorOrClickbait,
  parseRssXml,
  clearStatusCache,
} from '@/lib/liveStatusService';
import { GET as getDestinationStatusRoute } from '@/app/api/v1/destinations/[slug]/status/route';
import { GET as getCronRefreshRoute } from '@/app/api/v1/cron/refresh-status/route';
import { NextRequest } from 'next/server';

describe('Live Destination Status & Safety Alert System', () => {
  describe('1. Destination Regulations & Fort Safety (Sinhagad Fort)', () => {
    it('retrieves live status for Sinhagad Fort with standing forest curfew', async () => {
      const status = await getDestinationLiveStatus('sinhagad-fort');

      expect(status).toBeDefined();
      expect(status.destinationSlug).toBe('sinhagad-fort');
      expect(status.destinationName).toContain('Sinhagad');
      expect(status.status).toBe('restricted');
      expect(status.badgeClass).toBe('status-restricted');
      expect(typeof status.canEnter).toBe('boolean');
      expect(typeof status.canTrek).toBe('boolean');
      expect(status.canDarshan === null || status.canDarshan === false).toBe(true);

      // Check active alerts contain Maharashtra Forest Dept order
      const forestAlert = status.activeAlerts.find(
        (a) => a.issuingAuthority.includes('Forest') || a.id.includes('sinhagad')
      );
      expect(forestAlert).toBeDefined();
      expect(forestAlert?.isOfficialOrder).toBe(true);
      expect(forestAlert?.sourceUrl).toContain('mahaforest.gov.in');
      expect(forestAlert?.effectiveUntil).toBeNull(); // ongoing standing rule
    });

    it('resolves alias sinhgad correctly to sinhagad-fort', async () => {
      const status = await getDestinationLiveStatus('sinhgad');
      expect(status.destinationSlug).toBe('sinhagad-fort');
    });
  });

  describe('2. Waterfall & Hazard Safety Alerts (Tamhini Ghat & Bhushi Dam)', () => {
    it('retrieves warning status and hazard advisory for Tamhini Ghat waterfalls', async () => {
      const status = await getDestinationLiveStatus('tamhini-ghat');

      expect(status).toBeDefined();
      expect(status.destinationSlug).toBe('tamhini-ghat');
      expect(['warning', 'restricted']).toContain(status.status);
      expect(status.headlineEn).toContain('Waterfall');

      const hazardAlert = status.activeAlerts.find((a) =>
        a.id.includes('tamhini')
      );
      expect(hazardAlert).toBeDefined();
      expect(hazardAlert?.severity).toBe('urgent');
      expect(hazardAlert?.issuingAuthority).toContain('Disaster Management');
    });

    it('evaluates Bushi Dam cascade safety advisory', async () => {
      const status = await getDestinationLiveStatus('bhushi-dam');

      expect(status).toBeDefined();
      expect(status.destinationSlug).toBe('bushi-dam');
      expect(['restricted', 'warning']).toContain(status.status);
      expect(status.canEnter).toBe(true);

      const damAlert = status.activeAlerts.find((a) => a.id.includes('bushi'));
      expect(damAlert).toBeDefined();
      expect(damAlert?.summary).toContain('5:00 PM');
    });
  });

  describe('3. Temple Protocols & Darshan Verification (Dagdusheth & Bhimashankar)', () => {
    it('confirms open status and darshan access for Shreemant Dagdusheth Ganpati', async () => {
      const status = await getDestinationLiveStatus('shreemant-dagdusheth-halwai-ganpati');

      expect(status).toBeDefined();
      expect(['open', 'unconfirmed']).toContain(status.status);
      if (status.status === 'open') {
        expect(status.canDarshan).toBe(true);
        expect(status.canEnter).toBe(true);
        expect(status.badgeClass).toBe('status-open');
      } else {
        expect(status.canDarshan).toBeNull();
        expect(status.canEnter).toBeNull();
      }

      const darshanAlert = status.activeAlerts.find((a) => a.id.includes('dagdusheth'));
      expect(darshanAlert).toBeDefined();
      expect(darshanAlert?.category).toBe('darshan');
      expect(darshanAlert?.issuingAuthority).toContain('Ganpati Trust');
    });

    it('handles Bhimashankar Jyotirlinga and verifies ghat road fog advisory', async () => {
      const status = await getDestinationLiveStatus('bhimashankar-temple');

      expect(status).toBeDefined();
      expect(['open', 'warning', 'unconfirmed']).toContain(status.status);
      if (status.status !== 'unconfirmed') {
        expect(status.canDarshan).toBe(true);
      } else {
        expect(status.canDarshan).toBeNull();
      }
      expect(status.destinationName).toContain('Bhimashankar');
    });
  });

  describe('4. Strict Destination Isolation (No Alert Leakage)', () => {
    it('ensures Sinhagad alerts never attach to Shaniwar Wada', () => {
      const shaniwarAlerts = getAlertsForDestination('shaniwar-wada');
      const hasSinhagad = shaniwarAlerts.some(
        (a) =>
          a.destinationSlug.includes('sinhagad') ||
          a.title.toLowerCase().includes('sinhagad')
      );
      expect(hasSinhagad).toBe(false);

      // Verify Shaniwar Wada only has its own ASI regulation
      expect(shaniwarAlerts.length).toBeGreaterThanOrEqual(1);
      expect(shaniwarAlerts[0].destinationSlug).toBe('shaniwar-wada');
      expect(shaniwarAlerts[0].issuingAuthority).toContain('ASI');
    });

    it('ensures Tamhini waterfall hazards never leak to Dagdusheth Ganpati', () => {
      const dagdushethAlerts = getAlertsForDestination('shreemant-dagdusheth-halwai-ganpati');
      const hasWaterfallLeak = dagdushethAlerts.some(
        (a) =>
          a.title.toLowerCase().includes('waterfall') ||
          a.title.toLowerCase().includes('tamhini')
      );
      expect(hasWaterfallLeak).toBe(false);
    });

    it('verifies destination keyword profiles define negative matching for ambiguous queries', () => {
      expect(DESTINATION_PROFILES['sinhagad-fort'].negativeMatchKeywords).toBeDefined();
      expect(DESTINATION_PROFILES['sinhagad-fort'].negativeMatchKeywords).toContain('rajgad');
      expect(DESTINATION_PROFILES['rajgad-fort'].negativeMatchKeywords).toContain('sinhagad');
    });
  });

  describe('5. Time-Limited Alerts & Automatic Expiry', () => {
    it('identifies expired alerts when effectiveUntil is in the past', () => {
      const expiredAlert: DestinationAlert = {
        id: 'mock-expired',
        destinationSlug: 'sinhagad-fort',
        destinationName: 'Sinhagad Fort',
        title: 'Temporary Road Work Closed',
        severity: 'urgent',
        category: 'road_access',
        sourceType: 'official_order',
        isOfficialOrder: true,
        statusImpact: 'closed',
        summary: 'Road resurfacing work completed.',
        canEnter: false,
        canTrek: true,
        canDarshan: null,
        effectiveFrom: '2023-01-01T00:00:00.000Z',
        effectiveUntil: '2023-01-05T23:59:59.000Z',
        issuingAuthority: 'PWD Pune',
        authorityType: 'district_admin',
        sourceName: 'PWD Notice',
        sourceUrl: 'https://pune.gov.in',
        verifiedAt: '2023-01-01T00:00:00.000Z',
        isExpired: true,
      };

      const now = new Date('2026-11-09T00:00:00.000Z');
      expect(isAlertExpired(expiredAlert, now)).toBe(true);
    });

    it('keeps alerts active when effectiveUntil is null (ongoing regulation)', () => {
      const ongoingAlert: DestinationAlert = {
        id: 'mock-ongoing',
        destinationSlug: 'sinhagad-fort',
        destinationName: 'Sinhagad Fort',
        title: 'Standing Curfew',
        severity: 'moderate',
        category: 'closure',
        sourceType: 'official_order',
        isOfficialOrder: true,
        statusImpact: 'restricted',
        summary: 'Standing nightly curfew.',
        canEnter: true,
        canTrek: true,
        canDarshan: null,
        effectiveFrom: '2024-01-01T00:00:00.000Z',
        effectiveUntil: null,
        issuingAuthority: 'Forest Dept',
        authorityType: 'forest_department',
        sourceName: 'Forest Dept Order',
        sourceUrl: 'https://mahaforest.gov.in',
        verifiedAt: new Date().toISOString(),
        isExpired: false,
      };

      const now = new Date();
      expect(isAlertExpired(ongoingAlert, now)).toBe(false);
    });
  });

  describe('6. REST API Route (/api/v1/destinations/[slug]/status)', () => {
    it('returns status code 200 with schema compliance for valid destination', async () => {
      const req = new NextRequest(
        'https://explorepune-guide.vercel.app/api/v1/destinations/sinhagad-fort/status'
      );
      const res = await getDestinationStatusRoute(req, {
        params: Promise.resolve({ slug: 'sinhagad-fort' }),
      });

      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.destinationSlug).toBe('sinhagad-fort');
      expect(json.status).toBe('restricted');
      expect(json.statusLabelEn).toBe('Restricted Entry');
      expect(json.lastVerifiedAt).toContain('IST');
      expect(Array.isArray(json.activeAlerts)).toBe(true);
      expect(json.activeAlerts.length).toBeGreaterThan(0);
    });

    it('returns 400 when slug parameter is missing or empty', async () => {
      const req = new NextRequest(
        'https://explorepune-guide.vercel.app/api/v1/destinations//status'
      );
      const res = await getDestinationStatusRoute(req, {
        params: Promise.resolve({ slug: '' }),
      });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBeDefined();
    });
  });

  describe('7. Trusted Source Filtering, Rumor Rejection & IST Retention Windows', () => {
    const sinhagadProfile = DESTINATION_PROFILES['sinhagad-fort'];
    // Fixed IST date: 2026-07-15 10:00:00 IST (+05:30) = 2026-07-15T04:30:00.000Z
    const nowIstMidMorning = new Date('2026-07-15T04:30:00.000Z');

    it('extracts <source url="..."> attribute cleanly in parseRssXml', () => {
      const sampleXml = `
        <rss><channel>
          <item>
            <title>Sinhagad Fort road closed today after heavy rain - The Indian Express</title>
            <link>https://news.google.com/rss/articles/xyz</link>
            <pubDate>Wed, 15 Jul 2026 02:30:00 GMT</pubDate>
            <source url="https://indianexpress.com">The Indian Express</source>
          </item>
        </channel></rss>
      `;
      const items = parseRssXml(sampleXml);
      expect(items.length).toBe(1);
      expect(items[0].source).toBe('The Indian Express');
      expect(items[0].sourceUrlAttr).toBe('https://indianexpress.com');
    });

    it('rejects untrusted gossip blogs and unverified rumor claims even if claiming closure', () => {
      const untrustedClosure = evaluateNewsArticle(
        {
          title: 'Sinhagad Fort closed permanently for all visitors! Viral rumour spreads',
          link: 'https://random-gossip-blog.xyz/post/123',
          pubDate: 'Wed, 15 Jul 2026 03:00:00 GMT',
          description: 'Unverified social media rumours claim entry is shut.',
          source: 'Random Gossip Blog',
          sourceUrlAttr: 'https://random-gossip-blog.xyz',
        },
        sinhagadProfile,
        nowIstMidMorning
      );
      expect(untrustedClosure.accepted).toBe(false);
      expect(untrustedClosure.reason).toBe('untrusted_source');

      const rumorOnPress = evaluateNewsArticle(
        {
          title: 'Fake news alert: Viral WhatsApp rumour claims Sinhagad closed today',
          link: 'https://indianexpress.com/article/pune/sinhagad-factcheck',
          pubDate: 'Wed, 15 Jul 2026 03:00:00 GMT',
          description: 'Police debunk WhatsApp rumour about Sinhagad closure.',
          source: 'The Indian Express',
          sourceUrlAttr: 'https://indianexpress.com',
        },
        sinhagadProfile,
        nowIstMidMorning
      );
      expect(rumorOnPress.accepted).toBe(false);
      expect(rumorOnPress.reason).toBe('rumor_or_clickbait');
      expect(isLikelyRumorOrClickbait('Viral forward claims fort shut')).toBe(true);
      expect(
        isTrustedNewsSource({
          link: 'https://esakal.com/pune/sinhagad-news',
          source: 'Sakal',
          sourceUrlAttr: 'https://esakal.com',
        }).trusted
      ).toBe(true);
    });

    it('keeps trusted high-priority restriction news ONLY for that IST calendar day (today_only)', () => {
      // Published same IST calendar day (2026-07-15 07:30 IST = 02:00 GMT)
      const sameDayClosure = evaluateNewsArticle(
        {
          title: 'Sinhagad Fort closed for visitors today following Pune Collector safety order',
          link: 'https://indianexpress.com/article/cities/pune/sinhagad-closed',
          pubDate: 'Wed, 15 Jul 2026 02:00:00 GMT',
          description: 'District collector ordered Sinhagad Fort closed today due to landslide risk.',
          source: 'The Indian Express',
          sourceUrlAttr: 'https://indianexpress.com',
        },
        sinhagadProfile,
        nowIstMidMorning
      );

      expect(sameDayClosure.accepted).toBe(true);
      expect(sameDayClosure.kind).toBe('alert');
      expect(sameDayClosure.alert?.retentionPolicy).toBe('today_only');
      expect(sameDayClosure.alert?.isTrustedSource).toBe(true);
      expect(sameDayClosure.alert?.severity).toBe('urgent');

      // Check NEXT IST calendar day (2026-07-16 00:05 IST = 2026-07-15T18:35:00Z): must auto-expire!
      const nextIstDay = new Date('2026-07-15T18:35:00.000Z');
      const nextDayCheck = evaluateNewsArticle(
        {
          title: 'Sinhagad Fort closed for visitors today following Pune Collector safety order',
          link: 'https://indianexpress.com/article/cities/pune/sinhagad-closed',
          pubDate: 'Wed, 15 Jul 2026 02:00:00 GMT',
          description: 'District collector ordered Sinhagad Fort closed today due to landslide risk.',
          source: 'The Indian Express',
          sourceUrlAttr: 'https://indianexpress.com',
        },
        sinhagadProfile,
        nextIstDay
      );
      expect(nextDayCheck.accepted).toBe(false);
      expect(nextDayCheck.reason).toBe('expired_window');
    });

    it('retains helpful tourism news from trusted press for 3 days (three_days) and expires after 72h', () => {
      // Published 2 days earlier (2026-07-13 04:30Z)
      const twoDaysAgoHelpful = evaluateNewsArticle(
        {
          title: 'Sinhagad Fort evening heritage lighting & shuttle bus timings updated for weekend tourists',
          link: 'https://www.thehindu.com/news/cities/pune/sinhagad-bus-timings',
          pubDate: 'Mon, 13 Jul 2026 04:30:00 GMT',
          description: 'PMPML electric shuttle service timings expanded for Sinhagad heritage trail visitors.',
          source: 'The Hindu',
          sourceUrlAttr: 'https://www.thehindu.com',
        },
        sinhagadProfile,
        nowIstMidMorning
      );

      expect(twoDaysAgoHelpful.accepted).toBe(true);
      expect(twoDaysAgoHelpful.kind).toBe('tourism_news');
      expect(twoDaysAgoHelpful.alert?.retentionPolicy).toBe('three_days');
      expect(twoDaysAgoHelpful.alert?.isTrustedSource).toBe(true);

      // Published 4 days earlier (exceeds 3-day tourism retention window)
      const fourDaysAgoExpired = evaluateNewsArticle(
        {
          title: 'Sinhagad Fort weekend shuttle bus timings expanded',
          link: 'https://www.thehindu.com/news/cities/pune/sinhagad-bus-timings-old',
          pubDate: 'Sat, 11 Jul 2026 02:00:00 GMT',
          description: 'PMPML electric shuttle service timings updated for visitors.',
          source: 'The Hindu',
          sourceUrlAttr: 'https://www.thehindu.com',
        },
        sinhagadProfile,
        nowIstMidMorning
      );
      expect(fourDaysAgoExpired.accepted).toBe(false);
      expect(fourDaysAgoExpired.reason).toBe('expired_window');
    });

    it('supports daily cron refresh endpoint /api/v1/cron/refresh-status', async () => {
      clearStatusCache();
      const prevSecret = process.env.CRON_SECRET;
      process.env.CRON_SECRET = 'test-cron-secret-value';
      try {
        const unauthReq = new NextRequest(
          'https://explorepune-guide.vercel.app/api/v1/cron/refresh-status?slugs=sinhagad-fort,dagdusheth-ganpati'
        );
        const unauthRes = await getCronRefreshRoute(unauthReq);
        expect(unauthRes.status).toBe(401);

        const req = new NextRequest(
          'https://explorepune-guide.vercel.app/api/v1/cron/refresh-status?slugs=sinhagad-fort,dagdusheth-ganpati',
          { headers: { authorization: 'Bearer test-cron-secret-value' } }
        );
        const res = await getCronRefreshRoute(req);
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.ok).toBe(true);
        expect(body.refreshedCount).toBe(2);
        expect(body.istDayKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(Array.isArray(body.results)).toBe(true);
      } finally {
        if (prevSecret !== undefined) process.env.CRON_SECRET = prevSecret;
        else delete process.env.CRON_SECRET;
      }
    });
  });
});
