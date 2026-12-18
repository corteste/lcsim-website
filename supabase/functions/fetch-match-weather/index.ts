import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type WeatherOption =
  | "Sereno"
  | "Parz. sereno"
  | "Nuvoloso"
  | "Pioggia"
  | "Neve";

interface Coordinates {
  lat: number;
  lon: number;
}

interface RequestPayload {
  stag?: number;
  week?: number;
  force?: boolean;
  dry_run?: boolean;
}

interface ScheduleRow {
  stag: number;
  week: number;
  home: string;
  away: string;
  stadium: string | null;
  date: string | null;
  match_time: string | null;
  is_neutral: boolean | null;
  standings_processed: boolean | null;
  weather: string | null;
  weather_fetched_at: string | null;
}

interface TeamRow {
  TEAM_ID: string;
  stadium_city: string | null;
}

const CITY_COORDS: Record<string, Coordinates> = {
  carpi: { lat: 44.7833, lon: 10.8833 },
  milano: { lat: 45.4642, lon: 9.19 },
  alvisopoli: { lat: 45.7928, lon: 12.9056 },
  amsterdam: { lat: 52.3676, lon: 4.9041 },
  "isola d'elba": { lat: 42.8142, lon: 10.3147 },
  torino: { lat: 45.0703, lon: 7.6869 },
  napoli: { lat: 40.8518, lon: 14.2681 },
  bergamo: { lat: 45.6983, lon: 9.6773 },
  palermo: { lat: 38.1157, lon: 13.3615 },
  vallebona: { lat: 43.8126, lon: 7.6659 },
  lisboa: { lat: 38.7223, lon: -9.1393 },
  vicenza: { lat: 45.5455, lon: 11.5354 },
  venezia: { lat: 45.4408, lon: 12.3155 },
  castrocaro: { lat: 44.1819, lon: 11.9469 },
};

const ALL_WEATHER: WeatherOption[] = [
  "Sereno",
  "Parz. sereno",
  "Nuvoloso",
  "Pioggia",
  "Neve",
];

const NO_PRECIP_TEAMS = new Set(["APD", "MAR", "PFC"]);
const NO_SNOW_TEAMS = new Set(["SKA", "ASK"]);

function getAllowedWeatherOptions(
  teamId: string,
  isNeutral: boolean
): WeatherOption[] {
  if (isNeutral) return ALL_WEATHER;
  const normalized = teamId.toUpperCase().trim();
  if (NO_PRECIP_TEAMS.has(normalized)) {
    return ["Sereno", "Parz. sereno", "Nuvoloso"];
  }
  if (NO_SNOW_TEAMS.has(normalized)) {
    return ["Sereno", "Parz. sereno", "Nuvoloso", "Pioggia"];
  }
  return ALL_WEATHER;
}

function mapWmoCodeToWeather(code: number): WeatherOption {
  if (code === 0) return "Sereno";
  if (code === 1 || code === 2) return "Parz. sereno";
  if (code === 3 || code === 45 || code === 48) return "Nuvoloso";
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    return "Pioggia";
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return "Neve";
  }
  return "Nuvoloso";
}

function constrainWeatherForStadium(
  raw: WeatherOption,
  allowed: WeatherOption[]
): WeatherOption {
  if (allowed.includes(raw)) return raw;
  if (raw === "Neve") {
    return allowed.includes("Pioggia") ? "Pioggia" : "Nuvoloso";
  }
  if (raw === "Pioggia") {
    return "Nuvoloso";
  }
  return allowed[0] ?? "Nuvoloso";
}

function resolveTargetHour(matchTime: string | null): number {
  if (!matchTime) return 21;
  const match = matchTime.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return 21;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return 21;
  if (minute >= 30) hour += 1;
  return Math.max(0, Math.min(23, hour));
}

function getRomeDateString(offsetDays = 0): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + offsetDays);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

