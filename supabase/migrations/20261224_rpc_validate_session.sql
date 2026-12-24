-- ==============================================================================
-- LCSIM - Validazione sessione salvata in localStorage contro app_user
-- Rileva e invalida sessioni mock/obsolete (es. id numerici o username errati)
-- e restituisce i dati utente aggiornati se la sessione è valida.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.rpc_validate_session(
  p_user_id text,
  p_username text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user RECORD;
  v_team_id TEXT := NULL;
  v_team_name TEXT := NULL;
  v_team_abbr TEXT := NULL;
BEGIN
  IF p_user_id IS NULL
     OR p_username IS NULL
     OR TRIM(p_username) = ''
     OR TRIM(p_user_id) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'invalid_session'
    );
  END IF;

  SELECT *
  INTO v_user
  FROM public.app_user
  WHERE id = TRIM(p_user_id)::uuid
    AND LOWER(TRIM(username)) = LOWER(TRIM(p_username));

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'user_not_found'
    );
  END IF;

  IF v_user.team_id IS NOT NULL AND TRIM(v_user.team_id) <> '' THEN
    SELECT "TEAM_ID", "NAME", COALESCE("NAME_ABBR", "NAME")
    INTO v_team_id, v_team_name, v_team_abbr
    FROM public.an_team
    WHERE "TEAM_ID" = v_user.team_id;

    IF v_team_id IS NULL THEN
      v_team_id := v_user.team_id;
      v_team_name := v_user.team_id;
      v_team_abbr := v_user.team_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'name', v_user.name,
      'team', v_team_id,
      'teamFullName', v_team_name,
      'teamAbbr', v_team_abbr,
      'isAdmin', COALESCE(v_user.is_admin, false)
    )
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.rpc_validate_session(text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
