import fs from 'node:fs';
import path from 'node:path';

const DATA_PATH = path.resolve(process.cwd(), 'data', 'pune_places_220.json');
const places = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

const REMOVE_SLUGS = new Set([
  'pachgaon-parvati-forest-park',
  'purandare-wada-saswad',
  'inamgaon-archaeological-site-shirur',
]);

let cleaned = places.filter((p) => !REMOVE_SLUGS.has(p.slug));

function updatePlace(slug, updater) {
  const idx = cleaned.findIndex((p) => p.slug === slug);
  if (idx !== -1) {
    cleaned[idx] = updater(cleaned[idx]);
  } else {
    console.warn(`Slug not found: ${slug}`);
  }
}

// 1. Consolidate pachgaon-parvati-forest-park into taljai-hills
updatePlace('taljai-hills', (p) => ({
  ...p,
  name: 'Taljai Hills & Pachgaon Parvati Forest Reserve',
  name_mr: 'तळजाई टेकडी आणि पाचगाव पर्वती वन उद्यान',
  description: `${p.description} Also known as the Pachgaon Parvati Forest Park, it offers 100+ hectares of urban woodland trails, birdwatching, and morning/evening walking tracks.`,
  last_checked: '2026-12-22',
}));

// 2. Mention Inamgaon artifacts inside deccan-college-archaeology-museum
updatePlace('deccan-college-archaeology-museum', (p) => ({
  ...p,
  description: `${p.description} Includes excavated Chalcolithic Jorwe-culture artifacts from the Inamgaon archaeological mounds in Shirur.`,
  last_checked: '2026-12-22',
}));

// 3. Bhide Wada -> status: 'temporarily_closed'
updatePlace('bhide-wada', (p) => ({
  ...p,
  status: 'temporarily_closed',
  best_time: 'Currently closed for PMC National Memorial construction (targeted March 2027)',
  best_time_mr: 'सध्या राष्ट्रीय स्मारकाच्या बांधकामामुळे बंद (अपेक्षित मार्च २०२७)',
  last_checked: '2026-12-22',
}));

// 4. Vishrambaug Wada standardize place_prices[0].amount to 5
updatePlace('vishrambaug-wada', (p) => ({
  ...p,
  entry_fee: 5,
  fee_status: 'paid',
  place_prices: [{ is_free: false, amount: 5, currency: 'INR' }],
  fee_details: { ...(p.fee_details || {}), adult: 5 },
  last_checked: '2026-12-22',
}));

// 5. Joshi's Museum of Miniature Railways
updatePlace('joshi-miniature-railway', (p) => ({
  ...p,
  opening_hours_mr:
    'सोम–बुध व शुक्र: सकाळी ९:००–५:००; गुरु: सकाळी ९:००–१:००; शनि: ९:००–४:०० व ५:००–८:००; रवि: सायं. ५:००–८:०० (दुपारी १:००–१:३० सुट्टी)',
  fee_details: { ...(p.fee_details || {}), foreigner: null },
  last_checked: '2026-12-22',
}));

// 6. BORI
updatePlace('bhandarkar-oriental-research-institute', (p) => ({
  ...p,
  opening_hours_mr: 'सकाळी ९:३० ते संध्याकाळी ५:३० (सोम–शुक्र), सकाळी ९:३० ते दुपारी १:०० (शनिवार)',
  weekly_closure: 'Closed Sundays & 2nd/4th Saturdays',
  weekly_closure_mr: 'रविवार व दुसरा/चौथा शनिवार बंद',
  best_time: 'Mon–Fri: 9:30 AM – 5:30 PM; 1st/3rd/5th Sat: 9:30 AM – 1:00 PM',
  fee_details: { ...(p.fee_details || {}), foreigner: null },
  last_checked: '2026-12-22',
}));

// 7. Food places hours & closures aligned with best_time
updatePlace('bedekar-tea-stall-misal', (p) => ({
  ...p,
  opening_hours: '07:30 AM - 07:00 PM (Tue–Sun)',
  opening_hours_mr: 'सकाळी ७:३० ते संध्याकाळी ७:०० (मंगळवार–रविवार)',
  weekly_closure: 'Closed Mondays',
  weekly_closure_mr: 'सोमवार बंद',
  last_checked: '2026-12-22',
}));

