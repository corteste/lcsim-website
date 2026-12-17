-- =============================================================================
-- Migration: Phase A Zero-Downtime Performance Hotfixes
--   1. sync_unlocked_standings: short-circuit read-only check + advisory lock
--   2. rpc_get_scouted_rookies: skip pgp_sym_decrypt when tokens_spent = 0
--      (unless admin mode), skip traits count when tokens_spent < 2, and
--      accumulate items in jsonb[] instead of O(n^2) jsonb concatenation.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.sync_unlocked_standings(p_stag integer DEFAULT NULL::integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_stag integer;
  v_needs_refresh boolean := false;
BEGIN
  IF p_stag IS NOT NULL THEN
    SELECT (
      EXISTS (
        SELECT 1
        FROM public.an_schedule s
        WHERE s.stag = p_stag
          AND COALESCE(s.standings_processed, false) = false
          AND (s.unlock_at IS NULL OR s.unlock_at <= NOW())
          AND EXISTS (
            SELECT 1 FROM public.as_team_stat h
            WHERE h."STAG" = s.stag AND h."WEEK" = s.week AND h."ID" = s.home
          )
          AND EXISTS (
            SELECT 1 FROM public.as_team_stat a
            WHERE a."STAG" = s.stag AND a."WEEK" = s.week AND a."ID" = s.away
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.an_schedule s
        WHERE s.stag = p_stag
          AND s.standings_processed = true
          AND s.unlock_at IS NOT NULL
          AND s.unlock_at > NOW()
      )
      OR (
        EXISTS (SELECT 1 FROM public.an_schedule s WHERE s.stag = p_stag)
        AND NOT EXISTS (SELECT 1 FROM public.an_standings st WHERE st.stag = p_stag)
      )
    ) INTO v_needs_refresh;

    IF v_needs_refresh THEN
      IF pg_try_advisory_xact_lock(hashtext('sync_unlocked_standings_' || p_stag::text)) THEN
        PERFORM public.refresh_standings_for_season(p_stag);
      END IF;
    END IF;
  ELSE
    FOR v_stag IN (
      SELECT DISTINCT s.stag
      FROM public.an_schedule s
      WHERE (
        (
          COALESCE(s.standings_processed, false) = false
          AND (s.unlock_at IS NULL OR s.unlock_at <= NOW())
          AND EXISTS (
            SELECT 1 FROM public.as_team_stat h
            WHERE h."STAG" = s.stag AND h."WEEK" = s.week AND h."ID" = s.home
          )
          AND EXISTS (
            SELECT 1 FROM public.as_team_stat a
            WHERE a."STAG" = s.stag AND a."WEEK" = s.week AND a."ID" = s.away
          )
        )
        OR (
          s.standings_processed = true
          AND s.unlock_at IS NOT NULL
          AND s.unlock_at > NOW()
        )
        OR NOT EXISTS (
          SELECT 1 FROM public.an_standings st WHERE st.stag = s.stag
        )
      )
      ORDER BY s.stag ASC
    ) LOOP
      IF pg_try_advisory_xact_lock(hashtext('sync_unlocked_standings_' || v_stag::text)) THEN
        PERFORM public.refresh_standings_for_season(v_stag);
      END IF;
    END LOOP;
  END IF;

  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_get_scouted_rookies(p_team_id text, p_admin_passphrase text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'internal_vault', 'extensions'
AS $function$
DECLARE
  v_key TEXT;
  v_is_admin_mode BOOLEAN := FALSE;
  v_row RECORD;
  v_tokens INT;
  v_sec JSONB;
  v_item JSONB;
  v_traits_count INT;
  v_items JSONB[] := '{}'::JSONB[];
BEGIN
  -- Recupera chiave del vault
  SELECT vault_passphrase INTO v_key FROM internal_vault.rookie_key WHERE id = 1;

  IF p_admin_passphrase IS NOT NULL AND v_key IS NOT NULL AND p_admin_passphrase = v_key THEN
    v_is_admin_mode := TRUE;
  END IF;

  FOR v_row IN
    SELECT
      r."ID", r."Nome", r."Cognome", r."DOB", r."Età", r."Nazionalità",
      r."Altezza", r."Peso", r."Posiz", r."Piede", r."Squadra",
      r."Stelle", r."XP",
      r."PreferredPosition2", r."PreferredPosition3", r."PreferredPosition4",
      r.encrypted_data,
      COALESCE(s.tokens_spent, 0) AS tokens_spent
    FROM public.an_rookie r
    LEFT JOIN public.an_rookie_scouting s
      ON s.rookie_id = r."ID" AND s.team_id = p_team_id
    ORDER BY r."ID" ASC
  LOOP
    v_tokens := v_row.tokens_spent;

    -- Oggetto base con campi sempre pubblici
    v_item := jsonb_build_object(
      'ID', v_row."ID",
      'Nome', v_row."Nome",
      'Cognome', v_row."Cognome",
      'DOB', v_row."DOB",
      'Età', v_row."Età",
      'Nazionalità', v_row."Nazionalità",
      'Altezza', v_row."Altezza",
      'Peso', v_row."Peso",
      'Posiz', v_row."Posiz",
      'Piede', v_row."Piede",
      'Squadra', v_row."Squadra",
      'Stelle', v_row."Stelle",
      'XP', v_row."XP",
      'PreferredPosition2', v_row."PreferredPosition2",
      'PreferredPosition3', v_row."PreferredPosition3",
      'PreferredPosition4', v_row."PreferredPosition4",
      'tokens_spent', v_tokens
    );

    -- Decifra solo se Admin Mode oppure se il manager ha speso almeno 1 gettone
    IF (v_is_admin_mode OR v_tokens >= 1) AND v_key IS NOT NULL AND v_row.encrypted_data IS NOT NULL THEN
      BEGIN
        v_sec := pgp_sym_decrypt(v_row.encrypted_data, v_key)::jsonb;
      EXCEPTION WHEN OTHERS THEN
        v_sec := NULL;
      END;
    ELSE
      v_sec := NULL;
    END IF;

    -- Calcola conteggio tratti complessivo solo quando serve (Admin Mode o >= 2 gettoni)
    IF v_sec IS NOT NULL AND (v_is_admin_mode OR v_tokens >= 2) THEN
      v_traits_count := (
        internal_vault.count_comma_traits(v_sec->>'Trait1') +
        internal_vault.count_comma_traits(v_sec->>'Trait2') +
        internal_vault.count_comma_traits(v_sec->>'IconTrait1') +
        internal_vault.count_comma_traits(v_sec->>'IconTrait2') +
        internal_vault.count_comma_traits(v_sec->>'Tratti')
      );
    ELSE
      v_traits_count := 0;
    END IF;

    -- Se Admin Mode con passphrase corretta: TUTTO IN CHIARO
    IF v_is_admin_mode AND v_sec IS NOT NULL THEN
      v_item := v_item || (v_sec - 'Stelle' - 'Squadra' - 'XP');
      v_item := jsonb_set(v_item, '{OVR}', COALESCE(v_sec->'OVR', 'null'::jsonb));
      v_item := jsonb_set(v_item, '{TraitsCount}', to_jsonb(v_traits_count));
    ELSIF v_sec IS NOT NULL THEN
      -- Modalità Manager: applica rigorosamente le fasce di gettoni!

      -- Fascia 5G: Tutto esatto
      IF v_tokens >= 5 THEN
        v_item := v_item || (v_sec - 'Stelle' - 'Squadra' - 'XP');
        v_item := jsonb_set(v_item, '{TraitsCount}', to_jsonb(v_traits_count));

      -- Fascia 3G: Tratti esatti, Ruoli tattici, Piede debole, MABI, Emotion + Range 3
      ELSIF v_tokens >= 3 THEN
        v_item := v_item || jsonb_build_object(
          'OVR', NULL,
          'Role1', v_sec->'Role1',
          'Role2', v_sec->'Role2',
          'Role3', v_sec->'Role3',
          'Trait1', v_sec->'Trait1',
          'Trait2', v_sec->'Trait2',
          'IconTrait1', v_sec->'IconTrait1',
          'IconTrait2', v_sec->'IconTrait2',
          'Tratti', v_sec->'Tratti',
          'TraitsCount', v_traits_count,
          'Emotion', v_sec->'Emotion',
          'PiedeDebole', v_sec->'PiedeDebole',
          'MABI', v_sec->'MABI',
          -- Reparto DIF
          'CONT', internal_vault.get_range3_mid((v_sec->>'CONT')::NUMERIC),
          'SCIV', internal_vault.get_range3_mid((v_sec->>'SCIV')::NUMERIC),
          'MARC', internal_vault.get_range3_mid((v_sec->>'MARC')::NUMERIC),
          'AGGR', internal_vault.get_range3_mid((v_sec->>'AGGR')::NUMERIC),
          'INTR', internal_vault.get_range3_mid((v_sec->>'INTR')::NUMERIC),
          -- Reparto PAS
          'PASC', internal_vault.get_range3_mid((v_sec->>'PASC')::NUMERIC),
          'PASL', internal_vault.get_range3_mid((v_sec->>'PASL')::NUMERIC),
          'CRSS', internal_vault.get_range3_mid((v_sec->>'CRSS')::NUMERIC),
          'CTRP', internal_vault.get_range3_mid((v_sec->>'CTRP')::NUMERIC),
          'VISI', internal_vault.get_range3_mid((v_sec->>'VISI')::NUMERIC),
          'EFFT', internal_vault.get_range3_mid((v_sec->>'EFFT')::NUMERIC),
          -- Reparto ATT
          'FINA', internal_vault.get_range3_mid((v_sec->>'FINA')::NUMERIC),
          'PIAZ', internal_vault.get_range3_mid((v_sec->>'PIAZ')::NUMERIC),
          'PTIR', internal_vault.get_range3_mid((v_sec->>'PTIR')::NUMERIC),
          'TIRD', internal_vault.get_range3_mid((v_sec->>'TIRD')::NUMERIC),
          'TIRV', internal_vault.get_range3_mid((v_sec->>'TIRV')::NUMERIC),
          'DRBL', internal_vault.get_range3_mid((v_sec->>'DRBL')::NUMERIC),
          'TSTA', internal_vault.get_range3_mid((v_sec->>'TSTA')::NUMERIC),
          -- Reparto FIS
          'VELO', internal_vault.get_range3_mid((v_sec->>'VELO')::NUMERIC),
          'ACCL', internal_vault.get_range3_mid((v_sec->>'ACCL')::NUMERIC),
          'AGIL', internal_vault.get_range3_mid((v_sec->>'AGIL')::NUMERIC),
          'RESI', internal_vault.get_range3_mid((v_sec->>'RESI')::NUMERIC),
          'FRZA', internal_vault.get_range3_mid((v_sec->>'FRZA')::NUMERIC),
          'ELEV', internal_vault.get_range3_mid((v_sec->>'ELEV')::NUMERIC),
          'EQLB', internal_vault.get_range3_mid((v_sec->>'EQLB')::NUMERIC),
          'RIFL', internal_vault.get_range3_mid((v_sec->>'RIFL')::NUMERIC),
          -- Reparto POR
          'PREP', internal_vault.get_range3_mid((v_sec->>'PREP')::NUMERIC),
          'POSP', internal_vault.get_range3_mid((v_sec->>'POSP')::NUMERIC),
          'RINP', internal_vault.get_range3_mid((v_sec->>'RINP')::NUMERIC),
          'RIFP', internal_vault.get_range3_mid((v_sec->>'RIFP')::NUMERIC),
          'TUFP', internal_vault.get_range3_mid((v_sec->>'TUFP')::NUMERIC),
          -- Reparto CPZ & Freddezza
          'PNIZ', internal_vault.get_range3_mid((v_sec->>'PNIZ')::NUMERIC),
          'CRIG', internal_vault.get_range3_mid((v_sec->>'CRIG')::NUMERIC),
          'FRED', internal_vault.get_range3_mid((v_sec->>'FRED')::NUMERIC)
        );

      -- Fascia 2G: Range 3, Emotion, Conteggio Tratti Esatto (nomi tratti e ruoli nascosti)
      ELSIF v_tokens >= 2 THEN
        v_item := v_item || jsonb_build_object(
          'OVR', NULL,
          'Role1', NULL,
          'Role2', NULL,
          'Role3', NULL,
          'Trait1', NULL,
          'Trait2', NULL,
          'IconTrait1', NULL,
          'IconTrait2', NULL,
          'Tratti', NULL,
          'TraitsCount', v_traits_count,
          'Emotion', v_sec->'Emotion',
          'PiedeDebole', NULL,
          'MABI', NULL,
          -- Reparto DIF
          'CONT', internal_vault.get_range3_mid((v_sec->>'CONT')::NUMERIC),
          'SCIV', internal_vault.get_range3_mid((v_sec->>'SCIV')::NUMERIC),
          'MARC', internal_vault.get_range3_mid((v_sec->>'MARC')::NUMERIC),
          'AGGR', internal_vault.get_range3_mid((v_sec->>'AGGR')::NUMERIC),
          'INTR', internal_vault.get_range3_mid((v_sec->>'INTR')::NUMERIC),
          -- Reparto PAS
          'PASC', internal_vault.get_range3_mid((v_sec->>'PASC')::NUMERIC),
          'PASL', internal_vault.get_range3_mid((v_sec->>'PASL')::NUMERIC),
          'CRSS', internal_vault.get_range3_mid((v_sec->>'CRSS')::NUMERIC),
          'CTRP', internal_vault.get_range3_mid((v_sec->>'CTRP')::NUMERIC),
          'VISI', internal_vault.get_range3_mid((v_sec->>'VISI')::NUMERIC),
          'EFFT', internal_vault.get_range3_mid((v_sec->>'EFFT')::NUMERIC),
          -- Reparto ATT
          'FINA', internal_vault.get_range3_mid((v_sec->>'FINA')::NUMERIC),
          'PIAZ', internal_vault.get_range3_mid((v_sec->>'PIAZ')::NUMERIC),
          'PTIR', internal_vault.get_range3_mid((v_sec->>'PTIR')::NUMERIC),
          'TIRD', internal_vault.get_range3_mid((v_sec->>'TIRD')::NUMERIC),
          'TIRV', internal_vault.get_range3_mid((v_sec->>'TIRV')::NUMERIC),
          'DRBL', internal_vault.get_range3_mid((v_sec->>'DRBL')::NUMERIC),
          'TSTA', internal_vault.get_range3_mid((v_sec->>'TSTA')::NUMERIC),
          -- Reparto FIS
          'VELO', internal_vault.get_range3_mid((v_sec->>'VELO')::NUMERIC),
          'ACCL', internal_vault.get_range3_mid((v_sec->>'ACCL')::NUMERIC),
          'AGIL', internal_vault.get_range3_mid((v_sec->>'AGIL')::NUMERIC),
          'RESI', internal_vault.get_range3_mid((v_sec->>'RESI')::NUMERIC),
          'FRZA', internal_vault.get_range3_mid((v_sec->>'FRZA')::NUMERIC),
          'ELEV', internal_vault.get_range3_mid((v_sec->>'ELEV')::NUMERIC),
          'EQLB', internal_vault.get_range3_mid((v_sec->>'EQLB')::NUMERIC),
          'RIFL', internal_vault.get_range3_mid((v_sec->>'RIFL')::NUMERIC),
          -- Reparto POR
          'PREP', internal_vault.get_range3_mid((v_sec->>'PREP')::NUMERIC),
          'POSP', internal_vault.get_range3_mid((v_sec->>'POSP')::NUMERIC),
          'RINP', internal_vault.get_range3_mid((v_sec->>'RINP')::NUMERIC),
          'RIFP', internal_vault.get_range3_mid((v_sec->>'RIFP')::NUMERIC),
          'TUFP', internal_vault.get_range3_mid((v_sec->>'TUFP')::NUMERIC),
          -- Reparto CPZ & Freddezza
          'PNIZ', internal_vault.get_range3_mid((v_sec->>'PNIZ')::NUMERIC),
          'CRIG', internal_vault.get_range3_mid((v_sec->>'CRIG')::NUMERIC),
          'FRED', internal_vault.get_range3_mid((v_sec->>'FRED')::NUMERIC)
        );

      -- Fascia 1G: Stima Abilità (Range 10), tutto il resto nascosto
      ELSIF v_tokens >= 1 THEN
        v_item := v_item || jsonb_build_object(
          'OVR', NULL,
          'Role1', NULL,
          'Role2', NULL,
          'Role3', NULL,
          'Trait1', NULL,
          'Trait2', NULL,
          'IconTrait1', NULL,
          'IconTrait2', NULL,
          'Tratti', NULL,
          'TraitsCount', NULL,
          'Emotion', NULL,
          'PiedeDebole', NULL,
          'MABI', NULL,
          -- Reparto DIF
          'CONT', internal_vault.get_range10_mid((v_sec->>'CONT')::NUMERIC),
          'SCIV', internal_vault.get_range10_mid((v_sec->>'SCIV')::NUMERIC),
          'MARC', internal_vault.get_range10_mid((v_sec->>'MARC')::NUMERIC),
          'AGGR', internal_vault.get_range10_mid((v_sec->>'AGGR')::NUMERIC),
          'INTR', internal_vault.get_range10_mid((v_sec->>'INTR')::NUMERIC),
          -- Reparto PAS
          'PASC', internal_vault.get_range10_mid((v_sec->>'PASC')::NUMERIC),
          'PASL', internal_vault.get_range10_mid((v_sec->>'PASL')::NUMERIC),
          'CRSS', internal_vault.get_range10_mid((v_sec->>'CRSS')::NUMERIC),
          'CTRP', internal_vault.get_range10_mid((v_sec->>'CTRP')::NUMERIC),
          'VISI', internal_vault.get_range10_mid((v_sec->>'VISI')::NUMERIC),
          'EFFT', internal_vault.get_range10_mid((v_sec->>'EFFT')::NUMERIC),
          -- Reparto ATT
          'FINA', internal_vault.get_range10_mid((v_sec->>'FINA')::NUMERIC),
          'PIAZ', internal_vault.get_range10_mid((v_sec->>'PIAZ')::NUMERIC),
          'PTIR', internal_vault.get_range10_mid((v_sec->>'PTIR')::NUMERIC),
          'TIRD', internal_vault.get_range10_mid((v_sec->>'TIRD')::NUMERIC),
          'TIRV', internal_vault.get_range10_mid((v_sec->>'TIRV')::NUMERIC),
          'DRBL', internal_vault.get_range10_mid((v_sec->>'DRBL')::NUMERIC),
          'TSTA', internal_vault.get_range10_mid((v_sec->>'TSTA')::NUMERIC),
          -- Reparto FIS
          'VELO', internal_vault.get_range10_mid((v_sec->>'VELO')::NUMERIC),
          'ACCL', internal_vault.get_range10_mid((v_sec->>'ACCL')::NUMERIC),
          'AGIL', internal_vault.get_range10_mid((v_sec->>'AGIL')::NUMERIC),
          'RESI', internal_vault.get_range10_mid((v_sec->>'RESI')::NUMERIC),
          'FRZA', internal_vault.get_range10_mid((v_sec->>'FRZA')::NUMERIC),
          'ELEV', internal_vault.get_range10_mid((v_sec->>'ELEV')::NUMERIC),
          'EQLB', internal_vault.get_range10_mid((v_sec->>'EQLB')::NUMERIC),
          'RIFL', internal_vault.get_range10_mid((v_sec->>'RIFL')::NUMERIC),
          -- Reparto POR
          'PREP', internal_vault.get_range10_mid((v_sec->>'PREP')::NUMERIC),
          'POSP', internal_vault.get_range10_mid((v_sec->>'POSP')::NUMERIC),
          'RINP', internal_vault.get_range10_mid((v_sec->>'RINP')::NUMERIC),
          'RIFP', internal_vault.get_range10_mid((v_sec->>'RIFP')::NUMERIC),
          'TUFP', internal_vault.get_range10_mid((v_sec->>'TUFP')::NUMERIC),
          -- Reparto CPZ & Freddezza
          'PNIZ', internal_vault.get_range10_mid((v_sec->>'PNIZ')::NUMERIC),
          'CRIG', internal_vault.get_range10_mid((v_sec->>'CRIG')::NUMERIC),
          'FRED', internal_vault.get_range10_mid((v_sec->>'FRED')::NUMERIC)
        );
      END IF;
    END IF;

    v_items := array_append(v_items, v_item);
  END LOOP;

  RETURN COALESCE(to_jsonb(v_items), '[]'::JSONB);
END;
$function$;
