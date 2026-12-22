-- ==============================================================================
-- LCSIM - Auto-avanzamento scadenze formazioni (league_deadlines) & invariante
-- singola giornata attiva
-- 1. Sblocca subito la Stagione 11 Giornata 1 (disattiva Supercoppa week = 0)
-- 2. Impone un solo record is_active = true (trigger + unique partial index)
-- 3. Aggiunge RPC public.sync_active_deadline per avanzare alla giornata
--    successiva quando tutte le partite della giornata attiva sono concluse
--    (standings_processed = true e unlock_at scaduto/null)
-- 4. Aggancia sync_active_deadline alla fine di refresh_standings_for_season
-- 5. Pianifica pg_cron ogni 15 minuti per sincronizzazione automatica
-- ==============================================================================

-- 1. Pulizia immediata dati live: sola Giornata 1 S11 attiva
UPDATE public.league_deadlines
SET is_active = false, updated_at = NOW()
WHERE is_active = true
  AND NOT (stag = 11 AND week = 1);

UPDATE public.league_deadlines
SET is_active = true, updated_at = NOW()
WHERE stag = 11 AND week = 1;

-- 2. Invariante singola giornata attiva (trigger + unique partial index)
CREATE OR REPLACE FUNCTION public.trg_league_deadlines_single_active()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.is_active IS TRUE THEN
    IF TG_OP = 'INSERT' THEN
      UPDATE public.league_deadlines
      SET is_active = false, updated_at = NOW()
      WHERE is_active = true
        AND NOT (stag = NEW.stag AND week = NEW.week);
    ELSE
      UPDATE public.league_deadlines
      SET is_active = false, updated_at = NOW()
      WHERE is_active = true
        AND id <> NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE TRIGGER trg_league_deadlines_single_active
  BEFORE INSERT OR UPDATE OF is_active
  ON public.league_deadlines
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_league_deadlines_single_active();

CREATE UNIQUE INDEX IF NOT EXISTS uq_league_deadlines_single_active
  ON public.league_deadlines (is_active)
  WHERE (is_active = true);