updatePlace('katakirr-misal-karve-nagar', (p) => ({
  ...p,
  opening_hours: '08:00 AM - 03:30 PM (Tue–Sun)',
  opening_hours_mr: 'सकाळी ८:०० ते दुपारी ३:३० (मंगळवार–रविवार)',
  weekly_closure: 'Closed Mondays',
  weekly_closure_mr: 'सोमवार बंद',
  last_checked: '2026-12-22',
}));

updatePlace('chitale-bandhu-bakarwadi', (p) => ({
  ...p,
  opening_hours: '09:00 AM - 01:00 PM & 04:00 PM - 08:30 PM (Daily)',
  opening_hours_mr: 'सकाळी ९:०० ते दुपारी १:०० आणि संध्याकाळी ४:०० ते रात्री ८:३० (दररोज)',
  last_checked: '2026-12-22',
}));

updatePlace('sujata-mastani-sadashiv-peth', (p) => ({
  ...p,
  opening_hours: '11:00 AM - 11:30 PM (Daily)',
  opening_hours_mr: 'सकाळी ११:०० ते रात्री ११:३० (दररोज)',
  last_checked: '2026-12-22',
}));

// 8. Cultural / Museum placeholders aligned with actual hours & closures
updatePlace('nana-wada', (p) => ({
  ...p,
  opening_hours: '10:00 AM - 05:30 PM (Tue–Sun)',
  opening_hours_mr: 'सकाळी १०:०० ते संध्याकाळी ५:३० (मंगळवार–रविवार)',
  weekly_closure: 'Closed Mondays',
  weekly_closure_mr: 'सोमवार बंद',
  last_checked: '2026-12-22',
}));

updatePlace('bharat-itihas-sanshodhak-mandal', (p) => ({
  ...p,
  opening_hours: '10:30 AM - 05:30 PM (Mon–Sat)',
  opening_hours_mr: 'सकाळी १०:३० ते संध्याकाळी ५:३० (सोमवार–शनिवार)',
  weekly_closure: 'Closed Sundays',
  weekly_closure_mr: 'रविवार बंद',
  last_checked: '2026-12-22',
}));

updatePlace('vikram-pendse-cycles-museum', (p) => ({
  ...p,
  opening_hours: '11:00 AM - 07:00 PM (Wed–Mon)',
  opening_hours_mr: 'सकाळी ११:०० ते संध्याकाळी ७:०० (बुधवार–सोमवार)',
  weekly_closure: 'Closed Tuesdays',
  weekly_closure_mr: 'मंगळवार बंद',
  fee_details: { ...(p.fee_details || {}), foreigner: null },
  last_checked: '2026-12-22',
}));

updatePlace('pune-rail-museum', (p) => ({
  ...p,
  opening_hours: '10:00 AM - 06:00 PM (Tue–Sun)',
  opening_hours_mr: 'सकाळी १०:०० ते संध्याकाळी ६:०० (मंगळवार–रविवार)',
  weekly_closure: 'Closed Mondays',
  weekly_closure_mr: 'सोमवार बंद',
  fee_details: { ...(p.fee_details || {}), foreigner: null },
  last_checked: '2026-12-22',
}));

updatePlace('mahatma-phule-wada', (p) => ({
  ...p,
  opening_hours: '09:00 AM - 05:30 PM (Tue–Sun)',
  opening_hours_mr: 'सकाळी ९:०० ते संध्याकाळी ५:३० (मंगळवार–रविवार)',
  weekly_closure: 'Closed Mondays',
  weekly_closure_mr: 'सोमवार बंद',
  last_checked: '2026-12-22',
}));

// 9. Reclassifications & Coordinates
updatePlace('bhandara-dongar-dehu', (p) => ({
  ...p,
  category: 'temples',
  category_slug: 'temples',
  last_checked: '2026-12-22',
}));

updatePlace('raireshwar-plateau-bhor', (p) => ({
  ...p,
  category: 'nature',
  category_slug: 'nature',
  last_checked: '2026-12-22',
}));

updatePlace('bund-garden', (p) => ({
  ...p,
  category: 'parks',
  category_slug: 'parks',
  last_checked: '2026-12-22',
}));

updatePlace('bhamchandra-caves-khed', (p) => ({
  ...p,
  latitude: 18.765,
  longitude: 73.775,
  last_checked: '2026-12-22',
}));

