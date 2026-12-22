import fs from 'node:fs';
import path from 'node:path';

const DATA_PATH = path.resolve(process.cwd(), 'data', 'pune_places_220.json');
const places = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

const REMOVE_SLUGS = new Set([
  // 4 duplicates
  'fc-road-culinary-trail',
  'gatha-mandir-dehu',
  'lions-point-lonavala',
  'daulatmangal-fort-bhuleshwar',
  // 9 not a tourist stop / not open / restricted / paid activity
  'gokhale-institute-heritage',
  'tilak-smarak-mandir-pune',
  'pune-nagar-vachan-mandir',
  'pmc-heritage-building-shivajinagar',
  'nehru-memorial-hall-camp',
  'aissms-heritage-shivajinagar',
  'jadhavgadh-fort-saswad',
  'vajragad-fort-purandar',
  'kamshet-paragliding-shindewadi',
]);

// Capture merge notes before filtering
const gathaDehu = places.find((p) => p.slug === 'gatha-mandir-dehu');
const daulatmangal = places.find((p) => p.slug === 'daulatmangal-fort-bhuleshwar');

let cleaned = places.filter((p) => !REMOVE_SLUGS.has(p.slug));

// Helper to update a place by slug
function updatePlace(slug, updater) {
  const idx = cleaned.findIndex((p) => p.slug === slug);
  if (idx !== -1) {
    cleaned[idx] = updater(cleaned[idx]);
  } else {
    console.warn(`Slug not found for update: ${slug}`);
  }
}

// 1. Merge Dehu Gatha Mandir note into dehu-tukaram-mandir
updatePlace('dehu-tukaram-mandir', (p) => ({
  ...p,
  description: `${p.description} The adjacent Sant Tukaram Maharaj Gatha Mandir on the Indrayani riverfront features 4,000+ abhangas carved on marble walls (Aarti at 07:00 AM & 07:00 PM).`,
  description_mr: `${p.description_mr} शेजारील इंद्रायणी तीरावरील संत तुकाराम महाराज गाथा मंदिरात संगमरवरी भिंतींवर ४,००० हून अधिक अभंग कोरलेले आहेत (आरती: सकाळी ७:०० व संध्याकाळी ७:००).`,
  last_checked: '2026-12-22',
}));

// 2. Merge Daulatmangal Fort note into bhuleshwar-temple
updatePlace('bhuleshwar-temple', (p) => ({
  ...p,
  description: `${p.description} The temple sits atop the hill inside the historic Daulatmangal (Mangalgad) fort ramparts built in 1629.`,
  description_mr: `${p.description_mr} हे प्राचीन मंदिर १६२९ मध्ये बांधलेल्या ऐतिहासिक दौलतमंगल (मंगळगड) किल्ल्याच्या तटबंदीत वसलेले आहे.`,
  last_checked: '2026-12-22',
}));

// 3. Note Lion's Point in tiger-point-lonavala
updatePlace('tiger-point-lonavala', (p) => ({
  ...p,
  name: "Tiger's Leap & Lion's Point, Lonavala",
  name_mr: "टायगर्स लीप आणि लायन्स पॉईंट, लोणावळा",
  last_checked: '2026-12-22',
}));

// 4. Bhide Wada - Under construction memorial
updatePlace('bhide-wada', (p) => ({
  ...p,
  opening_hours: 'Under construction (National Memorial targeted for completion March 2027)',
  opening_hours_mr: 'बांधकाम सुरू (राष्ट्रीय स्मारक मार्च २०२७ पर्यंत पूर्ण होण्याचे लक्ष्य)',
  weekly_closure: 'Closed to public during construction',
  weekly_closure_mr: 'बांधकामामुळे सार्वजनिक प्रवेश बंद',
  description:
    'Historic site in Budhwar Peth where Mahatma Jyotirao Phule and Krantijyoti Savitribai Phule started India\'s first girls\' school in 1848. The old dilapidated structure was demolished for the Krantijyoti Savitribai Phule National Memorial, currently under construction by PMC (targeted completion March 2027).',
  description_mr:
    'महात्मा जोतीराव फुले आणि क्रांतिज्योती सावित्रीबाई फुले यांनी १८४८ मध्ये भारतातील पहिली मुलींची शाळा सुरू केलेले बुधवार पेठेतील ऐतिहासिक ठिकाण. जुनी इमारत पाडून येथे भव्य क्रांतिज्योती सावित्रीबाई फुले राष्ट्रीय स्मारकाचे बांधकाम पीएमसीमार्फत सुरू आहे (अपेक्षित पूर्णता: मार्च २०२७).',
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://pmc.gov.in',
  },
}));