-- 3. RPC auto-avanzamento scadenza attiva
CREATE OR REPLACE FUNCTION public.sync_active_deadline(
  p_stag integer DEFAULT NULL::integer,
  p_sync_standings boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_active RECORD;
  v_total_matches integer := 0;
  v_unfinished_matches integer := 0;
  v_next_week integer;
  v_next_first_date date;
  v_default_deadline timestamptz;
  v_manual_next_week integer;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('sync_active_deadline_' || COALESCE(p_stag::text, 'all'))) THEN
    RETURN jsonb_build_object('advanced', false, 'reason', 'locked');
  END IF;

  IF p_sync_standings THEN
    PERFORM public.sync_unlocked_standings(p_stag);
  END IF;

  SELECT *
  INTO v_active
  FROM public.league_deadlines
  WHERE is_active = true
    AND (p_stag IS NULL OR stag = p_stag)
  ORDER BY stag DESC, week DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('advanced', false, 'reason', 'no_active_deadline');
  END IF;

  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (
      WHERE COALESCE(standings_processed, false) = false
         OR (unlock_at IS NOT NULL AND unlock_at > NOW())
    )::int
  INTO v_total_matches, v_unfinished_matches
  FROM public.an_schedule
  WHERE stag = v_active.stag
    AND week = v_active.week;

  IF v_total_matches = 0 OR v_unfinished_matches > 0 THEN
    RETURN jsonb_build_object(
      'advanced', false,
      'reason', 'matchday_not_finished',
      'stag', v_active.stag,
      'active_week', v_active.week,
      'total_matches', v_total_matches,
      'unfinished_matches', v_unfinished_matches
    );
  END IF;

  SELECT s.week, MIN(s.date)
  INTO v_next_week, v_next_first_date
  FROM public.an_schedule s
  WHERE s.stag = v_active.stag
    AND s.week > v_active.week
  GROUP BY s.week
  HAVING BOOL_OR(
    COALESCE(s.standings_processed, false) = false
    OR (s.unlock_at IS NOT NULL AND s.unlock_at > NOW())
  )
  ORDER BY s.week ASC
  LIMIT 1;

  IF v_next_week IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.league_deadlines
      WHERE stag = v_active.stag
        AND week = v_next_week
    ) THEN
      UPDATE public.league_deadlines
      SET is_active = true, updated_at = NOW()
      WHERE stag = v_active.stag
        AND week = v_next_week;
    ELSE
      v_default_deadline := ((((COALESCE(v_next_first_date, CURRENT_DATE + 6) - INTERVAL '3 days')::date)::text) || ' 23:59:00')::timestamp AT TIME ZONE 'Europe/Rome';

      INSERT INTO public.league_deadlines (
        stag,
        week,
        deadline,
        is_active,
        is_force_closed,
        description,
        updated_at
      ) VALUES (
        v_active.stag,
        v_next_week,
        v_default_deadline,
        true,
        false,
        CASE
          WHEN v_next_week = 0 THEN 'Supercoppa'
          ELSE 'Giornata ' || v_next_week::text
        END,
        NOW()
      );
    END IF;

    RETURN jsonb_build_object(
      'advanced', true,
      'stag', v_active.stag,
      'previous_week', v_active.week,
      'active_week', v_next_week
    );
  END IF;

  -- Nessuna giornata incompleta in an_schedule: verifica se esiste una deadline futura creata manualmente
  SELECT week
  INTO v_manual_next_week
  FROM public.league_deadlines
  WHERE stag = v_active.stag
    AND week > v_active.week
    AND deadline > NOW()
  ORDER BY week ASC
  LIMIT 1;

  IF v_manual_next_week IS NOT NULL THEN
    UPDATE public.league_deadlines
    SET is_active = true, updated_at = NOW()
    WHERE stag = v_active.stag
      AND week = v_manual_next_week;

    RETURN jsonb_build_object(
      'advanced', true,
      'stag', v_active.stag,
      'previous_week', v_active.week,
      'active_week', v_manual_next_week
    );
  END IF;

  UPDATE public.league_deadlines
  SET is_active = false, updated_at = NOW()
  WHERE id = v_active.id;

  RETURN jsonb_build_object(
    'advanced', true,
    'stag', v_active.stag,
    'previous_week', v_active.week,
    'active_week', NULL,
    'reason', 'season_completed'
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.sync_active_deadline(integer, boolean) TO anon, authenticated, service_role;

-- 4. Aggancio in public.refresh_standings_for_season
CREATE OR REPLACE FUNCTION public.refresh_standings_for_season(p_stag integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  WITH match_pairs AS (
    SELECT
      s.stag, s.week, s.home, s.away, s.is_neutral,
      h."GOL" AS home_goals, a."GOL" AS away_goals
    FROM public.an_schedule s
    JOIN public.as_team_stat h ON h."STAG" = s.stag AND h."WEEK" = s.week AND h."ID" = s.home
    JOIN public.as_team_stat a ON a."STAG" = s.stag AND a."WEEK" = s.week AND a."ID" = s.away
    WHERE s.stag = p_stag
      AND (s.unlock_at IS NULL OR s.unlock_at <= NOW())
      -- Esclude la Supercoppa (week = 0) e i turni di Playoff / Post-Season
      AND s.week >= 1
      AND ((s.stag >= 11 AND s.week <= 11) OR (s.stag <= 10 AND s.week <= 9))
  ),
  team_matches AS (
    SELECT
      stag, home AS team,
      CASE WHEN COALESCE(is_neutral, false) = false THEN 1 ELSE 0 END AS played_at_home,
      home_goals AS gf, away_goals AS ga,
      CASE WHEN home_goals > away_goals THEN 3 WHEN home_goals = away_goals THEN 1 ELSE 0 END AS pts,
      CASE WHEN home_goals > away_goals THEN 1 ELSE 0 END AS w,
      CASE WHEN home_goals = away_goals THEN 1 ELSE 0 END AS d,
      CASE WHEN home_goals < away_goals THEN 1 ELSE 0 END AS l
    FROM match_pairs
    UNION ALL
    SELECT
      stag, away AS team, 0 AS played_at_home,
      away_goals AS gf, home_goals AS ga,
      CASE WHEN away_goals > home_goals THEN 3 WHEN away_goals = home_goals THEN 1 ELSE 0 END AS pts,
      CASE WHEN away_goals > home_goals THEN 1 ELSE 0 END AS w,
      CASE WHEN away_goals = home_goals THEN 1 ELSE 0 END AS d,
      CASE WHEN away_goals < home_goals THEN 1 ELSE 0 END AS l
    FROM match_pairs
  ),
  season_teams AS (
    SELECT DISTINCT home AS team FROM public.an_schedule WHERE stag = p_stag AND week >= 1
    UNION
    SELECT DISTINCT away AS team FROM public.an_schedule WHERE stag = p_stag AND week >= 1
  ),
  aggregated AS (
    SELECT
      st.team,
      COALESCE(COUNT(tm.team), 0)::int AS games_played,
      COALESCE(SUM(tm.w), 0)::int AS win,
      COALESCE(SUM(tm.d), 0)::int AS draws,
      COALESCE(SUM(tm.l), 0)::int AS loss,
      COALESCE(SUM(tm.gf), 0)::bigint AS goal_made,
      COALESCE(SUM(tm.ga), 0)::bigint AS goal_conceded,
      (COALESCE(SUM(tm.gf), 0) - COALESCE(SUM(tm.ga), 0))::bigint AS goal_difference,
      COALESCE(SUM(tm.played_at_home), 0)::int AS played_at_home,
      COALESCE(SUM(tm.pts), 0)::int AS points,
      p_stag::int AS stag,
      NOW() AS modification_date
    FROM season_teams st
    LEFT JOIN team_matches tm ON tm.team = st.team
    GROUP BY st.team
  )
  INSERT INTO public.an_standings (
    team, games_played, win, draws, loss,
    goal_made, goal_conceded, goal_difference,
    played_at_home, points, stag, modification_date
  )
  SELECT
    team, games_played, win, draws, loss,
    goal_made, goal_conceded, goal_difference,
    played_at_home, points, stag, modification_date
  FROM aggregated
  ON CONFLICT (team, stag) DO UPDATE SET
    games_played = EXCLUDED.games_played,
    win = EXCLUDED.win,
    draws = EXCLUDED.draws,
    loss = EXCLUDED.loss,
    goal_made = EXCLUDED.goal_made,
    goal_conceded = EXCLUDED.goal_conceded,
    goal_difference = EXCLUDED.goal_difference,
    played_at_home = EXCLUDED.played_at_home,
    points = EXCLUDED.points,
    modification_date = EXCLUDED.modification_date;

  -- Aggiorna standings_processed solo per le partite sbloccate che hanno i tabellini
  UPDATE public.an_schedule s
  SET standings_processed = true
  WHERE s.stag = p_stag
    AND standings_processed = false
    AND (s.unlock_at IS NULL OR s.unlock_at <= NOW())
    AND EXISTS (SELECT 1 FROM public.as_team_stat WHERE "STAG" = s.stag AND "WEEK" = s.week AND "ID" = s.home)
    AND EXISTS (SELECT 1 FROM public.as_team_stat WHERE "STAG" = s.stag AND "WEEK" = s.week AND "ID" = s.away);

  -- Se una partita con tabellini è ancora sotto embargo (unlock_at > NOW()), standings_processed resta false
  UPDATE public.an_schedule s
  SET standings_processed = false
  WHERE s.stag = p_stag
    AND (s.unlock_at IS NOT NULL AND s.unlock_at > NOW());

  -- Avanza automaticamente la scadenza formazioni se la giornata attiva è terminata
  PERFORM public.sync_active_deadline(p_stag, false);
END;
$function$;

-- 5. Cron job ogni 15 minuti per avanzare automaticamente le scadenze
SELECT cron.schedule(
  'lcsim-sync-active-deadline',
  '*/15 * * * *',
  $$SELECT public.sync_active_deadline(NULL, true);$$
);

NOTIFY pgrst, 'reload schema';
