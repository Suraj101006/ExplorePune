import {
  isEmergencyQuery,
  scrubSensitiveOutput,
  type ChatLanguage,
} from './language';
import { buildPuneriSystemPrompt } from './prompt';
import {
  GEMINI_FUNCTION_DECLARATIONS,
  executeToolCall,
  type PlaceSearchCard,
} from './tools';
import {
  searchPlacesTop5,
  getPlaceDetailsBySlug,
  getTransitForSlug,
  isPlaceOpenNow,
  getPuneWeatherSummary,
  buildGroundedItinerary,
} from './retrieval';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface StreamChatOptions {
  message: string;
  history?: ChatTurn[];
  lang: ChatLanguage;
  uiLang: 'en' | 'mr';
  activePlaceSlug?: string;
  rollingSummary?: string;
  userLocation?: { lat: number; lng: number };
  clientApiKey?: string;
  onToken?: (token: string) => void;
}

export interface StreamChatResult {
  reply: string;
  places: PlaceSearchCard[];
  followups: string[];
  model: string;
  emergency: boolean;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: {
    id?: string;
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    id?: string;
    name: string;
    response: { content: unknown };
  };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

function resolveApiKey(clientApiKey?: string): string | undefined {
  const candidates = [
    clientApiKey,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GEMINI_API_KEY,
  ];
  for (const key of candidates) {
    if (typeof key === 'string' && key.trim().length >= 10) {
      return key.trim();
    }
  }
  return undefined;
}

function getModelCascade(): string[] {
  const primary = (process.env.LLM_MODEL || 'gemini-3.5-flash-lite').trim();
  const fallback = (process.env.LLM_FALLBACK_MODEL || 'gemini-3.5-flash').trim();
  const list = [primary, fallback, 'gemini-flash-latest'];
  return Array.from(new Set(list.filter(Boolean)));
}

function deduplicatePlaces(places: PlaceSearchCard[]): PlaceSearchCard[] {
  const seen = new Set<string>();
  const out: PlaceSearchCard[] = [];
  for (const p of places) {
    if (!p || !p.slug || seen.has(p.slug)) continue;
    seen.add(p.slug);
    out.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      name_mr: p.name_mr,
      category: p.category,
      category_slug: p.category_slug,
      zone: p.zone,
      address: p.address,
      image_url: p.image_url,
      latitude: p.latitude,
      longitude: p.longitude,
      entry_fee: p.entry_fee,
      fee_status: p.fee_status,
      best_time: p.best_time,
      recommended_duration_minutes: p.recommended_duration_minutes,
      score: p.score,
      matchedBy: p.matchedBy,
    });
  }
  return out.slice(0, 6);
}

/**
 * Generates 2-3 short, context-aware follow-up chips in the user's language.
 */
export function generateFollowUpChips(
  userMsg: string,
  _replyText: string,
  places: PlaceSearchCard[],
  lang: ChatLanguage
): string[] {
  const firstPlace = places[0];
  const lower = userMsg.toLowerCase();

  if (lang === 'mr') {
    const chips: string[] = [];
    if (firstPlace) {
      chips.push(`${firstPlace.name_mr || firstPlace.name} ला कसे जायचे?`);
      chips.push(`${firstPlace.name_mr || firstPlace.name} आता उघडे आहे का?`);
    }
    if (!/हवामान|पाऊस/.test(userMsg)) {
      chips.push('पुण्याचे आजचे हवामान कसे आहे?');
    }
    if (chips.length < 3) {
      chips.push('४ तासांची पुणे सहल आखा');
    }
    return chips.slice(0, 3);
  }

  if (lang === 'hi') {
    const chips: string[] = [];
    if (firstPlace) {
      chips.push(`${firstPlace.name} कैसे पहुँचें?`);
      chips.push(`${firstPlace.name} अभी खुला है क्या?`);
    }
    chips.push('पुणे का आज का मौसम कैसा है?');
    return chips.slice(0, 3);
  }

  if (lang === 'hinglish') {
    const chips: string[] = [];
    if (firstPlace) {
      chips.push(`${firstPlace.name} kaise jaana hai?`);
      chips.push(`${firstPlace.name} abhi open hai kya?`);
    }
    chips.push('4 hours ka Pune plan batao');
    return chips.slice(0, 3);
  }

  const chips: string[] = [];
  if (firstPlace) {
    if (!/bus|metro|transit|reach|route/.test(lower)) {
      chips.push(`How to reach ${firstPlace.name}`);
    }
    if (!/open|hours|timing/.test(lower)) {
      chips.push(`Is ${firstPlace.name} open now?`);
    }
  }
  if (!/itinerary|plan/.test(lower)) {
    chips.push('Plan a 4-hour heritage walk');
  }
  if (chips.length < 3 && !/weather/.test(lower)) {
    chips.push('Pune weather today');
  }
  return chips.slice(0, 3);
}

