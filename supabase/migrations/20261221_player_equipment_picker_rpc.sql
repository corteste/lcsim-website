-- ==============================================================================
-- LCSIM - Scarpe e Guanti Visual Picker (Addendum Sezione 5)
-- 1. rpc_get_equipment_image_codes(): elenco ordinato dei codici PNG su Storage
--    (game-templates/images/shoes/{code}.png e images/gloves/{code}.png)
-- 2. rpc_update_player_kit(): salvataggio sicuro del kit calciatore con:
--    - controllo permessi su app_user (Admin o manager proprietario della squadra)
--    - validazione univocità numero di maglia (1-99) nella squadra
--    - regola lato DB: GKGloves forzato a 0 per calciatori non-POR
--    - sync garantito su public.ea_player_db (shoetypecode, gkglovetypecode, ecc.)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.rpc_get_equipment_image_codes()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'storage'
AS $function$
  SELECT jsonb_build_object(
    'shoes', COALESCE(
      (
        SELECT jsonb_agg(code ORDER BY code)
        FROM (
          SELECT (regexp_match(name, '^images/shoes/([0-9]+)\.png$'))[1]::integer AS code
          FROM storage.objects
          WHERE bucket_id = 'game-templates'
            AND name ~ '^images/shoes/[0-9]+\.png$'
        ) s
      ),
      '[]'::jsonb
    ),
    'gloves', COALESCE(
      (
        SELECT jsonb_agg(code ORDER BY code)
        FROM (
          SELECT (regexp_match(name, '^images/gloves/([0-9]+)\.png$'))[1]::integer AS code
          FROM storage.objects
          WHERE bucket_id = 'game-templates'
            AND name ~ '^images/gloves/[0-9]+\.png$'
        ) g
      ),
      '[]'::jsonb
    )
  );
$function$;

REVOKE ALL ON FUNCTION public.rpc_get_equipment_image_codes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_get_equipment_image_codes() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rpc_update_player_kit(
  p_player_id bigint,
  p_acting_username text,
  p_numero_maglia integer DEFAULT NULL,
  p_jersey_style integer DEFAULT 0,
  p_jersey_fit integer DEFAULT 0,
  p_sleeve_length integer DEFAULT 0,
  p_seasonal_jersey integer DEFAULT 0,
  p_sock_length integer DEFAULT 0,
  p_shoe integer DEFAULT 0,
  p_gk_gloves integer DEFAULT 0,
  p_accessory1 integer DEFAULT 0,
  p_colour integer DEFAULT 0,
  p_accessory2 integer DEFAULT 0,
  p_colour_1 integer DEFAULT 0,
  p_accessory3 integer DEFAULT 0,
  p_colour_2 integer DEFAULT 0,
  p_accessory4 integer DEFAULT 0,
  p_colour_3 integer DEFAULT 0
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user RECORD;
  v_player RECORD;
  v_conflict RECORD;
  v_player_team TEXT;
  v_user_team TEXT;
  v_shoe BIGINT;
  v_gloves BIGINT;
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

  SELECT * INTO v_player
  FROM public.an_player
  WHERE "ID" = p_player_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Calciatore non trovato.');
  END IF;

  v_player_team := UPPER(TRIM(COALESCE(v_player."Squadra", '')));
  v_user_team := UPPER(TRIM(COALESCE(v_user.team_id, '')));

  IF NOT COALESCE(v_user.is_admin, false) AND (v_user_team = '' OR v_user_team <> v_player_team) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Non hai i permessi per modificare il kit di questo calciatore.'
    );
  END IF;

  -- Validazione numero di maglia (univoco 1-99 nella squadra)
  IF p_numero_maglia IS NOT NULL THEN
    IF p_numero_maglia < 1 OR p_numero_maglia > 99 THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Il numero di maglia deve essere compreso tra 1 e 99.'
      );
    END IF;

    IF v_player_team <> '' THEN
      SELECT "ID", "Nome", "Cognome" INTO v_conflict
      FROM public.an_player
      WHERE "ID" <> p_player_id
        AND UPPER(TRIM(COALESCE("Squadra", ''))) = v_player_team
        AND "NumeroMaglia" = p_numero_maglia
      LIMIT 1;

      IF FOUND THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', format(
            'Il numero #%s è già occupato da %s %s.',
            p_numero_maglia,
            COALESCE(v_conflict."Nome", ''),
            COALESCE(v_conflict."Cognome", '')
          )
        );
      END IF;
    END IF;
  END IF;

  v_shoe := GREATEST(0, COALESCE(p_shoe, 0))::BIGINT;
  v_gloves := CASE
    WHEN UPPER(TRIM(COALESCE(v_player."Posiz", ''))) = 'POR'
      THEN GREATEST(0, COALESCE(p_gk_gloves, 0))::BIGINT
    ELSE 0::BIGINT
  END;

  UPDATE public.an_player
  SET
    "NumeroMaglia" = p_numero_maglia,
    "JerseyStyle" = GREATEST(0, COALESCE(p_jersey_style, 0))::BIGINT,
    "JerseyFit" = GREATEST(0, COALESCE(p_jersey_fit, 0))::BIGINT,
    "SleeveLength" = GREATEST(0, COALESCE(p_sleeve_length, 0))::BIGINT,
    "SeasonalJersey" = GREATEST(0, COALESCE(p_seasonal_jersey, 0))::BIGINT,
    "SockLength" = GREATEST(0, COALESCE(p_sock_length, 0))::BIGINT,
    "Shoe" = v_shoe,
    "GKGloves" = v_gloves,
    "Accessory1" = GREATEST(0, COALESCE(p_accessory1, 0))::BIGINT,
    "Colour" = GREATEST(0, COALESCE(p_colour, 0))::BIGINT,
    "Accessory2" = GREATEST(0, COALESCE(p_accessory2, 0))::BIGINT,
    "Colour_1" = GREATEST(0, COALESCE(p_colour_1, 0))::BIGINT,
    "Accessory3" = GREATEST(0, COALESCE(p_accessory3, 0))::BIGINT,
    "Colour_2" = GREATEST(0, COALESCE(p_colour_2, 0))::BIGINT,
    "Accessory4" = GREATEST(0, COALESCE(p_accessory4, 0))::BIGINT,
    "Colour_3" = GREATEST(0, COALESCE(p_colour_3, 0))::BIGINT
  WHERE "ID" = p_player_id;

  -- Sync garantito verso ea_player_db (export DB_NEW.txt / TSV a 137 colonne)
  PERFORM public.recompute_ea_player_from_an_and_training(p_player_id);

  RETURN jsonb_build_object(
    'success', true,
    'player_id', p_player_id,
    'shoe', v_shoe,
    'gk_gloves', v_gloves
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_update_player_kit(
  bigint, text, integer, integer, integer, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, integer, integer
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_update_player_kit(
  bigint, text, integer, integer, integer, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, integer, integer
) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
