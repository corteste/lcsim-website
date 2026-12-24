-- ==============================================================================
-- LCSIM - Hub "Gestione Status Lega", Conferma & Applicazione Allenamenti
--        e Pianificazione Automatica via pg_cron (ogni 5 minuti)
-- 1. Tabella public.league_status_schedules (modalità manual / scheduled)
-- 2. Aggiorna recompute_ea_player_from_an_and_training (anti doppio-incremento)
-- 3. RPC rpc_admin_confirm_all_trainings (consolida bozze in an_player + ea_player_db)
-- 4. RPC rpc_save_league_status_schedule
-- 5. Funzione cron_process_league_schedules + pg_cron ogni 5 minuti
-- ==============================================================================

-- 1. Tabella pianificazioni status lega
CREATE TABLE IF NOT EXISTS public.league_status_schedules (
  action_id text PRIMARY KEY,
  mode text NOT NULL DEFAULT 'manual' CHECK (mode IN ('manual', 'scheduled')),
  target_action text,
  scheduled_at timestamptz,
  is_executed boolean NOT NULL DEFAULT false,
  last_executed_at timestamptz,
  last_result jsonb,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

ALTER TABLE public.league_status_schedules ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'league_status_schedules'
      AND policyname = 'Anyone can read league_status_schedules'
  ) THEN
    CREATE POLICY "Anyone can read league_status_schedules"
      ON public.league_status_schedules
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'league_status_schedules'
      AND policyname = 'Allow write league_status_schedules'
  ) THEN
    CREATE POLICY "Allow write league_status_schedules"
      ON public.league_status_schedules
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

INSERT INTO public.league_status_schedules (action_id, mode)
VALUES
  ('roster_lock', 'manual'),
  ('market_toggle', 'manual'),
  ('scouting_state', 'manual'),
  ('test_mode', 'manual'),
  ('confirm_trainings', 'manual'),
  ('official_cuts', 'manual'),
  ('aging_players', 'manual'),
  ('performance_decay', 'manual')
ON CONFLICT (action_id) DO NOTHING;

-- 2. Sync pulito an_player -> ea_player_db SENZA ri-sommare an_player_training.increases
-- (gli aumenti vengono consolidati direttamente in an_player da rpc_admin_confirm_all_trainings)
CREATE OR REPLACE FUNCTION public.recompute_ea_player_from_an_and_training(p_player_id bigint)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_an RECORD;
  v_silver_str TEXT;
  v_gold_str TEXT;
  v_skill_moves BIGINT := NULL;
  v_weak_foot BIGINT := NULL;