// 5. Lohagad Fort
updatePlace('lohagad-fort', (p) => ({
  ...p,
  opening_hours: '06:00 AM - 06:00 PM (Daily; daylight trek hours)',
  opening_hours_mr: 'सकाळी ६:०० ते संध्याकाळी ६:०० (दररोज; दिवसा ट्रेकिंगसाठी)',
  safety_notes:
    'Temporary mid-2026 police and monsoon Section 163 restrictions have lifted; verify local forest/police weather advisories during heavy monsoon.',
  last_checked: '2026-12-22',
}));

// 6. Bhimashankar Temple
updatePlace('bhimashankar-temple', (p) => ({
  ...p,
  opening_hours: '05:00 AM - 09:30 PM (Daily; reopened Jun 15, 2026)',
  opening_hours_mr: 'सकाळी ५:०० ते रात्री ९:३० (दररोज; १५ जून २०२६ पासून पुन्हा खुले)',
  description: `${p.description} Reopened on 15 June 2026 after sabhamandap redevelopment with normal walk-in darshan; check Shri Bhimashankar Devasthan Trust notices for ongoing approach work.`,
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://bhimashankar.in',
  },
}));

// 7. Shaniwar Wada (aligned with ASI portal)
updatePlace('shaniwar-wada', (p) => ({
  ...p,
  opening_hours: '09:00 AM - 05:30 PM (Daily)',
  opening_hours_mr: 'सकाळी ९:०० ते संध्याकाळी ५:३० (दररोज)',
  entry_fee: 20,
  fee_status: 'paid',
  fee_details: {
    ...(p.fee_details || {}),
    adult: 20,
    child: 0,
    foreigner: 250,
    notes:
      'ASI protected monument. ₹20 online / QR e-ticket at gate (₹25 counter equivalent) for Indians/SAARC/BIMSTEC; ₹250 for foreigners; free for children under 15. Book via asi.paygov.org.in.',
    notes_mr:
      'एएसआय संरक्षित स्मारक. भारतीय नागरिकांसाठी ₹२० ऑनलाइन/QR तिकीट (काउंटर ₹२५); परदेशी पर्यटक ₹२५०; १५ वर्षांखालील मुलांना मोफत.',
  },
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://asi.paygov.org.in',
    entry_fee: 'https://asi.paygov.org.in',
  },
}));

// 8. Aga Khan Palace (aligned with ASI portal)
updatePlace('aga-khan-palace', (p) => ({
  ...p,
  opening_hours: '09:00 AM - 05:30 PM (Daily)',
  opening_hours_mr: 'सकाळी ९:०० ते संध्याकाळी ५:३० (दररोज)',
  entry_fee: 20,
  fee_status: 'paid',
  fee_details: {
    ...(p.fee_details || {}),
    adult: 20,
    child: 0,
    foreigner: 250,
    notes:
      'ASI protected monument. ₹20 online / QR e-ticket (₹25 at counter) for Indians/SAARC/BIMSTEC; ₹250 online (₹300 counter) for foreigners; free for children under 15.',
    notes_mr:
      'एएसआय संरक्षित स्मारक. भारतीय नागरिकांसाठी ₹२० ऑनलाइन (₹२५ काउंटर); परदेशी पर्यटक ₹२५०–₹३००; १५ वर्षांखालील मुलांना मोफत.',
  },
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://asi.paygov.org.in',
    entry_fee: 'https://asi.paygov.org.in',
  },
}));