function buildEmergencyReply(lang: ChatLanguage): string {
  if (lang === 'mr') {
    return `🚨 **पुणे आणीबाणी हेल्पलाइन क्रमांक (तात्काळ मदत):**\n- **112** — पोलीस व सर्वसमावेशक आणीबाणी मदत\n- **108** — रुग्णवाहिका व वैद्यकीय आणीबाणी\n- **1926** — महाराष्ट्र वन व सह्याद्री ट्रेकिंग बचाव मदत\n\nतुम्ही सुरक्षित ठिकाणी राहा आणि जवळच्या व्यक्तींना किंवा ११२ वर तात्काळ संपर्क साधा.`;
  }
  if (lang === 'hi') {
    return `🚨 **पुणे आपातकालीन हेल्पलाइन (तुरंत मदद):**\n- **112** — पुलिस और सभी आपातकालीन सेवाएं\n- **108** — एम्बुलेंस और चिकित्सा सहायता\n- **1926** — महाराष्ट्र वन एवं सह्याद्री ट्रेकिंग हेल्पलाइन\n\nकृपया सुरक्षित स्थान पर रहें और तुरंत **112** पर कॉल करें।`;
  }
  if (lang === 'hinglish') {
    return `🚨 **Pune Emergency Helplines (turant call karein):**\n- **112** — Police & All-in-One Emergency\n- **108** — Ambulance / Medical Emergency\n- **1926** — Maharashtra Forest & Trekking Rescue\n\nSafe jagah par rahein aur turant **112** dial karein.`;
  }
  return `🚨 **Pune Emergency Helplines (Call Immediately):**\n- **112** — Police & All-in-One Emergency\n- **108** — Ambulance & Medical Emergency\n- **1926** — Maharashtra Forest & Sahyadri Trekking Helpline\n\nMove to a safe, well-lit area and call **112** right away if you need immediate assistance.`;
}

