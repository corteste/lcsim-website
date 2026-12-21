import { supabase } from "@/supabaseClient";
import { Player } from "@/types/player";
import { getGeminiApiKey } from "@/services/aiJournalistService";
import {
  HISTORICAL_TEAMS_META,
  getHistoricalTeamMeta,
} from "@/services/archiveService";
import {
  DeadlineInfo,
  SheetMatch,
  SheetTeamFormation,
  fetchDeadlineInfo,
  fetchTeamSheetFormation,
  fetchWeekMatches,
} from "@/services/foglioCommentoService";
import {
  PlayerDisciplinaryStatus,
  fetchTeamDisciplinaryStatus,
} from "@/services/disciplineService";
import {
  fetchEmbargoedTeamMatchKeys,
  isTeamStatEmbargoed,
} from "@/utils/matchEmbargo";
import { getSeasonFormatConfig } from "@/services/playerXpService";

export interface TeamSeasonSnapshot {
  teamId: string;
  teamName: string;
  teamAbbr: string;
  manager: string;
  stadium: string;
  scudetti: number;
  supercoppe: number;
  rank: number | null;
  points: number;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  avgRating: number | null;
  avgPossession: number | null;
  shotsOnTargetPerGame: number | null;
  passAccuracyPct: number | null;
  cleanSheets: number;
  yellows: number;
  reds: number;
  statsMatchesCount: number;
}

export interface HeadToHeadMatch {
  stag: number;
  week: number;
  phase: "Regular Season" | "Playoff" | "Supercoppa";
  homeCode: string;
  awayCode: string;
  homeGoals: number;
  awayGoals: number;
  winnerFranchise: "home" | "away" | "draw";
  isRebrandEra: boolean;
}

export interface HeadToHeadSummary {
  totalMatches: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeGoalsTotal: number;
  awayGoalsTotal: number;
  playoffMatches: number;
  playoffHomeWins: number;
  playoffDraws: number;
  playoffAwayWins: number;
  matches: HeadToHeadMatch[];
}

export interface PressDeclarationReply {
  teamId: string;
  managerName: string;
  replyText: string;
  createdAt: string;
}

export interface PressDeclarationItem {
  id: number;
  season: number;
  matchday: number;
  teamId: string;
  teamName: string;
  managerName: string;
  question: string;
  answer: string;
  answeredAt: string | null;
  replies: PressDeclarationReply[];
}

export interface PlayerRecentForm {
  matchesCount: number;
  avgRating: number | null;
  goals: number;
  assists: number;
  cleanSheets: number;
  summaryText: string;
}

export interface FormerTeammateHook {
  playerId: number;
  playerName: string;
  teamName: string;
  seasons: number[];
}

export interface PlayerVerifiedFacts {
  formerTeams: string[];
  isExOpponent: boolean;
  exOpponentSeasons: number[];
  formerTeammatesOnOpponent: FormerTeammateHook[];
  awards: string[];
  trophies: { scudetti: number; supercoppe: number; details: string[] };
  isHof: boolean;
  hofClass: string | null;
  draftInfo: string | null;
  captainAppearances: number;
  recentForm: PlayerRecentForm | null;
  isTeamTopScorer: boolean;
  isTeamTopAssist: boolean;
  isTeamBestRating: boolean;
}

export interface PlayerSeasonStatsCompact {
  presenze: number;
  titolare: number;
  minuti: number;
  gol: number;
  assist: number;
  mediaVoto: number | null;
  motm: number;
  parate: number;
  golSubiti: number;
  cleanSheets: number;
  gialli: number;
  rossi: number;
  tiriIn: number;
  tiriTot: number;
  passSi: number;
  passTot: number;
  ctrsSi: number;
  ctrsTot: number;
}

export interface PlayerCareerStatsCompact {
  presenze: number;
  titolare: number;
  minuti: number;
  gol: number;
  assist: number;
  mediaVoto: number | null;
  motm: number;
  parate: number;
  cleanSheets: number;
  stagioniGiocate: number;
  presenzeCapitano: number;
}

export interface MatchdayPlayerNoteEntry {
  player: Player;
  isStarter: boolean;
  seasonStats: PlayerSeasonStatsCompact;
  careerStats: PlayerCareerStatsCompact;
  disciplinary: PlayerDisciplinaryStatus | null;
  facts: PlayerVerifiedFacts;
  aiNotes: string[];
  commentaryHooks: string[];
}

export interface MatchdayAiPayload {
  match_storylines: string[];
  players: Record<
    string,
    {
      notes: string[];
      commentary_hooks: string[];
    }
  >;
}

export interface MatchdayAiCacheRecord {
  lineupHash: string;
  payload: MatchdayAiPayload;
  source: "gemini" | "procedural";
  modelName: string | null;
  generatedAt: string | null;
  fromCache: boolean;
  dbUnavailable?: boolean;
}

export interface MatchdayNotesBundle {
  match: SheetMatch;
  weekMatches: SheetMatch[];
  deadlineInfo: DeadlineInfo;
  isLockedForUser: boolean;
  homeTeam: TeamSeasonSnapshot;
  awayTeam: TeamSeasonSnapshot;
  h2h: HeadToHeadSummary;
  homeDeclarations: PressDeclarationItem[];
  awayDeclarations: PressDeclarationItem[];
  homeFormation: SheetTeamFormation | null;
  awayFormation: SheetTeamFormation | null;
  homePlayers: MatchdayPlayerNoteEntry[];
  awayPlayers: MatchdayPlayerNoteEntry[];
  lineupHash: string;
}

const GEMINI_FREE_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
];

function emptySeasonStats(): PlayerSeasonStatsCompact {
  return {
    presenze: 0,
    titolare: 0,
    minuti: 0,
    gol: 0,
    assist: 0,
    mediaVoto: null,
    motm: 0,
    parate: 0,
    golSubiti: 0,
    cleanSheets: 0,
    gialli: 0,
    rossi: 0,
    tiriIn: 0,
    tiriTot: 0,
    passSi: 0,
    passTot: 0,
    ctrsSi: 0,
    ctrsTot: 0,
  };
}

function emptyCareerStats(): PlayerCareerStatsCompact {
  return {
    presenze: 0,
    titolare: 0,
    minuti: 0,
    gol: 0,
    assist: 0,
    mediaVoto: null,
    motm: 0,
    parate: 0,
    cleanSheets: 0,
    stagioniGiocate: 0,
    presenzeCapitano: 0,
  };
}

/**
 * Restituisce tutti i codici storici appartenenti alla stessa franchigia del club dato.
 * Garantisce la continuità storica (es. SKA = ASK = HVI, distinta da KAR/FCP).
 */
export function getFranchiseCodes(teamId: string): string[] {
  const clean = (teamId || "").trim().toUpperCase();
  if (!clean) return [];
  const meta = getHistoricalTeamMeta(clean);
  const franchiseCode = meta.franchiseCode;
  const codes = new Set<string>([clean, franchiseCode]);
  Object.values(HISTORICAL_TEAMS_META).forEach((entry) => {
    if (entry.franchiseCode === franchiseCode) {
      codes.add(entry.code);
    }
  });
  return Array.from(codes);
}