BEGIN
  SELECT * INTO v_an FROM public.an_player WHERE "ID" = p_player_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_silver_str := CONCAT_WS(
    ', ',
    NULLIF(TRIM(COALESCE(v_an."Trait1", '')), ''),
    NULLIF(TRIM(COALESCE(v_an."Trait2", '')), '')
  );
  v_gold_str := CONCAT_WS(
    ', ',
    NULLIF(TRIM(COALESCE(v_an."IconTrait1", '')), ''),
    NULLIF(TRIM(COALESCE(v_an."IconTrait2", '')), '')
  );

  IF NULLIF(TRIM(COALESCE(v_an."MABI", '')), '') IS NOT NULL THEN
    v_skill_moves := GREATEST(0, LEAST(4, CHAR_LENGTH(TRIM(v_an."MABI"))::BIGINT - 1));
  END IF;

  IF NULLIF(TRIM(COALESCE(v_an."PiedeDebole", '')), '') IS NOT NULL THEN
    v_weak_foot := GREATEST(1, LEAST(5, CHAR_LENGTH(TRIM(v_an."PiedeDebole"))::BIGINT));
  END IF;

  UPDATE public.ea_player_db
  SET
    birthdate = COALESCE(v_an."DOB", birthdate),
    height = COALESCE(v_an."Altezza", height),
    weight = COALESCE(v_an."Peso", weight),
    preferredposition1 = COALESCE(public.encode_ea_position(v_an."Posiz"), preferredposition1),
    preferredposition2 = COALESCE(public.encode_ea_position(v_an."PreferredPosition2"), -1),
    role1 = CASE WHEN v_an."Role1" IS NOT NULL AND TRIM(v_an."Role1") <> '' THEN public.encode_ea_role(v_an."Role1", v_an."Posiz") ELSE 0 END,
    role2 = CASE WHEN v_an."Role2" IS NOT NULL AND TRIM(v_an."Role2") <> '' THEN public.encode_ea_role(v_an."Role2", v_an."Posiz") ELSE 0 END,
    role3 = CASE WHEN v_an."Role3" IS NOT NULL AND TRIM(v_an."Role3") <> '' THEN public.encode_ea_role(v_an."Role3", COALESCE(v_an."PreferredPosition2", v_an."Posiz")) ELSE role3 END,
    skillmoves = COALESCE(v_skill_moves, skillmoves),
    weakfootabilitytypecode = COALESCE(v_weak_foot, weakfootabilitytypecode),
    trait1 = public.encode_ea_trait1(v_silver_str),
    trait2 = public.encode_ea_trait2(v_silver_str),
    icontrait1 = public.encode_ea_trait1(v_gold_str),
    icontrait2 = public.encode_ea_trait2(v_gold_str),
    overallrating = COALESCE(v_an."OVR", overallrating),
    potential = GREATEST(COALESCE(v_an."OVR", overallrating), COALESCE(v_an."POTN", potential)),
    bodytypecode = COALESCE(v_an."BodyType", bodytypecode),
    emotion = COALESCE(v_an."Emotion", emotion),
    -- PORT (PREP, POSP, RINP)
    gkhandling = LEAST(99, COALESCE(v_an."PREP", gkhandling)),
    gkpositioning = LEAST(99, COALESCE(v_an."POSP", gkpositioning)),
    gkkicking = LEAST(99, COALESCE(v_an."RINP", gkkicking)),
    -- PORF (RIFP, TUFP)
    gkreflexes = LEAST(99, COALESCE(v_an."RIFP", gkreflexes)),
    gkdiving = LEAST(99, COALESCE(v_an."TUFP", gkdiving)),
    -- DIFF (CONT, SCIV)
    standingtackle = LEAST(99, COALESCE(v_an."CONT", standingtackle)),
    slidingtackle = LEAST(99, COALESCE(v_an."SCIV", slidingtackle)),
    -- DIFM (MARC, AGGR, INTR)
    defensiveawareness = LEAST(99, COALESCE(v_an."MARC", defensiveawareness)),
    aggression = LEAST(99, COALESCE(v_an."AGGR", aggression)),
    interceptions = LEAST(99, COALESCE(v_an."INTR", interceptions)),
    -- CENP (PASC, PASL, CRSS)
    shortpassing = LEAST(99, COALESCE(v_an."PASC", shortpassing)),
    longpassing = LEAST(99, COALESCE(v_an."PASL", longpassing)),
    crossing = LEAST(99, COALESCE(v_an."CRSS", crossing)),
    -- CENG (CTRP, VISI, EFFT)
    ballcontrol = LEAST(99, COALESCE(v_an."CTRP", ballcontrol)),
    vision = LEAST(99, COALESCE(v_an."VISI", vision)),
    curve = LEAST(99, COALESCE(v_an."EFFT", curve)),
    -- ATTT (PTIR, TIRD, TIRV)
    shotpower = LEAST(99, COALESCE(v_an."PTIR", shotpower)),
    longshots = LEAST(99, COALESCE(v_an."TIRD", longshots)),
    volleys = LEAST(99, COALESCE(v_an."TIRV", volleys)),
    -- ATTC (DRBL, PIAZ, FINA)
    dribbling = LEAST(99, COALESCE(v_an."DRBL", dribbling)),
    positioning = LEAST(99, COALESCE(v_an."PIAZ", positioning)),
    finishing = LEAST(99, COALESCE(v_an."FINA", finishing)),
    -- FISV (ACCL, VELO, AGIL)
    acceleration = LEAST(99, COALESCE(v_an."ACCL", acceleration)),
    sprintspeed = LEAST(99, COALESCE(v_an."VELO", sprintspeed)),
    agility = LEAST(99, COALESCE(v_an."AGIL", agility)),
    -- FISP (RESI, EQLB, FRZA)
    stamina = LEAST(99, COALESCE(v_an."RESI", stamina)),
    balance = LEAST(99, COALESCE(v_an."EQLB", balance)),
    strength = LEAST(99, COALESCE(v_an."FRZA", strength)),
    -- FISR (TSTA, RIFL, ELEV)
    headingaccuracy = LEAST(99, COALESCE(v_an."TSTA", headingaccuracy)),
    reactions = LEAST(99, COALESCE(v_an."RIFL", reactions)),
    jumping = LEAST(99, COALESCE(v_an."ELEV", jumping)),
    -- CALC (PNIZ, CRIG, FRED)
    freekickaccuracy = LEAST(99, COALESCE(v_an."PNIZ", freekickaccuracy)),
    penalties = LEAST(99, COALESCE(v_an."CRIG", penalties)),
    composure = LEAST(99, COALESCE(v_an."FRED", composure)),
    -- Kit & Accessori
    jerseystylecode = COALESCE(v_an."JerseyStyle", jerseystylecode),
    jerseyfit = COALESCE(v_an."JerseyFit", jerseyfit),
    jerseysleevelengthcode = COALESCE(v_an."SleeveLength", jerseysleevelengthcode),
    hasseasonaljersey = COALESCE(v_an."SeasonalJersey", hasseasonaljersey),
    gkglovetypecode = COALESCE(v_an."GKGloves", gkglovetypecode),
    shoetypecode = COALESCE(v_an."Shoe", shoetypecode),
    socklengthcode = COALESCE(v_an."SockLength", socklengthcode),
    accessorycode1 = COALESCE(v_an."Accessory1", accessorycode1),
    accessorycolourcode1 = COALESCE(v_an."Colour", accessorycolourcode1),
    accessorycode2 = COALESCE(v_an."Accessory2", accessorycode2),
    accessorycolourcode2 = COALESCE(v_an."Colour_1", accessorycolourcode2),
    accessorycode3 = COALESCE(v_an."Accessory3", accessorycode3),
    accessorycolourcode3 = COALESCE(v_an."Colour_2", accessorycolourcode3),
    accessorycode4 = COALESCE(v_an."Accessory4", accessorycode4),
    accessorycolourcode4 = COALESCE(v_an."Colour_3", accessorycolourcode4)
  WHERE playerid = p_player_id;