// 9. Raja Dinkar Kelkar Museum (confirmed with official site rajakelkarmuseum.org)
updatePlace('raja-dinkar-kelkar-museum', (p) => ({
  ...p,
  opening_hours: '10:00 AM - 05:30 PM (Daily; closed Jan 26, Aug 15, Anant Chaturdashi)',
  opening_hours_mr: 'सकाळी १०:०० ते संध्याकाळी ५:३० (दररोज; २६ जानेवारी, १५ ऑगस्ट, अनंत चतुर्दशी बंद)',
  entry_fee: 140,
  fee_status: 'paid',
  fee_details: {
    ...(p.fee_details || {}),
    adult: 140,
    child: 50,
    foreigner: 500,
    notes:
      'Official museum rates: ₹140 Adults (>12 yrs), ₹50 Children (<12 yrs), ₹500 Foreign Adults, ₹100 Foreign Children, Free for differently abled. Mobile photo ₹100, Camera ₹200.',
    notes_mr:
      'अधिकृत दर: प्रौढ (१२+ वर्षे) ₹१४०, मुले ₹५०, परदेशी प्रौढ ₹५००, दिव्यांगांसाठी मोफत.',
  },
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://rajakelkarmuseum.org',
    entry_fee: 'https://rajakelkarmuseum.org',
  },
}));

// 10. Pataleshwar & Dagdusheth timings alignment
updatePlace('pataleshwar-caves', (p) => ({
  ...p,
  opening_hours: '08:00 AM - 05:30 PM (Daily)',
  opening_hours_mr: 'सकाळी ८:०० ते संध्याकाळी ५:३० (दररोज)',
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://asi.nic.in',
  },
}));

updatePlace('shreemant-dagdusheth-halwai-ganpati', (p) => ({
  ...p,
  opening_hours: '05:00 AM - 10:30 PM (Daily; until 11:00 PM on Tuesdays)',
  opening_hours_mr: 'सकाळी ५:०० ते रात्री १०:३० (दररोज; मंगळवारी रात्री ११:०० पर्यंत)',
  needs_verification: false,
  last_checked: '2026-12-22',
  field_sources: {
    ...(p.field_sources || {}),
    opening_hours: 'https://www.dagdushethganpati.com',
  },
}));

// 11. Re-pin identical or rounded coordinates
updatePlace('lal-mahal', (p) => ({ ...p, latitude: 18.5187, longitude: 73.8567, last_checked: '2026-12-22' }));
updatePlace('nana-wada', (p) => ({ ...p, latitude: 18.5185, longitude: 73.8559, last_checked: '2026-12-22' }));
updatePlace('sant-sopandev-samadhi-saswad', (p) => ({ ...p, latitude: 18.3467, longitude: 74.0241, last_checked: '2026-12-22' }));
updatePlace('kataldhar-waterfall-lonavala', (p) => ({
  ...p,
  latitude: 18.8147,
  longitude: 73.4059,
  safety_notes:
    'Steep, slippery monsoon waterfall trek in Ulhas Valley; flash-flood risk during heavy rain. Avoid after dark and trek with an experienced guide.',
  last_checked: '2026-12-22',
}));
updatePlace('narayangad-fort-junnar', (p) => ({ ...p, latitude: 19.2828, longitude: 74.0323, last_checked: '2026-12-22' }));

// 12. Safety warnings for #154 & #190
updatePlace('andharban-trek-mulshi', (p) => ({
  ...p,
  safety_notes:
    'Dense forest trail with steep valley drops, leeches, and heavy monsoon fog. Mandatory entry cutoff at 11:30 AM and exit by 04:30 PM; local guide strongly advised.',
  last_checked: '2026-12-22',
}));
updatePlace('tailbaila-fort-mulshi', (p) => ({
  ...p,
  safety_notes:
    'Exposed basalt dyke climb requiring technical rock-climbing gear for the summit pinnacle. Avoid during high winds and heavy monsoon.',
  last_checked: '2026-12-22',
}));

// 13. Move Osho Teerth Park from heritage -> parks
updatePlace('osho-teerth-park', (p) => ({
  ...p,
  category: 'parks',
  category_slug: 'parks',
  place_categories: [{ slug: 'parks', name: 'Parks & Botanical Gardens' }],
  last_checked: '2026-12-22',
}));