function classifyMatchPhase(
  stag: number,
  week: number
): "Regular Season" | "Playoff" | "Supercoppa" {
  if (week === 0) return "Supercoppa";
  const cfg = getSeasonFormatConfig(stag);
  if (week > cfg.regularSeasonWeeks) return "Playoff";
  return "Regular Season";
}

function computeLineupHash(
  homeTeamId: string,
  awayTeamId: string,
  homeStarters: (Player | null)[],
  awayStarters: (Player | null)[]
): string {
  const h = homeStarters
    .filter((p): p is Player => Boolean(p))
    .map((p) => Number(p.ID))
    .sort((a, b) => a - b)
    .join(",");
  const a = awayStarters
    .filter((p): p is Player => Boolean(p))
    .map((p) => Number(p.ID))
    .sort((a, b) => a - b)
    .join(",");
  const raw = `${homeTeamId.toUpperCase()}[${h}]|${awayTeamId.toUpperCase()}[${a}]`;
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) + hash) ^ raw.charCodeAt(i);
  }
  return `ln_${(hash >>> 0).toString(16)}`;
}

async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => any,
  pageSize = 1000
): Promise<T[]> {
  const results: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery(from, from + pageSize - 1);
    if (error) {
      console.warn("Errore query paginata matchdayNotesService:", error);
      break;
    }
    const batch = (data || []) as T[];
    if (batch.length === 0) break;
    results.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }
  return results;
}

function buildTeamSnapshot(
  teamId: string,
  teamInfo: any,
  standingsRows: any[],
  teamStatRows: any[],
  embargoedKeys: Set<string>,
  stag: number,
  fallbackStadium?: string
): TeamSeasonSnapshot {
  const upperId = teamId.trim().toUpperCase();
  const sortedStandings = [...standingsRows].sort((a, b) => {
    if ((Number(b.points) || 0) !== (Number(a.points) || 0)) {
      return (Number(b.points) || 0) - (Number(a.points) || 0);
    }
    if ((Number(b.goal_difference) || 0) !== (Number(a.goal_difference) || 0)) {
      return (Number(b.goal_difference) || 0) - (Number(a.goal_difference) || 0);
    }
    return (Number(b.goal_made) || 0) - (Number(a.goal_made) || 0);
  });

  const standingIdx = sortedStandings.findIndex(
    (s) => String(s.team || "").trim().toUpperCase() === upperId
  );
  const st = standingIdx >= 0 ? sortedStandings[standingIdx] : null;

  const unlockedStats = teamStatRows.filter((r) => {
    const rid = String(r.ID || "").trim().toUpperCase();
    const weekNum = Number(r.WEEK);
    if (rid !== upperId || weekNum <= 0) return false;
    if (isTeamStatEmbargoed(embargoedKeys, stag, weekNum, rid)) return false;
    return (r.MINUTI !== null && Number(r.MINUTI) > 0) || r.VOTO !== null;
  });

  const statsCount = unlockedStats.length;
  let votoSum = 0;
  let votoCnt = 0;
  let possSum = 0;
  let possCnt = 0;
  let tiriSiSum = 0;
  let passSiSum = 0;
  let passTotSum = 0;
  let cleanSheets = 0;
  let yellows = 0;
  let reds = 0;
  let coachFromStats = "";

  unlockedStats.forEach((r) => {
    if (r.VOTO !== null && r.VOTO !== undefined && !Number.isNaN(Number(r.VOTO))) {
      votoSum += Number(r.VOTO);
      votoCnt++;
    }
    if (r.POSS !== null && r.POSS !== undefined && !Number.isNaN(Number(r.POSS))) {
      const pVal = Number(r.POSS);
      possSum += pVal <= 1 ? pVal * 100 : pVal;
      possCnt++;
    }
    tiriSiSum += Number(r.TIRI_SI || 0);
    passSiSum += Number(r.PASS_SI || 0);
    passTotSum += Number(r.PASS_TOT || 0);
    if (Number(r.GSUB || 0) === 0) cleanSheets++;
    yellows += Number(r.GIALLI || 0);
    reds += Number(r.ROSSI || 0);
    if (!coachFromStats && r.ALLENATORE) {
      coachFromStats = String(r.ALLENATORE).trim();
    }
  });

  const managerName = String(teamInfo?.MANAGER || coachFromStats || "N/D").trim() || "N/D";

  return {
    teamId: upperId,
    teamName: teamInfo?.NAME || getHistoricalTeamMeta(upperId).fullName || upperId,
    teamAbbr: teamInfo?.NAME_ABBR || upperId,
    manager: managerName,
    stadium: teamInfo?.stadium_name || fallbackStadium || "Stadio Ufficiale",
    scudetti: Number(teamInfo?.scudetto || 0),
    supercoppe: Number(teamInfo?.supercoppa || 0),
    rank: standingIdx >= 0 ? standingIdx + 1 : null,
    points: Number(st?.points || 0),
    gamesPlayed: Number(st?.games_played || 0),
    wins: Number(st?.win || 0),
    draws: Number(st?.draws || 0),
    losses: Number(st?.loss || 0),
    goalsFor: Number(st?.goal_made || 0),
    goalsAgainst: Number(st?.goal_conceded || 0),
    goalDiff: Number(st?.goal_difference || 0),
    avgRating: votoCnt > 0 ? Number((votoSum / votoCnt).toFixed(2)) : null,
    avgPossession: possCnt > 0 ? Number((possSum / possCnt).toFixed(1)) : null,
    shotsOnTargetPerGame:
      statsCount > 0 ? Number((tiriSiSum / statsCount).toFixed(1)) : null,
    passAccuracyPct:
      passTotSum > 0 ? Number(((passSiSum / passTotSum) * 100).toFixed(1)) : null,
    cleanSheets,
    yellows,
    reds,
    statsMatchesCount: statsCount,
  };
}

function buildH2HSummary(
  homeTeamId: string,
  awayTeamId: string,
  rawMatches: any[]
): HeadToHeadSummary {
  const homeCodes = new Set(getFranchiseCodes(homeTeamId));
  const awayCodes = new Set(getFranchiseCodes(awayTeamId));

  const h2hMatches: HeadToHeadMatch[] = [];
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let homeGoalsTotal = 0;
  let awayGoalsTotal = 0;
  let playoffMatches = 0;
  let playoffHomeWins = 0;
  let playoffDraws = 0;
  let playoffAwayWins = 0;

  rawMatches.forEach((m) => {
    const hm = String(m.home || "").trim().toUpperCase();
    const aw = String(m.away || "").trim().toUpperCase();
    const played = m.home_minuti !== null && Number(m.home_minuti) > 0;
    if (!played) return;

    const isDirect = homeCodes.has(hm) && awayCodes.has(aw);
    const isReverse = awayCodes.has(hm) && homeCodes.has(aw);
    if (!isDirect && !isReverse) return;

    const hg = Number(m.home_gol || 0);
    const ag = Number(m.away_gol || 0);
    const currentHomeGoals = isDirect ? hg : ag;
    const currentAwayGoals = isDirect ? ag : hg;

    let winnerFranchise: "home" | "away" | "draw" = "draw";
    if (currentHomeGoals > currentAwayGoals) winnerFranchise = "home";
    else if (currentHomeGoals < currentAwayGoals) winnerFranchise = "away";

    const phase = classifyMatchPhase(Number(m.stag), Number(m.week));
    const isRebrandEra =
      hm !== homeTeamId.toUpperCase() && hm !== awayTeamId.toUpperCase() ||
      aw !== homeTeamId.toUpperCase() && aw !== awayTeamId.toUpperCase();

    h2hMatches.push({
      stag: Number(m.stag),
      week: Number(m.week),
      phase,
      homeCode: hm,
      awayCode: aw,
      homeGoals: hg,
      awayGoals: ag,
      winnerFranchise,
      isRebrandEra,
    });

    homeGoalsTotal += currentHomeGoals;
    awayGoalsTotal += currentAwayGoals;
    if (winnerFranchise === "home") homeWins++;
    else if (winnerFranchise === "away") awayWins++;
    else draws++;

    if (phase === "Playoff") {
      playoffMatches++;
      if (winnerFranchise === "home") playoffHomeWins++;
      else if (winnerFranchise === "away") playoffAwayWins++;
      else playoffDraws++;
    }
  });

  h2hMatches.sort((a, b) => b.stag - a.stag || b.week - a.week);

  return {
    totalMatches: h2hMatches.length,
    homeWins,
    draws,
    awayWins,
    homeGoalsTotal,
    awayGoalsTotal,
    playoffMatches,
    playoffHomeWins,
    playoffDraws,
    playoffAwayWins,
    matches: h2hMatches,
  };
}