async function resolveCoordinates(
  city: string,
  geocodeCache: Map<string, Coordinates | null>
): Promise<Coordinates | null> {
  const key = city.trim().toLowerCase();
  if (!key) return null;
  if (CITY_COORDS[key]) return CITY_COORDS[key];
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null;

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      city.trim()
    )}&count=1&language=it&format=json`;
    const res = await fetch(url);
    if (!res.ok) {
      geocodeCache.set(key, null);
      return null;
    }
    const json = await res.json();
    const first = json?.results?.[0];
    if (
      first &&
      typeof first.latitude === "number" &&
      typeof first.longitude === "number"
    ) {
      const coords = { lat: first.latitude, lon: first.longitude };
      geocodeCache.set(key, coords);
      return coords;
    }
    geocodeCache.set(key, null);
    return null;
  } catch (err) {
    console.error(`Geocoding failed for city "${city}":`, err);
    geocodeCache.set(key, null);
    return null;
  }
}

async function fetchHourlyWeatherCodes(
  coords: Coordinates,
  dateStr: string,
  forecastCache: Map<string, Record<string, number> | null>
): Promise<Record<string, number> | null> {
  const cacheKey = `${coords.lat.toFixed(4)},${coords.lon.toFixed(4)}|${dateStr}`;
  if (forecastCache.has(cacheKey)) {
    return forecastCache.get(cacheKey) ?? null;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
      `&hourly=weather_code&timezone=Europe%2FRome&start_date=${dateStr}&end_date=${dateStr}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`Open-Meteo HTTP ${res.status} for ${cacheKey}`);
      forecastCache.set(cacheKey, null);
      return null;
    }
    const json = await res.json();
    const times: unknown = json?.hourly?.time;
    const codes: unknown = json?.hourly?.weather_code;
    if (!Array.isArray(times) || !Array.isArray(codes)) {
      forecastCache.set(cacheKey, null);
      return null;
    }
    const map: Record<string, number> = {};
    for (let i = 0; i < times.length; i++) {
      const t = String(times[i]);
      const c = Number(codes[i]);
      if (!Number.isNaN(c)) {
        map[t] = c;
      }
    }
    forecastCache.set(cacheKey, map);
    return map;
  } catch (err) {
    console.error(`Open-Meteo fetch failed for ${cacheKey}:`, err);
    forecastCache.set(cacheKey, null);
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ error: "Missing Supabase environment variables" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let payload: RequestPayload = {};
    try {
      const text = await req.text();
      if (text.trim().length > 0) {
        payload = JSON.parse(text) as RequestPayload;
      }
    } catch {
      payload = {};
    }

    const force = Boolean(payload.force);
    const dryRun = Boolean(payload.dry_run);
    const hasStagWeek =
      typeof payload.stag === "number" && typeof payload.week === "number";

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    let query = supabase
      .from("an_schedule")
      .select(
        "stag, week, home, away, stadium, date, match_time, is_neutral, standings_processed, weather, weather_fetched_at"
      )
      .or("standings_processed.is.null,standings_processed.eq.false");

    if (hasStagWeek) {
      query = query.eq("stag", payload.stag!).eq("week", payload.week!);
    } else {
      const startDate = getRomeDateString(0);
      const endDate = getRomeDateString(8);
      query = query.gte("date", startDate).lte("date", endDate);
    }

    if (!force) {
      query = query.is("weather_fetched_at", null);
    }

    const { data: scheduleRows, error: scheduleError } = await query
      .order("stag", { ascending: true })
      .order("week", { ascending: true })
      .order("date", { ascending: true })
      .order("home", { ascending: true });

    if (scheduleError) {
      throw scheduleError;
    }

    const matches = (scheduleRows || []) as ScheduleRow[];
    if (matches.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          dry_run: dryRun,
          processed: 0,
          updated: 0,
          skipped: 0,
          results: [],
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: teamsData, error: teamsError } = await supabase
      .from("an_team")
      .select("TEAM_ID, stadium_city");

    if (teamsError) {
      throw teamsError;
    }

    const cityByTeam = new Map<string, string>();
    for (const t of (teamsData || []) as TeamRow[]) {
      if (t.TEAM_ID && t.stadium_city) {
        cityByTeam.set(t.TEAM_ID.toUpperCase().trim(), t.stadium_city.trim());
      }
    }

    const geocodeCache = new Map<string, Coordinates | null>();
    const forecastCache = new Map<string, Record<string, number> | null>();

    const results: Array<Record<string, unknown>> = [];
    let updatedCount = 0;
    let skippedCount = 0;

    for (const match of matches) {
      if (!match.date) {
        skippedCount++;
        results.push({
          stag: match.stag,
          week: match.week,
          home: match.home,
          away: match.away,
          status: "skipped",
          reason: "missing_date",
        });
        continue;
      }

      const isNeutral = Boolean(match.is_neutral);
      const stadiumLower = (match.stadium || "").toLowerCase();
      const city = isNeutral
        ? stadiumLower.includes("mazo") || stadiumLower.includes("castrocaro")
          ? "Castrocaro"
          : "Venezia"
        : cityByTeam.get(match.home.toUpperCase().trim()) || "";

      if (!city) {
        skippedCount++;
        results.push({
          stag: match.stag,
          week: match.week,
          home: match.home,
          away: match.away,
          status: "skipped",
          reason: "missing_city",
        });
        continue;
      }

      const coords = await resolveCoordinates(city, geocodeCache);
      if (!coords) {
        skippedCount++;
        results.push({
          stag: match.stag,
          week: match.week,
          home: match.home,
          away: match.away,
          city,
          status: "skipped",
          reason: "coords_not_found",
        });
        continue;
      }

      const hourlyCodes = await fetchHourlyWeatherCodes(
        coords,
        match.date,
        forecastCache
      );
      if (!hourlyCodes) {
        skippedCount++;
        results.push({
          stag: match.stag,
          week: match.week,
          home: match.home,
          away: match.away,
          city,
          date: match.date,
          status: "skipped",
          reason: "forecast_unavailable",
        });
        continue;
      }

      const targetHour = resolveTargetHour(match.match_time);
      const targetHourStr = String(targetHour).padStart(2, "0");
      const targetKey = `${match.date}T${targetHourStr}:00`;
      const wmoCode = hourlyCodes[targetKey];

      if (typeof wmoCode !== "number") {
        skippedCount++;
        results.push({
          stag: match.stag,
          week: match.week,
          home: match.home,
          away: match.away,
          city,
          date: match.date,
          target_time: targetKey,
          status: "skipped",
          reason: "hour_not_in_forecast",
        });
        continue;
      }

      const rawWeather = mapWmoCodeToWeather(wmoCode);
      const allowed = getAllowedWeatherOptions(match.home, isNeutral);
      const finalWeather = constrainWeatherForStadium(rawWeather, allowed);

      if (!dryRun) {
        const { error: updateError } = await supabase
          .from("an_schedule")
          .update({
            weather: finalWeather,
            weather_fetched_at: new Date().toISOString(),
          })
          .eq("stag", match.stag)
          .eq("week", match.week)
          .eq("home", match.home)
          .eq("away", match.away);

        if (updateError) {
          console.error(
            `Failed to update an_schedule for ${match.stag}/${match.week} ${match.home}-${match.away}:`,
            updateError
          );
          skippedCount++;
          results.push({
            stag: match.stag,
            week: match.week,
            home: match.home,
            away: match.away,
            city,
            date: match.date,
            target_time: targetKey,
            status: "error",
            reason: updateError.message,
          });
          continue;
        }
      }

      updatedCount++;
      results.push({
        stag: match.stag,
        week: match.week,
        home: match.home,
        away: match.away,
        city,
        is_neutral: isNeutral,
        date: match.date,
        match_time: match.match_time,
        target_time: targetKey,
        wmo_code: wmoCode,
        raw_weather: rawWeather,
        allowed_options: allowed,
        weather: finalWeather,
        status: dryRun ? "dry_run" : "updated",
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        dry_run: dryRun,
        processed: matches.length,
        updated: updatedCount,
        skipped: skippedCount,
        results,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("fetch-match-weather fatal error:", err);
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
