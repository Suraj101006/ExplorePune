-- Explore Pune Chatbot Upgrade: Places FTS/Trigram Search, Aliases, Chats, Messages, and Feedback
-- Safe, idempotent migration

-- 1. Extensions for fuzzy trigram matching and accent normalization
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- 2. Places table (mirrors data/pune_places_106.json)
CREATE TABLE IF NOT EXISTS public.places (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  name_mr text,
  category_slug text NOT NULL,
  zone text,
  description text,
  address text,
  latitude double precision,
  longitude double precision,
  entry_fee numeric,
  fee_status text,
  fee_details jsonb,
  place_hours jsonb,
  best_time text,
  recommended_duration_minutes integer,
  image_url text,
  verification jsonb,
  popularity_score numeric DEFAULT 0,
  fts tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(name_mr, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(category_slug, '') || ' ' || coalesce(zone, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(address, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'D')
  ) STORED
);

-- 3. Place aliases table (English misspellings, Marathi Devanagari, Hindi, Hinglish/transliterations)
CREATE TABLE IF NOT EXISTS public.place_aliases (
  id bigserial PRIMARY KEY,
  place_slug text NOT NULL REFERENCES public.places(slug) ON DELETE CASCADE,
  alias text NOT NULL,
  lang text NOT NULL DEFAULT 'en',
  is_transliteration boolean NOT NULL DEFAULT false,
  CONSTRAINT uq_place_aliases_slug_alias UNIQUE (place_slug, alias)
);

-- 4. Indexes for FTS and pg_trgm similarity search
CREATE INDEX IF NOT EXISTS idx_places_fts ON public.places USING gin (fts);
CREATE INDEX IF NOT EXISTS idx_places_name_trgm ON public.places USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_places_name_mr_trgm ON public.places USING gin (name_mr gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_places_category_slug ON public.places (category_slug);
CREATE INDEX IF NOT EXISTS idx_places_zone ON public.places (zone);
CREATE INDEX IF NOT EXISTS idx_place_aliases_alias_trgm ON public.place_aliases USING gin (alias gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_place_aliases_slug ON public.place_aliases (place_slug);

-- 5. Hybrid FTS + Trigram + Alias search function (always capped at top 5)
CREATE OR REPLACE FUNCTION public.search_places_fts(
  search_query text,
  p_category text DEFAULT NULL,
  p_zone text DEFAULT NULL,
  p_free_only boolean DEFAULT false,
  p_limit int DEFAULT 5
)
RETURNS TABLE (
  id text,
  slug text,
  name text,
  name_mr text,
  category_slug text,
  zone text,
  description text,
  address text,
  latitude double precision,
  longitude double precision,
  entry_fee numeric,
  fee_status text,
  fee_details jsonb,
  place_hours jsonb,
  best_time text,
  recommended_duration_minutes integer,
  image_url text,
  verification jsonb,
  popularity_score numeric,
  rank_score double precision
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_clean_query text := trim(coalesce(unaccent(search_query), ''));
  v_raw_query text := trim(coalesce(search_query, ''));
  v_tsquery tsquery;
  v_limit int := LEAST(GREATEST(coalesce(p_limit, 5), 1), 5);
BEGIN
  IF v_clean_query <> '' THEN
    v_tsquery := websearch_to_tsquery('english', v_clean_query);
  ELSE
    v_tsquery := NULL;
  END IF;

  RETURN QUERY
  WITH alias_scores AS (
    SELECT
      pa.place_slug,
      MAX(
        CASE
          WHEN lower(pa.alias) = lower(v_raw_query) THEN 1.0
          ELSE GREATEST(
            similarity(pa.alias, v_raw_query),
            similarity(unaccent(pa.alias), v_clean_query)
          )
        END
      ) AS alias_sim
    FROM public.place_aliases pa
    WHERE v_raw_query <> ''
      AND (
        lower(pa.alias) = lower(v_raw_query)
        OR pa.alias % v_raw_query
        OR unaccent(pa.alias) % v_clean_query
        OR lower(pa.alias) LIKE '%' || lower(v_raw_query) || '%'
      )
    GROUP BY pa.place_slug
  ),
  scored AS (
    SELECT
      p.id,
      p.slug,
      p.name,
      p.name_mr,
      p.category_slug,
      p.zone,
      p.description,
      p.address,
      p.latitude,
      p.longitude,
      p.entry_fee,
      p.fee_status,
      p.fee_details,
      p.place_hours,
      p.best_time,
      p.recommended_duration_minutes,
      p.image_url,
      p.verification,
      p.popularity_score,
      (
        CASE
          WHEN v_raw_query = '' THEN coalesce(p.popularity_score, 0)::double precision * 0.01
          ELSE (
            coalesce(ts_rank_cd(p.fts, v_tsquery), 0) * 2.0 +
            GREATEST(
              similarity(p.name, v_raw_query),
              similarity(unaccent(p.name), v_clean_query),
              coalesce(similarity(p.name_mr, v_raw_query), 0)
            ) * 1.8 +
            coalesce(a.alias_sim, 0) * 2.2 +
            coalesce(p.popularity_score, 0)::double precision * 0.002
          )
        END
      ) AS rank_score,
      (
        v_raw_query = ''
        OR (v_tsquery IS NOT NULL AND p.fts @@ v_tsquery)
        OR p.name % v_raw_query
        OR unaccent(p.name) % v_clean_query
        OR coalesce(p.name_mr, '') % v_raw_query
        OR lower(p.name) LIKE '%' || lower(v_raw_query) || '%'
        OR a.place_slug IS NOT NULL
      ) AS is_match
    FROM public.places p
    LEFT JOIN alias_scores a ON a.place_slug = p.slug
    WHERE (p_category IS NULL OR lower(p.category_slug) = lower(p_category))
      AND (p_zone IS NULL OR lower(coalesce(p.zone, '')) = lower(p_zone))
      AND (
        NOT p_free_only
        OR lower(coalesce(p.fee_status, '')) = 'free'
        OR p.entry_fee = 0
      )
  )
  SELECT
    s.id,
    s.slug,
    s.name,
    s.name_mr,
    s.category_slug,
    s.zone,
    s.description,
    s.address,
    s.latitude,
    s.longitude,
    s.entry_fee,
    s.fee_status,
    s.fee_details,
    s.place_hours,
    s.best_time,
    s.recommended_duration_minutes,
    s.image_url,
    s.verification,
    s.popularity_score,
    s.rank_score
  FROM scored s
  WHERE s.is_match
  ORDER BY s.rank_score DESC, s.popularity_score DESC NULLS LAST
  LIMIT v_limit;
END;
$$;

-- 6. Chat history tables (chats, messages, chat_feedback)
CREATE TABLE IF NOT EXISTS public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  title text,
  summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chats_user_id_updated ON public.chats (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  places jsonb DEFAULT '[]'::jsonb,
  followups jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_id_created ON public.messages (chat_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.chat_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid REFERENCES public.chats(id) ON DELETE SET NULL,
  message_id text,
  user_id text,
  rating text NOT NULL,
  reason text,
  query text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_feedback_created ON public.chat_feedback (created_at DESC);

-- 7. Row Level Security (RLS)
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_feedback ENABLE ROW LEVEL SECURITY;

-- Public read access for places & place_aliases
DROP POLICY IF EXISTS "places_public_read" ON public.places;
CREATE POLICY "places_public_read"
  ON public.places
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "place_aliases_public_read" ON public.place_aliases;
CREATE POLICY "place_aliases_public_read"
  ON public.place_aliases
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Signed-in users can only access their own chats
DROP POLICY IF EXISTS "chats_owner_select" ON public.chats;
CREATE POLICY "chats_owner_select"
  ON public.chats
  FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "chats_owner_insert" ON public.chats;
CREATE POLICY "chats_owner_insert"
  ON public.chats
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "chats_owner_update" ON public.chats;
CREATE POLICY "chats_owner_update"
  ON public.chats
  FOR UPDATE
  TO authenticated
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "chats_owner_delete" ON public.chats;
CREATE POLICY "chats_owner_delete"
  ON public.chats
  FOR DELETE
  TO authenticated
  USING (auth.uid()::text = user_id);

-- Signed-in users can only access messages in their own chats
DROP POLICY IF EXISTS "messages_owner_select" ON public.messages;
CREATE POLICY "messages_owner_select"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = chat_id AND c.user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "messages_owner_insert" ON public.messages;
CREATE POLICY "messages_owner_insert"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = chat_id AND c.user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "messages_owner_update" ON public.messages;
CREATE POLICY "messages_owner_update"
  ON public.messages
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = chat_id AND c.user_id = auth.uid()::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = chat_id AND c.user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "messages_owner_delete" ON public.messages;
CREATE POLICY "messages_owner_delete"
  ON public.messages
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = chat_id AND c.user_id = auth.uid()::text
    )
  );

-- chat_feedback: allow authenticated and anonymous insert, NO public read
DROP POLICY IF EXISTS "chat_feedback_insert_any" ON public.chat_feedback;
CREATE POLICY "chat_feedback_insert_any"
  ON public.chat_feedback
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);