function buildTeamDeclarations(
  teamId: string,
  teamName: string,
  targetWeek: number,
  conferences: any[],
  repliesMap: Map<number, PressDeclarationReply[]>
): PressDeclarationItem[] {
  const upper = teamId.trim().toUpperCase();
  const teamConfs = conferences
    .filter(
      (c) =>
        String(c.team_id || "").trim().toUpperCase() === upper &&
        c.answer &&
        String(c.answer).trim().length > 0
    )
    .sort((a, b) => {
      const aMatch = Number(a.matchday) === targetWeek ? 1 : 0;
      const bMatch = Number(b.matchday) === targetWeek ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return Number(b.matchday || 0) - Number(a.matchday || 0);
    })
    .slice(0, 2);

  return teamConfs.map((c) => ({
    id: Number(c.id),
    season: Number(c.season),
    matchday: Number(c.matchday),
    teamId: upper,
    teamName,
    managerName: c.manager_name || "Presidente",
    question: c.question || "",
    answer: c.answer || "",
    answeredAt: c.answered_at || null,
    replies: repliesMap.get(Number(c.id)) || [],
  }));
}

function formatRecentFormText(
  isGk: boolean,
  matchesCount: number,
  avgRating: number | null,
  goals: number,
  assists: number,
  cleanSheets: number
): string {
  const mv = avgRating !== null ? `MV ${avgRating.toFixed(2)}` : "MV —";
  if (isGk) {
    return `Ultime ${matchesCount} gare: ${mv}, ${cleanSheets} clean sheet`;
  }
  const gaParts: string[] = [];
  if (goals > 0) gaParts.push(`${goals} gol`);
  if (assists > 0) gaParts.push(`${assists} assist`);
  const gaStr = gaParts.length > 0 ? `, ${gaParts.join(" e ")}` : ", 0 G/A";
  return `Ultime ${matchesCount} gare: ${mv}${gaStr}`;
}

function formatShortAwardTitle(title: string): string {
  return String(title || "")
    .replace(/\s*\([^)]*\)/g, "")
    .trim();
}

/**
 * Carica tutti i dati pubblici e storici necessari alla pagina Matchday Notes.
 * Non legge mai attributi nascosti, scouting altrui o tattiche private non sbloccate.
 */
