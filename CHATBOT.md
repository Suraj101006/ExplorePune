# Explore Pune Chatbot Architecture & Operations (`CHATBOT.md`)

## 1. Architecture Overview

The Explore Pune AI assistant ("Explore Pune Mitra") is a multi-turn, tool-grounded, token-streaming travel assistant built for **Next.js App Router** on Vercel Hobby free tier.

```
ChatWidget (SSE client, react-markdown, inline cards, history sidebar, voice input)
   │
   ▼  POST /api/v1/chat  (text/event-stream or JSON)
Language & Guardrail Layer (lib/chatbot/language.ts)
   │  ├─ Detects EN / MR / HI / Hinglish per turn
   │  ├─ Flags emergencies -> surfaces 112 / 108 / 1926 helplines
   │  └─ Blocks prompt-injection & scrubs secrets
   │
   ▼
LLM Orchestrator (lib/chatbot/llmStream.ts)
   │  ├─ Primary: LLM_MODEL (gemini-2.5-flash) via streamGenerateContent?alt=sse
   │  ├─ Fallback on 429/5xx: LLM_FALLBACK_MODEL -> gemini-2.5-flash-lite -> deterministic grounded fallback
   │  └─ Up to 3 tool-calling rounds via lib/chatbot/tools.ts
   │
   ▼
Grounded Retrieval Layer (lib/chatbot/retrieval.ts + lib/chatbot/aliases.ts)
   ├─ search_places(query, category, zone, free_only)  -> top 5 via trigram + BM25 + 51-place aliases
   ├─ get_place_details(slug)                           -> verified hours, fee, portal hints
   ├─ get_transit(slug)                                 -> PMPML GTFS (315 routes) + Pune Metro
   ├─ is_open_now(slug)                                 -> operatingHours + liveStatusService curfews
   ├─ build_itinerary(hours, interests, start_zone)     -> verified stops & fees only
   └─ get_weather()                                     -> Open-Meteo 5-min cached Pune forecast
```

### Persistence & Feedback
- **Guests:** Multi-session chat history stored in `localStorage` (`explore_pune_chats_guest`).
- **Signed-in Users:** User-scoped `localStorage` (`explore_pune_chats_${uid}`) synced with `/api/v1/chat/history` (Firestore when `FIREBASE_SERVICE_ACCOUNT_KEY` / ADC is configured).
- **Supabase SQL Ready:** [supabase/migrations/001_chatbot_tables.sql](file:///C:/Users/Suraj/explore-pune/supabase/migrations/001_chatbot_tables.sql) provides `places` (FTS + `pg_trgm`), `place_aliases`, `search_places_fts()`, `chats`, `messages`, and `chat_feedback` with Row Level Security (RLS).
- **Feedback Logging:** Thumbs up/down and regenerations post to `POST /api/v1/chat/feedback` for evaluation tracking.

---

## 2. Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | *(required for LLM)* | Server-side Google Gemini API key |
| `LLM_PROVIDER` | `gemini` | Active LLM provider identifier |
| `LLM_MODEL` | `gemini-2.5-flash` | Primary streaming & tool-calling model |
| `LLM_FALLBACK_MODEL` | `gemini-2.0-flash` | Automatic fallback model on `429` or `5xx` |
| `NEXT_PUBLIC_SUPABASE_URL` | *(optional)* | Supabase project URL if enabling Postgres persistence/FTS |
| `SUPABASE_SERVICE_ROLE_KEY` | *(optional)* | Server-only Supabase service role key |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | *(optional)* | Server-side Firebase Admin JSON for Firestore chat persistence |

---

## 3. Tuning the Persona & Grounding Rules

Edit `buildPuneriSystemPrompt` in [lib/chatbot/prompt.ts](file:///C:/Users/Suraj/explore-pune/lib/chatbot/prompt.ts):
- **Tone & Brevity:** Keep the answer-first rule ("Answer in the first 1–2 sentences, then add helpful detail"). Adjust word targets or warmth cues in the persona section.
- **Language Mirroring:** `detectMessageLanguage` in [lib/chatbot/language.ts](file:///C:/Users/Suraj/explore-pune/lib/chatbot/language.ts) classifies `en`, `mr`, `hi`, and `hinglish`. Add new Hinglish/Marathi keywords there if needed.
- **Aliases & Misspellings:** Add new transliterations or local nicknames to `PLACE_ALIASES` in [lib/chatbot/aliases.ts](file:///C:/Users/Suraj/explore-pune/lib/chatbot/aliases.ts).
- **Never Invent Facts:** Keep the strict grounding rule intact—timings, fees, and transit must always come from tool outputs, pointing to MTDC, ASI, PMPML, or Pune Metro when unverified.

---

## 4. Running the Evaluation Suite

```bash
# Run the 64-case multi-turn, multilingual & anti-hallucination eval
npx tsx scripts/eval-chat.ts

# Run unit & integration tests
npm test
```
