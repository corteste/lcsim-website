-- ==============================================================================
-- LCSIM Migration: Fix rookie secondary positions & sync NULL -> -1 to ea_player_db
-- File: supabase/migrations/20261217_fix_rookie_secondary_positions.sql
-- ==============================================================================

BEGIN;

-- 1. Update recompute_ea_player_from_an_and_training so clearing PreferredPosition2
--    resets ea_player_db.preferredposition2 back to -1 instead of retaining old values.
CREATE OR REPLACE FUNCTION public.recompute_ea_player_from_an_and_training(p_player_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    v_an RECORD;
    v_tr RECORD;
    v_inc JSONB := '{}'::JSONB;
    v_spec JSONB := NULL;
    v_port BIGINT := 0;
    v_porf BIGINT := 0;
    v_diff BIGINT := 0;
    v_difm BIGINT := 0;
    v_cenp BIGINT := 0;
    v_ceng BIGINT := 0;
    v_attt BIGINT := 0;
    v_attc BIGINT := 0;
    v_fisv BIGINT := 0;
    v_fisp BIGINT := 0;
    v_fisr BIGINT := 0;
    v_calc BIGINT := 0;
    v_silver_str TEXT;
    v_gold_str TEXT;
    v_posiz TEXT;
    v_pos2 TEXT;
    v_role1 TEXT;
    v_role2 TEXT;
    v_role3 TEXT;
    v_skill_moves BIGINT := NULL;
    v_weak_foot BIGINT := NULL;
BEGIN
    SELECT * INTO v_an FROM public.an_player WHERE "ID" = p_player_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    -- Valori di default da an_player
    v_posiz := v_an."Posiz";
    v_pos2 := v_an."PreferredPosition2";
    v_role1 := v_an."Role1";
    v_role2 := v_an."Role2";
    v_role3 := v_an."Role3";
    v_silver_str := CONCAT_WS(', ', NULLIF(TRIM(COALESCE(v_an."Trait1", '')), ''), NULLIF(TRIM(COALESCE(v_an."Trait2", '')), ''));
    v_gold_str   := CONCAT_WS(', ', NULLIF(TRIM(COALESCE(v_an."IconTrait1", '')), ''), NULLIF(TRIM(COALESCE(v_an."IconTrait2", '')), ''));

    -- Applica aumenti e specializzazioni SOLO se l'allenamento è stato CONFERMATO dall'Admin (status = 'confirmed')
    SELECT * INTO v_tr FROM public.an_player_training WHERE "PlayerID" = p_player_id AND status = 'confirmed';
    IF FOUND AND v_tr.increases IS NOT NULL THEN
        v_inc := v_tr.increases::JSONB;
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

        IF v_inc ? 'skill_moves' AND (v_inc->>'skill_moves')::INT BETWEEN 1 AND 5 THEN
            v_skill_moves := GREATEST(0, LEAST(4, (v_inc->>'skill_moves')::BIGINT - 1));
        END IF;

        IF v_inc ? 'weak_foot' AND (v_inc->>'weak_foot')::INT BETWEEN 1 AND 5 THEN
            v_weak_foot := GREATEST(1, LEAST(5, (v_inc->>'weak_foot')::BIGINT));
        END IF;

        IF v_inc ? 'specializations' AND v_inc->'specializations' IS NOT NULL THEN
            v_spec := v_inc->'specializations';
            IF v_spec->>'posiz' IS NOT NULL AND TRIM(v_spec->>'posiz') <> '' THEN
                v_posiz := TRIM(v_spec->>'posiz');
            END IF;
            IF v_spec ? 'preferred_position_2' THEN
                v_pos2 := NULLIF(TRIM(v_spec->>'preferred_position_2'), '');
            END IF;
            IF v_spec ? 'role1' THEN
                v_role1 := NULLIF(TRIM(v_spec->>'role1'), '');
            END IF;
            IF v_spec ? 'role2' THEN
                v_role2 := NULLIF(TRIM(v_spec->>'role2'), '');
            END IF;
            IF v_spec ? 'role3' THEN
                v_role3 := NULLIF(TRIM(v_spec->>'role3'), '');
            END IF;
            IF v_spec ? 'silver_traits' THEN
                v_silver_str := NULLIF(TRIM(v_spec->>'silver_traits'), '');
            END IF;
            IF v_spec ? 'gold_traits' THEN
                v_gold_str := NULLIF(TRIM(v_spec->>'gold_traits'), '');
            END IF;
        END IF;
    END IF;

    UPDATE public.ea_player_db
    SET
        birthdate = COALESCE(v_an."DOB", birthdate),
        height = COALESCE(v_an."Altezza", height),
        weight = COALESCE(v_an."Peso", weight),
        preferredposition1 = COALESCE(public.encode_ea_position(v_posiz), preferredposition1),
        preferredposition2 = COALESCE(public.encode_ea_position(v_pos2), -1),
        role1 = CASE WHEN v_role1 IS NOT NULL THEN public.encode_ea_role(v_role1, v_posiz) ELSE 0 END,
        role2 = CASE WHEN v_role2 IS NOT NULL THEN public.encode_ea_role(v_role2, v_posiz) ELSE 0 END,
        role3 = CASE WHEN v_role3 IS NOT NULL THEN public.encode_ea_role(v_role3, COALESCE(v_pos2, v_posiz)) ELSE role3 END,
        skillmoves = COALESCE(v_skill_moves, skillmoves),
        weakfootabilitytypecode = COALESCE(v_weak_foot, weakfootabilitytypecode),
        trait1 = public.encode_ea_trait1(v_silver_str),
        trait2 = public.encode_ea_trait2(v_silver_str),
        icontrait1 = public.encode_ea_trait1(v_gold_str),
        icontrait2 = public.encode_ea_trait2(v_gold_str),
        overallrating = COALESCE(v_tr.post_ovr, v_an."OVR", overallrating),
        potential = GREATEST(COALESCE(v_tr.post_ovr, v_an."OVR", overallrating), COALESCE(v_an."POTN", potential)),
        bodytypecode = COALESCE(v_an."BodyType", bodytypecode),
        emotion = COALESCE(v_an."Emotion", emotion),
        -- PORT (PREP, POSP, RINP)
        gkhandling = LEAST(99, COALESCE(v_an."PREP", gkhandling) + v_port),
        gkpositioning = LEAST(99, COALESCE(v_an."POSP", gkpositioning) + v_port),
        gkkicking = LEAST(99, COALESCE(v_an."RINP", gkkicking) + v_port),
        -- PORF (RIFP, TUFP)
        gkreflexes = LEAST(99, COALESCE(v_an."RIFP", gkreflexes) + v_porf),
        gkdiving = LEAST(99, COALESCE(v_an."TUFP", gkdiving) + v_porf),
        -- DIFF (CONT, SCIV)
        standingtackle = LEAST(99, COALESCE(v_an."CONT", standingtackle) + v_diff),
        slidingtackle = LEAST(99, COALESCE(v_an."SCIV", slidingtackle) + v_diff),
        -- DIFM (MARC, AGGR, INTR)
        defensiveawareness = LEAST(99, COALESCE(v_an."MARC", defensiveawareness) + v_difm),
        aggression = LEAST(99, COALESCE(v_an."AGGR", aggression) + v_difm),
        interceptions = LEAST(99, COALESCE(v_an."INTR", interceptions) + v_difm),
        -- CENP (PASC, PASL, CRSS)
        shortpassing = LEAST(99, COALESCE(v_an."PASC", shortpassing) + v_cenp),
        longpassing = LEAST(99, COALESCE(v_an."PASL", longpassing) + v_cenp),
        crossing = LEAST(99, COALESCE(v_an."CRSS", crossing) + v_cenp),
        -- CENG (CTRP, VISI, EFFT)
        ballcontrol = LEAST(99, COALESCE(v_an."CTRP", ballcontrol) + v_ceng),
        vision = LEAST(99, COALESCE(v_an."VISI", vision) + v_ceng),
        curve = LEAST(99, COALESCE(v_an."EFFT", curve) + v_ceng),
        -- ATTT (PTIR, TIRD, TIRV)
        shotpower = LEAST(99, COALESCE(v_an."PTIR", shotpower) + v_attt),
        longshots = LEAST(99, COALESCE(v_an."TIRD", longshots) + v_attt),
        volleys = LEAST(99, COALESCE(v_an."TIRV", volleys) + v_attt),
        -- ATTC (DRBL, PIAZ, FINA)
        dribbling = LEAST(99, COALESCE(v_an."DRBL", dribbling) + v_attc),
        positioning = LEAST(99, COALESCE(v_an."PIAZ", positioning) + v_attc),
        finishing = LEAST(99, COALESCE(v_an."FINA", finishing) + v_attc),
        -- FISV (ACCL, VELO, AGIL)
        acceleration = LEAST(99, COALESCE(v_an."ACCL", acceleration) + v_fisv),
        sprintspeed = LEAST(99, COALESCE(v_an."VELO", sprintspeed) + v_fisv),
        agility = LEAST(99, COALESCE(v_an."AGIL", agility) + v_fisv),
        -- FISP (RESI, EQLB, FRZA)
        stamina = LEAST(99, COALESCE(v_an."RESI", stamina) + v_fisp),
        balance = LEAST(99, COALESCE(v_an."EQLB", balance) + v_fisp),
        strength = LEAST(99, COALESCE(v_an."FRZA", strength) + v_fisp),
        -- FISR (TSTA, RIFL, ELEV)
        headingaccuracy = LEAST(99, COALESCE(v_an."TSTA", headingaccuracy) + v_fisr),
        reactions = LEAST(99, COALESCE(v_an."RIFL", reactions) + v_fisr),
        jumping = LEAST(99, COALESCE(v_an."ELEV", jumping) + v_fisr),
        -- CALC (PNIZ, CRIG, FRED)
        freekickaccuracy = LEAST(99, COALESCE(v_an."PNIZ", freekickaccuracy) + v_calc),
        penalties = LEAST(99, COALESCE(v_an."CRIG", penalties) + v_calc),
        composure = LEAST(99, COALESCE(v_an."FRED", composure) + v_calc),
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
$$;

-- 2. Clean public.an_rookie (plaintext columns + encrypted_data JSONB payload)
DO $$
DECLARE
    v_key TEXT;
    v_rec RECORD;
    v_sec JSONB;
    v_raw_p2 TEXT;
    v_raw_p3 TEXT;
    v_raw_p4 TEXT;
    v_p2 TEXT;
    v_p3 TEXT;
    v_p4 TEXT;
BEGIN
    SELECT vault_passphrase INTO v_key FROM internal_vault.rookie_key WHERE id = 1;
    IF v_key IS NULL THEN
        RAISE EXCEPTION 'Rookie vault passphrase not found in internal_vault.rookie_key';
    END IF;

    FOR v_rec IN
        SELECT "ID", encrypted_data
        FROM public.an_rookie
        WHERE encrypted_data IS NOT NULL
    LOOP
        v_sec := extensions.pgp_sym_decrypt(v_rec.encrypted_data, v_key)::jsonb;

        v_raw_p2 := v_sec->'fullEaRow'->>'preferredposition2';
        v_raw_p3 := v_sec->'fullEaRow'->>'preferredposition3';
        v_raw_p4 := v_sec->'fullEaRow'->>'preferredposition4';

        v_p2 := CASE
            WHEN v_raw_p2 ~ '^-?\d+$' THEN public.decode_ea_position(v_raw_p2::BIGINT)
            ELSE NULL
        END;
        v_p3 := CASE
            WHEN v_raw_p3 ~ '^-?\d+$' THEN public.decode_ea_position(v_raw_p3::BIGINT)
            ELSE NULL
        END;
        v_p4 := CASE
            WHEN v_raw_p4 ~ '^-?\d+$' THEN public.decode_ea_position(v_raw_p4::BIGINT)
            ELSE NULL
        END;

        v_sec := v_sec || jsonb_build_object(
            'PreferredPosition2', v_p2,
            'PreferredPosition3', v_p3,
            'PreferredPosition4', v_p4
        );

        UPDATE public.an_rookie
        SET
            "PreferredPosition2" = v_p2,
            "PreferredPosition3" = v_p3,
            "PreferredPosition4" = v_p4,
            encrypted_data = extensions.pgp_sym_encrypt(v_sec::text, v_key)
        WHERE "ID" = v_rec."ID";
    END LOOP;
END $$;

-- 3. Clean public.an_player from cleaned public.an_rookie
--    trg_sync_an_to_ea_player automatically resets ea_player_db.preferredposition2 to -1.
UPDATE public.an_player p
SET
    "PreferredPosition2" = r."PreferredPosition2",
    "PreferredPosition3" = r."PreferredPosition3",
    "PreferredPosition4" = r."PreferredPosition4"
FROM public.an_rookie r
WHERE p."ID" = r."ID"
  AND (
    p."PreferredPosition2" IS DISTINCT FROM r."PreferredPosition2"
    OR p."PreferredPosition3" IS DISTINCT FROM r."PreferredPosition3"
    OR p."PreferredPosition4" IS DISTINCT FROM r."PreferredPosition4"
  );

-- 4. Safety sync for any undrafted rookie in public.ea_player_db
UPDATE public.ea_player_db e
SET
    preferredposition2 = COALESCE(public.encode_ea_position(r."PreferredPosition2"), -1),
    preferredposition3 = COALESCE(public.encode_ea_position(r."PreferredPosition3"), -1),
    preferredposition4 = COALESCE(public.encode_ea_position(r."PreferredPosition4"), -1)
FROM public.an_rookie r
WHERE e.playerid = r."ID"
  AND NOT EXISTS (SELECT 1 FROM public.an_player p WHERE p."ID" = r."ID")
  AND (
    e.preferredposition2 IS DISTINCT FROM COALESCE(public.encode_ea_position(r."PreferredPosition2"), -1)
    OR e.preferredposition3 IS DISTINCT FROM COALESCE(public.encode_ea_position(r."PreferredPosition3"), -1)
    OR e.preferredposition4 IS DISTINCT FROM COALESCE(public.encode_ea_position(r."PreferredPosition4"), -1)
  );

COMMIT;