export async function fetchMatchdayNotesBundle(
  stag: number,
  week: number,
  homeTeamId: string,
  awayTeamId: string,
  isAdmin: boolean
): Promise<MatchdayNotesBundle> {
  const upperHome = homeTeamId.trim().toUpperCase();
  const upperAway = awayTeamId.trim().toUpperCase();
  const homeFranchiseCodes = getFranchiseCodes(upperHome);
  const awayFranchiseCodes = getFranchiseCodes(upperAway);
  const allRelevantFranchiseCodes = Array.from(
    new Set([...homeFranchiseCodes, ...awayFranchiseCodes])
  );

  const [
    deadlineInfo,
    weekMatches,
    teamsRes,
    standingsRes,
    teamStatsRes,
    embargoedKeys,
    conferencesRes,
    h2hRawRows,
  ] = await Promise.all([
    fetchDeadlineInfo(stag, week),
    fetchWeekMatches(stag, week),
    supabase
      .from("an_team")
      .select("TEAM_ID, NAME, NAME_ABBR, MANAGER, stadium_name, scudetto, supercoppa, ACTIVE"),
    supabase
      .from("an_standings")
      .select("team, games_played, win, draws, loss, goal_made, goal_conceded, goal_difference, points, stag")
      .eq("stag", stag),
    supabase
      .from("as_team_stat")
      .select("STAG, WEEK, ID, ALLENATORE, VOTO, MINUTI, GOL, TIRI_SI, TIRI_TOT, PASS_SI, PASS_TOT, POSS, GSUB, GIALLI, ROSSI")
      .eq("STAG", stag)
      .gt("WEEK", 0)
      .in("ID", [upperHome, upperAway]),
    fetchEmbargoedTeamMatchKeys({ season: stag }),
    supabase
      .from("press_conferences")
      .select("id, season, matchday, team_id, manager_name, opponent_team_id, context_summary, question, answer, answered_at, status")
      .eq("season", stag)
      .in("team_id", [upperHome, upperAway])
      .not("answer", "is", null),
    fetchAllRows<any>((from, to) =>
      supabase
        .from("view_team_stats")
        .select("stag, week, home, away, home_gol, away_gol, home_minuti, away_minuti")
        .in("home", allRelevantFranchiseCodes)
        .in("away", allRelevantFranchiseCodes)
        .not("home_minuti", "is", null)
        .gt("home_minuti", 0)
        .range(from, to)
    ),
  ]);

  const teamsMap = new Map<string, any>();
  (teamsRes.data || []).forEach((t: any) => {
    if (t.TEAM_ID) teamsMap.set(String(t.TEAM_ID).trim().toUpperCase(), t);
  });

  const matched =
    weekMatches.find(
      (m) =>
        m.homeTeamId.toUpperCase() === upperHome &&
        m.awayTeamId.toUpperCase() === upperAway
    ) || {
      id: `${stag}-${week}-${upperHome}-${upperAway}`,
      stag,
      week,
      homeTeamId: upperHome,
      homeTeamName: teamsMap.get(upperHome)?.NAME || getHistoricalTeamMeta(upperHome).fullName,
      homeTeamAbbr: teamsMap.get(upperHome)?.NAME_ABBR || upperHome,
      awayTeamId: upperAway,
      awayTeamName: teamsMap.get(upperAway)?.NAME || getHistoricalTeamMeta(upperAway).fullName,
      awayTeamAbbr: teamsMap.get(upperAway)?.NAME_ABBR || upperAway,
      stadium: teamsMap.get(upperHome)?.stadium_name || "Stadio Ufficiale",
      isPlayed: false,
    };

  // Carica eventuali repliche pubbliche alle conferenze stampa
  const confIds = (conferencesRes.data || []).map((c: any) => Number(c.id)).filter(Boolean);
  const repliesMap = new Map<number, PressDeclarationReply[]>();
  if (confIds.length > 0) {
    const { data: repliesData } = await supabase
      .from("press_conference_replies")
      .select("conference_id, team_id, manager_name, reply_text, created_at")
      .in("conference_id", confIds)
      .order("created_at", { ascending: true });

    (repliesData || []).forEach((r: any) => {
      const cid = Number(r.conference_id);
      if (!repliesMap.has(cid)) repliesMap.set(cid, []);
      repliesMap.get(cid)!.push({
        teamId: String(r.team_id || "").trim().toUpperCase(),
        managerName: r.manager_name || "Club",
        replyText: r.reply_text || "",
        createdAt: r.created_at || "",
      });
    });
  }

  const homeTeam = buildTeamSnapshot(
    upperHome,
    teamsMap.get(upperHome),
    standingsRes.data || [],
    teamStatsRes.data || [],
    embargoedKeys,
    stag,
    matched.stadium
  );

  const awayTeam = buildTeamSnapshot(
    upperAway,
    teamsMap.get(upperAway),
    standingsRes.data || [],
    teamStatsRes.data || [],
    embargoedKeys,
    stag,
    matched.stadium
  );

  const h2h = buildH2HSummary(upperHome, upperAway, h2hRawRows);
  const homeDeclarations = buildTeamDeclarations(
    upperHome,
    homeTeam.teamName,
    week,
    conferencesRes.data || [],
    repliesMap
  );
  const awayDeclarations = buildTeamDeclarations(
    upperAway,
    awayTeam.teamName,
    week,
    conferencesRes.data || [],
    repliesMap
  );

  const isLockedForUser = Boolean(deadlineInfo.isLockedForManagers && !isAdmin);

  if (isLockedForUser) {
    return {
      match: matched,
      weekMatches,
      deadlineInfo,
      isLockedForUser: true,
      homeTeam,
      awayTeam,
      h2h,
      homeDeclarations,
      awayDeclarations,
      homeFormation: null,
      awayFormation: null,
      homePlayers: [],
      awayPlayers: [],
      lineupHash: "locked",
    };
  }

  // Formazioni ufficiali + disciplina + dati pubblici/storici giocatori
  const [homeFormation, awayFormation, homeDisc, awayDisc] = await Promise.all([
    fetchTeamSheetFormation(upperHome, stag, week, matched.isPlayed),
    fetchTeamSheetFormation(upperAway, stag, week, matched.isPlayed),
    fetchTeamDisciplinaryStatus(upperHome, stag, week),
    fetchTeamDisciplinaryStatus(upperAway, stag, week),
  ]);

  const homeStarterIds = new Set(
    (homeFormation.starters || []).filter((p): p is Player => Boolean(p)).map((p) => Number(p.ID))
  );
  const awayStarterIds = new Set(
    (awayFormation.starters || []).filter((p): p is Player => Boolean(p)).map((p) => Number(p.ID))
  );

  const homeUniquePlayers: { player: Player; isStarter: boolean }[] = [];
  const seenHome = new Set<number>();
  [...homeFormation.starters, ...homeFormation.bench].forEach((p) => {
    if (!p) return;
    const pid = Number(p.ID);
    if (seenHome.has(pid)) return;
    seenHome.add(pid);
    homeUniquePlayers.push({ player: p, isStarter: homeStarterIds.has(pid) });
  });

  const awayUniquePlayers: { player: Player; isStarter: boolean }[] = [];
  const seenAway = new Set<number>();
  [...awayFormation.starters, ...awayFormation.bench].forEach((p) => {
    if (!p) return;
    const pid = Number(p.ID);
    if (seenAway.has(pid)) return;
    seenAway.add(pid);
    awayUniquePlayers.push({ player: p, isStarter: awayStarterIds.has(pid) });
  });

  const allPlayerIds = Array.from(new Set([...seenHome, ...seenAway]));

  const [
    seasonSummaryRows,
    careerSummaryRows,
    careerSeasonHistoryRows,
    recentMatchRows,
    awardsRows,
    trophiesRows,
  ] = await Promise.all([
    allPlayerIds.length > 0
      ? supabase
          .from("view_player_season_summary")
          .select("player_id, stagione, presenze, titolare, minuti, media_voto, motm, gol, assist, tiri_in, tiri_tot, pass_si, pass_tot, ctrs_si, ctrs_tot, parate, gol_subiti, clean_sheets, gialli, rossi")
          .eq("stagione", stag)
          .in("player_id", allPlayerIds)
      : Promise.resolve({ data: [] }),
    allPlayerIds.length > 0
      ? supabase
          .from("view_player_career_summary")
          .select("player_id, stagioni_giocate, presenze, titolare, minuti, media_voto, motm, gol, assist, parate, clean_sheets, presenze_capitano, is_hof, hof_class, draft_stag, draft_pick, draft_team")
          .in("player_id", allPlayerIds)
      : Promise.resolve({ data: [] }),
    allPlayerIds.length > 0
      ? fetchAllRows<any>((from, to) =>
          supabase
            .from("an_player_career_seasons")
            .select("player_id, stagione, team_id, franchise_id")
            .in("player_id", allPlayerIds)
            .range(from, to)
        )
      : Promise.resolve([]),
    allPlayerIds.length > 0
      ? fetchAllRows<any>((from, to) =>
          supabase
            .from("view_player_stats")
            .select("STAG, WEEK, ID, VOTO, MINUTI, GOL, ASST, GSUB, PARA")
            .in("ID", allPlayerIds)
            .gt("WEEK", 0)
            .gt("MINUTI", 0)
            .order("STAG", { ascending: false })
            .order("WEEK", { ascending: false })
            .range(from, to)
        )
      : Promise.resolve([]),
    allPlayerIds.length > 0
      ? supabase
          .from("player_awards")
          .select("player_id, season, award_type, award_title, team_id, stat_value")
          .in("player_id", allPlayerIds)
          .order("season", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      .from("team_trophies")
      .select("team_id, trophy_type, season_label, season_number")
      .order("season_number", { ascending: true }),
  ]);

  const seasonStatsMap = new Map<number, PlayerSeasonStatsCompact>();
  (seasonSummaryRows.data || []).forEach((r: any) => {
    seasonStatsMap.set(Number(r.player_id), {
      presenze: Number(r.presenze || 0),
      titolare: Number(r.titolare || 0),
      minuti: Number(r.minuti || 0),
      gol: Number(r.gol || 0),
      assist: Number(r.assist || 0),
      mediaVoto:
        r.media_voto !== null && r.media_voto !== undefined
          ? Number(r.media_voto)
          : null,
      motm: Number(r.motm || 0),
      parate: Number(r.parate || 0),
      golSubiti: Number(r.gol_subiti || 0),
      cleanSheets: Number(r.clean_sheets || 0),
      gialli: Number(r.gialli || 0),
      rossi: Number(r.rossi || 0),
      tiriIn: Number(r.tiri_in || 0),
      tiriTot: Number(r.tiri_tot || 0),
      passSi: Number(r.pass_si || 0),
      passTot: Number(r.pass_tot || 0),
      ctrsSi: Number(r.ctrs_si || 0),
      ctrsTot: Number(r.ctrs_tot || 0),
    });
  });

  const careerStatsMap = new Map<number, any>();
  (careerSummaryRows.data || []).forEach((r: any) => {
    careerStatsMap.set(Number(r.player_id), r);
  });

  // Storia per giocatore e mappa (stagione, franchigia) -> giocatori per trovare ex compagni incrociati
  const playerHistoryMap = new Map<number, { stagione: number; teamId: string; franchiseId: string }[]>();
  const playerNameById = new Map<number, string>();
  [...homeUniquePlayers, ...awayUniquePlayers].forEach(({ player }) => {
    playerNameById.set(
      Number(player.ID),
      `${player.Nome || ""} ${player.Cognome || ""}`.trim()
    );
  });

  const seasonFranchiseRoster = new Map<string, Set<number>>();
  careerSeasonHistoryRows.forEach((row: any) => {
    const pid = Number(row.player_id);
    const s = Number(row.stagione);
    const tid = String(row.team_id || "").trim().toUpperCase();
    const fid =
      String(row.franchise_id || "").trim().toUpperCase() ||
      getHistoricalTeamMeta(tid).franchiseCode;
    if (!pid || !tid || tid === "N/D") return;

    if (!playerHistoryMap.has(pid)) playerHistoryMap.set(pid, []);
    playerHistoryMap.get(pid)!.push({ stagione: s, teamId: tid, franchiseId: fid });

    const sfKey = `${s}::${fid}`;
    if (!seasonFranchiseRoster.has(sfKey)) seasonFranchiseRoster.set(sfKey, new Set());
    seasonFranchiseRoster.get(sfKey)!.add(pid);
  });

  // Forma recente (ultime 5 gare giocate per ogni giocatore)
  const recentByPlayer = new Map<number, any[]>();
  recentMatchRows.forEach((r: any) => {
    const pid = Number(r.ID);
    if (!recentByPlayer.has(pid)) recentByPlayer.set(pid, []);
    const list = recentByPlayer.get(pid)!;
    if (list.length < 5) list.push(r);
  });

  // Premi individuali per giocatore
  const awardsByPlayer = new Map<number, string[]>();
  (awardsRows.data || []).forEach((a: any) => {
    const pid = Number(a.player_id);
    if (!awardsByPlayer.has(pid)) awardsByPlayer.set(pid, []);
    const shortTitle = formatShortAwardTitle(a.award_title || a.award_type || "Premio");
    awardsByPlayer.get(pid)!.push(`${shortTitle} (S${a.season})`);
  });

  // Indice trofei di squadra per (season, franchiseCode)
  const trophyBySeasonFranchise = new Map<
    string,
    { type: "scudetto" | "supercoppa"; label: string }[]
  >();
  (trophiesRows.data || []).forEach((t: any) => {
    const tid = String(t.team_id || "").trim().toUpperCase();
    const fid = getHistoricalTeamMeta(tid).franchiseCode;
    const sn = Number(t.season_number);
    if (!fid || !sn) return;
    if (t.trophy_type !== "scudetto" && t.trophy_type !== "supercoppa") return;
    const key = `${sn}::${fid}`;
    if (!trophyBySeasonFranchise.has(key)) trophyBySeasonFranchise.set(key, []);
    trophyBySeasonFranchise.get(key)!.push({
      type: t.trophy_type,
      label:
        t.trophy_type === "scudetto"
          ? `Scudetto S${sn}`
          : `Supercoppa ${t.season_label || `S${sn}`}`,
    });
  });

  const buildSideEntries = (
    list: { player: Player; isStarter: boolean }[],
    ownFranchiseCodes: string[],
    oppFranchiseCodes: string[],
    oppPlayerIds: Set<number>,
    discMap: Record<number, PlayerDisciplinaryStatus>
  ): MatchdayPlayerNoteEntry[] => {
    const ownSet = new Set(ownFranchiseCodes);
    const oppSet = new Set(oppFranchiseCodes);

    // Calcola leader interni (stagione corrente, solo se ci sono stats)
    let maxGol = 0;
    let maxAsst = 0;
    let maxMv = 0;
    list.forEach(({ player }) => {
      const ss = seasonStatsMap.get(Number(player.ID));
      if (!ss) return;
      if (ss.gol > maxGol) maxGol = ss.gol;
      if (ss.assist > maxAsst) maxAsst = ss.assist;
      if (ss.presenze >= 2 && ss.mediaVoto && ss.mediaVoto > maxMv) maxMv = ss.mediaVoto;
    });

    return list.map(({ player, isStarter }) => {
      const pid = Number(player.ID);
      const isGk = player.Posiz === "POR";
      const seasonStats = seasonStatsMap.get(pid) || emptySeasonStats();
      const rawCareer = careerStatsMap.get(pid);
      const careerStats: PlayerCareerStatsCompact = rawCareer
        ? {
            presenze: Number(rawCareer.presenze || 0),
            titolare: Number(rawCareer.titolare || 0),
            minuti: Number(rawCareer.minuti || 0),
            gol: Number(rawCareer.gol || 0),
            assist: Number(rawCareer.assist || 0),
            mediaVoto:
              rawCareer.media_voto !== null && rawCareer.media_voto !== undefined
                ? Number(rawCareer.media_voto)
                : null,
            motm: Number(rawCareer.motm || 0),
            parate: Number(rawCareer.parate || 0),
            cleanSheets: Number(rawCareer.clean_sheets || 0),
            stagioniGiocate: Number(rawCareer.stagioni_giocate || 0),
            presenzeCapitano: Number(rawCareer.presenze_capitano || 0),
          }
        : emptyCareerStats();

      // Storia stagioni: ex squadre, ex avversaria, trofei vinti in carriera, ex compagni
      const history = playerHistoryMap.get(pid) || [];
      const formerTeamNames = new Set<string>();
      const exOppSeasonsSet = new Set<number>();
      let scudettiWon = 0;
      let supercoppeWon = 0;
      const trophyDetails: string[] = [];
      const teammatesMap = new Map<
        number,
        { teamName: string; seasons: Set<number> }
      >();

      history.forEach((h) => {
        const meta = getHistoricalTeamMeta(h.teamId);
        if (!ownSet.has(h.teamId) && !ownSet.has(h.franchiseId)) {
          formerTeamNames.add(meta.franchiseName || meta.fullName);
        }
        if (oppSet.has(h.teamId) || oppSet.has(h.franchiseId)) {
          exOppSeasonsSet.add(h.stagione);
        }

        // Trofei in quella stagione/franchigia
        const tKey = `${h.stagione}::${h.franchiseId}`;
        const wonList = trophyBySeasonFranchise.get(tKey) || [];
        wonList.forEach((tw) => {
          if (!trophyDetails.includes(tw.label)) {
            trophyDetails.push(tw.label);
            if (tw.type === "scudetto") scudettiWon++;
            else supercoppeWon++;
          }
        });

        // Ex compagni oggi nella squadra avversaria
        const mates = seasonFranchiseRoster.get(tKey);
        if (mates) {
          mates.forEach((mateId) => {
            if (mateId === pid || !oppPlayerIds.has(mateId)) return;
            if (!teammatesMap.has(mateId)) {
              teammatesMap.set(mateId, {
                teamName: meta.franchiseName || meta.fullName,
                seasons: new Set(),
              });
            }
            teammatesMap.get(mateId)!.seasons.add(h.stagione);
          });
        }
      });

      const formerTeammatesOnOpponent: FormerTeammateHook[] = Array.from(
        teammatesMap.entries()
      )
        .map(([mateId, info]) => ({
          playerId: mateId,
          playerName: playerNameById.get(mateId) || `#${mateId}`,
          teamName: info.teamName,
          seasons: Array.from(info.seasons).sort((a, b) => a - b),
        }))
        .slice(0, 3);

      // Forma recente
      const recRows = recentByPlayer.get(pid) || [];
      let recentForm: PlayerRecentForm | null = null;
      if (recRows.length > 0) {
        let vSum = 0;
        let vCnt = 0;
        let rGol = 0;
        let rAsst = 0;
        let rCs = 0;
        recRows.forEach((rr) => {
          if (rr.VOTO !== null && rr.VOTO !== undefined && !Number.isNaN(Number(rr.VOTO))) {
            vSum += Number(rr.VOTO);
            vCnt++;
          }
          rGol += Number(rr.GOL || 0);
          rAsst += Number(rr.ASST || 0);
          if (isGk && Number(rr.GSUB || 0) === 0 && Number(rr.MINUTI || 0) >= 45) {
            rCs++;
          }
        });
        const avg = vCnt > 0 ? Number((vSum / vCnt).toFixed(2)) : null;
        recentForm = {
          matchesCount: recRows.length,
          avgRating: avg,
          goals: rGol,
          assists: rAsst,
          cleanSheets: rCs,
          summaryText: formatRecentFormText(isGk, recRows.length, avg, rGol, rAsst, rCs),
        };
      }

      const draftInfo =
        rawCareer?.draft_stag && rawCareer?.draft_pick
          ? `Scelta #${rawCareer.draft_pick} Draft S${rawCareer.draft_stag}${
              rawCareer.draft_team ? ` (${rawCareer.draft_team})` : ""
            }`
          : null;

      return {
        player,
        isStarter,
        seasonStats,
        careerStats,
        disciplinary: discMap[pid] || null,
        facts: {
          formerTeams: Array.from(formerTeamNames),
          isExOpponent: exOppSeasonsSet.size > 0,
          exOpponentSeasons: Array.from(exOppSeasonsSet).sort((a, b) => a - b),
          formerTeammatesOnOpponent,
          awards: awardsByPlayer.get(pid) || [],
          trophies: {
            scudetti: scudettiWon,
            supercoppe: supercoppeWon,
            details: trophyDetails,
          },
          isHof: Boolean(rawCareer?.is_hof),
          hofClass: rawCareer?.hof_class || null,
          draftInfo,
          captainAppearances: careerStats.presenzeCapitano,
          recentForm,
          isTeamTopScorer: maxGol > 0 && seasonStats.gol === maxGol,
          isTeamTopAssist: maxAsst > 0 && seasonStats.assist === maxAsst,
          isTeamBestRating:
            maxMv > 0 &&
            seasonStats.presenze >= 2 &&
            seasonStats.mediaVoto === maxMv,
        },
        aiNotes: [],
        commentaryHooks: [],
      };
    });
  };

  const homePlayers = buildSideEntries(
    homeUniquePlayers,
    homeFranchiseCodes,
    awayFranchiseCodes,
    seenAway,
    homeDisc
  );
  const awayPlayers = buildSideEntries(
    awayUniquePlayers,
    awayFranchiseCodes,
    homeFranchiseCodes,
    seenHome,
    awayDisc
  );

  const lineupHash = computeLineupHash(
    upperHome,
    upperAway,
    homeFormation.starters,
    awayFormation.starters
  );

  return {
    match: matched,
    weekMatches,
    deadlineInfo,
    isLockedForUser: false,
    homeTeam,
    awayTeam,
    h2h,
    homeDeclarations,
    awayDeclarations,
    homeFormation,
    awayFormation,
    homePlayers,
    awayPlayers,
    lineupHash,
  };
}

function buildPlayerProceduralNotes(
  entry: MatchdayPlayerNoteEntry,
  opponentTeamName: string
): { notes: string[]; commentary_hooks: string[] } {
  const { player, seasonStats, careerStats, facts, disciplinary } = entry;
  const isGk = player.Posiz === "POR";
  const notes: string[] = [];
  const hooks: string[] = [];

  // 1. Forma recente
  if (facts.recentForm) {
    notes.push(facts.recentForm.summaryText + ".");
  } else if (seasonStats.presenze === 0 && careerStats.presenze === 0) {
    notes.push("Esordiente assoluto in LCSIM: nessuna presenza ufficiale a referto.");
  } else if (seasonStats.presenze === 0) {
    notes.push(
      `Ancora a zero presenze in questa stagione (${careerStats.presenze} gettoni totali in carriera).`
    );
  }

  // 2. Carriera / leadership / premi / trofei
  if (facts.isHof) {
    notes.push(
      `Membro della Hall of Fame LCSIM${facts.hofClass ? ` (${facts.hofClass})` : ""}.`
    );
  } else if (facts.awards.length > 0) {
    notes.push(`Palmarès individuale: ${facts.awards.slice(0, 2).join(", ")}.`);
  } else if (facts.trophies.scudetti > 0 || facts.trophies.supercoppe > 0) {
    const tParts: string[] = [];
    if (facts.trophies.scudetti > 0) {
      tParts.push(
        facts.trophies.scudetti === 1
          ? "1 Scudetto"
          : `${facts.trophies.scudetti} Scudetti`
      );
    }
    if (facts.trophies.supercoppe > 0) {
      tParts.push(
        facts.trophies.supercoppe === 1
          ? "1 Supercoppa"
          : `${facts.trophies.supercoppe} Supercoppe`
      );
    }
    notes.push(`Trofei in carriera: ${tParts.join(" e ")}.`);
  } else if (careerStats.presenze > 0) {
    const capTxt =
      facts.captainAppearances > 0
        ? `, ${facts.captainAppearances} da capitano`
        : "";
    if (isGk) {
      notes.push(
        `In carriera: ${careerStats.presenze} presenze, ${careerStats.cleanSheets} clean sheet e ${careerStats.parate} parate${capTxt}.`
      );
    } else {
      notes.push(
        `In carriera: ${careerStats.presenze} presenze, ${careerStats.gol} gol e ${careerStats.assist} assist${capTxt}.`
      );
    }
  }

  // 3. Squadre precedenti / draft / leadership stagionale
  if (notes.length < 3) {
    if (facts.isTeamTopScorer) {
      notes.push(`Capocannoniere interno stagionale (${seasonStats.gol} reti).`);
    } else if (facts.isTeamTopAssist) {
      notes.push(`Miglior assistman stagionale del club (${seasonStats.assist} assist).`);
    } else if (facts.isTeamBestRating && seasonStats.mediaVoto !== null) {
      notes.push(`Miglior media voto del club in stagione (${seasonStats.mediaVoto.toFixed(2)}).`);
    } else if (facts.formerTeams.length > 0) {
      notes.push(`Ex maglie indossate: ${facts.formerTeams.slice(0, 3).join(", ")}.`);
    } else if (facts.draftInfo) {
      notes.push(`Provenienza: ${facts.draftInfo}.`);
    }
  }

  // Spunti commento mirati
  if (facts.isExOpponent) {
    const seasonsTxt = facts.exOpponentSeasons.map((s) => `S${s}`).join(", ");
    hooks.push(`Ex della sfida: ha vestito la maglia di ${opponentTeamName} (${seasonsTxt}).`);
  }

  facts.formerTeammatesOnOpponent.forEach((mate) => {
    const seasonsTxt = mate.seasons.map((s) => `S${s}`).join(", ");
    hooks.push(
      `Incrocio con l'ex compagno ${mate.playerName} (${mate.teamName}, ${seasonsTxt}).`
    );
  });

  if (disciplinary?.isSuspended) {
    hooks.push(`Attenzione disciplinare: squalificato (${disciplinary.suspensionDetails || "turno di stop"}).`);
  } else if (disciplinary?.isWarned) {
    hooks.push("Diffidato: un altro giallo comporterà la squalifica.");
  }

  return {
    notes: notes.slice(0, 3),
    commentary_hooks: hooks.slice(0, 2),
  };
}

/**
 * Generatore deterministico a costo zero basato esclusivamente sui fatti verificati dal DB.
 */
export function buildProceduralNotes(bundle: MatchdayNotesBundle): MatchdayAiPayload {
  const { homeTeam, awayTeam, h2h, homePlayers, awayPlayers } = bundle;
  const matchStorylines: string[] = [];

  if (h2h.totalMatches > 0) {
    const playoffTxt =
      h2h.playoffMatches > 0
        ? ` (inclusi ${h2h.playoffMatches} precedenti Playoff: ${h2h.playoffHomeWins}-${h2h.playoffDraws}-${h2h.playoffAwayWins})`
        : "";
    matchStorylines.push(
      `Bilancio storico tra le franchigie: ${h2h.totalMatches} gare — ${h2h.homeWins} vittorie ${homeTeam.teamAbbr}, ${h2h.draws} pareggi, ${h2h.awayWins} vittorie ${awayTeam.teamAbbr}${playoffTxt}.`
    );
  } else {
    matchStorylines.push(
      `Sfida inedita nella storia LCSIM tra ${homeTeam.teamName} e ${awayTeam.teamName}.`
    );
  }

  const allExCount =
    homePlayers.filter((p) => p.isStarter && p.facts.isExOpponent).length +
    awayPlayers.filter((p) => p.isStarter && p.facts.isExOpponent).length;
  const allReunionPairs = homePlayers
    .filter((p) => p.isStarter && p.facts.formerTeammatesOnOpponent.length > 0)
    .length;

  if (allExCount > 0 || allReunionPairs > 0) {
    matchStorylines.push(
      `Partita ricca di incroci: ${allExCount} ex della sfida e ${allReunionPairs} titolari di casa ritrovano un ex compagno tra gli avversari.`
    );
  }

  if (homeTeam.gamesPlayed > 0 || awayTeam.gamesPlayed > 0) {
    matchStorylines.push(
      `Situazione in classifica: ${homeTeam.teamAbbr} ${homeTeam.rank ? `${homeTeam.rank}°` : "—"} (${homeTeam.points} pt, ${homeTeam.goalsFor} GF / ${homeTeam.goalsAgainst} GS) vs ${awayTeam.teamAbbr} ${awayTeam.rank ? `${awayTeam.rank}°` : "—"} (${awayTeam.points} pt, ${awayTeam.goalsFor} GF / ${awayTeam.goalsAgainst} GS).`
    );
  } else {
    matchStorylines.push(
      `Sfida guidata in panchina da ${homeTeam.manager} (${homeTeam.teamAbbr}) contro ${awayTeam.manager} (${awayTeam.teamAbbr}).`
    );
  }

  const players: MatchdayAiPayload["players"] = {};
  homePlayers.forEach((entry) => {
    players[String(entry.player.ID)] = buildPlayerProceduralNotes(
      entry,
      awayTeam.teamName
    );
  });
  awayPlayers.forEach((entry) => {
    players[String(entry.player.ID)] = buildPlayerProceduralNotes(
      entry,
      homeTeam.teamName
    );
  });

  return {
    match_storylines: matchStorylines.slice(0, 3),
    players,
  };
}

async function callGeminiMatchdayJson(
  prompt: string,
  apiKey: string
): Promise<{ payload: MatchdayAiPayload; model: string } | null> {
  for (const model of GEMINI_FREE_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 4096,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!resp.ok) {
        console.warn(`Gemini (${model}) HTTP ${resp.status} per Matchday Notes`);
        continue;
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText || typeof rawText !== "string") continue;

      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "");

      const parsed = JSON.parse(cleaned) as Partial<MatchdayAiPayload>;
      if (!parsed || typeof parsed !== "object" || !parsed.players) continue;

      return {
        payload: {
          match_storylines: Array.isArray(parsed.match_storylines)
            ? parsed.match_storylines.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
            : [],
          players: parsed.players as MatchdayAiPayload["players"],
        },
        model,
      };
    } catch (err) {
      console.warn(`Errore parsing Gemini (${model}) Matchday Notes:`, err);
    }
  }
  return null;
}

