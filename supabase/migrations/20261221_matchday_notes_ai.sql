-- ==============================================================================
-- LCSIM - Matchday Notes AI Cache (Addendum Sezione 3.2)
-- Tabella cache condivisa fra tutti i commentatori autenticati, con controlli
-- di accesso e scadenza formazioni (league_deadlines) applicati nel backend.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.matchday_notes_ai (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stag integer NOT NULL,
  week integer NOT NULL,
  home_team text NOT NULL,
  away_team text NOT NULL,
  lineup_hash text NOT NULL,
  notes_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'gemini' CHECK (source IN ('gemini', 'procedural')),
  model_name text,
  generated_by text,
  generated_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT matchday_notes_ai_unique_match UNIQUE (stag, week, home_team, away_team)
);

CREATE INDEX IF NOT EXISTS idx_matchday_notes_ai_lookup
  ON public.matchday_notes_ai (stag, week, home_team, away_team);

ALTER TABLE public.matchday_notes_ai ENABLE ROW LEVEL SECURITY;

-- Lettura diretta consentita solo a scadenza chiusa (o se non esiste scadenza attiva).
-- Scritture dirette bloccate: passano esclusivamente da rpc_upsert_matchday_notes_ai.
DROP POLICY IF EXISTS "Read unlocked matchday_notes_ai" ON public.matchday_notes_ai;
CREATE POLICY "Read unlocked matchday_notes_ai"
  ON public.matchday_notes_ai
  FOR SELECT
  TO anon, authenticated
  USING (
    NOT EXISTS (
      SELECT 1
      FROM public.league_deadlines ld
      WHERE ld.stag = matchday_notes_ai.stag
        AND ld.week = matchday_notes_ai.week
        AND NOT COALESCE(ld.is_force_closed, false)
        AND ld.deadline IS NOT NULL
        AND ld.deadline > now()
    )
  );

-- 1. Lettura protetta (richiede utente valido; rispetta scadenza per non-admin)
CREATE OR REPLACE FUNCTION public.rpc_get_matchday_notes_ai(
  p_stag integer,
  p_week integer,
  p_home_team text,
  p_away_team text,
  p_acting_username text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user RECORD;
  v_deadline RECORD;
  v_row RECORD;
  v_locked boolean := false;
BEGIN
  IF p_acting_username IS NULL OR TRIM(p_acting_username) = '' THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'locked', false,
      'data', null,
      'error', 'Accesso riservato agli utenti autenticati.'
    );
  END IF;

  SELECT * INTO v_user
  FROM public.app_user
  WHERE LOWER(username) = LOWER(TRIM(p_acting_username));

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'locked', false,
      'data', null,
      'error', 'Accesso riservato agli utenti autenticati.'
    );
  END IF;

  SELECT * INTO v_deadline
  FROM public.league_deadlines
  WHERE stag = p_stag AND week = p_week
  LIMIT 1;

  IF FOUND
     AND NOT COALESCE(v_deadline.is_force_closed, false)
     AND v_deadline.deadline IS NOT NULL
     AND v_deadline.deadline > now()
     AND NOT COALESCE(v_user.is_admin, false)
  THEN
    v_locked := true;
    RETURN jsonb_build_object(
      'authorized', true,
      'locked', v_locked,
      'data', null
    );
  END IF;

  SELECT * INTO v_row
  FROM public.matchday_notes_ai
  WHERE stag = p_stag
    AND week = p_week
    AND home_team = UPPER(TRIM(COALESCE(p_home_team, '')))
    AND away_team = UPPER(TRIM(COALESCE(p_away_team, '')))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'authorized', true,
      'locked', false,
      'data', null
    );
  END IF;

  RETURN jsonb_build_object(
    'authorized', true,
    'locked', false,
    'data', to_jsonb(v_row)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_get_matchday_notes_ai(integer, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_matchday_notes_ai(integer, integer, text, text, text) TO anon, authenticated, service_role;

-- 2. Salvataggio/aggiornamento cache protetto (solo post-scadenza o Admin)
CREATE OR REPLACE FUNCTION public.rpc_upsert_matchday_notes_ai(
  p_stag integer,
  p_week integer,
  p_home_team text,
  p_away_team text,
  p_lineup_hash text,
  p_notes_payload jsonb,
  p_source text DEFAULT 'gemini',
  p_model_name text DEFAULT NULL,
  p_acting_username text DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user RECORD;
  v_deadline RECORD;
  v_home text;
  v_away text;
  v_source text;
  v_saved RECORD;
BEGIN
  IF p_acting_username IS NULL OR TRIM(p_acting_username) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Utente non autorizzato.');
  END IF;

  SELECT * INTO v_user
  FROM public.app_user
  WHERE LOWER(username) = LOWER(TRIM(p_acting_username));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Utente non autorizzato.');
  END IF;

  SELECT * INTO v_deadline
  FROM public.league_deadlines
  WHERE stag = p_stag AND week = p_week
  LIMIT 1;

  IF FOUND
     AND NOT COALESCE(v_deadline.is_force_closed, false)
     AND v_deadline.deadline IS NOT NULL
     AND v_deadline.deadline > now()
     AND NOT COALESCE(v_user.is_admin, false)
  THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Gli appunti AI possono essere generati solo dopo la scadenza delle formazioni.'
    );
  END IF;

  v_home := UPPER(TRIM(COALESCE(p_home_team, '')));
  v_away := UPPER(TRIM(COALESCE(p_away_team, '')));
  v_source := LOWER(TRIM(COALESCE(p_source, 'gemini')));

  IF v_home = '' OR v_away = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Squadre non valide.');
  END IF;

  IF v_source NOT IN ('gemini', 'procedural') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sorgente appunti non valida.');
  END IF;

  IF p_notes_payload IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Contenuto appunti mancante.');
  END IF;

  INSERT INTO public.matchday_notes_ai (
    stag,
    week,
    home_team,
    away_team,
    lineup_hash,
    notes_payload,
    source,
    model_name,
    generated_by,
    generated_at,
    updated_at
  ) VALUES (
    p_stag,
    p_week,
    v_home,
    v_away,
    COALESCE(NULLIF(TRIM(p_lineup_hash), ''), 'default'),
    p_notes_payload,
    v_source,
    NULLIF(TRIM(COALESCE(p_model_name, '')), ''),
    TRIM(p_acting_username),
    now(),
    now()
  )
  ON CONFLICT (stag, week, home_team, away_team) DO UPDATE SET
    lineup_hash = EXCLUDED.lineup_hash,
    notes_payload = EXCLUDED.notes_payload,
    source = EXCLUDED.source,
    model_name = EXCLUDED.model_name,
    generated_by = EXCLUDED.generated_by,
    generated_at = now(),
    updated_at = now()
  RETURNING id, updated_at INTO v_saved;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_saved.id,
    'updated_at', v_saved.updated_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_upsert_matchday_notes_ai(integer, integer, text, text, text, jsonb, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_upsert_matchday_notes_ai(integer, integer, text, text, text, jsonb, text, text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