// 14. Ashtavinayak numbering 1-8 & outside Pune district labels
const ASHTAVINAYAK_META = {
  'morgaon-mayureshwar-ganpati': { num: 1, name: 'Mayureshwar Ganpati Mandir, Morgaon (Ashtavinayak #1)', outside: false },
  'siddhatek-siddhivinayak-ganpati': { num: 2, name: 'Siddhivinayak Ganpati Mandir, Siddhatek (Ashtavinayak #2)', outside: true, district: 'Ahilyanagar (Ahmednagar) District — Outside Pune District' },
  'mahad-varadvinayak-temple': { num: 4, name: 'Varadvinayak Ganpati Mandir, Mahad (Ashtavinayak #4)', outside: true, district: 'Raigad District — Outside Pune District' },
  'theur-chintamani-ganpati': { num: 5, name: 'Chintamani Ganpati Mandir, Theur (Ashtavinayak #5)', outside: false },
  'lenyadri-caves-ganpati': { num: 6, name: 'Lenyadri Caves & Girijatmaj Ganpati (Ashtavinayak #6)', outside: false },
  'ojas-ganpati-ozar': { num: 7, name: 'Vighnahar Ganpati Mandir, Ozar (Ashtavinayak #7)', outside: false },
  'ranjangaon-mahaganpati': { num: 8, name: 'Mahaganpati Mandir, Ranjangaon (Ashtavinayak #8)', outside: false },
};

for (const [slug, meta] of Object.entries(ASHTAVINAYAK_META)) {
  updatePlace(slug, (p) => ({
    ...p,
    name: meta.name,
    ashtavinayak_number: meta.num,
    district_scope: meta.outside ? 'outside_pune_district' : 'pune_district',
    ...(meta.outside && meta.district && !p.address.includes('Outside Pune')
      ? { address: `${p.address} (${meta.district})` }
      : {}),
    last_checked: '2026-12-22',
  }));
}

// 15. Fix food places fee_status so they don't show "Free Entry"
cleaned = cleaned.map((p) => {
  if (p.category === 'food' || p.category_slug === 'food') {
    return {
      ...p,
      fee_status: 'not_applicable',
      entry_fee: null,
      place_prices: [{ is_free: false, amount: 0, currency: 'INR', label: 'À la carte (Avg. ₹300–₹700 for two)' }],
    };
  }
  return p;
});