END;
$function$;

-- 3. RPC Conferma & Applica tutti gli allenamenti in draft -> an_player + ea_player_db
CREATE OR REPLACE FUNCTION public.rpc_admin_confirm_all_trainings(
  p_admin_name text DEFAULT 'Amministratore LCSIM'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tr RECORD;
  v_inc JSONB;
  v_spec JSONB;
  v_port BIGINT;
  v_porf BIGINT;
  v_diff BIGINT;
  v_difm BIGINT;
  v_cenp BIGINT;
  v_ceng BIGINT;
  v_attt BIGINT;
  v_attc BIGINT;
  v_fisv BIGINT;
  v_fisp BIGINT;
  v_fisr BIGINT;
  v_calc BIGINT;
  v_sm INT;
  v_wf INT;
  v_confirmed_count INT := 0;
  v_total_xp_spent BIGINT := 0;
  v_admin_label TEXT := COALESCE(NULLIF(TRIM(p_admin_name), ''), 'Amministratore LCSIM');
  v_silver_parts TEXT[];
  v_gold_parts TEXT[];
BEGIN
  FOR v_tr IN
    SELECT *
    FROM public.an_player_training
    WHERE status = 'draft'
    ORDER BY "PlayerID" ASC
  LOOP
    v_inc := COALESCE(v_tr.increases, '{}'::jsonb);
    v_spec := CASE WHEN jsonb_typeof(v_inc->'specializations') = 'object' THEN v_inc->'specializations' ELSE NULL END;

    v_port := COALESCE((v_inc->>'PORT')::BIGINT, 0);
    v_porf := COALESCE((v_inc->>'PORF')::BIGINT, 0);
    v_diff := COALESCE((v_inc->>'DIFF')::BIGINT, 0);
    v_difm := COALESCE((v_inc->>'DIFM')::BIGINT, 0);
    v_cenp := COALESCE((v_inc->>'CENP')::BIGINT, 0);
    v_ceng := COALESCE((v_inc->>'CENG')::BIGINT, 0);
    v_attt := COALESCE((v_inc->>'ATTT')::BIGINT, 0);
    v_attc := COALESCE((v_inc->>'ATTC')::BIGINT, 0);
    v_fisv := COALESCE((v_inc->>'FISV')::BIGINT, 0);
    v_fisp := COALESCE((v_inc->>'FISP')::BIGINT, 0);
    v_fisr := COALESCE((v_inc->>'FISR')::BIGINT, 0);
    v_calc := COALESCE((v_inc->>'CALC')::BIGINT, 0);

    v_sm := CASE
      WHEN v_inc ? 'skill_moves' AND (v_inc->>'skill_moves') ~ '^[0-9]+$'
        AND (v_inc->>'skill_moves')::INT BETWEEN 1 AND 5
      THEN (v_inc->>'skill_moves')::INT
      ELSE NULL
    END;

    v_wf := CASE
      WHEN v_inc ? 'weak_foot' AND (v_inc->>'weak_foot') ~ '^[0-9]+$'
        AND (v_inc->>'weak_foot')::INT BETWEEN 1 AND 5
      THEN (v_inc->>'weak_foot')::INT
      ELSE NULL
    END;

    v_silver_parts := NULL;
    IF v_spec IS NOT NULL AND v_spec ? 'silver_traits' THEN
      SELECT ARRAY(
        SELECT TRIM(x)
        FROM unnest(string_to_array(COALESCE(v_spec->>'silver_traits', ''), ',')) AS x
        WHERE TRIM(x) <> ''
      )
      INTO v_silver_parts;
    END IF;

    v_gold_parts := NULL;
    IF v_spec IS NOT NULL AND v_spec ? 'gold_traits' THEN
      SELECT ARRAY(
        SELECT TRIM(x)
        FROM unnest(string_to_array(COALESCE(v_spec->>'gold_traits', ''), ',')) AS x
        WHERE TRIM(x) <> ''
      )
      INTO v_gold_parts;
    END IF;

    UPDATE public.an_player
    SET
      -- PORT
      "PREP" = LEAST(99, COALESCE("PREP", 0) + v_port),
      "POSP" = LEAST(99, COALESCE("POSP", 0) + v_port),
      "RINP" = LEAST(99, COALESCE("RINP", 0) + v_port),
      -- PORF
      "RIFP" = LEAST(99, COALESCE("RIFP", 0) + v_porf),
      "TUFP" = LEAST(99, COALESCE("TUFP", 0) + v_porf),
      -- DIFF
      "CONT" = LEAST(99, COALESCE("CONT", 0) + v_diff),
      "SCIV" = LEAST(99, COALESCE("SCIV", 0) + v_diff),
      -- DIFM
      "MARC" = LEAST(99, COALESCE("MARC", 0) + v_difm),
      "AGGR" = LEAST(99, COALESCE("AGGR", 0) + v_difm),
      "INTR" = LEAST(99, COALESCE("INTR", 0) + v_difm),
      -- CENP
      "PASC" = LEAST(99, COALESCE("PASC", 0) + v_cenp),
      "PASL" = LEAST(99, COALESCE("PASL", 0) + v_cenp),
      "CRSS" = LEAST(99, COALESCE("CRSS", 0) + v_cenp),
      -- CENG
      "CTRP" = LEAST(99, COALESCE("CTRP", 0) + v_ceng),
      "VISI" = LEAST(99, COALESCE("VISI", 0) + v_ceng),
      "EFFT" = LEAST(99, COALESCE("EFFT", 0) + v_ceng),
      -- ATTT
      "PTIR" = LEAST(99, COALESCE("PTIR", 0) + v_attt),
      "TIRD" = LEAST(99, COALESCE("TIRD", 0) + v_attt),
      "TIRV" = LEAST(99, COALESCE("TIRV", 0) + v_attt),
      -- ATTC
      "DRBL" = LEAST(99, COALESCE("DRBL", 0) + v_attc),
      "PIAZ" = LEAST(99, COALESCE("PIAZ", 0) + v_attc),
      "FINA" = LEAST(99, COALESCE("FINA", 0) + v_attc),
      -- FISV
      "ACCL" = LEAST(99, COALESCE("ACCL", 0) + v_fisv),
      "VELO" = LEAST(99, COALESCE("VELO", 0) + v_fisv),
      "AGIL" = LEAST(99, COALESCE("AGIL", 0) + v_fisv),
      -- FISP
      "RESI" = LEAST(99, COALESCE("RESI", 0) + v_fisp),
      "EQLB" = LEAST(99, COALESCE("EQLB", 0) + v_fisp),
      "FRZA" = LEAST(99, COALESCE("FRZA", 0) + v_fisp),
      -- FISR
      "TSTA" = LEAST(99, COALESCE("TSTA", 0) + v_fisr),
      "RIFL" = LEAST(99, COALESCE("RIFL", 0) + v_fisr),
      "ELEV" = LEAST(99, COALESCE("ELEV", 0) + v_fisr),
      -- CALC
      "PNIZ" = LEAST(99, COALESCE("PNIZ", 0) + v_calc),
      "CRIG" = LEAST(99, COALESCE("CRIG", 0) + v_calc),
      "FRED" = LEAST(99, COALESCE("FRED", 0) + v_calc),
      -- OVR, POTN, XP
      "OVR" = COALESCE(v_tr.post_ovr, "OVR"),
      "POTN" = GREATEST(COALESCE(v_tr.post_ovr, "OVR"), COALESCE("POTN", 0)),
      "XP" = GREATEST(0, COALESCE("XP", 0) - COALESCE(v_tr.xp_cost, 0)),
      -- Skill moves & Weak foot
      "MABI" = CASE WHEN v_sm IS NOT NULL THEN REPEAT('⭐', v_sm) ELSE "MABI" END,
      "PiedeDebole" = CASE WHEN v_wf IS NOT NULL THEN REPEAT('⭐', v_wf) ELSE "PiedeDebole" END,
      -- Specializzazioni
      "Posiz" = CASE
        WHEN v_spec IS NOT NULL AND NULLIF(TRIM(COALESCE(v_spec->>'posiz', '')), '') IS NOT NULL
        THEN TRIM(v_spec->>'posiz')
        ELSE "Posiz"
      END,
      "PreferredPosition2" = CASE
        WHEN v_spec IS NOT NULL AND v_spec ? 'preferred_position_2'
        THEN NULLIF(TRIM(COALESCE(v_spec->>'preferred_position_2', '')), '')
        ELSE "PreferredPosition2"
      END,
      "Role1" = CASE
        WHEN v_spec IS NOT NULL AND v_spec ? 'role1'
        THEN NULLIF(TRIM(COALESCE(v_spec->>'role1', '')), '')
        ELSE "Role1"
      END,
      "Role2" = CASE
        WHEN v_spec IS NOT NULL AND v_spec ? 'role2'
        THEN NULLIF(TRIM(COALESCE(v_spec->>'role2', '')), '')
        ELSE "Role2"
      END,
      "Role3" = CASE
        WHEN v_spec IS NOT NULL AND v_spec ? 'role3'
        THEN NULLIF(TRIM(COALESCE(v_spec->>'role3', '')), '')
        ELSE "Role3"
      END,
      "Trait1" = CASE
        WHEN v_silver_parts IS NOT NULL THEN NULLIF(COALESCE(v_silver_parts[1], ''), '')
        ELSE "Trait1"
      END,
      "Trait2" = CASE
        WHEN v_silver_parts IS NOT NULL THEN
          CASE WHEN array_length(v_silver_parts, 1) > 1
            THEN array_to_string(v_silver_parts[2:array_length(v_silver_parts, 1)], ', ')
            ELSE NULL
          END
        ELSE "Trait2"
      END,
      "IconTrait1" = CASE
        WHEN v_gold_parts IS NOT NULL THEN NULLIF(COALESCE(v_gold_parts[1], ''), '')
        ELSE "IconTrait1"
      END,
      "IconTrait2" = CASE
        WHEN v_gold_parts IS NOT NULL THEN
          CASE WHEN array_length(v_gold_parts, 1) > 1
            THEN array_to_string(v_gold_parts[2:array_length(v_gold_parts, 1)], ', ')
            ELSE NULL
          END
        ELSE "IconTrait2"
      END
    WHERE "ID" = v_tr."PlayerID";

    IF FOUND THEN
      UPDATE public.an_player_training
      SET status = 'confirmed',
          confirmed_at = NOW(),
          updated_at = NOW()
      WHERE "PlayerID" = v_tr."PlayerID";

      v_confirmed_count := v_confirmed_count + 1;
      v_total_xp_spent := v_total_xp_spent + COALESCE(v_tr.xp_cost, 0);
    END IF;
  END LOOP;

  INSERT INTO public.league_automation_state (
    id,
    action_name,
    last_run_at,
    last_run_by,
    details,
    updated_at
  ) VALUES (
    'confirm_trainings',
    'Conferma & Applica Allenamenti',
    NOW(),
    v_admin_label,
    jsonb_build_object(
      'confirmed_count', v_confirmed_count,
      'total_xp_spent', v_total_xp_spent
    ),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    action_name = EXCLUDED.action_name,
    last_run_at = EXCLUDED.last_run_at,
    last_run_by = EXCLUDED.last_run_by,
    details = EXCLUDED.details,
    updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'success', true,
    'confirmed_count', v_confirmed_count,
    'total_xp_spent', v_total_xp_spent
  );
END;
$function$;

-- 4. RPC Salvataggio Pianificazione
CREATE OR REPLACE FUNCTION public.rpc_save_league_status_schedule(
  p_action_id text,
  p_mode text,
  p_target_action text DEFAULT NULL::text,
  p_scheduled_at timestamptz DEFAULT NULL::timestamptz,
  p_admin_name text DEFAULT 'Amministratore LCSIM'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_allowed text[] := ARRAY[
    'roster_lock',
    'market_toggle',
    'scouting_state',
    'test_mode',
    'confirm_trainings',
    'official_cuts',
    'aging_players',
    'performance_decay'
  ];
  v_clean_mode text := LOWER(TRIM(COALESCE(p_mode, 'manual')));
  v_clean_action text := NULLIF(LOWER(TRIM(COALESCE(p_target_action, ''))), '');
  v_admin_label TEXT := COALESCE(NULLIF(TRIM(p_admin_name), ''), 'Amministratore LCSIM');
BEGIN
  IF NOT (p_action_id = ANY(v_allowed)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Azione non valida.');
  END IF;

  IF v_clean_mode NOT IN ('manual', 'scheduled') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Modalità non valida (usa manual o scheduled).');
  END IF;

  IF v_clean_mode = 'scheduled' AND p_scheduled_at IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Specifica una data e ora valida per la pianificazione automatica.');
  END IF;

  INSERT INTO public.league_status_schedules (
    action_id,
    mode,
    target_action,
    scheduled_at,
    is_executed,
    updated_by,
    updated_at
  ) VALUES (
    p_action_id,
    v_clean_mode,
    CASE WHEN v_clean_mode = 'scheduled' THEN v_clean_action ELSE NULL END,
    CASE WHEN v_clean_mode = 'scheduled' THEN p_scheduled_at ELSE NULL END,
    false,
    v_admin_label,
    NOW()
  )
  ON CONFLICT (action_id) DO UPDATE SET
    mode = EXCLUDED.mode,
    target_action = EXCLUDED.target_action,
    scheduled_at = EXCLUDED.scheduled_at,
    is_executed = false,
    updated_by = EXCLUDED.updated_by,
    updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'success', true,
    'action_id', p_action_id,
    'mode', v_clean_mode,
    'target_action', CASE WHEN v_clean_mode = 'scheduled' THEN v_clean_action ELSE NULL END,
    'scheduled_at', CASE WHEN v_clean_mode = 'scheduled' THEN p_scheduled_at ELSE NULL END
  );
END;
$function$;

-- 5. Cron Processor per tutte le 8 azioni programmate
CREATE OR REPLACE FUNCTION public.cron_process_league_schedules()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  rec RECORD;
  v_res jsonb;
  v_st text;
  v_processed_count int := 0;
  v_decay_updates jsonb;
  v_retiring_ids bigint[];
  v_curr_stag int;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('cron_process_league_schedules')) THEN
    RETURN jsonb_build_object('processed', 0, 'reason', 'locked');
  END IF;

  FOR rec IN
    SELECT *
    FROM public.league_status_schedules
    WHERE mode = 'scheduled'
      AND is_executed = false
      AND scheduled_at IS NOT NULL
      AND scheduled_at <= NOW()
    ORDER BY scheduled_at ASC, action_id ASC
  LOOP
    v_res := jsonb_build_object('success', true);

    BEGIN
      IF rec.action_id = 'roster_lock' THEN
        v_st := CASE WHEN rec.target_action IN ('locked', 'unlocked') THEN rec.target_action ELSE 'locked' END;
        INSERT INTO public.league_automation_state (id, action_name, last_run_at, last_run_by, details, updated_at)
        VALUES ('roster_lock', 'Blocco / Sblocco Rose', NOW(), 'Automazione Programmata', jsonb_build_object('status', v_st), NOW())
        ON CONFLICT (id) DO UPDATE SET
          last_run_at = NOW(), last_run_by = EXCLUDED.last_run_by, details = EXCLUDED.details, updated_at = NOW();
        v_res := jsonb_build_object('success', true, 'status', v_st);

      ELSIF rec.action_id = 'market_toggle' THEN
        v_st := CASE WHEN rec.target_action IN ('open', 'closed') THEN rec.target_action ELSE 'closed' END;
        INSERT INTO public.league_automation_state (id, action_name, last_run_at, last_run_by, details, updated_at)
        VALUES ('market_toggle', 'Controllo Finestra Calciomercato', NOW(), 'Automazione Programmata', jsonb_build_object('status', v_st), NOW())
        ON CONFLICT (id) DO UPDATE SET
          last_run_at = NOW(), last_run_by = EXCLUDED.last_run_by, details = EXCLUDED.details, updated_at = NOW();
        v_res := jsonb_build_object('success', true, 'status', v_st);

      ELSIF rec.action_id = 'scouting_state' THEN
        v_st := CASE WHEN rec.target_action IN ('open', 'closed') THEN rec.target_action ELSE 'closed' END;
        INSERT INTO public.league_automation_state (id, action_name, last_run_at, last_run_by, details, updated_at)
        VALUES (
          'scouting_state',
          'Apertura / Chiusura Scouting',
          NOW(),
          'Automazione Programmata',
          jsonb_build_object('status', v_st, 'is_open', (v_st = 'open'), 'updated_at', NOW(), 'updated_by', 'Automazione Programmata'),
          NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          last_run_at = NOW(), last_run_by = EXCLUDED.last_run_by, details = EXCLUDED.details, updated_at = NOW();
        v_res := jsonb_build_object('success', true, 'status', v_st);

      ELSIF rec.action_id = 'test_mode' THEN
        v_st := CASE WHEN rec.target_action IN ('open', 'closed') THEN rec.target_action ELSE 'closed' END;
        INSERT INTO public.league_automation_state (id, action_name, last_run_at, last_run_by, details, updated_at)
        VALUES (
          'test_mode',
          'Apertura / Chiusura Draft',
          NOW(),
          'Automazione Programmata',
          jsonb_build_object('status', v_st, 'is_open', (v_st = 'open'), 'is_active', true, 'updated_at', NOW(), 'updated_by', 'Automazione Programmata'),
          NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          last_run_at = NOW(), last_run_by = EXCLUDED.last_run_by, details = EXCLUDED.details, updated_at = NOW();
        v_res := jsonb_build_object('success', true, 'status', v_st);

      ELSIF rec.action_id = 'confirm_trainings' THEN
        v_res := public.rpc_admin_confirm_all_trainings('Automazione Programmata');

      ELSIF rec.action_id = 'official_cuts' THEN
        v_res := public.execute_official_cuts('Automazione Programmata');

      ELSIF rec.action_id = 'aging_players' THEN
        -- Calcola ritirati (Età+1 >= 35, non HoF) e decadimenti per età target 31..34 (non HoF)
        SELECT COALESCE(ARRAY_AGG(p."ID"), ARRAY[]::bigint[])
        INTO v_retiring_ids
        FROM public.an_player p
        WHERE (p."Squadra" != 'RITIRATO' OR p."Squadra" IS NULL)
          AND (COALESCE(p."Età", 0) + 1) >= 35
          AND NOT EXISTS (SELECT 1 FROM public.an_hall_of_fame h WHERE h.player_id = p."ID");

        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', p."ID",
          'ovr', COALESCE(p."OVR", 70),
          'rifp', CASE WHEN COALESCE(p."RIFP", 0) >= 30 THEN GREATEST(30, p."RIFP" + d.d_rifp) ELSE GREATEST(1, LEAST(COALESCE(p."RIFP", 1), COALESCE(p."RIFP", 1) + d.d_rifp)) END,
          'tufp', CASE WHEN COALESCE(p."TUFP", 0) >= 30 THEN GREATEST(30, p."TUFP" + d.d_tufp) ELSE GREATEST(1, LEAST(COALESCE(p."TUFP", 1), COALESCE(p."TUFP", 1) + d.d_tufp)) END,
          'tsta', CASE WHEN COALESCE(p."TSTA", 0) >= 30 THEN GREATEST(30, p."TSTA" + d.d_tsta) ELSE GREATEST(1, LEAST(COALESCE(p."TSTA", 1), COALESCE(p."TSTA", 1) + d.d_tsta)) END,
          'accl', CASE WHEN COALESCE(p."ACCL", 0) >= 30 THEN GREATEST(30, p."ACCL" + d.d_accl) ELSE GREATEST(1, LEAST(COALESCE(p."ACCL", 1), COALESCE(p."ACCL", 1) + d.d_accl)) END,
          'velo', CASE WHEN COALESCE(p."VELO", 0) >= 30 THEN GREATEST(30, p."VELO" + d.d_velo) ELSE GREATEST(1, LEAST(COALESCE(p."VELO", 1), COALESCE(p."VELO", 1) + d.d_velo)) END,
          'resi', CASE WHEN COALESCE(p."RESI", 0) >= 30 THEN GREATEST(30, p."RESI" + d.d_resi) ELSE GREATEST(1, LEAST(COALESCE(p."RESI", 1), COALESCE(p."RESI", 1) + d.d_resi)) END,
          'frza', CASE WHEN COALESCE(p."FRZA", 0) >= 30 THEN GREATEST(30, p."FRZA" + d.d_frza) ELSE GREATEST(1, LEAST(COALESCE(p."FRZA", 1), COALESCE(p."FRZA", 1) + d.d_frza)) END,
          'agil', CASE WHEN COALESCE(p."AGIL", 0) >= 30 THEN GREATEST(30, p."AGIL" + d.d_agil) ELSE GREATEST(1, LEAST(COALESCE(p."AGIL", 1), COALESCE(p."AGIL", 1) + d.d_agil)) END,
          'elev', CASE WHEN COALESCE(p."ELEV", 0) >= 30 THEN GREATEST(30, p."ELEV" + d.d_elev) ELSE GREATEST(1, LEAST(COALESCE(p."ELEV", 1), COALESCE(p."ELEV", 1) + d.d_elev)) END,
          'rifl', CASE WHEN COALESCE(p."RIFL", 0) >= 30 THEN GREATEST(30, p."RIFL" + d.d_rifl) ELSE GREATEST(1, LEAST(COALESCE(p."RIFL", 1), COALESCE(p."RIFL", 1) + d.d_rifl)) END,
          'eqlb', CASE WHEN COALESCE(p."EQLB", 0) >= 30 THEN GREATEST(30, p."EQLB" + d.d_eqlb) ELSE GREATEST(1, LEAST(COALESCE(p."EQLB", 1), COALESCE(p."EQLB", 1) + d.d_eqlb)) END
        )), '[]'::jsonb)
        INTO v_decay_updates
        FROM public.an_player p
        JOIN (VALUES
          (31, -2, -2, 0, -5, -5, -5, -1, -1, -3, -2, -1),
          (32, -2, -2, 0, -5, -5, -5, -1, -1, -3, -2, -1),
          (33, -3, -3, -1, -8, -8, -10, -3, -2, -5, -4, -2),
          (34, -3, -3, -1, -8, -8, -10, -3, -2, -5, -4, -2)
        ) AS d(to_age, d_rifp, d_tufp, d_tsta, d_accl, d_velo, d_resi, d_frza, d_agil, d_elev, d_rifl, d_eqlb)
          ON d.to_age = COALESCE(p."Età", 0) + 1
        WHERE (p."Squadra" != 'RITIRATO' OR p."Squadra" IS NULL)
          AND NOT EXISTS (SELECT 1 FROM public.an_hall_of_fame h WHERE h.player_id = p."ID");

        v_res := public.rpc_apply_player_aging(
          'Automazione Programmata',
          v_decay_updates,
          v_retiring_ids,
          'Passaggio di Stagione: Invecchiamento Calciatori e Annuncio Ritiri',
          'La Lega LCSIM ha completato la procedura programmata di invecchiamento anagrafico (+1 anno), decadimenti over 30 e ritiri ufficiali (escluse le leggende Hall of Fame).',
          jsonb_build_object('automated', true)
        );

      ELSIF rec.action_id = 'performance_decay' THEN
        SELECT COALESCE(MAX(stag), 11) INTO v_curr_stag FROM public.an_schedule;
        v_res := public.rpc_apply_performance_decay(
          'Automazione Programmata',
          v_curr_stag,
          '[]'::jsonb,
          jsonb_build_object('automated', true, 'note', 'Esecuzione programmata registrata; usare anteprima modale per ricalcolo granulare OVR.')
        );
      END IF;
    EXCEPTION
      WHEN OTHERS THEN
        v_res := jsonb_build_object('success', false, 'error', SQLERRM);
    END;

    UPDATE public.league_status_schedules
    SET is_executed = true,
        last_executed_at = NOW(),
        last_result = v_res,
        updated_at = NOW()
    WHERE action_id = rec.action_id;

    v_processed_count := v_processed_count + 1;
  END LOOP;

  RETURN jsonb_build_object('processed', v_processed_count);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.rpc_admin_confirm_all_trainings(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_save_league_status_schedule(text, text, text, timestamptz, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cron_process_league_schedules() TO anon, authenticated, service_role;

-- 6. Pianifica pg_cron ogni 5 minuti
SELECT cron.schedule(
  'lcsim-process-league-status-schedules',
  '*/5 * * * *',
  $$SELECT public.cron_process_league_schedules();$$
);

NOTIFY pgrst, 'reload schema';
