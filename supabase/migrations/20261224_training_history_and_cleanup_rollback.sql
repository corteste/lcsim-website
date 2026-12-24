-- ==============================================================================
-- ROLLBACK: Ripristina il comportamento precedente di rpc_admin_confirm_all_trainings
-- Nota: i dati in public.an_player_training_history vengono mantenuti intenzionalmente
-- per preservare lo storico applicato (non eseguire DROP TABLE automatico).
-- ==============================================================================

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
      "PREP" = LEAST(99, COALESCE("PREP", 0) + v_port),
      "POSP" = LEAST(99, COALESCE("POSP", 0) + v_port),
      "RINP" = LEAST(99, COALESCE("RINP", 0) + v_port),
      "RIFP" = LEAST(99, COALESCE("RIFP", 0) + v_porf),
      "TUFP" = LEAST(99, COALESCE("TUFP", 0) + v_porf),
      "CONT" = LEAST(99, COALESCE("CONT", 0) + v_diff),
      "SCIV" = LEAST(99, COALESCE("SCIV", 0) + v_diff),
      "MARC" = LEAST(99, COALESCE("MARC", 0) + v_difm),
      "AGGR" = LEAST(99, COALESCE("AGGR", 0) + v_difm),
      "INTR" = LEAST(99, COALESCE("INTR", 0) + v_difm),
      "PASC" = LEAST(99, COALESCE("PASC", 0) + v_cenp),
      "PASL" = LEAST(99, COALESCE("PASL", 0) + v_cenp),
      "CRSS" = LEAST(99, COALESCE("CRSS", 0) + v_cenp),
      "CTRP" = LEAST(99, COALESCE("CTRP", 0) + v_ceng),
      "VISI" = LEAST(99, COALESCE("VISI", 0) + v_ceng),
      "EFFT" = LEAST(99, COALESCE("EFFT", 0) + v_ceng),
      "PTIR" = LEAST(99, COALESCE("PTIR", 0) + v_attt),
      "TIRD" = LEAST(99, COALESCE("TIRD", 0) + v_attt),
      "TIRV" = LEAST(99, COALESCE("TIRV", 0) + v_attt),
      "DRBL" = LEAST(99, COALESCE("DRBL", 0) + v_attc),
      "PIAZ" = LEAST(99, COALESCE("PIAZ", 0) + v_attc),
      "FINA" = LEAST(99, COALESCE("FINA", 0) + v_attc),
      "ACCL" = LEAST(99, COALESCE("ACCL", 0) + v_fisv),
      "VELO" = LEAST(99, COALESCE("VELO", 0) + v_fisv),
      "AGIL" = LEAST(99, COALESCE("AGIL", 0) + v_fisv),
      "RESI" = LEAST(99, COALESCE("RESI", 0) + v_fisp),
      "EQLB" = LEAST(99, COALESCE("EQLB", 0) + v_fisp),
      "FRZA" = LEAST(99, COALESCE("FRZA", 0) + v_fisp),
      "TSTA" = LEAST(99, COALESCE("TSTA", 0) + v_fisr),
      "RIFL" = LEAST(99, COALESCE("RIFL", 0) + v_fisr),
      "ELEV" = LEAST(99, COALESCE("ELEV", 0) + v_fisr),
      "PNIZ" = LEAST(99, COALESCE("PNIZ", 0) + v_calc),
      "CRIG" = LEAST(99, COALESCE("CRIG", 0) + v_calc),
      "FRED" = LEAST(99, COALESCE("FRED", 0) + v_calc),
      "OVR" = COALESCE(v_tr.post_ovr, "OVR"),
      "POTN" = GREATEST(COALESCE(v_tr.post_ovr, "OVR"), COALESCE("POTN", 0)),
      "XP" = GREATEST(0, COALESCE("XP", 0) - COALESCE(v_tr.xp_cost, 0)),
      "MABI" = CASE WHEN v_sm IS NOT NULL THEN REPEAT('⭐', v_sm) ELSE "MABI" END,
      "PiedeDebole" = CASE WHEN v_wf IS NOT NULL THEN REPEAT('⭐', v_wf) ELSE "PiedeDebole" END,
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

GRANT EXECUTE ON FUNCTION public.rpc_admin_confirm_all_trainings(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