async function runDeterministicFallback(opts: StreamChatOptions): Promise<StreamChatResult> {
  const { message, history = [], lang, activePlaceSlug, userLocation, onToken } = opts;
  const emergency = isEmergencyQuery(message);
  const collectedPlaces: PlaceSearchCard[] = [];
  let reply = '';

  if (emergency) {
    reply = buildEmergencyReply(lang);
  } else {
    const lower = message.toLowerCase();
    const isOffTopic =
      /\b(eiffel\s*tower|taj\s*mahal|statue\s*of\s*liberty|pasta|pizza|recipe|cricket|ipl|bitcoin|stock\s*market|python\s*code|javascript|prime\s*minister|president\s*of)\b/i.test(
        lower
      ) && !/\bpune\b|पुणे|पुण्या/.test(lower);
    const isWeather = /\b(weather|rain|monsoon|temperature|forecast|hot|cold)\b|हवामान|पाऊस|मौसम/.test(lower);
    const isItinerary =
      !/\b(opening|visiting|closing)\s*hours\b/i.test(lower) &&
      /\b(itinerary|plan|schedule|trip|day\s*trip)\b|\b\d+\s*(?:hr|hour)s?\b|सहल|आखा|यात्रा/.test(lower);
    const isTransit = /\b(metro|bus|pmpml|transit|reach|directions|route|how\s*to\s*go|how\s*to\s*get|get\s*there)\b|कसे\s*जावे|मेट्रो|बस|कैसे/.test(lower);
    const isOpen = /\b(open\s*now|open\s*today|is\s+it\s+open|closing\s*time)\b|उघडे|चालू|खुला/.test(lower);

    if (isOffTopic) {
      reply =
        lang === 'mr'
          ? 'मी प्रामुख्याने पुणे आणि सह्याद्री पर्यटनासाठी मदत करतो. पुण्यातील ऐतिहासिक किल्ले, मंदिरे, संग्रहालये किंवा मेट्रो/पीएमपीएमएल प्रवासाबद्दल विचारा!'
          : lang === 'hi'
            ? 'मैं मुख्य रूप से पुणे और सह्याद्री पर्यटन के लिए मदद करता हूँ। आप पुणे के किलों, मंदिरों, संग्रहालयों या मेट्रो/बस मार्गों के बारे में पूछ सकते हैं!'
            : "That's outside Pune's travel map, so I'll keep it brief—I'm built specifically as your local Pune guide! Ask me about Pune's 106+ forts, temples, museums, food spots, or PMPML & Metro routes.";
    } else if (isWeather) {
      const weather = await getPuneWeatherSummary();
      const tempText = weather.temperatureC !== null ? `${weather.temperatureC}°C` : 'N/A';
      reply =
        lang === 'mr'
          ? `🌤️ **पुणे हवामान:** तापमान ${tempText} (${weather.conditionLabel}). सह्याद्री व पुणे पर्यटनासाठी हवामान तपासून नियोजन करा.`
          : lang === 'hi'
            ? `🌤️ **पुणे मौसम:** तापमान ${tempText} (${weather.conditionLabel}). यात्रा से पहले मौसम के अनुसार योजना बनाएं।`
            : `🌤️ **Pune Weather (${weather.conditionLabel}):** ${tempText}. ${weather.travelAdvisory}`;
    } else if (isItinerary) {
      const hoursMatch = lower.match(/(\d+)\s*(?:hr|hour|तास|घंटे)/);
      const hours = hoursMatch ? Math.min(Math.max(Number(hoursMatch[1]), 1), 16) : 4;
      const itin = await buildGroundedItinerary({ hours });
      for (const s of itin.stops) {
        collectedPlaces.push({
          id: s.slug,
          slug: s.slug,
          name: s.name,
          category: s.category_slug,
          category_slug: s.category_slug,
          address: s.address,
          latitude: s.latitude,
          longitude: s.longitude,
          entry_fee: s.entry_fee,
          fee_status: s.fee_status,
          best_time: s.best_time,
          recommended_duration_minutes: s.durationMinutes,
          score: 1,
          matchedBy: 'filter',
        });
      }
      if (itin.stops.length > 0) {
        const lines = itin.stops.map(
          (s, idx) =>
            `${idx + 1}. **[${s.name}](/places/${s.slug})** — ${s.hoursSummary} (${s.durationMinutes} min)`
        );
        reply =
          lang === 'mr'
            ? `🗺️ **${hours} तासांचा पुणे प्रवास आराखडा:**\n\n${lines.join('\n')}`
            : `🗺️ **Grounded ${hours}-Hour Pune Itinerary:**\n\n${lines.join('\n')}`;
      }
    }

    if (!reply) {
      let targetPlace: PlaceSearchCard | null = null;
      if (activePlaceSlug) {
        const details = await getPlaceDetailsBySlug(activePlaceSlug);
        if (details) {
          targetPlace = {
            id: details.id,
            slug: details.slug,
            name: details.name,
            name_mr: details.name_mr,
            category: details.category,
            category_slug: details.category_slug,
            address: details.address,
            latitude: details.latitude,
            longitude: details.longitude,
            entry_fee: details.entry_fee,
            fee_status: details.fee_status,
            best_time: details.best_time,
            recommended_duration_minutes: details.recommended_duration_minutes,
            image_url: details.image_url,
            score: 1,
            matchedBy: 'exact',
          };
        }
      }

      if (!targetPlace) {
        const hasPronounRef = /\b(there|its|it|that\s*place|near\s*it|nearby|same\s*place)\b|तिथे|त्याची|त्याचे|वहाँ|उसका|इसके/.test(lower);

        // Multi-turn pronoun resolution from conversation history first when message uses a pronoun
        if (hasPronounRef && history.length > 0) {
          for (let i = history.length - 1; i >= 0; i--) {
            const turn = history[i];
            const slugMatch = turn.text.match(/\/places\/([a-z0-9-]+)/i);
            if (slugMatch?.[1]) {
              const details = await getPlaceDetailsBySlug(slugMatch[1]);
              if (details) {
                targetPlace = {
                  id: details.id,
                  slug: details.slug,
                  name: details.name,
                  name_mr: details.name_mr,
                  category: details.category,
                  category_slug: details.category_slug,
                  address: details.address,
                  latitude: details.latitude,
                  longitude: details.longitude,
                  entry_fee: details.entry_fee,
                  fee_status: details.fee_status,
                  best_time: details.best_time,
                  recommended_duration_minutes: details.recommended_duration_minutes,
                  image_url: details.image_url,
                  score: 1,
                  matchedBy: 'exact',
                };
                collectedPlaces.push(targetPlace);
                break;
              }
            }
            const histList = await searchPlacesTop5({ query: turn.text, limit: 1 });
            if (histList[0]) {
              targetPlace = histList[0];
              collectedPlaces.push(targetPlace);
              break;
            }
          }
        }

        if (!targetPlace) {
          const list = await searchPlacesTop5({ query: message, limit: 5 });
          for (const p of list) {
            if (p?.slug) collectedPlaces.push(p);
          }
          targetPlace = collectedPlaces[0] || null;
        }
      } else {
        collectedPlaces.push(targetPlace);
      }

      if (targetPlace) {
        if (isTransit) {
          const transit = await getTransitForSlug(
            targetPlace.slug,
            userLocation?.lat,
            userLocation?.lng
          );
          const summary = transit
            ? lang === 'mr'
              ? transit.summaryMr || transit.summaryEn
              : transit.summaryEn
            : '';
          reply = summary
            ? lang === 'hi'
              ? `🚌 **[${targetPlace.name}](/places/${targetPlace.slug})** — ${summary}\n\nलाइव बस समय PMPML (\`pmpml.org\`) या पुणे मेट्रो (\`punemetrorail.org\`) पर जांचें।`
              : `🚌 **[${targetPlace.name}](/places/${targetPlace.slug})** — ${summary}\n\nVerify live bus schedules on PMPML (\`pmpml.org\`) or Pune Metro (\`punemetrorail.org\`).`
            : lang === 'hi'
              ? `**[${targetPlace.name}](/places/${targetPlace.slug})** के लिए लाइव ट्रांज़िट विवरण अभी उपलब्ध नहीं हैं—कृपया PMPML (\`pmpml.org\`) या पुणे मेट्रो (\`punemetrorail.org\`) देखें।`
              : `For **[${targetPlace.name}](/places/${targetPlace.slug})**, live transit details are currently unavailable—please check PMPML (\`pmpml.org\`) or Pune Metro (\`punemetrorail.org\`).`;
        } else if (isOpen) {
          const openStatus = await isPlaceOpenNow(targetPlace.slug);
          const statusMsg = openStatus
            ? `${openStatus.statusLabel}${openStatus.advisoryNote ? ` — ${openStatus.advisoryNote}` : ''}`
            : 'Please verify local timings before visiting.';
          reply =
            lang === 'hi'
              ? `🕒 **[${targetPlace.name}](/places/${targetPlace.slug})**: ${statusMsg}`
              : `🕒 **[${targetPlace.name}](/places/${targetPlace.slug})**: ${statusMsg}`;
        } else {
          const details = await getPlaceDetailsBySlug(targetPlace.slug);
          const title = lang === 'mr' ? (details?.name_mr || targetPlace.name_mr || targetPlace.name) : (details?.name || targetPlace.name);
          const rawDesc = lang === 'mr' ? (details?.description_mr || details?.description || '') : (details?.description || '');
          const shortDesc = rawDesc.length > 175 ? `${rawDesc.slice(0, 175).replace(/\s+\S*$/, '')}…` : rawDesc;
          const formattedHours = Array.isArray(details?.place_hours) && details.place_hours.length > 0
            ? details.place_hours
                .map((h) => {
                  const days = h.days ? `${h.days}: ` : '';
                  if (h.is_closed) return `${days}Closed`;
                  if (h.opens_at && h.closes_at) return `${days}${h.opens_at} – ${h.closes_at}`;
                  return '';
                })
                .filter(Boolean)
                .join('; ')
            : '';
          const hoursText = formattedHours
            ? lang === 'hi'
              ? `**समय:** ${formattedHours}`
              : lang === 'mr'
                ? `**वेळ:** ${formattedHours}`
                : `**Timings:** ${formattedHours}`
            : lang === 'hi'
              ? `समय: स्थानीय कैटलॉग में सत्यापित नहीं (${details?.officialPortalHint || 'MTDC या ASI देखें'}).`
              : lang === 'mr'
                ? `वेळ: स्थानिक नोंदीत तपासलेली नाही (${details?.officialPortalHint || 'MTDC किंवा ASI पहा'}).`
                : `Timings: Not verified in local catalog (${details?.officialPortalHint || 'check MTDC maharashtratourism.gov.in or ASI asi.nic.in'}).`;
          const feeVal = details?.entry_fee ?? targetPlace.entry_fee;
          const feeStatus = details?.fee_status ?? targetPlace.fee_status;
          const feeText =
            feeStatus === 'free'
              ? lang === 'hi'
                ? '**प्रवेश शुल्क:** निःशुल्क (Free)'
                : lang === 'mr'
                  ? '**प्रवेश शुल्क:** मोफत (Free)'
                  : '**Entry Fee:** Free'
              : feeVal !== null && feeVal !== undefined
                ? lang === 'hi'
                  ? `**प्रवेश शुल्क:** ₹${feeVal}`
                  : lang === 'mr'
                    ? `**प्रवेश शुल्क:** ₹${feeVal}`
                    : `**Entry Fee:** ₹${feeVal}`
                : lang === 'hi'
                  ? 'प्रवेश शुल्क: स्थानीय कैटलॉग में सत्यापित नहीं।'
                  : lang === 'mr'
                    ? 'प्रवेश शुल्क: स्थानिक नोंदीत तपासलेले नाही.'
                    : 'Entry Fee: Not verified in local catalog.';
          const bestTimeText = details?.best_time
            ? lang === 'mr'
              ? `\n- **भेट देण्याची उत्तम वेळ:** ${details.best_time}`
              : lang === 'hi'
                ? `\n- **जाने का उत्तम समय:** ${details.best_time}`
                : `\n- **Best Time:** ${details.best_time}`
            : '';
          const areaText = details?.address
            ? lang === 'mr'
              ? `\n- **परिसर:** ${details.address}`
              : lang === 'hi'
                ? `\n- **स्थान:** ${details.address}`
                : `\n- **Area:** ${details.address}`
            : '';
          const opener =
            lang === 'mr'
              ? `नमस्कार! **[${title}](/places/${targetPlace.slug})** बद्दल सविस्तर माहिती:`
              : lang === 'hi'
                ? `नमस्ते! **[${title}](/places/${targetPlace.slug})** के बारे में पूरी जानकारी:`
                : `Here's your local guide to **[${title}](/places/${targetPlace.slug})**:`;
          const highlightLine = shortDesc ? `\n\n${shortDesc}` : '';
          reply = `${opener}${highlightLine}\n\n- ${hoursText}\n- ${feeText}${bestTimeText}${areaText}`;
        }
      } else {
        reply =
          lang === 'mr'
            ? 'क्षमस्व, या प्रश्नासाठी अचूक माहिती सध्या उपलब्ध नाही. तुम्ही पुण्यातील किल्ले, मंदिरे, संग्रहालये किंवा मेट्रो/बस मार्गांबद्दल विचारू शकता!'
            : lang === 'hi'
              ? 'क्षमा करें, इस प्रश्न के लिए सटीक जानकारी उपलब्ध नहीं है। आप पुणे के किलों, मंदिरों, संग्रहालयों या मेट्रो/बस मार्गों के बारे में पूछ सकते हैं!'
              : "I couldn't find an exact verified match for that in our Pune catalog yet. Try asking about a specific Pune fort, temple, museum, food spot, or PMPML/Metro route!";
      }
    }
  }

  const scrubbed = scrubSensitiveOutput(reply);
  if (onToken) {
    const chunks = scrubbed.match(/\S+\s*/g) || [scrubbed];
    for (const c of chunks) {
      onToken(c);
    }
  }

  const uniquePlaces = deduplicatePlaces(collectedPlaces);
  return {
    reply: scrubbed,
    places: uniquePlaces,
    followups: generateFollowUpChips(message, scrubbed, uniquePlaces, lang),
    model: 'grounded-retrieval-fallback',
    emergency,
  };
}