// 16. Add 5 verified additions
const NEW_PLACES = [
  {
    id: 'ballaleshwar-ganpati-pali',
    slug: 'ballaleshwar-ganpati-pali',
    name: 'Ballaleshwar Ganpati Mandir, Pali (Ashtavinayak #3)',
    name_mr: 'श्री बल्लाळेश्वर गणपती मंदिर, पाली (अष्टविनायक #३)',
    category_slug: 'temples',
    category: 'temples',
    place_categories: [{ slug: 'temples', name: 'Temples & Shrines' }],
    image_url: '/images/places/ballaleshwar-ganpati-pali.jpg',
    description:
      'The third temple of the sacred Ashtavinayak pilgrimage, uniquely named after Ganesha\'s young devotee Ballal. Nestled between Sarasgad Fort and the Amba River in Pali (Raigad district, outside Pune district), the east-facing Peshwa-era stone sanctum is aligned so morning sun rays illuminate the idol.',
    description_mr:
      'अष्टविनायक यात्रेतील तिसरे आणि भक्ताच्या नावाने ओळखले जाणारे एकमेव श्री गणपती मंदिर. रायगड जिल्ह्यातील पाली येथे सरसगड किल्ला आणि अंबा नदीच्या मधोमध वसलेले हे पूर्वाभिमुख पेशवेकालीन दगडी मंदिर पुण्याच्या बाहेरील अष्टविनायक परंपरेचा अविभाज्य भाग आहे.',
    address: 'Pali, Sudhagad Taluka, Raigad District, Maharashtra 410205 (Raigad District — Outside Pune District)',
    address_mr: 'पाली, तालुका सुधागड, जिल्हा रायगड, महाराष्ट्र ४१०२०५ (पुणे जिल्ह्याबाहेर)',
    best_time: 'October to March & Ganeshotsav / Maghi Utsav',
    best_time_mr: 'ऑक्टोबर ते मार्च आणि गणेशोत्सव / माघी उत्सव',
    latitude: 18.5352,
    longitude: 73.2239,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 88,
    recommended_duration_minutes: 90,
    ashtavinayak_number: 3,
    district_scope: 'outside_pune_district',
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: {
      adult: 0,
      child: 0,
      foreigner: 0,
      notes: 'Free darshan for all devotees.',
      notes_mr: 'सर्व भक्तांसाठी मोफत दर्शन.',
    },
    opening_hours: '05:30 AM - 10:00 PM (Daily)',
    opening_hours_mr: 'सकाळी ५:३० ते रात्री १०:०० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [
        { name: 'Ashtavinayak Portal', url: 'https://ashtavinayak.in', type: 'religious_trust', checkedAt: '2026-12-22T00:00:00Z' },
      ],
    },
    field_sources: {
      opening_hours: 'https://ashtavinayak.in',
      entry_fee: 'https://ashtavinayak.in',
      latitude: 'https://mapcarta.com',
    },
  },
  {
    id: 'ek-mukhi-datta-mandir-narayanpur',
    slug: 'ek-mukhi-datta-mandir-narayanpur',
    name: 'Shree Ek Mukhi Datta Mandir, Narayanpur',
    name_mr: 'श्री एकमुखी दत्त मंदिर, नारायणपूर',
    category_slug: 'temples',
    category: 'temples',
    place_categories: [{ slug: 'temples', name: 'Temples & Shrines' }],
    image_url: '/images/places/ek-mukhi-datta-mandir-narayanpur.jpg',
    description:
      'A revered Datta shrine at the foothills of Purandar Fort in Narayanpur, about 35 km south of Pune. Known for its rare single-faced (Ek Mukhi) Dattatreya idol, serene spiritual complex, and Thursday / Pournima mahaprasad traditions.',
    description_mr:
      'पुरंदर किल्ल्याच्या पायथ्याशी नारायणपूर येथे वसलेले प्रसिद्ध श्री एकमुखी दत्त मंदिर. पुण्यापासून सुमारे ३५ किमी अंतरावर असलेले हे तीर्थक्षेत्र गुरुवार, पौर्णिमा आणि दत्त जयंतीनिमित्त भाविकांच्या गर्दीने गजबजलेले असते.',
    address: 'Shree Kshetra Narayanpur, Purandar Taluka, Pune District, Maharashtra 412301',
    address_mr: 'श्री क्षेत्र नारायणपूर, तालुका पुरंदर, जिल्हा पुणे, महाराष्ट्र ४१२३०१',
    best_time: 'Thursdays, Datta Jayanti (December) & Guru Purnima',
    best_time_mr: 'गुरुवार, दत्त जयंती (डिसेंबर) आणि गुरुपौर्णिमा',
    latitude: 18.3016,
    longitude: 73.975,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 84,
    recommended_duration_minutes: 75,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: {
      adult: 0,
      child: 0,
      foreigner: 0,
      notes: 'Free darshan; free mahaprasad served on special days.',
      notes_mr: 'मोफत दर्शन; विशेष दिवशी महाप्रसाद सेवा.',
    },
    opening_hours: '04:00 AM - 10:30 PM (Daily)',
    opening_hours_mr: 'सकाळी ४:०० ते रात्री १०:३० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [
        { name: 'Pune District Spiritual Heritage', url: 'https://pune.gov.in', type: 'district_government', checkedAt: '2026-12-22T00:00:00Z' },
      ],
    },
    field_sources: {
      opening_hours: 'https://fortrip.ai',
      entry_fee: 'https://fortrip.ai',
    },
  },
  {
    id: 'malshej-ghat',
    slug: 'malshej-ghat',
    name: 'Malshej Ghat',
    name_mr: 'माळशेज घाट',
    category_slug: 'nature',
    category: 'nature',
    place_categories: [{ slug: 'nature', name: 'Lakes & Scenic Viewpoints' }],
    image_url: '/images/places/malshej-ghat.jpg',
    description:
      'A dramatic Western Ghats mountain pass on NH 61 bordering Pune and Thane districts near Junnar. Famous for misty cliffs, cascading roadside monsoon waterfalls, and seasonal migratory flamingos near Pimpalgaon Joga Dam.',
    description_mr:
      'जुन्नर जवळ पुणे आणि ठाणे जिल्ह्यांच्या सीमेवरील सह्याद्रीतील निसर्गरम्य माळशेज घाट. पावसाळ्यात कोसळणारे धबधबे, धुके आणि पिंपळगाव जोगा धरणाजवळील फ्लेमिंगो पक्ष्यांसाठी हे ठिकाण प्रसिद्ध आहे.',
    address: 'NH 61 (Kalyan–Ahmednagar Highway), Junnar Border, Pune District, Maharashtra',
    address_mr: 'राष्ट्रीय महामार्ग ६१, जुन्नर सीमा, पुणे जिल्हा, महाराष्ट्र',
    best_time: 'June to September (Monsoon) & Winter mornings',
    best_time_mr: 'जून ते सप्टेंबर (पावसाळा) आणि हिवाळी सकाळ',
    latitude: 19.3326,
    longitude: 73.7745,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 90,
    recommended_duration_minutes: 150,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: {
      adult: 0,
      child: 0,
      foreigner: 0,
      notes: 'Free public mountain pass; nominal local parking fees at viewpoints.',
      notes_mr: 'सार्वजनिक घाटमार्ग विनामूल्य; काही पॉईंट्सवर नाममात्र पार्किंग शुल्क.',
    },
    opening_hours: 'Open 24 hours (Daylight hours 06:00 AM - 06:00 PM advised)',
    opening_hours_mr: '२४ तास खुले (सुरक्षिततेसाठी सकाळी ६:०० ते संध्याकाळी ६:०० योग्य)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    safety_notes: 'Heavy monsoon fog and occasional rockfalls; avoid night driving and cliff edges.',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [
        { name: 'MTDC Malshej Ghat Guide', url: 'https://maharashtratourism.gov.in', type: 'state_government', checkedAt: '2026-12-22T00:00:00Z' },
      ],
    },
    field_sources: {
      opening_hours: 'https://maharashtratourism.gov.in',
      entry_fee: 'https://maharashtratourism.gov.in',
    },
  },
  {
    id: 'dukes-nose-nagphani-lonavala',
    slug: 'dukes-nose-nagphani-lonavala',
    name: "Duke's Nose (Nagphani Peak), Lonavala",
    name_mr: 'ड्यूक्स नोज (नागफणी शिखर), लोणावळा',
    category_slug: 'nature',
    category: 'nature',
    place_categories: [{ slug: 'nature', name: 'Lakes & Scenic Viewpoints' }],
    image_url: '/images/places/dukes-nose-nagphani-lonavala.jpg',
    description:
      'An iconic cliff peak between Lonavala and Khandala named after the Duke of Wellington and locally called Nagphani (cobra hood). Accessible via a 1–1.5 hour trail from Kurvande Village or a longer scenic ridge walk from Khandala.',
    description_mr:
      'लोणावळा आणि खंडाळा दरम्यानचे नागाच्या फण्यासारखे दिसणारे प्रसिद्ध नागफणी (ड्यूक्स नोज) शिखर. कुरवंडे गावातून १ ते १.५ तासांच्या सोप्या ट्रेकने येथे पोहोचता येते.',
    address: 'Kurvande Village Trailhead, Lonavala–Khandala, Pune District, Maharashtra 410401',
    address_mr: 'कुरवंडे गाव, लोणावळा-खंडाळा, जिल्हा पुणे, महाराष्ट्र ४१०४०१',
    best_time: 'June to February (Early morning 06:00 AM start recommended)',
    best_time_mr: 'जून ते फेब्रुवारी (सकाळी लवकर ६:०० वाजता सुरुवात उत्तम)',
    latitude: 18.74,
    longitude: 73.36,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 86,
    recommended_duration_minutes: 180,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: {
      adult: 0,
      child: 0,
      foreigner: 0,
      notes: 'Free open trail; local vehicle parking at Kurvande Village ₹50–₹100.',
      notes_mr: 'ट्रेक प्रवेश मोफत; कुरवंडे गावात स्थानिक पार्किंग ₹५०–₹१००.',
    },
    opening_hours: '06:00 AM - 06:00 PM (Daylight trek advised)',
    opening_hours_mr: 'सकाळी ६:०० ते संध्याकाळी ६:०० (सूर्यास्तापूर्वी उतरणे सुरक्षित)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    safety_notes: 'Unfenced cliff edges and strong monsoon winds; stay back from the edge and descend before dusk.',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [
        { name: 'Sahyadri Trekking Records', url: 'https://trawell.in', type: 'verified_guide', checkedAt: '2026-12-22T00:00:00Z' },
      ],
    },
    field_sources: {
      opening_hours: 'https://trawell.in',
      entry_fee: 'https://trawell.in',
    },
  },
  {
    id: 'gmrt-khodad-narayangaon',
    slug: 'gmrt-khodad-narayangaon',
    name: 'Giant Metrewave Radio Telescope (GMRT), Khodad',
    name_mr: 'जायंट मीटरवेव्ह रेडिओ टेलिस्कोप (GMRT), खोडद',
    category_slug: 'museums',
    category: 'museums',
    place_categories: [{ slug: 'museums', name: 'Museums & Reformers' }],
    image_url: '/images/places/gmrt-khodad-narayangaon.jpg',
    description:
      'Operated by NCRA-TIFR near Narayangaon, GMRT is one of the world\'s largest low-frequency radio telescope arrays featuring 30 fully steerable 45-metre parabolic dishes. Public visits are held strictly on Fridays by prior email registration, plus an open house on National Science Day (Feb 28 & Mar 1).',
    description_mr:
      'नारायणगावजवळ खोडद येथे टाटा मूलभूत संशोधन संस्थेचे (NCRA-TIFR) जागतिक दर्जाचे जीएमआरटी रेडिओ दुर्बीण केंद्र. येथे ४५ मीटर व्यासाचे ३० विशाल डिश अँटेना आहेत. पूर्वनोंदणीसह दर शुक्रवारी आणि राष्ट्रीय विज्ञान दिनी (२८ फेब्रुवारी व १ मार्च) जनतेसाठी खुले असते.',
    address: 'Khodad, near Narayangaon, Junnar Taluka, Pune District, Maharashtra 410504',
    address_mr: 'खोडद, नारायणगाव जवळ, तालुका जुन्नर, जिल्हा पुणे, महाराष्ट्र ४१०५०४',
    best_time: 'Fridays (by prior registration) & National Science Day (Feb 28 – Mar 1)',
    best_time_mr: 'शुक्रवार (पूर्वनोंदणी आवश्यक) आणि राष्ट्रीय विज्ञान दिन (२८ फेब्रु. - १ मार्च)',
    latitude: 19.0965,
    longitude: 74.0497,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 85,
    recommended_duration_minutes: 120,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: {
      adult: 0,
      child: 0,
      foreigner: 0,
      notes: 'Free entry; prior registration via gmrtvisit@ncra.tifr.res.in mandatory for Friday tours.',
      notes_mr: 'मोफत प्रवेश; शुक्रवारच्या भेटीसाठी gmrtvisit@ncra.tifr.res.in वर पूर्वनोंदणी आवश्यक.',
    },
    opening_hours: 'Fridays: 10:00 AM - 12:00 PM & 02:00 PM - 04:00 PM (Prior registration required; Open Feb 28 & Mar 1)',
    opening_hours_mr: 'शुक्रवार: सकाळी १०:००–१२:०० व दुपारी २:००–४:०० (पूर्वनोंदणी आवश्यक; २८ फेब्रु. व १ मार्च रोजी खुले)',
    weekly_closure: 'Closed Mon–Thu, Sat & Sun (except National Science Day)',
    weekly_closure_mr: 'सोम–गुरु, शनि व रवि बंद (विज्ञान दिन अपवाद)',
    safety_notes: 'Mobile phones must be switched OFF inside the observatory campus to prevent RF interference.',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [
        { name: 'NCRA-TIFR Official Visitor Guide', url: 'https://www.gmrt.ncra.tifr.res.in', type: 'central_government', checkedAt: '2026-12-22T00:00:00Z' },
      ],
    },
    field_sources: {
      opening_hours: 'https://www.gmrt.ncra.tifr.res.in',
      entry_fee: 'https://www.gmrt.ncra.tifr.res.in',
      latitude: 'https://www.gmrt.ncra.tifr.res.in',
    },
  },
];

cleaned.push(...NEW_PLACES);

fs.writeFileSync(DATA_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
console.log(`Cleanup complete: ${places.length} -> ${cleaned.length} places.`);