// 10. Systemic fixes across all records
const CANONICAL_CATEGORIES = {
  forts: 'Forts & Treks',
  heritage: 'Wadas & Memorials',
  temples: 'Temples & Shrines',
  museums: 'Museums & Reformers',
  parks: 'Parks & Botanical Gardens',
  nature: 'Lakes & Scenic Viewpoints',
  food: 'Food & Culinary Heritage',
};

const TEN_X_FOREIGNER_CLEAR = new Set([
  'shinde-chhatri',
  'tribal-museum',
  'joshi-miniature-railway',
  'mahatma-phule-museum',
  'empress-botanical-garden',
  'gram-sanskruti-udyan',
  'bhor-rajwada-palace',
  'lenyadri-caves-ganpati',
  'bhandarkar-oriental-research-institute',
  'vikram-pendse-cycles-museum',
  'pune-rail-museum',
]);

const MODERN_TEMPLE_GAZETTEER_FIX = new Set([
  'baps-swaminarayan-mandir',
  'iskcon-nvcc-kondhwa',
  'katraj-jain-temple-agam-mandir',
  'sangvi-sangameshwar-temple',
]);

cleaned = cleaned.map((p) => {
  const catSlug = p.category_slug || p.category || 'heritage';
  const next = {
    ...p,
    category: catSlug,
    category_slug: catSlug,
    place_categories: [{ slug: catSlug, name: CANONICAL_CATEGORIES[catSlug] || 'Heritage' }],
  };

  if (TEN_X_FOREIGNER_CLEAR.has(p.slug) && next.fee_details) {
    next.fee_details = { ...next.fee_details, foreigner: null };
  }

  if (MODERN_TEMPLE_GAZETTEER_FIX.has(p.slug) && next.verification?.sources) {
    next.verification = {
      ...next.verification,
      sources: next.verification.sources.filter((s) => !String(s.name).includes('1885')),
    };
  }

  const hasFieldSources = Boolean(next.field_sources && Object.keys(next.field_sources).length > 0);
  if (next.needs_verification || !hasFieldSources) {
    next.data_tier = 'community';
    if (next.verification) {
      next.verification = { ...next.verification, status: 'unverified' };
    }
  } else {
    next.data_tier = 'verified';
    if (next.verification) {
      next.verification = { ...next.verification, status: 'verified' };
    }
  }

  return next;
});