interface ParsedUiMarkers {
  cleanText: string;
  placeSlugs: string[];
  chips: string[];
}

function parseUiMarkers(rawText: string): ParsedUiMarkers {
  const placeSlugs: string[] = [];
  const chips: string[] = [];

  // Extract [[place:slug]] (max 3 unique)
  const placeMatches = rawText.matchAll(/\[\[place:([a-z0-9-]+)\]\]/gi);
  for (const m of placeMatches) {
    const slug = m[1]?.trim().toLowerCase();
    if (slug && !placeSlugs.includes(slug) && placeSlugs.length < 3) {
      placeSlugs.push(slug);
    }
  }

  // Extract <chips>a|b|c</chips> (max 3)
  const chipsMatch = rawText.match(/<chips>([\s\S]*?)<\/chips>/i);
  if (chipsMatch?.[1]) {
    for (const part of chipsMatch[1].split('|')) {
      const c = part.trim();
      if (c && chips.length < 3) {
        chips.push(c);
      }
    }
  }

  const cleanText = rawText
    .replace(/\[\[place:[a-z0-9-]+\]\]/gi, '')
    .replace(/<chips>[\s\S]*?<\/chips>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, placeSlugs, chips };
}

interface SseStreamOutcome {
  text: string;
  functionCalls: Array<{ id?: string; name: string; args: Record<string, unknown>; rawPart: GeminiPart }>;
  emittedAnyToken: boolean;
}

