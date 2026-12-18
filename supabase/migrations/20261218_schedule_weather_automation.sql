-- ==============================================================================
-- LCSIM - Automazione Meteo Calendario (Punto 2.2)
-- Aggiunge weather_fetched_at su an_schedule, pulisce il placeholder "Sereno"
-- sulle partite future della S11 e schedula il cron del lunedì alle 23:59 (Europe/Rome).
-- ==============================================================================

ALTER TABLE public.an_schedule
    ADD COLUMN IF NOT EXISTS weather_fetched_at TIMESTAMPTZ DEFAULT NULL;

UPDATE public.an_schedule
SET weather = NULL
WHERE stag = 11
  AND COALESCE(standings_processed, false) = false
  AND weather_fetched_at IS NULL;

CREATE OR REPLACE FUNCTION public.invoke_fetch_match_weather(p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'net', 'extensions'
AS $function$
BEGIN
  PERFORM net.http_post(
    url := 'https://hzenyasrargpsbuaxmxl.supabase.co/functions/v1/fetch-match-weather',
    headers := jsonb_build_object(
      'Content-Type', 'application/json'
    ),
    body := COALESCE(p_payload, '{}'::jsonb)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'invoke_fetch_match_weather failed: %', SQLERRM;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cron_fetch_match_weather()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_rome_now TIMESTAMP;
BEGIN
  v_rome_now := now() AT TIME ZONE 'Europe/Rome';

  -- Esegue solo lunedì tra le 23:55 e le 23:59 ora italiana (gestisce ora legale/solare)
  IF EXTRACT(DOW FROM v_rome_now) = 1
     AND EXTRACT(HOUR FROM v_rome_now) = 23
     AND EXTRACT(MINUTE FROM v_rome_now) >= 55 THEN
    PERFORM public.invoke_fetch_match_weather('{}'::jsonb);
  END IF;
END;
$function$;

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

  PERFORM cron.schedule(
    'lcsim-fetch-match-weather-monday',
    '59 21,22 * * 1',
    'SELECT public.cron_fetch_match_weather();'
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
