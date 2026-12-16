# Explore Pune Chatbot — Phase 0 Technical Audit (`AUDIT.md`)

**Date:** 2026-12-16  
**Scope:** Read-only audit of the existing Explore Pune chatbot UI, API route, LLM provider chain, knowledge engine, data sources, persistence, and evaluation suite.

---

## 1. How It Works Today

### Architecture & Mount Point
- **UI Component:** `components/ChatWidget.tsx` (1,334 lines) is the sole chat interface.
- **Mounting:** Dynamically imported with `ssr: false` in `components/ClientInteractiveOverlays.tsx:9`, rendered globally via `app/layout.tsx:233` on all routes except `/login` and `/signup`.
- **API Route:** `app/api/v1/chat/route.ts` (`POST`, `dynamic = 'force-dynamic'`, lines 1–239).

### Request & Response Flow
1. **Client (`components/ChatWidget.tsx:390-610`):**
   - **Stage A (Local Interception):** Calls `resolveLocalKnowledge()` (`lib/chatKnowledgeEngine.ts:213`). If `localAnswer.handled` is true and it returns `updatedItinerary`, `planPayload`, or offline status, it short-circuits on the client without calling `/api/v1/chat`.
   - **Stage B (In-Memory Cache):** Checks `queryCache` keyed by `${lang}_${pathname}_${message.toLowerCase()}` (`ChatWidget.tsx:73,480-517`).
   - **Stage C (Backend Request):** Sends `POST /api/v1/chat` with `{ message, history, lang, userLocation, currentPath }` where `history` is sliced to the last 6 messages (`ChatWidget.tsx:522-542`).
   - **Simulated Streaming:** `streamTextIntoMessage()` (`ChatWidget.tsx:353-387`) waits for the full JSON payload and animates 3 words every 20ms using `setInterval`.
2. **Server (`app/api/v1/chat/route.ts:49-239`):**
   - **Rate Limit:** `isLimited(req, 'chat', 60, 3600_000)` (`lib/rateLimit.ts:53`, in-memory IP `Map`, 60 req/hr).
   - **Validation & Guardrails:** `zod` schema validates `message` (1–1000 chars), `history` (max 20), `lang: 'en' | 'mr'`, `userLocation`, `apiKey`, `currentPath`. `isPromptInjectionAttempt()` blocks 4 regex patterns; `scrubSensitiveOutput()` redacts keys/SQL.
   - **Catalog:** Seeds `allPlaces` from `ALL_STRUCTURED_PLACES` (`data/pune_places_106.json`, 106 places) and optionally refreshes from Firestore `places`.
   - **Near-Me Short-Circuit:** Regex `isNearMe` with `userLocation` returns a hardcoded top-3 distance template (`route.ts:114-163`).
   - **AI Generation:** Calls `generateGeminiReply()` in `lib/gemini.ts:443-621`.

### Model, Provider Chain & Prompt (`lib/gemini.ts`)
- **Env Vars:** `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GEMINI_API_KEY` (plus optional client header/body key).
- **System Prompt:** `SYSTEM_PROMPT` (`lib/gemini.ts:38-84`) is an ~800-token prompt containing hardcoded food spots, PMPML summaries, link rules, and EN/MR instructions.
- **Provider Chain:**
  1. Direct Gemini REST `generateContent` iterating `['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite', 'gemini-1.5-flash']` with a 12s timeout (`lib/gemini.ts:164-235`).
  2. Firebase AI Logic fallback (`firebase/ai`, `gemini-1.5-flash`).
  3. Deterministic keyword template fallback (`synthesizeWebsiteInteractiveReply`, `lib/gemini.ts:242-438`).
- **Prompt Stuffing:** `generateGeminiReply()` sorts `allPlaces` by naive word `.includes()` + `popularity_score` and serializes the **top 25 raw place objects** + optional live status/GTFS directly into the prompt (`lib/gemini.ts:483-501`).

### Data Sources & Stack
- **Places:** `data/pune_places_106.json` (106 verified Pune destinations).
- **Transit:** `lib/pmpmlGtfs.ts` (`data/pmpml-gtfs.json`, `data/pmpml-timetable.json`), `lib/publicTransit.ts`, `lib/pmpmlNetwork.ts`.
- **Live Status:** `lib/liveStatusService.ts` (`getDestinationLiveStatus`).
- **Operating Hours:** `lib/operatingHours.ts` (`getOperatingStatus`) exists but is **not wired into the chatbot**.
- **Database & Auth:** **100% Firebase** (`firebase`, `firebase-admin`, `lib/firebase.ts`, `lib/firebaseAdmin.ts`, `lib/useAuth.ts`, `firestore.rules`). **No Supabase** packages, Postgres DB, or SQL migrations exist in the repo today.

---

## 2. Why It Feels Robotic

