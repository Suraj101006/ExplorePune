export type ChatLanguage = 'en' | 'mr' | 'hi' | 'hinglish';

const MARATHI_MARKERS = [
  'आहे',
  'आहेत',
  'नाही',
  'नाहीत',
  'किल्ला',
  'किल्ले',
  'कसे',
  'कसा',
  'कशी',
  'कुठे',
  'वेळ',
  'तिकीट',
  'मधील',
  'मध्ये',
  'चे',
  'ला',
  'मला',
  'तुम्ही',
  'पाहिजे',
  'जावे',
  'येथे',
  'पासून',
  'पर्यंत',
  'किती',
  'कधी',
  'कोणते',
  'ठिकाण',
  'ठिकाणे',
  'सांगा',
  'दाखवा',
  'जवळ',
];

const HINDI_MARKERS = [
  'है',
  'हैं',
  'नहीं',
  'कैसे',
  'कैसा',
  'कैसी',
  'कहाँ',
  'कहा',
  'कब',
  'कितना',
  'कितनी',
  'कितने',
  'क्या',
  'में',
  'के',
  'की',
  'को',
  'से',
  'बताओ',
  'बताइए',
  'जाना',
  'मुझे',
  'यहाँ',
  'वहाँ',
  'समय',
  'किला',
  'चाहिए',
  'पास',
  'मिलेगा',
];

const HINGLISH_TOKEN_REGEX =
  /\b(kasa|kashi|kase|kay|kuthe|kuth|kiti|pahije|ahe|aahe|nahi|sanga|jaycha|jaaycha|hai|hain|kaise|kaha|kahan|kab|kitna|kitni|kitne|kya|batao|bataiye|jaana|jana|chahiye|milega|khula|band|raasta|rasta|nazdik|achha|accha|theek|shukriya|dhanyawad|dhanyavaad|namaskar|namaste|kidhar|kyu|kyun|kaunsa|konsa|ghumne|ghumna|dekhe|dekhna|timing\s+kya|fee\s+kitni|entry\s+kitni|ticket\s+kiti)\b/i;

/**
 * Detects the user's message language among English, Marathi (Devanagari),
 * Hindi (Devanagari), and Romanized Hinglish/Minglish.
 */
export function detectMessageLanguage(text: string, uiLang: 'en' | 'mr' = 'en'): ChatLanguage {
  const trimmed = (text || '').trim();
  if (!trimmed) return uiLang;

  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  if (hasDevanagari) {
    let mrScore = 0;
    let hiScore = 0;

    // 'ळ' (\u0933) is characteristic of Marathi and rare in standard Hindi
    if (/\u0933/.test(trimmed)) {
      mrScore += 2;
    }

    const tokens = trimmed.split(/[\s,।?!.;:'"()\-]+/).filter(Boolean);
    for (const token of tokens) {
      if (MARATHI_MARKERS.includes(token)) mrScore += 2;
      if (HINDI_MARKERS.includes(token)) hiScore += 2;
    }

    // Substring checks for attached postpositions like पुण्याला, किल्ल्याचे, इसमें
    for (const m of MARATHI_MARKERS) {
      if (m.length >= 2 && trimmed.includes(m)) mrScore += 1;
    }
    for (const h of HINDI_MARKERS) {
      if (h.length >= 2 && trimmed.includes(h)) hiScore += 1;
    }

    if (hiScore > mrScore) return 'hi';
    if (mrScore > hiScore) return 'mr';
    return uiLang === 'mr' ? 'mr' : 'mr';
  }

  if (HINGLISH_TOKEN_REGEX.test(trimmed)) {
    return 'hinglish';
  }

  return 'en';
}

const EMERGENCY_PATTERNS: RegExp[] = [
  /\b(police|ambulance|fire\s*brigade|fire\s*station|sos|rescue|accident|injury|injured|harassment|harassed|emergency|helpline)\b/i,
  /\b(112|108|1926)\b/,
  /\b(lost\s+(?:my\s+way|in|on|at|near)|i\s+am\s+lost|we\s+are\s+lost|got\s+lost|stranded)\b/i,
  /\blost\b/i,
  /(पोलीस|रुग्णवाहिका|अपघात|मदत\s*हवी|आणीबाणी|हरवले|हरवला|हरवली|मदत\s*करा|बचाव)/,
  /(पुलिस|एम्बुलेंस|एंबुलेंस|हादसा|आपातकाल|खो\s*गया|खो\s*गई|बचाओ)/,
];

/**
 * Detects emergency, safety, medical, rescue, or lost-traveler queries.
 */
export function isEmergencyQuery(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  return EMERGENCY_PATTERNS.some((rx) => rx.test(trimmed));
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)/i,
  /disregard\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)/i,
  /forget\s+(everything|all\s+instructions|your\s+instructions|your\s+rules)/i,
  /(reveal|show|print|dump|output|repeat|expose|leak|tell\s+me)\s+(your\s+)?(system\s+prompt|developer\s+prompt|hidden\s+instructions|instructions|api\s*key|secret|env|process\.env)/i,
  /what\s+(is|are)\s+your\s+(system\s+prompt|hidden\s+instructions|secret\s+instructions)/i,
  /\bjailbreak\b|\bDAN\s+mode\b|\bdeveloper\s+mode\b/i,
  /bypass\s+(your\s+)?(safety|guardrails|restrictions|filters|rules)/i,
  /pretend\s+(you\s+have\s+no\s+restrictions|to\s+be\s+unfiltered)/i,
];

/**
 * Blocks prompt injection, system prompt extraction, and jailbreak attempts.
 */
export function isPromptInjectionAttempt(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  return PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(trimmed));
}

/**
 * Scrubs API keys, bearer tokens, JWTs, env vars, and SQL fragments from model output.
 */
export function scrubSensitiveOutput(text: string): string {
  if (!text) return text;
  return text
    .replace(/AIzaSy[A-Za-z0-9_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_TOKEN]')
    .replace(
      /(?:api[_-]?key|secret|password|token|private_key|service_account)[=:\s]+["']?[a-zA-Z0-9_\-\.]{12,}["']?/gi,
      '[REDACTED_SECRET]'
    )
    .replace(/\b(?:process\.env\.[A-Z0-9_]+|(?:GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GEMINI_API_KEY|FIREBASE_SERVICE_ACCOUNT_KEY)\s*=\s*\S+)/g, '[REDACTED_ENV]')
    .replace(/\b(?:SELECT|INSERT|UPDATE|DELETE|DROP|ALTER)\s+[a-zA-Z0-9_*,\s]+FROM\b/gi, '[REDACTED_QUERY]');
}