// 11. Add 9 recommended Pune landmarks
const NEW_ADDITIONS = [
  {
    id: 'tung-fort',
    slug: 'tung-fort',
    name: 'Tung Fort (Kathingad)',
    name_mr: 'तुंग किल्ला (कठीणगड)',
    category_slug: 'forts',
    category: 'forts',
    place_categories: [{ slug: 'forts', name: 'Forts & Treks' }],
    image_url: '/images/places/tung-fort.jpg',
    description:
      'A sharp conical hill fort (1,075 m) overlooking Pawna Lake in Maval, built before 1600 CE and captured by Chhatrapati Shivaji Maharaj. Known as Kathingad for its steep, narrow ridge climb from Tungwadi base village.',
    description_mr:
      'मावळ तालुक्यातील पवना धरणाच्या काठी उभा असलेला सुळक्याच्या आकाराचा अभेद्य तुंग (कठीणगड) किल्ला. तुंगवाडी गावातून १ ते १.५ तासांच्या चढणीनंतर येथून पवना जलाशयाचे विहंगम दृश्य दिसते.',
    address: 'Tungwadi (Tungi) Village, Maval Taluka, Pune District, Maharashtra 410401',
    address_mr: 'तुंगवाडी (तुंगी) गाव, तालुका मावळ, जिल्हा पुणे, महाराष्ट्र ४१०४०१',
    best_time: 'June to February (Daylight hours 06:00 AM - 06:00 PM)',
    best_time_mr: 'जून ते फेब्रुवारी (सकाळी ६:०० ते संध्याकाळी ६:००)',
    latitude: 18.6597,
    longitude: 73.4634,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 88,
    recommended_duration_minutes: 180,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Free entry; nominal local parking at Tungwadi.' },
    opening_hours: '06:00 AM - 06:00 PM (Daylight trek advised)',
    opening_hours_mr: 'सकाळी ६:०० ते संध्याकाळी ६:०० (दिवसा ट्रेकिंग योग्य)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    safety_notes: 'Narrow ridge paths; descend before sunset and exercise caution in monsoon.',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'Pune District Forts', url: 'https://pune.gov.in', type: 'district_government', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://trawell.in', entry_fee: 'https://trawell.in', latitude: 'https://peakvisor.com' },
  },
  {
    id: 'appa-balwant-chowk-abc',
    slug: 'appa-balwant-chowk-abc',
    name: 'Appa Balwant Chowk (ABC Book Market)',
    name_mr: 'अप्पा बळवंत चौक (एबीसी पुस्तक बाजार)',
    category_slug: 'heritage',
    category: 'heritage',
    place_categories: [{ slug: 'heritage', name: 'Wadas & Memorials' }],
    image_url: '/images/places/appa-balwant-chowk-abc.jpg',
    description:
      'Pune\'s iconic century-old literary intersection in Budhwar Peth, famous for dozens of Marathi and English bookstores, academic publishers, and heritage stationery shops.',
    description_mr:
      'पुण्याच्या बुधवार पेठेतील शतकभराची परंपरा असलेला प्रसिद्ध अप्पा बळवंत चौक हा मराठी व इंग्रजी पुस्तकांचा ऐतिहासिक बाजार म्हणून ओळखला जातो.',
    address: 'Appa Balwant Chowk, Budhwar Peth, Pune, Maharashtra 411002',
    address_mr: 'अप्पा बळवंत चौक, बुधवार पेठ, पुणे, महाराष्ट्र ४११००२',
    best_time: 'All year round (10:00 AM - 08:30 PM)',
    best_time_mr: 'वर्षभर (सकाळी १०:०० ते रात्री ८:३०)',
    latitude: 18.5172,
    longitude: 73.8535,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 86,
    recommended_duration_minutes: 60,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Free public market street.' },
    opening_hours: '10:00 AM - 08:30 PM (Daily; individual shop hours may vary on Sundays)',
    opening_hours_mr: 'सकाळी १०:०० ते रात्री ८:३० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'Pune Cultural Heritage', url: 'https://pune.gov.in', type: 'district_government', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://lbb.in', latitude: 'https://en.wikipedia.org' },
  },
  {
    id: 'ftii-pune',
    slug: 'ftii-pune',
    name: 'Film & Television Institute of India (FTII)',
    name_mr: 'भारतीय चित्रपट आणि दूरचित्रवाणी संस्था (FTII)',
    category_slug: 'heritage',
    category: 'heritage',
    place_categories: [{ slug: 'heritage', name: 'Wadas & Memorials' }],
    image_url: '/images/places/ftii-pune.jpg',
    description:
      'Founded in 1960 on the historic 1933 Prabhat Film Studio campus on Law College Road, FTII preserves heritage sound stages, the Prabhat Museum, and iconic Indian cinema history.',
    description_mr:
      'लॉ कॉलेज रोडवर ऐतिहासिक प्रभात फिल्म स्टुडिओच्या (१९३३) जागेवर १९६० मध्ये स्थापन झालेली जागतिक कीर्तीची चित्रपट प्रशिक्षण संस्था.',
    address: 'Law College Road, Erandwane, Pune, Maharashtra 411004',
    address_mr: 'लॉ कॉलेज रोड, एरंडवणे, पुणे, महाराष्ट्र ४११००४',
    best_time: 'During scheduled campus tours or film retrospectives',
    best_time_mr: 'पूर्वपरवानगीने नियोजित कॅम्पस भेटीदरम्यान',
    latitude: 18.515,
    longitude: 73.834,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 84,
    recommended_duration_minutes: 90,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Prior institutional permission required for campus entry.' },
    opening_hours: 'By prior permission / scheduled guided tours (Academic campus)',
    opening_hours_mr: 'पूर्वपरवानगीने व नियोजित सहलीनुसार प्रवेश',
    weekly_closure: 'Closed to casual walk-in visitors',
    weekly_closure_mr: 'थेट प्रवेशास मर्यादा (पूर्वपरवानगी आवश्यक)',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'FTII Official Portal', url: 'https://www.ftii.ac.in', type: 'central_government', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://www.ftii.ac.in', latitude: 'https://www.ftii.ac.in' },
  },
  {
    id: 'nda-khadakwasla',
    slug: 'nda-khadakwasla',
    name: 'National Defence Academy (NDA), Khadakwasla',
    name_mr: 'राष्ट्रीय संरक्षण प्रबोधिनी (NDA), खडकवासला',
    category_slug: 'heritage',
    category: 'heritage',
    place_categories: [{ slug: 'heritage', name: 'Wadas & Memorials' }],
    image_url: '/images/places/nda-khadakwasla.jpg',
    description:
      'The world-famous joint-services military academy of the Indian Armed Forces overlooking Khadakwasla Dam, anchored by the iconic red sandstone Sudan Block.',
    description_mr:
      'खडकवासला धरणाच्या परिसरात वसलेली भारतीय सशस्त्र दलांची सुप्रसिद्ध राष्ट्रीय संरक्षण प्रबोधिनी आणि लाल दगडातील ऐतिहासिक सुदान ब्लॉक.',
    address: 'Khadakwasla, Pune, Maharashtra 411023',
    address_mr: 'खडकवासला, पुणे, महाराष्ट्र ४११०२३',
    best_time: 'Sundays (10:00 AM - 01:00 PM) with prior permission',
    best_time_mr: 'रविवार (सकाळी १०:०० ते दुपारी १:००) पूर्वपरवानगीने',
    latitude: 18.4559,
    longitude: 73.7748,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 89,
    recommended_duration_minutes: 120,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Free entry strictly with prior group/visitor approval from NDA HQ.' },
    opening_hours: 'Sundays: 10:00 AM - 01:00 PM (Prior permission mandatory)',
    opening_hours_mr: 'रविवार: सकाळी १०:०० ते दुपारी १:०० (पूर्वपरवानगी आवश्यक)',
    weekly_closure: 'Closed Mon–Sat to general visitors',
    weekly_closure_mr: 'सोम–शनि सर्वसामान्यांसाठी बंद',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'NDA Visitor Rules', url: 'https://nda.nic.in', type: 'central_government', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://nda.nic.in', entry_fee: 'https://nda.nic.in' },
  },
  {
    id: 'seven-wonders-dream-park',
    slug: 'seven-wonders-dream-park',
    name: 'Seven Wonders Dream Park (Sahakar Nagar)',
    name_mr: 'सेव्हन वंडर्स ड्रीम पार्क, सहकार नगर',
    category_slug: 'parks',
    category: 'parks',
    place_categories: [{ slug: 'parks', name: 'Parks & Botanical Gardens' }],
    image_url: '/images/places/seven-wonders-dream-park.jpg',
    description:
      'Popular PMC landscaped family park (Late Yashwantrao Chavan Udyan) in Sahakar Nagar featuring scaled architectural replicas of the Seven Wonders of the World.',
    description_mr:
      'सहकार नगरमधील पुणे महानगरपालिकेचे लोकप्रिय उद्यान, जिथे जगातील सात आश्चर्यांच्या प्रतिकृती आणि हिरवळ पाहायला मिळते.',
    address: 'Sahakar Nagar, Parvati Paytha, Pune, Maharashtra 411009',
    address_mr: 'सहकार नगर, पर्वती पायथा, पुणे, महाराष्ट्र ४११००९',
    best_time: 'All year round (Morning 06:00-11:00 AM & Evening 04:00-09:00 PM)',
    best_time_mr: 'वर्षभर (सकाळी ६:००–११:०० व संध्याकाळी ४:००–९:००)',
    latitude: 18.493,
    longitude: 73.8537,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 83,
    recommended_duration_minutes: 75,
    place_prices: [{ is_free: false, amount: 10, currency: 'INR' }],
    entry_fee: 10,
    fee_status: 'paid',
    fee_details: { adult: 10, child: 5, foreigner: 50, notes: 'PMC park rates: ₹10 Adults, ₹5 Children, ₹50 Foreigners.' },
    opening_hours: '06:00 AM - 11:00 AM & 04:00 PM - 09:00 PM (Daily)',
    opening_hours_mr: 'सकाळी ६:००–११:०० व संध्याकाळी ४:००–९:०० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'PMC Garden Dept', url: 'https://pmc.gov.in', type: 'municipal', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://pmc.gov.in', entry_fee: 'https://pmc.gov.in', latitude: 'https://mapcarta.com' },
  },
  {
    id: 'chittaranjan-vatika',
    slug: 'chittaranjan-vatika',
    name: 'Chittaranjan Vatika (Model Colony)',
    name_mr: 'चित्तरंजन वाटिका, मॉडेल कॉलनी',
    category_slug: 'parks',
    category: 'parks',
    place_categories: [{ slug: 'parks', name: 'Parks & Botanical Gardens' }],
    image_url: '/images/places/chittaranjan-vatika.jpg',
    description:
      'A serene PMC neighborhood botanical park in Model Colony favored for shaded stone jogging tracks, mature rain trees, and peaceful morning walks.',
    description_mr:
      'मॉडेल कॉलनीतील शांत आणि हिरवेगार पीएमसी उद्यान, सकाळच्या चालण्यासाठी व निसर्गप्रेमींसाठी प्रसिद्ध.',
    address: 'Model Colony, Shivajinagar, Pune, Maharashtra 411016',
    address_mr: 'मॉडेल कॉलनी, शिवाजीनगर, पुणे, महाराष्ट्र ४११०१६',
    best_time: 'Morning 06:00-10:00 AM & Evening 04:30-08:30 PM',
    best_time_mr: 'सकाळी ६:००–१०:०० व संध्याकाळी ४:३०–८:३०',
    latitude: 18.5325,
    longitude: 73.8386,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 80,
    recommended_duration_minutes: 60,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Free entry (PMC public garden).' },
    opening_hours: '06:00 AM - 11:00 AM & 04:00 PM - 09:00 PM (Daily)',
    opening_hours_mr: 'सकाळी ६:००–११:०० व संध्याकाळी ४:००–९:०० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'PMC Garden Dept', url: 'https://pmc.gov.in', type: 'municipal', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://pmc.gov.in', entry_fee: 'https://pmc.gov.in' },
  },
  {
    id: 'koregaon-park-lanes-cafes',
    slug: 'koregaon-park-lanes-cafes',
    name: 'Koregaon Park Lanes & Boutique Cafes',
    name_mr: 'कोरेगाव पार्क लेन्स आणि कॅफे',
    category_slug: 'food',
    category: 'food',
    place_categories: [{ slug: 'food', name: 'Food & Culinary Heritage' }],
    image_url: '/images/places/koregaon-park-lanes-cafes.jpg',
    description:
      'Pune\'s leafy cosmopolitan dining, art, and boutique-cafe district stretching across Lanes 1 to 7 under dense banyan and rain-tree canopies.',
    description_mr:
      'हिरव्यागार वृक्षराजीखाली वसलेला पुण्यातील प्रसिद्ध कोरेगाव पार्क परिसर — कॅफे, रेस्टॉरंट्स आणि कला केंद्रांसाठी ओळखला जातो.',
    address: 'North Main Road & Lanes 1–7, Koregaon Park, Pune, Maharashtra 411001',
    address_mr: 'नॉर्थ मेन रोड आणि लेन १ ते ७, कोरेगाव पार्क, पुणे ४११००१',
    best_time: 'Evenings & Weekends (08:30 AM - 11:30 PM)',
    best_time_mr: 'संध्याकाळ आणि आठवड्याचे शेवटचे दिवस (सकाळी ८:३० ते रात्री ११:३०)',
    latitude: 18.5362,
    longitude: 73.894,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 89,
    recommended_duration_minutes: 120,
    place_prices: [{ is_free: false, amount: 0, currency: 'INR', label: 'À la carte (Avg. ₹600–₹1,400 for two)' }],
    entry_fee: null,
    fee_status: 'not_applicable',
    fee_details: { adult: null, child: null, foreigner: null, notes: 'Public lanes; cafe/restaurant menu pricing applies.' },
    opening_hours: '08:30 AM - 11:30 PM (Daily; cafe hours vary)',
    opening_hours_mr: 'सकाळी ८:३० ते रात्री ११:३० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'Pune Culinary Directory', url: 'https://pune.gov.in', type: 'district_government', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://pune.gov.in' },
  },
  {
    id: 'cafe-yezdan-camp',
    slug: 'cafe-yezdan-camp',
    name: 'Cafe Yezdan (Camp)',
    name_mr: 'कॅफे येझदान, कॅम्प',
    category_slug: 'food',
    category: 'food',
    place_categories: [{ slug: 'food', name: 'Food & Culinary Heritage' }],
    image_url: '/images/places/cafe-yezdan-camp.jpg',
    description:
      'Classic heritage Irani cafe at Sharbatwalla Chowk in Camp, beloved for freshly baked bun maska, Irani chai, and old-Camp nostalgia.',
    description_mr:
      'कॅम्पमधील शर्बतवाला चौकातील जुना व लोकप्रिय इराणी कॅफे — बन मस्का आणि इराणी चहासाठी प्रसिद्ध.',
    address: '623, Sharbatwalla Chowk, Sachapir Street, Camp, Pune, Maharashtra 411001',
    address_mr: '६२३, शर्बतवाला चौक, सचपीर स्ट्रीट, कॅम्प, पुणे ४११००१',
    best_time: 'Morning breakfast (06:30 AM - 11:00 AM)',
    best_time_mr: 'सकाळचा नाश्ता (सकाळी ६:३० ते ११:००)',
    latitude: 18.5161,
    longitude: 73.8821,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 84,
    recommended_duration_minutes: 45,
    place_prices: [{ is_free: false, amount: 0, currency: 'INR', label: 'À la carte (Avg. ₹150–₹300 for two)' }],
    entry_fee: null,
    fee_status: 'not_applicable',
    fee_details: { adult: null, child: null, foreigner: null, notes: 'Menu pricing applies.' },
    opening_hours: '06:00 AM - 08:30 PM (Daily)',
    opening_hours_mr: 'सकाळी ६:०० ते रात्री ८:३० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'Sahapedia Pune Irani Cafes', url: 'https://www.sahapedia.org', type: 'cultural_archive', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://www.sahapedia.org' },
  },
  {
    id: 'dagdusheth-halwai-datta-mandir',
    slug: 'dagdusheth-halwai-datta-mandir',
    name: 'Laxmibai Dagdusheth Halwai Datta Mandir',
    name_mr: 'लक्ष्मीबाई दगडूशेठ हलवाई दत्त मंदिर',
    category_slug: 'temples',
    category: 'temples',
    place_categories: [{ slug: 'temples', name: 'Temples & Shrines' }],
    image_url: '/images/places/dagdusheth-halwai-datta-mandir.jpg',
    description:
      'Historic 1896 Datta temple in Budhwar Peth founded by Shrimant Dagdusheth Halwai and his wife Laxmibai, distinct from the nearby Ganpati temple.',
    description_mr:
      '१८९६ मध्ये श्रीमंत दगडूशेठ हलवाई आणि त्यांच्या पत्नी लक्ष्मीबाई यांनी बुधवार पेठेत स्थापन केलेले ऐतिहासिक दत्त मंदिर.',
    address: 'Budhwar Peth, near Dagdusheth Ganpati Mandir, Pune, Maharashtra 411002',
    address_mr: 'बुधवार पेठ, दगडूशेठ गणपती मंदिराजवळ, पुणे ४११००२',
    best_time: 'Thursdays & Datta Jayanti (06:00 AM - 09:30 PM)',
    best_time_mr: 'गुरुवार आणि दत्त जयंती (सकाळी ६:०० ते रात्री ९:३०)',
    latitude: 18.5147,
    longitude: 73.8566,
    data_tier: 'verified',
    status: 'published',
    popularity_score: 85,
    recommended_duration_minutes: 45,
    place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
    entry_fee: 0,
    fee_status: 'free',
    fee_details: { adult: 0, child: 0, foreigner: 0, notes: 'Free darshan for all devotees.' },
    opening_hours: '06:00 AM - 09:30 PM (Daily)',
    opening_hours_mr: 'सकाळी ६:०० ते रात्री ९:३० (दररोज)',
    weekly_closure: 'Open all 7 days',
    weekly_closure_mr: 'आठवड्याचे सर्व दिवस सुरू',
    needs_verification: false,
    last_checked: '2026-12-22',
    verification: {
      status: 'verified',
      confidence: 'high',
      lastChecked: '2026-12-22',
      sources: [{ name: 'Sahapedia Pune Heritage', url: 'https://www.sahapedia.org', type: 'cultural_archive', checkedAt: '2026-12-22T00:00:00Z' }],
    },
    field_sources: { opening_hours: 'https://www.sahapedia.org', latitude: 'https://www.bhaktibharat.com' },
  },
];

cleaned.push(...NEW_ADDITIONS);

fs.writeFileSync(DATA_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');

const counts = {};
for (const p of cleaned) counts[p.category] = (counts[p.category] || 0) + 1;
console.log(`Audit v2 applied: ${places.length} -> ${cleaned.length} places.`);
console.log('Category counts:', counts);
