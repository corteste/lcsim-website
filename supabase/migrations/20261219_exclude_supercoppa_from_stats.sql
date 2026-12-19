-- ==============================================================================
-- LCSIM - Esclusione Supercoppa (week = 0) da Classifica, Statistiche e Viste
--         + allineamento embargo (unlock_at <= NOW()) sulle viste di riepilogo
-- ==============================================================================

-- 1. refresh_standings_for_season: esclude week = 0 dal calcolo classifica e da season_teams,
--    lasciando invariato l'aggiornamento di standings_processed su an_schedule.
CREATE OR REPLACE FUNCTION public.refresh_standings_for_season(p_stag integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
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
END;
$function$;

-- 2. player_stats_avg_by_season: esclude Supercoppa (WEEK = 0)
CREATE OR REPLACE FUNCTION public.player_stats_avg_by_season(p_stag smallint)
 RETURNS TABLE("ID" bigint, matches_played bigint, avg_voto double precision, avg_minuti double precision, avg_gol double precision, avg_agol double precision, avg_asst double precision, avg_tiri_in double precision, avg_tiri_tot double precision, avg_pass_si double precision, avg_pass_tot double precision, avg_drib_si double precision, avg_drib_tot double precision, avg_cros_si double precision, avg_cros_tot double precision, avg_ctrs_si double precision, avg_ctrs_tot double precision, avg_falli double precision, avg_para double precision, avg_gsub double precision, avg_gialli double precision, avg_rossi double precision, avg_fgioco double precision)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT
    "ID",
    COUNT(*)::bigint AS matches_played,
    AVG("VOTO")::double precision,
    AVG("MINUTI")::double precision,
    AVG("GOL")::double precision,
    AVG("AGOL")::double precision,
    AVG("ASST")::double precision,
    AVG("TIRI_IN")::double precision,
    AVG("TIRI_TOT")::double precision,
    AVG("PASS_SI")::double precision,
    AVG("PASS_TOT")::double precision,
    AVG("DRIB_SI")::double precision,
    AVG("DRIB_TOT")::double precision,
    AVG("CROS_SI")::double precision,
    AVG("CROS_TOT")::double precision,
    AVG("CTRS_SI")::double precision,
    AVG("CTRS_TOT")::double precision,
    AVG("FALLI")::double precision,
    AVG("PARA")::double precision,
    AVG("GSUB")::double precision,
    AVG("GIALLI")::double precision,
    AVG("ROSSI")::double precision,
    AVG("FGIOCO")::double precision
  FROM public.view_player_stats
  WHERE "STAG" = p_stag
    AND view_player_stats."WEEK" > 0
    AND view_player_stats."MINUTI" > 0
  GROUP BY "ID"
  ORDER BY "ID";
$function$;

-- 3. player_stats_sum_by_season: esclude Supercoppa (WEEK = 0)
CREATE OR REPLACE FUNCTION public.player_stats_sum_by_season(p_stag smallint)
 RETURNS TABLE("ID" bigint, matches_played bigint, sum_voto double precision, sum_minuti double precision, sum_gol double precision, sum_agol double precision, sum_asst double precision, sum_tiri_in double precision, sum_tiri_tot double precision, sum_pass_si double precision, sum_pass_tot double precision, sum_drib_si double precision, sum_drib_tot double precision, sum_cros_si double precision, sum_cros_tot double precision, sum_ctrs_si double precision, sum_ctrs_tot double precision, sum_falli double precision, sum_para double precision, sum_gsub double precision, sum_gialli double precision, sum_rossi double precision, sum_fgioco double precision)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT
    "ID",
    COUNT(*)::bigint AS matches_played,
    SUM("VOTO")::double precision,
    SUM("MINUTI")::double precision,
    SUM("GOL")::double precision,
    SUM("AGOL")::double precision,
    SUM("ASST")::double precision,
    SUM("TIRI_IN")::double precision,
    SUM("TIRI_TOT")::double precision,
    SUM("PASS_SI")::double precision,
    SUM("PASS_TOT")::double precision,
    SUM("DRIB_SI")::double precision,
    SUM("DRIB_TOT")::double precision,
    SUM("CROS_SI")::double precision,
    SUM("CROS_TOT")::double precision,
    SUM("CTRS_SI")::double precision,
    SUM("CTRS_TOT")::double precision,
    SUM("FALLI")::double precision,
    SUM("PARA")::double precision,
    SUM("GSUB")::double precision,
    SUM("GIALLI")::double precision,
    SUM("ROSSI")::double precision,
    SUM("FGIOCO")::double precision
  FROM public.view_player_stats
  WHERE "STAG" = p_stag
    AND view_player_stats."WEEK" > 0
    AND view_player_stats."MINUTI" > 0
  GROUP BY "ID"
  ORDER BY "ID";
$function$;

-- 4. view_player_season_summary: esclude Supercoppa (WEEK = 0) e rispetta embargo (unlock_at <= now())
CREATE OR REPLACE VIEW public.view_player_season_summary
WITH (security_invoker = true) AS
WITH stat_agg AS (
  SELECT
    s."ID" AS player_id,
    s."STAG" AS stagione,
    max(s."TEAM_ID") AS stat_team_id,
    (count(*))::integer AS presenze,
    (count(*) FILTER (WHERE NOT COALESCE(s."SUB", false)))::integer AS titolare,
    (COALESCE(sum(s."MINUTI"), (0)::numeric))::integer AS minuti,
    (round((avg(s."VOTO"))::numeric, 2))::real AS media_voto,
    (count(*) FILTER (WHERE COALESCE(s."MOTM", false)))::integer AS motm,
    (COALESCE(sum(s."GOL"), (0)::bigint))::integer AS gol,
    (COALESCE(sum(s."AGOL"), (0)::bigint))::integer AS autogol,
    (COALESCE(sum(s."ASST"), (0)::bigint))::integer AS assist,
    (COALESCE(sum(s."TIRI_IN"), (0)::bigint))::integer AS tiri_in,
    (COALESCE(sum(s."TIRI_TOT"), (0)::bigint))::integer AS tiri_tot,
    (COALESCE(sum(s."PASS_SI"), (0)::bigint))::integer AS pass_si,
    (COALESCE(sum(s."PASS_TOT"), (0)::bigint))::integer AS pass_tot,
    (COALESCE(sum(s."DRIB_SI"), (0)::bigint))::integer AS drib_si,
    (COALESCE(sum(s."DRIB_TOT"), (0)::bigint))::integer AS drib_tot,
    (COALESCE(sum(s."CROS_SI"), (0)::bigint))::integer AS cros_si,
    (COALESCE(sum(s."CROS_TOT"), (0)::bigint))::integer AS cros_tot,
    (COALESCE(sum(s."CTRS_SI"), (0)::bigint))::integer AS ctrs_si,
    (COALESCE(sum(s."CTRS_TOT"), (0)::bigint))::integer AS ctrs_tot,
    (COALESCE(sum(s."FALLI"), (0)::bigint))::integer AS falli,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (COALESCE(sum(s."PARA"), (0)::bigint))::integer
      ELSE 0
    END AS parate,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (COALESCE(sum(s."GSUB"), (0)::bigint))::integer
      ELSE 0
    END AS gol_subiti,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (count(*) FILTER (WHERE ((COALESCE(s."GSUB", 0) = 0) AND (COALESCE(s."MINUTI", (0)::bigint) >= 45))))::integer
      ELSE 0
    END AS clean_sheets,
    (COALESCE(sum(s."GIALLI"), (0)::bigint))::integer AS gialli,
    (COALESCE(sum(s."ROSSI"), (0)::bigint))::integer AS rossi,
    (COALESCE(sum(s."FGIOCO"), (0)::bigint))::integer AS fuorigioco
  FROM public.as_player_stat s
  LEFT JOIN public.an_player pl ON (s."ID" = pl."ID")
  WHERE s."WEEK" > 0
    AND NOT EXISTS (
      SELECT 1
      FROM public.an_schedule sch
      WHERE sch.stag = s."STAG"
        AND sch.week = s."WEEK"
        AND (sch.home = COALESCE(s."TEAM_ID", pl."Squadra") OR sch.away = COALESCE(s."TEAM_ID", pl."Squadra"))
        AND sch.unlock_at IS NOT NULL
        AND sch.unlock_at > now()
    )
  GROUP BY s."ID", s."STAG", pl."Posiz"
)
SELECT
  COALESCE(cs.player_id, sa.player_id) AS player_id,
  COALESCE(cs.stagione, sa.stagione) AS stagione,
  COALESCE(cs.team_id, sa.stat_team_id, 'N/D'::text) AS team_id,
  COALESCE(cs.franchise_id, sa.stat_team_id, 'N/D'::text) AS franchise_id,
  COALESCE(cs.entry_motivo, 'A Referto'::text) AS entry_motivo,
  cs.draft_pick,
  COALESCE(cs.presenze_capitano, 0) AS presenze_capitano,
  COALESCE(sa.presenze, 0) AS presenze,
  COALESCE(sa.titolare, 0) AS titolare,
  COALESCE(sa.minuti, 0) AS minuti,
  sa.media_voto,
  COALESCE(sa.motm, 0) AS motm,
  COALESCE(sa.gol, 0) AS gol,
  COALESCE(sa.autogol, 0) AS autogol,
  COALESCE(sa.assist, 0) AS assist,
  COALESCE(sa.tiri_in, 0) AS tiri_in,
  COALESCE(sa.tiri_tot, 0) AS tiri_tot,
  COALESCE(sa.pass_si, 0) AS pass_si,
  COALESCE(sa.pass_tot, 0) AS pass_tot,
  COALESCE(sa.drib_si, 0) AS drib_si,
  COALESCE(sa.drib_tot, 0) AS drib_tot,
  COALESCE(sa.cros_si, 0) AS cros_si,
  COALESCE(sa.cros_tot, 0) AS cros_tot,
  COALESCE(sa.ctrs_si, 0) AS ctrs_si,
  COALESCE(sa.ctrs_tot, 0) AS ctrs_tot,
  COALESCE(sa.falli, 0) AS falli,
  COALESCE(sa.parate, 0) AS parate,
  COALESCE(sa.gol_subiti, 0) AS gol_subiti,
  COALESCE(sa.clean_sheets, 0) AS clean_sheets,
  COALESCE(sa.gialli, 0) AS gialli,
  COALESCE(sa.rossi, 0) AS rossi,
  COALESCE(sa.fuorigioco, 0) AS fuorigioco
FROM public.an_player_career_seasons cs
FULL JOIN stat_agg sa ON (cs.player_id = sa.player_id AND cs.stagione = sa.stagione);

-- 5. view_player_career_summary: esclude Supercoppa (WEEK = 0) e rispetta embargo (unlock_at <= now())
CREATE OR REPLACE VIEW public.view_player_career_summary
WITH (security_invoker = true) AS
WITH raw_career AS (
  SELECT
    s."ID" AS player_id,
    (count(*))::integer AS presenze,
    (count(*) FILTER (WHERE NOT COALESCE(s."SUB", false)))::integer AS titolare,
    (COALESCE(sum(s."MINUTI"), (0)::numeric))::integer AS minuti,
    (round((avg(s."VOTO"))::numeric, 2))::real AS media_voto,
    (count(*) FILTER (WHERE COALESCE(s."MOTM", false)))::integer AS motm,
    (COALESCE(sum(s."GOL"), (0)::bigint))::integer AS gol,
    (COALESCE(sum(s."AGOL"), (0)::bigint))::integer AS autogol,
    (COALESCE(sum(s."ASST"), (0)::bigint))::integer AS assist,
    (COALESCE(sum(s."TIRI_IN"), (0)::bigint))::integer AS tiri_in,
    (COALESCE(sum(s."TIRI_TOT"), (0)::bigint))::integer AS tiri_tot,
    (COALESCE(sum(s."PASS_SI"), (0)::bigint))::integer AS pass_si,
    (COALESCE(sum(s."PASS_TOT"), (0)::bigint))::integer AS pass_tot,
    (COALESCE(sum(s."DRIB_SI"), (0)::bigint))::integer AS drib_si,
    (COALESCE(sum(s."DRIB_TOT"), (0)::bigint))::integer AS drib_tot,
    (COALESCE(sum(s."CROS_SI"), (0)::bigint))::integer AS cros_si,
    (COALESCE(sum(s."CROS_TOT"), (0)::bigint))::integer AS cros_tot,
    (COALESCE(sum(s."CTRS_SI"), (0)::bigint))::integer AS ctrs_si,
    (COALESCE(sum(s."CTRS_TOT"), (0)::bigint))::integer AS ctrs_tot,
    (COALESCE(sum(s."FALLI"), (0)::bigint))::integer AS falli,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (COALESCE(sum(s."PARA"), (0)::bigint))::integer
      ELSE 0
    END AS parate,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (COALESCE(sum(s."GSUB"), (0)::bigint))::integer
      ELSE 0
    END AS gol_subiti,
    CASE
      WHEN (pl."Posiz" = 'POR'::text) THEN (count(*) FILTER (WHERE ((COALESCE(s."GSUB", 0) = 0) AND (COALESCE(s."MINUTI", (0)::bigint) >= 45))))::integer
      ELSE 0
    END AS clean_sheets,
    (COALESCE(sum(s."GIALLI"), (0)::bigint))::integer AS gialli,
    (COALESCE(sum(s."ROSSI"), (0)::bigint))::integer AS rossi,
    (COALESCE(sum(s."FGIOCO"), (0)::bigint))::integer AS fuorigioco
  FROM public.as_player_stat s
  LEFT JOIN public.an_player pl ON (s."ID" = pl."ID")
  WHERE s."WEEK" > 0
    AND NOT EXISTS (
      SELECT 1
      FROM public.an_schedule sch
      WHERE sch.stag = s."STAG"
        AND sch.week = s."WEEK"
        AND (sch.home = COALESCE(s."TEAM_ID", pl."Squadra") OR sch.away = COALESCE(s."TEAM_ID", pl."Squadra"))
        AND sch.unlock_at IS NOT NULL
        AND sch.unlock_at > now()
    )
  GROUP BY s."ID", pl."Posiz"
),
season_meta AS (
  SELECT
    view_player_season_summary.player_id,
    (count(*))::integer AS stagioni_rosa,
    (count(*) FILTER (WHERE view_player_season_summary.presenze > 0))::integer AS stagioni_giocate,
    min(view_player_season_summary.stagione) AS first_stag,
    max(view_player_season_summary.stagione) AS last_stag,
    array_agg(view_player_season_summary.team_id ORDER BY view_player_season_summary.stagione) AS season_teams,
    array_agg(DISTINCT view_player_season_summary.franchise_id) AS franchises,
    (COALESCE(sum(view_player_season_summary.presenze_capitano), (0)::bigint))::integer AS sum_cap
  FROM public.view_player_season_summary
  GROUP BY view_player_season_summary.player_id
),
draft_info AS (
  SELECT DISTINCT ON (an_player_transactions.player_id)
    an_player_transactions.player_id,
    an_player_transactions.stagione AS draft_stag,
    an_player_transactions.draft_pick,
    an_player_transactions.new_team AS draft_team
  FROM public.an_player_transactions
  WHERE an_player_transactions.motivo = 'Draft'::text
  ORDER BY an_player_transactions.player_id, an_player_transactions.tx_order
)
SELECT
  p."ID" AS player_id,
  p."Nome" AS nome,
  p."Cognome" AS cognome,
  p."Posiz" AS posiz,
  p."Squadra" AS squadra_attuale,
  p."OVR" AS ovr,
  p."Età" AS eta,
  p."Altezza" AS altezza,
  p."Peso" AS peso,
  p."Nazionalità" AS nazionalita,
  p."Piede" AS piede,
  (hof.player_id IS NOT NULL) AS is_hof,
  hof.induction_class AS hof_class,
  hof.active_seasons AS hof_active_seasons,
  COALESCE(sm.stagioni_rosa, 0) AS stagioni_rosa,
  COALESCE(sm.stagioni_giocate, 0) AS stagioni_giocate,
  sm.first_stag,
  sm.last_stag,
  COALESCE(sm.season_teams, ARRAY[]::text[]) AS season_teams,
  COALESCE(sm.franchises, ARRAY[]::text[]) AS franchises,
  di.draft_stag,
  di.draft_pick,
  di.draft_team,
  COALESCE(cl.presenze_capitano, sm.sum_cap, 0) AS presenze_capitano,
  COALESCE(rc.presenze, 0) AS presenze,
  COALESCE(rc.titolare, 0) AS titolare,
  COALESCE(rc.minuti, 0) AS minuti,
  rc.media_voto,
  COALESCE(rc.motm, 0) AS motm,
  COALESCE(rc.gol, 0) AS gol,
  COALESCE(rc.autogol, 0) AS autogol,
  COALESCE(rc.assist, 0) AS assist,
  COALESCE(rc.tiri_in, 0) AS tiri_in,
  COALESCE(rc.tiri_tot, 0) AS tiri_tot,
  COALESCE(rc.pass_si, 0) AS pass_si,
  COALESCE(rc.pass_tot, 0) AS pass_tot,
  COALESCE(rc.drib_si, 0) AS drib_si,
  COALESCE(rc.drib_tot, 0) AS drib_tot,
  COALESCE(rc.cros_si, 0) AS cros_si,
  COALESCE(rc.cros_tot, 0) AS cros_tot,
  COALESCE(rc.ctrs_si, 0) AS ctrs_si,
  COALESCE(rc.ctrs_tot, 0) AS ctrs_tot,
  COALESCE(rc.falli, 0) AS falli,
  CASE
    WHEN (p."Posiz" = 'POR'::text) THEN COALESCE(rc.parate, 0)
    ELSE 0
  END AS parate,
  CASE
    WHEN (p."Posiz" = 'POR'::text) THEN COALESCE(rc.gol_subiti, 0)
    ELSE 0
  END AS gol_subiti,
  CASE
    WHEN (p."Posiz" = 'POR'::text) THEN COALESCE(rc.clean_sheets, 0)
    ELSE 0
  END AS clean_sheets,
  COALESCE(rc.gialli, 0) AS gialli,
  COALESCE(rc.rossi, 0) AS rossi,
  COALESCE(rc.fuorigioco, 0) AS fuorigioco
FROM public.an_player p
LEFT JOIN raw_career rc ON (p."ID" = rc.player_id)
LEFT JOIN season_meta sm ON (p."ID" = sm.player_id)
LEFT JOIN draft_info di ON (p."ID" = di.player_id)
LEFT JOIN public.an_captain_leaderboards cl ON (p."ID" = cl.player_id)
LEFT JOIN public.an_hall_of_fame hof ON (p."ID" = hof.player_id);

-- Ricalcola classifica S11
SELECT public.refresh_standings_for_season(11);

NOTIFY pgrst, 'reload schema';