function buildCompactFactsPrompt(bundle: MatchdayNotesBundle): string {
  const serializePlayer = (e: MatchdayPlayerNoteEntry) => ({
    id: String(e.player.ID),
    nome: `${e.player.Nome} ${e.player.Cognome}`.trim(),
    ruolo: e.player.Posiz,
    eta: e.player.Età,
    stag: {
      pres: e.seasonStats.presenze,
      gol: e.seasonStats.gol,
      asst: e.seasonStats.assist,
      mv: e.seasonStats.mediaVoto,
      cs: e.seasonStats.cleanSheets,
      par: e.seasonStats.parate,
    },
    carr: {
      pres: e.careerStats.presenze,
      gol: e.careerStats.gol,
      asst: e.careerStats.assist,
      mv: e.careerStats.mediaVoto,
      cs: e.careerStats.cleanSheets,
      cap: e.careerStats.presenzeCapitano,
    },
    forma: e.facts.recentForm?.summaryText || null,
    ex_avv: e.facts.isExOpponent ? e.facts.exOpponentSeasons : [],
    ex_sq: e.facts.formerTeams,
    ex_compagni: e.facts.formerTeammatesOnOpponent.map((m) => `${m.playerName} (${m.teamName} S${m.seasons.join("/")})`),
    premi: e.facts.awards.slice(0, 3),
    trofei: e.facts.trophies.details.slice(0, 4),
    hof: e.facts.isHof,
    draft: e.facts.draftInfo,
    leader: [
      e.facts.isTeamTopScorer ? "TopGol" : null,
      e.facts.isTeamTopAssist ? "TopAssist" : null,
      e.facts.isTeamBestRating ? "BestMV" : null,
    ].filter(Boolean),
    disc: e.disciplinary?.isSuspended
      ? "SQUALIFICATO"
      : e.disciplinary?.isWarned
      ? "DIFFIDATO"
      : null,
  });

  const input = {
    gara: `${bundle.homeTeam.teamName} (${bundle.homeTeam.teamAbbr}, mr ${bundle.homeTeam.manager}) vs ${bundle.awayTeam.teamName} (${bundle.awayTeam.teamAbbr}, mr ${bundle.awayTeam.manager})`,
    h2h: `${bundle.h2h.totalMatches} gare (${bundle.h2h.homeWins}V-${bundle.h2h.draws}N-${bundle.h2h.awayWins}P, playoff: ${bundle.h2h.playoffMatches})`,
    titolari_casa: bundle.homePlayers.filter((p) => p.isStarter).map(serializePlayer),
    titolari_trasferta: bundle.awayPlayers.filter((p) => p.isStarter).map(serializePlayer),
  };

  return `Sei un redattore sportivo di telecronaca per il campionato calcistico LCSIM.
Scrivi appunti BREVI e FATTUALI in italiano per i telecronisti usando SOLO i dati JSON forniti qui sotto.
REGOLE RIGIDE:
- NON inventare nessun fatto, data, trofeo, infortunio o statistica non presente nei dati.
- NON menzionare mai parole come "simulazione", "EA FC", "videogioco", "OVR", "XP", "algoritmo".
- Per ogni giocatore in titolari_casa e titolari_trasferta restituisci 2-3 "notes" brevissime (max 110 caratteri ciascuna) e 0-2 "commentary_hooks" (spunti da dire in diretta, es. ex squadra avversaria, ex compagno incrociato, diffida/squalifica).
- Restituisci anche 3 "match_storylines" brevi per aprire la telecronaca.
- Rispondi SOLO con JSON valido con questa struttura esatta:
{"match_storylines":["..."],"players":{"<id>":{"notes":["..."],"commentary_hooks":["..."]}}}

DATI VERIFICATI:
${JSON.stringify(input)}`;
}

