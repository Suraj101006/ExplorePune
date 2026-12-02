'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';

export default function TermsOfServicePage() {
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

        {/* Bilingual Switcher */}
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
            मराठी (सेवा अटी)
          </button>
        </div>
      </div>

      {/* Header Banner */}
      <header
        style={{
          background: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 60%, #2563eb 100%)',
          color: '#ffffff',
          borderRadius: 'var(--radius-xl)',
          padding: '36px 32px',
          marginBottom: 36,
          boxShadow: '0 12px 32px rgba(30, 58, 138, 0.2)',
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
          📜 {isMr ? 'व्यासपीठ वापर व सेवा नियम' : 'Terms of Service & Platform Governance'}
        </div>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 38px)', margin: '0 0 10px', color: '#ffffff', fontWeight: 800 }}>
          {isMr ? 'सेवा अटी व वापर नियम (Terms of Service)' : 'Terms of Service & Community Guidelines'}
        </h1>
        <p style={{ margin: 0, fontSize: 14.5, opacity: 0.94, lineHeight: 1.6, maxWidth: 720, color: '#eff6ff' }}>
          {isMr
            ? 'एक्सप्लोर पुणे (Explore Pune) व्यासपीठाचा वापर करताना लागू होणाऱ्या कायदेशीर अटी, My Journey प्रवास डायरी नियम, AI सल्ला मर्यादा आणि ऐतिहासिक स्थळांच्या जतनाविषयीचे नियम.'
            : 'Binding terms governing access to Explore Pune, interactive trip planning, My Journey personal travel journals, Ask Pune AI assistance, public transit timetables, and user submissions under Indian Law.'}
        </p>
        <div style={{ marginTop: 16, fontSize: 12.5, opacity: 0.88, color: '#dbeafe' }}>
          {isMr ? 'प्रभावी व अंतिम अद्यतन: डिसेंबर २०२६ • आवृत्ती ३.० (IT Act 2000 व DPDP Act 2023)' : 'Effective & Last Updated: December 2026 • Version 3.0 (IT Act 2000 & DPDP Act 2023)'}
        </div>
      </header>

      {/* Main Content */}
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
        {/* Section 1: Agreement to Terms */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🤝</span> {isMr ? '१. अटींची स्वीकृती (Acceptance of Terms)' : '1. Agreement & Acceptance of Terms'}
          </h2>
          <p>
            {isMr ? (
              <>
                <strong>एक्सप्लोर पुणे (Explore Pune)</strong> संकेतस्थळ वापरून, नोंदणी करून किंवा ट्रिप प्लॅनर व सेवांचा लाभ घेऊन आपण या सेवा अटी, आमचे{' '}
                <Link href="/privacy" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                  गोपनीयता धोरण (Privacy Policy)
                </Link>{' '}
                आणि{' '}
                <Link href="/cookies" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                  कुकी धोरण
                </Link>{' '}
                मान्य करत आहात. जर आपण या अटींशी सहमत नसाल, तर कृपया या व्यासपीठाचा वापर करू नये.
              </>
            ) : (
              <>
                By accessing, browsing, registering an account, or utilizing the trip planner, My Journey journal, and transit tools on <strong>Explore Pune</strong>, you acknowledge that you have read and agree to be bound by these Terms of Service, our{' '}
                <Link href="/privacy" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                  Privacy Policy (DPDP Act 2023 Compliant)
                </Link>
                , and our{' '}
                <Link href="/cookies" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                  Cookie Policy
                </Link>
                . These terms constitute a legally valid electronic agreement under the Information Technology Act, 2000.
              </>
            )}
          </p>
        </section>

        {/* Section 2: Account Security, Eligibility & Consent */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🔐</span> {isMr ? '२. वापरकर्ता खाते, पात्रता व सुरक्षा (Account & Eligibility)' : '2. Account Registration, Eligibility & Security'}
          </h2>
          <p>
            {isMr
              ? 'खाते नोंदणी करताना आपण दिलेली माहिती (ईमेल, नाव, मोबाईल क्रमांक) अचूक असणे आवश्यक आहे. पासवर्ड, ईमेल OTP किंवा मोबाईल SMS OTP द्वारे साइन-इन करताना धोरण व अटी मान्यतेचा चेकबॉक्स टिक करणे अनिवार्य आहे. १८ वर्षांखालील वापरकर्त्यांनी केवळ पालकांच्या संमतीनेच खाते वापरावे. आपण आपल्या खात्यातून (/account) कधीही खाते डिलीट करू शकता.'
              : 'Account registration via Email OTP, Mobile SMS OTP, or Google Sign-In requires accurate details and your explicit agreement to these Terms and Privacy Policy. Users under 18 years of age may only use account features under parent or lawful guardian supervision. You are responsible for maintaining credential confidentiality and may close/delete your account at any time via /account.'}
          </p>
        </section>

        {/* Section 3: My Journey, User Content Ownership & Privacy Rules */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>📸</span> {isMr ? '३. माझा प्रवास (My Journey), फोटो हक्क व गोपनीयता नियंत्रण' : '3. My Journey, User Content Ownership & Visibility Controls'}
          </h2>
          <p>
            {isMr
              ? 'तुम्ही अपलोड केलेल्या सर्व फोटो आठवणी, प्रवास वर्णने व ब्लॉग्सचे मालकी हक्क तुमचेच राहतात. वापरकर्त्यांनी स्वतः काढलेले खरे फोटोच अपलोड करावेत. My Journey मधील प्रत्येक नोंद डीफॉल्टनुसार "खाजगी (Private)" असते; जर तुम्ही स्वेच्छेने ती "सार्वजनिक (Public)" केली, किंवा Shareable Card PNG व Travel Memory PDF एक्सपोर्ट करून शेअर केली, तर त्या सामग्रीच्या प्रसाराची जबाबदारी तुमची असेल.'
              : 'You retain full ownership and copyright over personal photographs, visit logs, and travel notes you create or upload. By submitting content for Cloud Sync, Public Community Feeds, or Milestones, you grant Explore Pune a limited, non-exclusive license solely to store, display, and process that content as directed by your visibility settings. All My Journey memories default to "Private"; once you switch an item to Public or export and share a PNG Journey Card or PDF Memory Journal externally, you accept responsibility for that disclosure.'}
          </p>
          <p style={{ marginTop: 10 }}>
            {isMr
              ? 'अश्लील, मानहानीकारक, कॉपीराइटचे उल्लंघन करणारी, चुकीची किंवा इतरांच्या गोपनीयतेला बाधा आणणारी सामग्री (IT Rules २०२१ नुसार) अपलोड करण्यास सक्त मनाई आहे. अशा सामग्रीवर तत्काळ काढून टाकण्याची किंवा खाते निलंबनाची कारवाई केली जाईल.'
              : 'Uploading obscene, defamatory, infringing, spam, or unlawful content is strictly prohibited under India’s Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021. Explore Pune reserves the right to moderate, remove, or suspend offending accounts without prior notice.'}
          </p>
        </section>

        {/* Section 4: Heritage Conservation & Site Etiquette */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🏰</span> {isMr ? '४. ऐतिहासिक वारसा जतन व आचारसंहिता (Heritage Preservation)' : '4. Heritage Site Etiquette & Conservation Code'}
          </h2>
          <p>
            {isMr
              ? 'पुणे व सह्याद्री परिसरातील ऐतिहासिक गड-किल्ले, पेशवेकालीन वाडे आणि पवित्र मंदिरे हा महाराष्ट्राचा अमूल्य वारसा आहे. सर्व पर्यटकांनी खालील नियमांचे पालन करणे अपेक्षित आहे:'
              : 'Pune and the Western Ghats preserve sacred shrines, Peshwa-era wadas, and historic hill fortresses. Explorers using our guides agree to uphold these conservation standards:'}
          </p>
          <ul style={{ paddingLeft: 22, marginTop: 8, display: 'grid', gap: 6 }}>
            <li>
              <strong>{isMr ? 'स्वच्छता व प्लास्टिक बंदी:' : 'Zero Litter & Plastic Ban:'}</strong>{' '}
              {isMr ? 'गडांवर, मंदिरांमध्ये किंवा तलावांच्या परिसरात प्लास्टिक कचरा टाकू नका; आपला कचरा परत सोबत आणा.' : 'Do not litter plastic bottles, wrappers, or food waste at forts, caves, lakes, or nature reserves.'}
            </li>
            <li>
              <strong>{isMr ? 'विद्रुपीकरण मनाई:' : 'Strict Anti-Defacement Policy:'}</strong>{' '}
              {isMr ? 'ऐतिहासिक वास्तू, तटबंदी किंवा गुहांवर नावे कोरणे अथवा रंग लावणे कायद्याने दंडनीय गुन्हा आहे (AMASR Act १९५८).' : 'Carving names, graffiti, or defacing protected monuments is strictly illegal under India’s Ancient Monuments and Archaeological Sites and Remains Act, 1958.'}
            </li>
            <li>
              <strong>{isMr ? 'धार्मिक व सांस्कृतिक आदर:' : 'Sanctuary Etiquette:'}</strong>{' '}
              {isMr ? 'दगडूशेठ गणपती, कसबा गणपती, आळंदी व देहू अशा तीर्थक्षेत्रांमध्ये शिस्त व योग्य पेहरावाचे पालन करा.' : 'Maintain respectful decorum, photography limits, and dress codes at temples, religious trusts, and heritage institutions.'}
            </li>
          </ul>
        </section>

        {/* Section 5: AI Assistant, Maps & Public Transit Disclaimer */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🤖</span> {isMr ? '५. AI सहाय्यक, नकाशे व सार्वजनिक वाहतूक मर्यादा (AI & Transit Disclaimer)' : '5. AI Guidance, Maps & Public Transit Disclaimer'}
          </h2>
          <p>
            {isMr
              ? 'Ask Pune AI, स्मार्ट ट्रिप प्लॅनर, नकाशे (Google Maps / OpenStreetMap), हवामान निर्देशक आणि पुणे मेट्रो व पीएमपीएमएल बस वेळापत्रके ही केवळ प्रवाशांच्या माहितीसाठी दिलेली मार्गदर्शक साधने आहेत. वाहतूक कोंडी, सण-उत्सव, महामेट्रो किंवा पीएमपीएमएलच्या तात्कालिक बदलांमुळे प्रत्यक्षात वेळापत्रक, तिकीट दर किंवा स्थळांची प्रवेश वेळ बदलू शकते. तसेच AI द्वारे मिळणारी उत्तरे केवळ संदर्भासाठी असून प्रवासापूर्वी अधिकृत माहिती तपासावी.'
              : 'Ask Pune AI responses, Trip Planner schedules, Open-Meteo weather advisories, interactive maps (Google Maps / OpenStreetMap), and Pune Metro & PMPML bus timetables are provided on an "as-is" informational basis. Actual transit headways, ticket fares, monument closures, and AI-generated travel suggestions may vary due to traffic, festivals, or administrative updates. Explore Pune does not guarantee uninterrupted accuracy or accept liability for missed connections or schedule changes.'}
          </p>
        </section>

        {/* Section 6: Adventure Trails & Trekker Safety Warning */}
        <section style={{ marginBottom: 32, background: 'var(--amber-bg)', border: '1.5px solid var(--amber-border)', borderRadius: 12, padding: 20 }}>
          <h2 style={{ fontSize: 18, color: 'var(--amber-ink)', fontWeight: 800, marginTop: 0, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⚠️</span> {isMr ? '६. ट्रेकिंग, सह्याद्री दुर्ग व पावसाळी सुरक्षितता इशारा (Trekker Safety)' : '6. Outdoor Trekking & Monsoon Safety Disclaimer'}
          </h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--amber-ink)', lineHeight: 1.65 }}>
            {isMr
              ? 'सिंहगड, राजगड, तोरणा, लोहगड यांसारख्या सह्याद्रीच्या गडांवर किंवा ताम्हिणी घाटात भ्रमंती करताना पावसाळ्यात निसरड्या पायऱ्या, दरडी कोसळणे आणि दाट धुके यामुळे धोका निर्माण होऊ शकतो. पर्यटकांनी योग्य ट्रेकिंग शूज वापरावेत, पुरेसे पाणी सोबत ठेवावे, हवामान खात्याच्या रेड/ऑरेंज अलर्टच्या दिवशी धोकादायक कड्यांवर जाणे टाळावे. पर्यटनादरम्यान होणाऱ्या कोणत्याही व्यक्तिगत दुखापतीस अथवा दुर्घटनेस एक्सप्लोर पुणे जबाबदार राहणार नाही.'
              : 'Trekking Sahyadri fortresses (e.g., Sinhagad, Rajgad, Torna, Lohagad) and visiting Western Ghats waterfalls during monsoons carry inherent natural risks including slippery stone steps, sudden fog, landslides, and flash water surges. Explorers must wear proper footwear, carry water, follow IMD weather alerts, and obey forest/fort barricades. Explore Pune assumes no liability for personal injury, property loss, or accidents occurring during travel or outdoor treks.'}
          </p>
        </section>

        {/* Section 7: Intellectual Property & Limitation of Liability */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🛡️</span> {isMr ? '७. बौद्धिक संपदा व दायित्व मर्यादा (IP & Limitation of Liability)' : '7. Intellectual Property & Limitation of Liability'}
          </h2>
          <p>
            {isMr
              ? 'एक्सप्लोर पुणेची रचना, संकलित वारसा माहिती, डिझाइन, लोगो व कोड हे Explore Pune चे बौद्धिक संपदा हक्क आहेत (ओपन-सोर्स नकाशा व डेटा स्रोतांच्या योग्य श्रेयासह). कायद्याने अनुमत असलेल्या कमाल मर्यादेपर्यंत, एक्सप्लोर पुणे कोणत्याही अप्रत्यक्ष किंवा आनुषंगिक नुकसानास जबाबदार राहणार नाही.'
              : 'All platform branding, curated historical guides, UI architecture, and structured heritage compilations belong to Explore Pune (with appropriate attribution to open geospatial/civic sources such as OpenStreetMap contributors and government heritage portals). To the maximum extent permitted under Indian law, Explore Pune shall not be liable for any indirect, incidental, or consequential damages arising from platform use or temporary service unavailability.'}
          </p>
        </section>

        {/* Section 8: Governing Law & Dispute Resolution */}
        <section style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: 20, color: 'var(--ink)', fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⚖️</span> {isMr ? '८. कायदेशीर कार्यक्षेत्र (Governing Law & Jurisdiction)' : '8. Governing Law & Jurisdiction'}
          </h2>
          <p>
            {isMr
              ? 'या सेवा अटी व नियमांचा अन्वयार्थ भारतीय कायद्यांनुसार केला जाईल. या व्यासपीठाच्या वापराशी संबंधित कोणत्याही विवादावर केवळ पुणे, महाराष्ट्र येथील सक्षम न्यायालयांचेच अधिकारक्षेत्र राहील.'
              : 'These Terms shall be governed by, construed, and enforced strictly in accordance with the laws of the Republic of India. Any dispute arising out of or relating to these Terms or use of Explore Pune shall fall under the exclusive jurisdiction of the competent courts in Pune, Maharashtra, India.'}
          </p>
        </section>

        {/* Section 9: Support & Contact */}
        <section style={{ background: 'var(--surface-secondary)', border: '1.5px solid var(--border)', borderRadius: 12, padding: 20 }}>
          <h3 style={{ fontSize: 16.5, fontWeight: 800, color: 'var(--ink)', margin: '0 0 8px' }}>
            📬 {isMr ? 'संपर्क व अधिकृत माहिती' : 'Platform Operations & Grievance Support'}
          </h3>
          <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--ink)' }}>
            {isMr
              ? 'सेवा अटींविषयी प्रश्न, सामग्री अहवाल (Content Moderation) किंवा तक्रारींसाठी आमच्याशी संपर्क साधा:'
              : 'For inquiries, IT Rules content takedown requests, or legal clarifications regarding these Terms of Service, contact:'}
          </p>
          <div style={{ fontSize: 13.5, lineHeight: 1.75, color: 'var(--ink)' }}>
            <strong>Explore Pune Platform Team</strong><br />
            Founders: Suraj Dhok &amp; Sahil Jadhav | QA &amp; Documentation: Ishan Kakade<br />
            Email:{' '}
            <a href="mailto:explorepune232@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>explorepune232@gmail.com</a> •{' '}
            <a href="mailto:surajdhok1010@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>surajdhok1010@gmail.com</a> •{' '}
            <a href="mailto:sj176644@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>sj176644@gmail.com</a> •{' '}
            <a href="mailto:1ishankakade@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700 }}>1ishankakade@gmail.com</a><br />
            Pune, Maharashtra 411047, India
          </div>
        </section>
      </article>

      {/* Footer Navigation */}
      <div style={{ textAlign: 'center', marginTop: 32, display: 'flex', justifyContent: 'center', gap: 20, flexWrap: 'wrap' }}>
        <Link href="/privacy" style={{ color: 'var(--primary)', fontWeight: 700, fontSize: 14, textDecoration: 'underline' }}>
          {isMr ? '← गोपनीयता धोरण (Privacy Policy) पहा' : '← View Privacy Policy (DPDP Act)'}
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
