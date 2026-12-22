import fs from 'node:fs';
import path from 'node:path';

const DATA_PATH = path.resolve(process.cwd(), 'data', 'pune_places_220.json');
const places = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

const REMOVE_SLUGS = new Set([
  'lavasa-lakeside',
  'arai-tekdi',
  'sangvi-sangameshwar-temple',
  'iucaa-science-park',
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

// 1. Merge ARAI Hill into Vetal Tekdi
updatePlace('vetal-tekdi', (p) => ({
  ...p,
  name: 'Vetal Tekdi & ARAI Hill Ridge',
  name_mr: 'वेताळ टेकडी आणि एआरएआय टेकडी परिसर',
  description: `${p.description} Includes the adjacent ARAI Hill (Kothrud Ridge) quarry trail and sunrise viewpoints.`,
  last_checked: '2026-12-23',
}));

// 2. Sinhagad Fort: Forest Dept toll + weekend congestion advisory
updatePlace('sinhagad-fort', (p) => ({
  ...p,
  safety_notes:
    'Private vehicles permitted on ghat road with Forest Dept. toll (~₹50 two-wheeler / ₹100 four-wheeler). Heavy weekend congestion: arrive before 6:30 AM or visit on weekdays.',
  last_checked: '2026-12-23',
}));

// 3. Purandar Fort: Mandatory valid Govt. ID at military/NCC base checkpoint
updatePlace('purandar-fort', (p) => ({
  ...p,
  safety_notes:
    'Valid Government Photo ID is mandatory at the military/NCC base checkpoint. Strictly stay within permitted civilian zones.',
  last_checked: '2026-12-23',
}));

// 4. Tribal Cultural Museum: closed Saturdays, Sundays & Govt Holidays; ₹10/₹200
updatePlace('tribal-museum', (p) => ({
  ...p,
  opening_hours: '10:00 AM - 05:00 PM (Mon–Fri)',
  opening_hours_mr: 'सकाळी १०:०० ते संध्याकाळी ५:०० (सोम–शुक्र)',
  weekly_closure: 'Closed Saturdays, Sundays & Government Holidays',
  weekly_closure_mr: 'शनिवार, रविवार व शासकीय सुट्ट्यांच्या दिवशी बंद',
  entry_fee: 10,
  fee_status: 'paid',
  place_prices: [{ is_free: false, amount: 10, currency: 'INR' }],
  fee_details: {
    ...(p.fee_details || {}),
    adult: 10,
    foreigner: 200,
    notes: '₹10 for Indians, ₹200 for Foreigners. Closed Saturdays, Sundays & Govt. Holidays.',
  },
  last_checked: '2026-12-23',
}));

// 5. Darshan Museum: closed Thursdays; free entry
updatePlace('darshan-museum', (p) => ({
  ...p,
  opening_hours: '10:00 AM - 05:00 PM (Fri–Wed)',
  opening_hours_mr: 'सकाळी १०:०० ते संध्याकाळी ५:०० (शुक्र–बुध)',
  weekly_closure: 'Closed Thursdays',
  weekly_closure_mr: 'गुरुवार बंद',
  entry_fee: 0,
  fee_status: 'free',
  place_prices: [{ is_free: true, amount: 0, currency: 'INR' }],
  fee_details: {
    ...(p.fee_details || {}),
    adult: 0,
    foreigner: 0,
    notes: 'Free entry (donations accepted). Closed Thursdays.',
  },
  last_checked: '2026-12-23',
}));

// 6. Rajiv Gandhi Zoological Park (Katraj Zoo): closed Wednesdays; ₹40/₹100
updatePlace('rajiv-gandhi-zoological-park', (p) => ({
  ...p,
  opening_hours: '09:30 AM - 05:00 PM (Thu–Tue)',
  opening_hours_mr: 'सकाळी ९:३० ते संध्याकाळी ५:०० (गुरु–मंगळ)',
  weekly_closure: 'Closed Wednesdays',
  weekly_closure_mr: 'बुधवार बंद',
  entry_fee: 40,
  fee_status: 'paid',
  place_prices: [{ is_free: false, amount: 40, currency: 'INR' }],
  fee_details: {
    ...(p.fee_details || {}),
    adult: 40,
    foreigner: 100,
    notes: '₹40 for Indians, ₹100 for Foreigners. Closed on Wednesdays.',
  },
  last_checked: '2026-12-23',
}));

// 7. Bhushi Dam: monsoon safety advisory
updatePlace('bushi-dam', (p) => ({
  ...p,
  safety_notes:
    'Monsoon safety advisory: Swimming is strictly prohibited; Pune Rural Police enforce sudden closures during heavy rainfall.',
  last_checked: '2026-12-23',
}));

// 8. Osho Teerth Park: clarify free public zen garden vs adjacent Meditation Resort
updatePlace('osho-teerth-park', (p) => ({
  ...p,
  opening_hours: '06:00 AM - 09:00 AM & 03:00 PM - 06:00 PM (Daily)',
  opening_hours_mr: 'सकाळी ६:००–९:०० आणि दुपारी ३:००–६:०० (दररोज)',
  description: `${p.description} Note: Osho Teerth Park is a free public zen garden; the adjacent Osho International Meditation Resort is a separate campus requiring a paid day pass (~₹1,000+) and dress code.`,
  last_checked: '2026-12-23',
}));

// 9. Shivsrushti: Online booking mandatory
updatePlace('shivsrushti-ambegaon-pune', (p) => ({
  ...p,
  opening_hours: '09:30 AM - 05:00 PM (Daily)',
  opening_hours_mr: 'सकाळी ९:३० ते संध्याकाळी ५:०० (दररोज)',
  entry_fee: 200,
  fee_status: 'paid',
  place_prices: [{ is_free: false, amount: 200, currency: 'INR' }],
  fee_details: {
    ...(p.fee_details || {}),
    adult: 200,
    notes: '₹200 (Ages 3+), ₹100 (Students w/ ID). Online booking mandatory (no venue tickets).',
  },
  last_checked: '2026-12-23',
}));

// 10. Academic campuses: External Viewing / Prior Permission Required notes
for (const eduSlug of ['fergusson-college-heritage', 'pune-university-heritage-building']) {
  updatePlace(eduSlug, (p) => ({
    ...p,
    safety_notes: 'Active educational campus — external viewing / prior security permission required for interior heritage buildings.',
    last_checked: '2026-12-23',
  }));
}

// 11. Upgrade schema across all records
const SEASONAL_SLUGS = new Set([
  'bushi-dam',
  'kataldhar-waterfall-lonavala',
  'tamhini-ghat',
  'malshej-ghat',
  'andharban-trek-mulshi',
  'kune-waterfalls-lonavala',
  'madhe-ghat-waterfall-velhe',
]);

const PERMISSION_SLUGS = new Set([
  'nda-khadakwasla',
  'ftii-pune',
  'gmrt-khodad-narayangaon',
]);

const ONLINE_MANDATORY_SLUGS = new Set([
  'shivsrushti-ambegaon-pune',
  'gmrt-khodad-narayangaon',
]);

function deriveClosedDays(weeklyClosure = '') {
  const lc = weeklyClosure.toLowerCase();
  if (!lc || lc.includes('open all 7') || lc.includes('all days')) return [];
  const days = [];
  if (lc.includes('monday') || lc.includes('mon–')) days.push('Monday');
  if (lc.includes('tuesday')) days.push('Tuesday');
  if (lc.includes('wednesday')) days.push('Wednesday');
  if (lc.includes('thursday')) days.push('Thursday');
  if (lc.includes('friday')) days.push('Friday');
  if (lc.includes('saturday')) days.push('Saturday');
  if (lc.includes('sunday')) days.push('Sunday');
  if (lc.includes('government holiday') || lc.includes('public holiday')) days.push('Government Holidays');
  if (lc.includes('mon–thu')) return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday', 'Sunday'];
  if (lc.includes('mon–sat')) return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days;
}

cleaned = cleaned.map((p) => {
  const district = p.district_scope === 'outside_pune_district' ? 'Weekend Getaways' : 'Pune';
  const operationalStatus =
    p.slug === 'bhide-wada'
      ? 'Under Redevelopment'
      : SEASONAL_SLUGS.has(p.slug)
        ? 'Seasonal / Monsoon Advisory'
        : PERMISSION_SLUGS.has(p.slug)
          ? 'Prior Permission Required'
          : 'Open';
  const closedDays = deriveClosedDays(p.weekly_closure);
  const bookingMode = ONLINE_MANDATORY_SLUGS.has(p.slug)
    ? 'Online Mandatory'
    : p.fee_status === 'not_applicable'
      ? 'Not Applicable'
      : p.fee_status === 'paid' || (typeof p.entry_fee === 'number' && p.entry_fee > 0)
        ? 'Counter & Online'
        : 'Free Entry';

  return {
    ...p,
    district,
    operationalStatus,
    closedDays,
    bookingMode,
    lastVerified: '2026-12',
  };
});

fs.writeFileSync(DATA_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');

const counts = {};
for (const p of cleaned) counts[p.category] = (counts[p.category] || 0) + 1;
console.log(`Audit v3 applied: ${places.length} -> ${cleaned.length} places.`);
console.log('Category counts:', counts);