function mergeWithProceduralFallback(
  bundle: MatchdayNotesBundle,
  aiPayload: MatchdayAiPayload
): MatchdayAiPayload {
  const procedural = buildProceduralNotes(bundle);
  const mergedPlayers: MatchdayAiPayload["players"] = {};

  Object.keys(procedural.players).forEach((pid) => {
    const aiP = aiPayload.players?.[pid];
    const procP = procedural.players[pid];
    const notes =
      aiP && Array.isArray(aiP.notes) && aiP.notes.length > 0
        ? aiP.notes.map((n) => String(n).trim()).filter(Boolean).slice(0, 3)
        : procP.notes;
    const hooks =
      aiP && Array.isArray(aiP.commentary_hooks) && aiP.commentary_hooks.length > 0
        ? aiP.commentary_hooks.map((h) => String(h).trim()).filter(Boolean).slice(0, 2)
        : procP.commentary_hooks;

    mergedPlayers[pid] = {
      notes: notes.length > 0 ? notes : procP.notes,
      commentary_hooks: hooks,
    };
  });

  return {
    match_storylines:
      aiPayload.match_storylines.length > 0
        ? aiPayload.match_storylines.slice(0, 3)
        : procedural.match_storylines,
    players: mergedPlayers,
  };
}

/**
 * Legge la cache AI condivisa su Supabase (`matchday_notes_ai`); se assente o se la
 * formazione è cambiata (`lineup_hash`), genera nuovi appunti (Gemini Flash free-tier
 * con fallback deterministico a costo zero) e li salva in cache per tutti i commentatori.
 */