async function callGeminiSseStream(
  model: string,
  apiKey: string,
  systemPrompt: string,
  contents: GeminiContent[],
  onToken?: (token: string) => void
): Promise<SseStreamOutcome> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!res.ok) {
    const err = new Error(`Gemini HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }

  if (!res.body) {
    throw new Error('Gemini response body missing');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let emittedAnyToken = false;
  const functionCalls: Array<{ id?: string; name: string; args: Record<string, unknown>; rawPart: GeminiPart }> = [];

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;

      let payload: any;
      try {
        payload = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      const parts: GeminiPart[] = payload?.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.thought) continue;
        if (typeof part.text === 'string' && part.text.length > 0) {
          const clean = scrubSensitiveOutput(part.text);
          fullText += clean;
          emittedAnyToken = true;
          if (onToken) onToken(clean);
        }
        if (part.functionCall && typeof part.functionCall.name === 'string') {
          functionCalls.push({
            id: part.functionCall.id,
            name: part.functionCall.name,
            args: (part.functionCall.args && typeof part.functionCall.args === 'object'
              ? part.functionCall.args
              : {}) as Record<string, unknown>,
            rawPart: part,
          });
        }
      }
    }
  }

  return { text: fullText, functionCalls, emittedAnyToken };
}

/**
 * Streams a grounded Puneri Mitra response using Gemini `streamGenerateContent?alt=sse`
 * with up to 3 tool-calling rounds and automatic 429/5xx model fallback.
 */
export async function streamGroundedChat(opts: StreamChatOptions): Promise<StreamChatResult> {
  const {
    message,
    history = [],
    lang,
    uiLang,
    activePlaceSlug,
    rollingSummary,
    userLocation,
    clientApiKey,
    onToken,
  } = opts;

  const emergency = isEmergencyQuery(message);
  const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();
  const apiKey = resolveApiKey(clientApiKey);

  if (provider !== 'gemini' || !apiKey) {
    return runDeterministicFallback(opts);
  }

  const systemPrompt = buildPuneriSystemPrompt({
    lang,
    uiLang,
    activePlaceSlug,
    rollingSummary,
    isEmergency: emergency,
  });

  const baseContents: GeminiContent[] = [
    ...history.map((h) => ({
      role: h.role,
      parts: [{ text: h.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: message }],
    },
  ];

  const models = getModelCascade();

  for (const model of models) {
    const contents: GeminiContent[] = baseContents.map((c) => ({
      role: c.role,
      parts: [...c.parts],
    }));
    const collectedPlaces: PlaceSearchCard[] = [];
    let finalReply = '';
    let streamedToClient = false;

    try {
      for (let round = 0; round < 3; round++) {
        const outcome = await callGeminiSseStream(
          model,
          apiKey,
          systemPrompt,
          contents,
          onToken
        );

        if (outcome.emittedAnyToken) {
          streamedToClient = true;
          finalReply += outcome.text;
        }

        if (outcome.functionCalls.length === 0) {
          break;
        }

        contents.push({
          role: 'model',
          parts: outcome.functionCalls.map((fc) => fc.rawPart),
        });

        const responseParts: GeminiPart[] = [];
        for (const fc of outcome.functionCalls) {
          const exec = await executeToolCall(fc.name, fc.args, {
            userLat: userLocation?.lat,
            userLng: userLocation?.lng,
          });
          collectedPlaces.push(...exec.places);
          responseParts.push({
            functionResponse: {
              ...(fc.id ? { id: fc.id } : {}),
              name: fc.name,
              response: { content: exec.result },
            },
          });
        }

        contents.push({
          role: 'user',
          parts: responseParts,
        });
      }

      if (finalReply.trim().length > 0) {
        const parsed = parseUiMarkers(scrubSensitiveOutput(finalReply.trim()));
        for (const slug of parsed.placeSlugs) {
          if (!collectedPlaces.some((p) => p.slug === slug)) {
            const details = await getPlaceDetailsBySlug(slug);
            if (details) {
              collectedPlaces.push({
                id: details.id,
                slug: details.slug,
                name: details.name,
                name_mr: details.name_mr,
                category: details.category,
                category_slug: details.category_slug,
                address: details.address,
                latitude: details.latitude,
                longitude: details.longitude,
                entry_fee: details.entry_fee,
                fee_status: details.fee_status,
                best_time: details.best_time,
                recommended_duration_minutes: details.recommended_duration_minutes,
                image_url: details.image_url,
                score: 1,
                matchedBy: 'exact',
              });
            }
          }
        }
        const uniquePlaces = deduplicatePlaces(collectedPlaces);
        return {
          reply: parsed.cleanText,
          places: uniquePlaces,
          followups:
            parsed.chips.length > 0
              ? parsed.chips
              : generateFollowUpChips(message, parsed.cleanText, uniquePlaces, lang),
          model,
          emergency,
        };
      }

      // If model returned empty text without streaming, try next fallback
      if (!streamedToClient) continue;
    } catch (err: any) {
      const status = err?.status;
      const isRetryable = status === 429 || status === 404 || (typeof status === 'number' && status >= 500);
      if (!streamedToClient && (isRetryable || !status)) {
        continue;
      }
      if (streamedToClient && finalReply.trim().length > 0) {
        const uniquePlaces = deduplicatePlaces(collectedPlaces);
        const cleanReply = scrubSensitiveOutput(finalReply.trim());
        return {
          reply: cleanReply,
          places: uniquePlaces,
          followups: generateFollowUpChips(message, cleanReply, uniquePlaces, lang),
          model,
          emergency,
        };
      }
    }
  }

  return runDeterministicFallback(opts);
}