1. **Client-Side Template Hijacking:** `resolveLocalKnowledge()` intercepts itinerary/planning queries and returns rigid template markdown instead of natural conversation.
2. **Fake Streaming:** The UI blocks on the full 5–12s JSON response before running a `setInterval` word-reveal animation.
3. **Broken Multi-Turn Context & Stale Cache:** Only 6 messages are sent, and `queryCache` keys ignore `history`—causing follow-ups like *"how do I reach there?"* or *"what about its fee?"* to fail or return stale cached responses.
4. **Giant Prompt Stuffing Instead of Tool Calling:** Dumping 25 places into every prompt wastes tokens, slows first-response latency, and prevents live on-demand lookups (`is_open_now`, `get_transit`, `get_weather`).
5. **Binary Language Handling:** Only `'en' | 'mr'` is supported. Hindi Devanagari is misclassified as Marathi, and Romanized Hinglish/Minglish (e.g., *"Sinhagad kasa jaycha?"*) is treated as English.
6. **Hardcoded Follow-Up Chips & Post-Hoc Place Cards:** Follow-ups are 3 static templates (`How to reach X?`, `Places near X`, `Plan a 1-day Pune itinerary`), and place cards are matched by naive substring checks that miss Marathi names and aliases.

---

## 3. Gaps Against Target Experience (Ranked by Impact)

### Critical
1. **Tool Calling + Strict Grounding:** Replace 25-place prompt stuffing with structured tool calling (`search_places`, `get_place_details`, `get_transit`, `build_itinerary`, `get_weather`, `is_open_now`) and wire in `lib/operatingHours.ts`.
2. **Real Token-by-Token Streaming + Controls:** Replace fake `setInterval` reveal with true SSE streaming (`streamGenerateContent?alt=sse` / `ReadableStream`) plus Stop, Regenerate, Copy, Edit, and Retry.
3. **Top-5 Alias/Transliteration Retrieval + SQL Migrations:** Replace naive `.includes()` matching with BM25/trigram/alias scoring returning top-5 matches across EN/MR/HI/transliterations, and provide Supabase/Postgres SQL migrations (`pg_trgm`, FTS, `place_aliases`, `chats`, `messages`, `chat_feedback` with RLS).

### High
4. **Multi-Turn Memory (20 messages + rolling summary):** Send up to 20 recent turns + rolling summary of older turns; remove context-blind `queryCache` hits.
5. **EN / MR / HI / Hinglish Mirroring + Puneri Persona:** Detect and mirror English, Marathi, Hindi, and Hinglish per message with a warm, answer-first Puneri local guide persona, off-topic steering, and Emergency Helpline surfacing.
6. **Persistence & Feedback Logging:** Add chat history sidebar (New / Rename / Delete) for signed-in users & `localStorage` for guests, plus real backend feedback logging (thumbs up/down, regenerations).

### Medium
7. **Rich Inline Place Cards & Actions:** Photo, verified timings, fee, live open/closed status, `Guide` (`/places/[slug]`), `Route`, `Save place`, `Add to my trip planner`, and `Show on map`.
8. **Place-Page Context & Starter Prompts:** Pass active `/places/[slug]` context into both UI starter prompts and backend tool context.
9. **ChatGPT-Like Mobile-First UI:** Render markdown properly via `react-markdown` + `rehype-sanitize` (lists, bold, tables, links), Enter/Shift+Enter, auto-scroll + "Scroll to bottom" button, and optional Web Speech API voice input (`en-IN`, `mr-IN`, `hi-IN`).
10. **Context-Aware Follow-Up Chips:** 2–3 dynamic follow-up chips tailored to the actual response.

### Low
11. **Env-Configurable Free-Tier Provider + Fallback + Rate Limiting:** `LLM_PROVIDER`, `LLM_MODEL`, `LLM_FALLBACK_MODEL` with automatic `429` fallback, per-IP + per-user rate limiting, and lookup caching.
12. **60+ Case QA Evaluation Suite:** Expand `data/chatbot-eval.json` from 40 to 64+ conversations covering multi-turn, Marathi, Hindi, Hinglish, misspellings, `open now`, missing-fee traps, off-topic, and emergencies.

---

## 4. Architectural Notes / Blockers Checked
- **Stack Adaptation (Firebase + Supabase SQL Readiness):** Because the live deployment uses Firebase Auth/Firestore and does not have a live Supabase Postgres instance provisioned in `.env.local`, Phase 1 will deliver:
  1. Complete **Supabase SQL migrations** (`supabase/migrations/001_chatbot_tables.sql`) with `pg_trgm`, FTS, `place_aliases`, `chats`, `messages`, `chat_feedback`, and RLS policies, plus optional Supabase runtime adapters when `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are set.
  2. Immediate **out-of-the-box functionality** on the existing Next.js + Firebase + `localStorage` stack (including fast in-memory trigram/BM25 top-5 retrieval and persistent chat/feedback APIs) so everything works immediately in development and on Vercel Hobby free tier without blocking on external provisioning.
