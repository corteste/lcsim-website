-- ==============================================================================
-- LCSIM - Rollback Automazione Meteo Calendario (Punto 2.2)
-- ==============================================================================

DO $$
DECLARE
  v_jobid BIGINT;
BEGIN
  SELECT jobid INTO v_jobid
  FROM cron.job
  WHERE jobname = 'lcsim-fetch-match-weather-monday'
  LIMIT 1;

  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.cron_fetch_match_weather();
DROP FUNCTION IF EXISTS public.invoke_fetch_match_weather(jsonb);

ALTER TABLE public.an_schedule
    DROP COLUMN IF EXISTS weather_fetched_at;

NOTIFY pgrst, 'reload schema';
