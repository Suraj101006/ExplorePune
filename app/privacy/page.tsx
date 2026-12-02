'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { openCookiePreferencesModal } from '@/lib/cookies';

export default function PrivacyPolicyPage() {
  const { isMr: globalIsMr } = useLanguage();
  const [activeLang, setActiveLang] = useState<'en' | 'mr'>(globalIsMr ? 'mr' : 'en');
  const isMr = activeLang === 'mr';

  return (
    <main className="wrap" style={{ paddingTop: 40, paddingBottom: 80, maxWidth: 880 }}>
      {/* Top Breadcrumb & Language Switcher */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 24,
        }}
      >
        <Link
          href="/"
          className="chip"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 14px',
            fontSize: 13,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          ← {isMr ? 'मुख्य पृष्ठावर परत जा' : 'Back to Home'}
        </Link>

        {/* DPDP Act 2023 Section 5(3) Bilingual Accessibility Switcher */}
        <div
          style={{
            display: 'inline-flex',
            background: 'var(--surface-secondary)',
            padding: 3,
            borderRadius: 999,
            border: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveLang('en')}
            style={{
              padding: '6px 14px',
              borderRadius: 999,
              border: 'none',
              background: !isMr ? 'var(--card)' : 'transparent',
              color: !isMr ? 'var(--primary)' : 'var(--muted)',
              fontWeight: !isMr ? 800 : 600,
              fontSize: 12.5,
              cursor: 'pointer',
              boxShadow: !isMr ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            English (Official)
          </button>
          <button
            type="button"
            onClick={() => setActiveLang('mr')}
            style={{
              padding: '6px 14px',
              borderRadius: 999,
              border: 'none',
              background: isMr ? 'var(--card)' : 'transparent',
              color: isMr ? 'var(--primary)' : 'var(--muted)',
              fontWeight: isMr ? 800 : 600,
              fontSize: 12.5,
              cursor: 'pointer',
              boxShadow: isMr ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            मराठी (८वी अनुसूची)
          </button>
        </div>
      </div>

      {/* Header Banner */}
      <header
        style={{
          background: 'linear-gradient(135deg, #064e3b 0%, #065f46 60%, #047857 100%)',
          color: '#ffffff',
          borderRadius: 'var(--radius-xl)',
          padding: '36px 32px',
          marginBottom: 36,
          boxShadow: '0 12px 32px rgba(6, 95, 70, 0.18)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            fontSize: 11.5,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            background: 'rgba(255, 255, 255, 0.2)',
            padding: '4px 12px',
            borderRadius: 999,
            marginBottom: 12,
          }}
        >
          🛡️ {isMr ? 'डिजिटल वैयक्तिक डेटा संरक्षण कायदा, २०२३' : 'Digital Personal Data Protection Act, 2023 (DPDP Act)'}
        </div>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 38px)', margin: '0 0 10px', color: '#ffffff', fontWeight: 800 }}>
          {isMr ? 'गोपनीयता धोरण (Privacy Policy)' : 'Privacy Policy & Data Protection Notice'}
        </h1>
        <p style={{ margin: 0, fontSize: 14.5, opacity: 0.94, lineHeight: 1.6, maxWidth: 720, color: '#f8fafc' }}>
          {isMr
            ? 'एक्सप्लोर पुणे (Explore Pune) हे व्यासपीठ भारतीय डिजिटल वैयक्तिक डेटा संरक्षण कायदा, २०२३ (DPDP Act 2023) आणि माहिती तंत्रज्ञान कायदा, २००० अंतर्गत आपल्या गोपनीयतेचा व वैयक्तिक माहितीच्या अधिकारांचा पूर्ण आदर करते.'
            : 'Explore Pune is committed to protecting your personal data, private travel journals, and statutory rights in accordance with India’s Digital Personal Data Protection Act, 2023 (Act No. 22 of 2023) and the Information Technology Act, 2000.'}
        </p>
        <div style={{ marginTop: 16, fontSize: 12.5, opacity: 0.88, color: '#d1fae5' }}>
          {isMr ? 'प्रभावी व अंतिम अद्यतन: डिसेंबर २०२६ • आवृत्ती ३.० (DPDP प्रमाणित)' : 'Effective & Last Updated: December 2026 • Version 3.0 (DPDPA Compliant)'}
        </div>
      </header>

      {/* Main Legal Content */}
      <article
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '36px 32px',
          lineHeight: 1.72,
          fontSize: 15,
          color: 'var(--ink)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {/* Section 1: Data Fiduciary Identity */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🏢</span> {isMr ? '१. डेटा फिड्युशियरी ओळख (Data Fiduciary Identity)' : '1. Data Fiduciary Details'}
          </h2>
          <p>
            {isMr ? (
              <>
                DPDP कायदा २०२३ च्या कलम २(i) नुसार, <strong>Explore Pune</strong> हे व्यासपीठ डेटा फिड्युशियरी (Data Fiduciary) म्हणून काम करते. हे व्यासपीठ <strong>सुरज ढोक (Suraj Dhok)</strong>, <strong>साहिल जाधव (Sahil Jadhav)</strong> आणि गुणवत्ता हमी (QA) व दस्तऐवजीकरण प्रमुख <strong>ईशान काकडे (Ishan Kakade)</strong> (ExplorePune टीम) यांच्याद्वारे पुणे पर्यटन, ऐतिहासिक वारसा आणि सार्वजनिक वाहतूक मार्गदर्शनासाठी संचालित केले जाते.
              </>
            ) : (
              <>
                Pursuant to Section 2(i) of the Digital Personal Data Protection Act, 2023, <strong>Explore Pune</strong> acts as the Data Fiduciary determining the purpose and means of processing personal data on this platform. Explore Pune is developed and maintained by <strong>Suraj Dhok</strong>, <strong>Sahil Jadhav</strong>, and QA &amp; Documentation Lead <strong>Ishan Kakade</strong> (ExplorePune team) for civic tourism, heritage education, and transit navigation across Pune, Maharashtra.
              </>
            )}
          </p>
          <div style={{ background: 'var(--surface-secondary)', padding: 16, borderRadius: 12, border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--ink)' }}>
            <strong>{isMr ? 'संपर्क पत्ता:' : 'Registered Contact Address:'}</strong> Explore Pune Initiative, Pune, Maharashtra 411047, India.<br />
            <strong>{isMr ? 'अधिकृत ईमेल:' : 'Official Communications:'}</strong>{' '}
            <a href="mailto:explorepune232@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>explorepune232@gmail.com</a> •{' '}
            <a href="mailto:surajdhok1010@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>surajdhok1010@gmail.com</a> •{' '}
            <a href="mailto:sj176644@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>sj176644@gmail.com</a> •{' '}
            <a href="mailto:1ishankakade@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>1ishankakade@gmail.com</a>
          </div>
        </section>

        {/* Section 2: Grounds for Processing & Personal Data Collected */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>📝</span> {isMr ? '२. संमती व संकलित वैयक्तिक डेटा (Consent & Data Collected)' : '2. Grounds for Processing & Personal Data Collected (Section 6)'}
          </h2>
          <p>
            {isMr
              ? 'DPDP कायद्याच्या कलम ६ नुसार, आम्ही वैयक्तिक डेटा केवळ स्पष्ट, मुक्त, विशिष्ट आणि सकारात्मक संमतीनेच (उदा. साइन-इन व नोंदणीवरील अनिवार्य चेकबॉक्स आणि ऐच्छिक कुकी/ब्राउझर परवानग्या) संकलित करतो:'
              : 'Under Section 6 of the DPDP Act 2023, personal data is processed strictly upon your prior, free, specific, informed, and unambiguous consent provided through affirmative action (such as the policy acceptance checkbox on Sign In / Registration, optional browser permission prompts, and our DPDP cookie preference center):'}
          </p>
          <ul style={{ paddingLeft: 22, marginTop: 10, display: 'grid', gap: 8 }}>
            <li>
              <strong>{isMr ? 'ओळख व प्रमाणीकरण माहिती (Authentication Data):' : 'Identity & Authentication Data:'}</strong>{' '}
              {isMr
                ? 'तुमचे नाव, ईमेल पत्ता, प्रोफाइल अवतार, आणि ईमेल ६-अंकी OTP पडताळणी, मोबाईल क्रमांक SMS OTP (Firebase Phone Auth व Google reCAPTCHA), किंवा Google OAuth द्वारे तयार होणारे सुरक्षित सत्र टोकन.'
                : 'Display name, email address, profile avatar, phone number (if using Mobile SMS OTP via Firebase Phone Auth and Google reCAPTCHA protection), email 6-digit OTP verification tokens, and session tokens for Email/Password or Google OAuth sign-in.'}
            </li>
            <li>
              <strong>{isMr ? 'माझा प्रवास (My Journey) व्यक्तिगत डायरी व फोटो आठवणी:' : 'My Journey Personal Travel Journal & Photo Memories:'}</strong>{' '}
              {isMr
                ? 'तुम्ही स्वतः नोंदवलेली भेट दिलेली ठिकाणे, भेटीची तारीख, वैयक्तिक प्रवास नोंदी, फोटो आठवणी, दिवसाचे/महिन्याचे रील प्रकल्प, शेअर करण्यायोग्य प्रवास कार्ड्स आणि PDF मेमरी पुस्तिका. हे फोटो व नोंदी ब्राउझरमध्ये कॉम्प्रेस करून LocalStorage मध्ये साठवले जातात व लॉग-इन वापरकर्त्यांसाठी Firebase Firestore सह सिंक होतात. नवीन प्रत्येक आठवण व भेट डीफॉल्टनुसार "खाजगी (Private)" ठेवली जाते.'
                : 'Your self-logged visited landmarks timeline, visit dates, travel notes, compressed photo memories (with optional capture dates and location names/coordinates), Day & Monthly Journey Reel drafts, Shareable Journey Cards, and client-side Travel Memory PDF exports. Journal entries and photos are stored locally in your browser (localStorage) and synced to Cloud Firestore when signed in. All new memories and visits default strictly to "Private (Only Me)" visibility unless you explicitly toggle them Public.'}
            </li>
            <li>
              <strong>{isMr ? 'अचूक जीपीएस स्थान (Optional Browser Geolocation):' : 'Optional Geolocation Data:'}</strong>{' '}
              {isMr
                ? 'केवळ तुम्ही परवानगी दिल्यास, जवळची स्थळे, अंतर व अचूक बस/मेट्रो मार्ग दाखवण्यासाठी किंवा फोटो आठवणीला स्थान जोडण्यासाठी डिव्हाइस GPS वापरले जाते. आम्ही कधीही पार्श्वभूमी (Background) ट्रॅकिंग करत नाही किंवा स्थान डेटा विकत नाही.'
                : 'Only when you explicitly grant browser location permission (such as clicking "Measure From My GPS", location tags in My Memories, or live Transit routing), device coordinates are used on-device or sent to our routing/reverse-geocoding endpoints to compute distances and nearby transit options. We never perform continuous background location tracking or sell location histories.'}
            </li>
            <li>
              <strong>{isMr ? 'कम्युनिटी पोस्ट व Ask Pune AI संवाद:' : 'Community Submissions, AI Chat & Communications:'}</strong>{' '}
              {isMr
                ? 'तुम्ही सार्वजनिक केलेले कम्युनिटी प्रवास लेख, ब्लॉग्स, यशोगाथा पडताळणी फोटो, अभिप्राय संदेश, ट्रिप प्लॅनर ईमेल PDF विनंत्या आणि Ask Pune AI चॅटबॉक्समध्ये विचारलेले प्रश्न. कृपया Ask Pune AI मध्ये आधार क्रमांक, बँक माहिती किंवा पासवर्ड अशी संवेदनशील माहिती टाकू नका.'
                : 'Public community blogs/posts, milestone proof submissions, feedback messages, itinerary email PDF dispatch requests, and travel questions sent to Ask Pune AI. Please avoid entering sensitive personal, government ID (e.g., Aadhaar/PAN), financial, or password details into AI chat prompts.'}
            </li>
          </ul>
        </section>

        {/* Section 3: Specified Purpose & Journal Privacy */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🎯</span> {isMr ? '३. माहिती प्रक्रियेचा उद्देश व गोपनीयता नियंत्रण (Section 5)' : '3. Purpose Limitation & Privacy-by-Default Controls (Section 5)'}
          </h2>
          <p>
            {isMr
              ? 'तुमचा डेटा फक्त खालील स्पष्ट आणि मर्यादित उद्देशांसाठी वापरला जातो:'
              : 'Your personal data is processed strictly for transparent, user-initiated platform functions:'}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12, marginTop: 12 }}>
            <div style={{ background: 'var(--primary-light)', border: '1px solid var(--primary-border)', padding: 14, borderRadius: 10 }}>
              <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: 4 }}>🧭 {isMr ? 'सहलीचे नियोजन व वाहतूक' : 'Itinerary & Transit Guidance'}</strong>
              <span style={{ fontSize: 13, color: 'var(--ink)' }}>{isMr ? 'पुणे मेट्रो, पीएमपीएमएल बस मार्ग आणि सानुकूल प्रवास आराखडा तयार करणे.' : 'Generating multi-stop Pune routes, transit steps, and optional PDF itinerary dispatches.'}</span>
            </div>
            <div style={{ background: 'var(--primary-light)', border: '1px solid var(--primary-border)', padding: 14, borderRadius: 10 }}>
              <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: 4 }}>📔 {isMr ? 'खाजगी प्रवास डायरी व रील्स' : 'Private Journal & PDF Exports'}</strong>
              <span style={{ fontSize: 13, color: 'var(--ink)' }}>{isMr ? 'वैयक्तिक टाइमलाइन, नकाशा, रील्स, शेअर कार्ड्स व PDF स्मरणिका—प्रत्येक आठवणीवर खाजगी/सार्वजनिक नियंत्रण.' : 'Managing your timeline, photo memories, reels, and client-side PDFs with Private-by-default & bulk privacy switches.'}</span>
            </div>
            <div style={{ background: 'var(--primary-light)', border: '1px solid var(--primary-border)', padding: 14, borderRadius: 10 }}>
              <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: 4 }}>🛡️ {isMr ? 'खाते सुरक्षा व समुदाय दर्जा' : 'Security & Content Integrity'}</strong>
              <span style={{ fontSize: 13, color: 'var(--ink)' }}>{isMr ? 'OTP प्रमाणीकरण, स्पॅम नियंत्रण आणि यशोगाथा पदकांची पडताळणी.' : 'Account verification (OTP/reCAPTCHA), community safety moderation, and milestone badge verification.'}</span>
            </div>
          </div>
        </section>

        {/* Section 4: Third-Party Service Providers & Data Sharing */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🔗</span> {isMr ? '४. त्रयस्थ सेवा प्रदाते व डेटा साठवणूक (Data Processors)' : '4. Authorized Infrastructure & Third-Party Processors'}
          </h2>
          <p>
            {isMr
              ? 'आम्ही तुमचा डेटा कधीही विकत नाही किंवा जाहिरातदारांना भाड्याने देत नाही. सेवा देण्यासाठी केवळ खालील विश्वासार्ह तांत्रिक सेवा वापरल्या जातात:'
              : 'We never sell, rent, or trade your personal data. Limited data may be processed by the following essential service providers strictly to operate platform features:'}
          </p>
          <ul style={{ paddingLeft: 22, marginTop: 8, display: 'grid', gap: 6, fontSize: 14 }}>
            <li><strong>Google Firebase (Authentication &amp; Cloud Firestore):</strong> {isMr ? 'सुरक्षित लॉग-इन, SMS OTP, वापरकर्ता प्रोफाइल, यशोगाथा व My Journey सिंक.' : 'Secure authentication, phone/email sessions, user profiles, community records, and optional journal sync.'}</li>
            <li><strong>Google Gemini API:</strong> {isMr ? 'Ask Pune AI पर्यटन प्रश्नोत्तरांसाठी त्वरित उत्तरे देणे.' : 'Processes user-typed queries in Ask Pune AI to generate contextual Pune heritage and travel answers.'}</li>
            <li><strong>Google Maps, OpenStreetMap (Nominatim) &amp; OSRM:</strong> {isMr ? 'परस्परसंवादी नकाशे, ठिकाणांचे पिन आणि रस्त्यांचे अंतर मोजणे.' : 'Interactive map embeds, reverse geocoding, and route distance calculations.'}</li>
            <li><strong>Open-Meteo API &amp; Vercel:</strong> {isMr ? 'पुणे हवामान अंदाज (वैयक्तिक ओळख न पाठवता) आणि सुरक्षित वेब होस्टिंग.' : 'Pune weather telemetry (non-personal city coordinates only) and application edge hosting.'}</li>
          </ul>
        </section>

        {/* Section 5: Data Principal Rights under DPDP Act */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⚖️</span> {isMr ? '५. वापरकर्त्याचे वैधानिक हक्क व डेटा डिलीट (Sections 11–14)' : '5. Your Statutory Rights, Retention & Account Deletion (Sections 11–14)'}
          </h2>
          <p>
            {isMr
              ? 'भारतीय DPDP कायदा २०२३ अंतर्गत तुम्हाला खालील वैधानिक अधिकार प्राप्त आहेत:'
              : 'Under Chapter III of the Digital Personal Data Protection Act, 2023, you retain full control and enforceable statutory rights over your personal data:'}
          </p>

          <div style={{ display: 'grid', gap: 14, marginTop: 14 }}>
            <div style={{ borderLeft: '3.5px solid #047857', paddingLeft: 14 }}>
              <strong style={{ color: 'var(--ink)' }}>1. {isMr ? 'माहिती मिळवण्याचा व सुधारणेचा अधिकार (Sec 11 & 12):' : 'Right to Access, Correction & Privacy Control (Sections 11–12):'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
                {isMr
                  ? 'तुम्ही तुमच्या डेटाचा सारांश मागू शकता, प्रोफाइल अद्ययावत करू शकता आणि My Journey सेटिंग्जमधून एका क्लिकवर सर्व आठवणी खाजगी (Lock All Private) करू शकता.'
                  : 'You can request a summary of processed personal data, update your profile on /account, and toggle individual or bulk My Journey memories between Private and Public at any time.'}
              </p>
            </div>

            <div style={{ borderLeft: '3.5px solid #047857', paddingLeft: 14 }}>
              <strong style={{ color: 'var(--ink)' }}>2. {isMr ? 'माहिती कायमची नष्ट करण्याचा अधिकार (Right to Erasure - Sec 12(3)):' : 'Right to Erasure & Self-Service Deletion (Section 12(3)):'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
                {isMr
                  ? 'तुम्ही कोणत्याही वेळी खाते सेटिंग्ज (/account) मधून "Delete Account" वापरून तुमचे खाते कायमचे नष्ट करू शकता किंवा ब्राउझर साठवणूक साफ करू शकता. कायदेशीर अनिवार्य नोंदी वगळता सर्व वैयक्तिक डेटा हटवला जातो.'
                  : 'You may permanently erase your account and associated cloud profile using the Delete Account action in Account Settings (/account) or clear local journal data from your browser. Personal data is retained only while your account remains active or as required by applicable law.'}
              </p>
            </div>

            <div style={{ borderLeft: '3.5px solid #047857', paddingLeft: 14 }}>
              <strong style={{ color: 'var(--ink)' }}>3. {isMr ? 'संमती मागे घेण्याचा अधिकार (Right to Withdraw Consent - Sec 6(4)):' : 'Right to Withdraw Consent (Section 6(4)):'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
                {isMr
                  ? 'तुम्ही दिलेली संमती (कुकी पसंती, GPS परवानगी किंवा खाते संमती) कधीही तितक्याच सहजतेने मागे घेऊ शकता.'
                  : 'You can withdraw cookie preferences, browser GPS permissions, or account consent at any time with the same ease with which consent was granted.'}
              </p>
            </div>

            <div style={{ borderLeft: '3.5px solid #047857', paddingLeft: 14 }}>
              <strong style={{ color: 'var(--ink)' }}>4. {isMr ? 'तक्रार निवारण व नामनिर्देशन अधिकार (Sec 13 & 14):' : 'Right to Grievance Redressal & Nomination (Sections 13–14):'}</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--muted)' }}>
                {isMr
                  ? 'तक्रारींचे ७ कामकाजाच्या दिवसांत निवारण केले जाते; तसेच मृत्यू किंवा अक्षमतेच्या प्रसंगी अधिकार वापरण्यासाठी व्यक्ती नामनिर्देशित करण्याचा अधिकार तुम्हाला आहे.'
                  : 'You have the right to timely grievance redressal within 7 business days and the right to nominate an individual to exercise your DPDP rights in the event of death or incapacity.'}
              </p>
            </div>
          </div>
        </section>

        {/* Section 6: Children's Data Protection */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>👶</span> {isMr ? '६. बालकांच्या डेटाचे संरक्षण (Protection of Children - Section 9)' : "6. Processing of Children's Personal Data (Section 9)"}
          </h2>
          <p>
            {isMr
              ? '१८ वर्षांखालील बालकांच्या वैयक्तिक डेटावर प्रक्रिया करताना आम्ही DPDP कायद्याच्या कलम ९ चे काटेकोर पालन करतो. बालकांना लक्ष्य करून वर्तणूक ट्रॅकिंग किंवा जाहिरातबाजी आमच्या प्लॅटफॉर्मवर पूर्णपणे निषिद्ध आहे. १८ वर्षांखालील वापरकर्त्यांनी पालकांच्या संमतीने व देखरेखीखाली सेवा वापरावी.'
              : 'In strict adherence with Section 9 of the DPDP Act 2023, Explore Pune does not engage in behavioral tracking, profiling, or targeted advertising directed at children under 18 years of age. Individuals under 18 may create accounts or upload content only with verifiable parent or lawful guardian supervision.'}
          </p>
        </section>

        {/* Section 7: Cookies, Device Storage & Consent Management */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🍪</span> {isMr ? '७. कुकीज, स्थानिक डेटा साठा व संमती व्यवस्थापन (Cookies & Storage)' : '7. Cookies, Device Storage & Consent Management'}
          </h2>
          <p>
            {isMr
              ? 'एक्सप्लोर पुणे ऑथेंटिकेशन सुरक्षा, डार्क मोड, मराठी भाषा पसंती, ऑफलाइन बुकमार्क्स आणि My Journey आठवणींसाठी प्रथम-पक्ष कुकीज आणि LocalStorage वापरते. आम्ही कधीही त्रयस्थ जाहिरात नेटवर्क चालवत नाही.'
              : 'Explore Pune utilizes first-party cookies and browser storage to secure sessions, persist your theme and language preferences, store offline saved landmarks, and power your local-first My Journey travel journal. We never participate in third-party advertising networks.'}
          </p>
          <div
            style={{
              background: 'var(--surface-secondary)',
              border: '1.5px solid var(--border)',
              borderRadius: 12,
              padding: 18,
              marginTop: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <strong style={{ color: 'var(--ink)', display: 'block', fontSize: 14 }}>
                {isMr ? 'तुमच्या कुकी पसंतीचे व्यवस्थापन करा' : 'Manage Your Cookie & Privacy Preferences'}
              </strong>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                {isMr
                  ? 'तुम्ही कोणत्याही वेळी पर्यायी कुकीज सुरू किंवा बंद करू शकता.'
                  : 'You can modify or withdraw optional cookie consent at any time.'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={openCookiePreferencesModal}
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  background: '#047857',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {isMr ? 'कुकी पसंती उघडा' : 'Cookie Preferences'}
              </button>
              <Link
                href="/cookies"
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  background: 'var(--card)',
                  color: 'var(--ink)',
                  border: '1px solid var(--border)',
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {isMr ? 'सविस्तर कुकी धोरण →' : 'Detailed Cookie Policy →'}
              </Link>
            </div>
          </div>
        </section>

        {/* Section 8: Grievance Redressal Officer */}
        <section style={{ background: 'var(--surface-secondary)', border: '1.5px solid var(--border)', borderRadius: 12, padding: 24 }}>
          <h2 style={{ fontSize: 19, color: 'var(--ink)', fontWeight: 800, marginTop: 0, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>📬</span> {isMr ? '८. तक्रार निवारण अधिकारी संपर्क (Grievance Redressal Officer)' : '8. Grievance Redressal Officer (DPDPA Statutory Notice)'}
          </h2>
          <p style={{ fontSize: 14, margin: '0 0 14px', color: 'var(--ink)' }}>
            {isMr
              ? 'डेटा गोपनीयता, अधिकार वापरणे किंवा तक्रारींसाठी आपण आमच्या अधिकृत डेटा संरक्षण व तक्रार निवारण अधिकाऱ्याशी थेट संपर्क साधू शकता:'
              : 'If you have questions regarding this notice, wish to exercise your statutory rights, or need to submit a data grievance under the DPDP Act 2023, please contact our designated Grievance Redressal Officers:'}
          </p>
          <div style={{ lineHeight: 1.8, fontSize: 13.5, color: 'var(--ink)' }}>
            <strong>{isMr ? 'अधिकारी:' : 'Designated Officers:'}</strong> Suraj Dhok, Sahil Jadhav &amp; Ishan Kakade<br />
            <strong>{isMr ? 'संस्था:' : 'Platform:'}</strong> Explore Pune Initiative<br />
            <strong>{isMr ? 'अधिकृत ईमेल:' : 'Designated Grievance Emails:'}</strong>{' '}
            <a href="mailto:explorepune232@gmail.com" style={{ color: 'var(--primary)', fontWeight: 800, textDecoration: 'underline' }}>
              explorepune232@gmail.com
            </a>{' '}•{' '}
            <a href="mailto:surajdhok1010@gmail.com" style={{ color: 'var(--primary)', fontWeight: 800, textDecoration: 'underline' }}>
              surajdhok1010@gmail.com
            </a>{' '}•{' '}
            <a href="mailto:sj176644@gmail.com" style={{ color: 'var(--primary)', fontWeight: 800, textDecoration: 'underline' }}>
              sj176644@gmail.com
            </a><br />
            <strong>{isMr ? 'कार्यक्षेत्र:' : 'Jurisdiction:'}</strong> Pune District, Maharashtra 411047, India<br />
            <strong>{isMr ? 'निवारण कालावधी:' : 'Statutory Resolution Window:'}</strong> {isMr ? '२४ तासांत पोचपावती आणि ७ कामकाजाच्या दिवसांत निवारण.' : 'Acknowledgement within 24 hours; resolution within 7 business days.'}
          </div>
          <p style={{ margin: '14px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
            {isMr
              ? 'जर आमच्या उत्तराने आपले समाधान झाले नाही, तर DPDP कायदा २०२३ अंतर्गत स्थापन झालेल्या भारतीय डेटा संरक्षण मंडळाकडे (Data Protection Board of India - DPBI) तक्रार करण्याचा अधिकार आपणास आहे.'
              : 'If you are not satisfied with our Grievance Officer’s resolution, you have the statutory right to escalate your complaint to the Data Protection Board of India (DPBI) established under the DPDP Act 2023.'}
          </p>
        </section>
      </article>

      {/* Footer Navigation */}
      <div style={{ textAlign: 'center', marginTop: 32, display: 'flex', justifyContent: 'center', gap: 20, flexWrap: 'wrap' }}>
        <Link href="/terms" style={{ color: 'var(--primary)', fontWeight: 700, fontSize: 14, textDecoration: 'underline' }}>
          {isMr ? 'सेवा अटी (Terms of Service) पहा →' : 'View Terms of Service →'}
        </Link>
        <Link href="/cookies" style={{ color: 'var(--primary)', fontWeight: 700, fontSize: 14, textDecoration: 'underline' }}>
          {isMr ? 'कुकी धोरण पहा' : 'Cookie Policy'}
        </Link>
        <Link href="/login" style={{ color: 'var(--muted)', fontSize: 14 }}>
          {isMr ? 'खाते साइन इन' : 'Account Sign In'}
        </Link>
      </div>
    </main>
  );
}