export async function loadOrGenerateMatchdayAiNotes(
  bundle: MatchdayNotesBundle,
  actingUsername: string,
  options?: { forceRegenerate?: boolean }
): Promise<MatchdayAiCacheRecord | null> {
  if (bundle.isLockedForUser || !actingUsername) return null;

  let dbUnavailable = false;
  const stag = bundle.match.stag;
  const week = bundle.match.week;
  const home = bundle.match.homeTeamId.toUpperCase();
  const away = bundle.match.awayTeamId.toUpperCase();

  // 1. Verifica cache Supabase (con gestione trasparente se la migrazione DB non è ancora applicata)
  if (!options?.forceRegenerate) {
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc(
        "rpc_get_matchday_notes_ai",
        {
          p_stag: stag,
          p_week: week,
          p_home_team: home,
          p_away_team: away,
          p_acting_username: actingUsername,
        }
      );

      if (rpcErr) {
        console.warn("Cache matchday_notes_ai non disponibile:", rpcErr.message);
        dbUnavailable = true;
      } else if (rpcRes && typeof rpcRes === "object") {
        const parsed = rpcRes as {
          authorized?: boolean;
          locked?: boolean;
          data?: any;
        };
        if (parsed.locked) return null;
        if (
          parsed.authorized &&
          parsed.data &&
          parsed.data.lineup_hash === bundle.lineupHash &&
          parsed.data.notes_payload
        ) {
          const merged = mergeWithProceduralFallback(
            bundle,
            parsed.data.notes_payload as MatchdayAiPayload
          );
          return {
            lineupHash: parsed.data.lineup_hash,
            payload: merged,
            source: parsed.data.source === "gemini" ? "gemini" : "procedural",
            modelName: parsed.data.model_name || null,
            generatedAt: parsed.data.generated_at || null,
            fromCache: true,
          };
        }
      }
    } catch (err) {
      console.warn("Eccezione lettura cache matchday_notes_ai:", err);
      dbUnavailable = true;
    }
  }

  // 2. Generazione AI (Gemini Flash gratuito) con fallback deterministico
  let finalPayload: MatchdayAiPayload = buildProceduralNotes(bundle);
  let source: "gemini" | "procedural" = "procedural";
  let modelName: string | null = "deterministic-fallback";

  const apiKey = await getGeminiApiKey();
  if (apiKey && apiKey.trim().length > 5) {
    const prompt = buildCompactFactsPrompt(bundle);
    const geminiResult = await callGeminiMatchdayJson(prompt, apiKey.trim());
    if (geminiResult) {
      finalPayload = mergeWithProceduralFallback(bundle, geminiResult.payload);
      source = "gemini";
      modelName = geminiResult.model;
    }
  }

  // 3. Salvataggio cache su Supabase (best-effort se tabella non ancora creata)
  if (!dbUnavailable) {
    try {
      const { error: upsertErr } = await supabase.rpc(
        "rpc_upsert_matchday_notes_ai",
        {
          p_stag: stag,
          p_week: week,
          p_home_team: home,
          p_away_team: away,
          p_lineup_hash: bundle.lineupHash,
          p_notes_payload: finalPayload,
          p_source: source,
          p_model_name: modelName,
          p_acting_username: actingUsername,
        }
      );
      if (upsertErr) {
        console.warn("Salvataggio cache matchday_notes_ai saltato:", upsertErr.message);
        dbUnavailable = true;
      }
    } catch (err) {
      console.warn("Eccezione salvataggio cache matchday_notes_ai:", err);
      dbUnavailable = true;
    }
  }

  return {
    lineupHash: bundle.lineupHash,
    payload: finalPayload,
    source,
    modelName,
    generatedAt: new Date().toISOString(),
    fromCache: false,
    dbUnavailable,
  };
}
