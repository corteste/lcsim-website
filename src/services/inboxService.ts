import { supabase } from "@/supabaseClient";
import {
  fetchPressConferences,
  fetchPendingConferenceForTeam,
  fetchMarketRumors,
  checkIsMarketOpen,
  PressConference,
  MarketRumor,
} from "@/services/aiJournalistService";
import {
  fetchTeamTrades,
  fetchAdminPendingTrades,
  fetchCompletedTrades,
} from "@/services/tradesService";
import { fetchStandings } from "@/services/standingsService";
import { fetchAnnouncements } from "@/services/announcementsService";
import { EnrichedTrade } from "@/types/trades";
import { LeagueAnnouncement } from "@/types/announcements";

export type InboxCategory = "all" | "league" | "trades" | "press" | "rumors" | "preview";

export interface MatchdayScheduleMatch {
  homeTeamId: string;
  homeTeamName: string;
  homeRank?: number;
  homePoints?: number;
  awayTeamId: string;
  awayTeamName: string;
  awayRank?: number;
  awayPoints?: number;
  stadium?: string;
  referee?: string;
  weather?: string;
  date?: string;
  matchTime?: string;
  isPlayed?: boolean;
}

export interface MatchdayTalkingPoint {
  title: string;
  content: string;
  highlight?: string;
}

export interface MatchdayPreviewData {
  week: number;
  season: number;
  headline: string;
  leadParagraph: string;
  bigMatch?: MatchdayScheduleMatch;
  talkingPoints: MatchdayTalkingPoint[];
  matches: MatchdayScheduleMatch[];
}

export interface WeeklyTradeRecapData {
  season: number;
  weekStartDate: string; // YYYY-MM-DD
  weekEndDate: string;   // YYYY-MM-DD
  periodLabel: string;   // es. "17 nov – 23 nov"
  totalTrades: number;
  totalPlayersMoved: number;
  totalPicksMoved: number;
  involvedTeamCount: number;
  trades: EnrichedTrade[];
}

export interface InboxItem {
  id: string;
  category: "league" | "trades" | "press" | "rumors" | "preview";
  title: string;
  snippet: string;
  senderName: string;
  senderTeamId?: string;
  senderRole?: string;
  timestamp: string;
  matchday?: number;
  priority?: "urgent" | "high" | "normal";
  badgeText?: string;
  badgeColor?: string;
  isRead?: boolean;
  pressData?: PressConference;
  rumorData?: MarketRumor;
  tradeData?: EnrichedTrade;
  weeklyTradeRecapData?: WeeklyTradeRecapData;
  previewData?: MatchdayPreviewData;
  announcementData?: LeagueAnnouncement;
  bodyText?: string;
}

// Data di partenza della cadenza settimanale del recap trattative (ogni 7 giorni a partire da oggi)
export const WEEKLY_TRADE_RECAP_START_DATE = "2026-11-23";

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addCalendarDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

function formatShortItalianDate(date: Date): string {
  return date.toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

/**
 * Genera i messaggi di recap settimanale delle trattative concluse (ogni 7 giorni
 * a partire da WEEKLY_TRADE_RECAP_START_DATE), esclusivamente quando il mercato è aperto
 * e solo per le settimane in cui è stato ufficializzato almeno uno scambio.
 */
export function buildWeeklyTradeRecapItems(params: {
  completedTrades: EnrichedTrade[];
  isMarketOpen: boolean;
  season: number;
  now?: Date;
  anchorDateStr?: string;
}): InboxItem[] {
  const {
    completedTrades,
    isMarketOpen,
    season,
    now = new Date(),
    anchorDateStr = WEEKLY_TRADE_RECAP_START_DATE,
  } = params;

  if (!isMarketOpen || !completedTrades || completedTrades.length === 0) {
    return [];
  }

  const [anchorY, anchorM, anchorD] = anchorDateStr.split("-").map(Number);
  if (!anchorY || !anchorM || !anchorD) return [];

  const anchorDate = new Date(anchorY, anchorM - 1, anchorD, 0, 0, 0, 0);
  const nowMs = now.getTime();
  if (nowMs < anchorDate.getTime()) {
    return [];
  }

  const recapItems: InboxItem[] = [];

  for (let edition = 0; edition < 60; edition++) {
    const recapDay = addCalendarDays(anchorDate, edition * 7);
    if (recapDay.getTime() > nowMs) break;

    const windowStart = addCalendarDays(recapDay, -6); // inclusivo (00:00:00)
    const windowEndExclusive = addCalendarDays(recapDay, 1); // esclusivo (00:00:00 giorno successivo)
    const windowStartMs = windowStart.getTime();
    const windowEndMs = windowEndExclusive.getTime();

    const weekTrades = completedTrades
      .filter((t) => {
        if (!t || t.status !== "completed") return false;
        const rawTs = t.completed_at || t.updated_at || t.created_at;
        if (!rawTs) return false;
        const ms = new Date(rawTs).getTime();
        if (Number.isNaN(ms)) return false;
        return ms >= windowStartMs && ms < windowEndMs;
      })
      .sort((a, b) => {
        const aMs = new Date(a.completed_at || a.updated_at || a.created_at).getTime();
        const bMs = new Date(b.completed_at || b.updated_at || b.created_at).getTime();
        return bMs - aMs;
      });

    if (weekTrades.length === 0) continue;

    let totalPlayersMoved = 0;
    let totalPicksMoved = 0;
    const involvedTeams = new Set<string>();

    weekTrades.forEach((t) => {
      totalPlayersMoved +=
        (t.offered_players?.length ?? t.offered_player_ids?.length ?? 0) +
        (t.requested_players?.length ?? t.requested_player_ids?.length ?? 0);
      totalPicksMoved +=
        (t.offered_picks?.length ?? t.offered_pick_numbers?.length ?? 0) +
        (t.requested_picks?.length ?? t.requested_pick_numbers?.length ?? 0);
      if (t.sender_team) involvedTeams.add(t.sender_team);
      if (t.receiver_team) involvedTeams.add(t.receiver_team);
    });

    const weekStartIso = toLocalIsoDate(windowStart);
    const weekEndIso = toLocalIsoDate(recapDay);
    const periodLabel = `${formatShortItalianDate(windowStart)} – ${formatShortItalianDate(recapDay)}`;

    const tradeLabel =
      weekTrades.length === 1 ? "1 scambio ufficiale" : `${weekTrades.length} scambi ufficiali`;
    const assetParts: string[] = [];
    if (totalPlayersMoved > 0) {
      assetParts.push(
        totalPlayersMoved === 1 ? "1 calciatore" : `${totalPlayersMoved} calciatori`
      );
    }
    if (totalPicksMoved > 0) {
      assetParts.push(
        totalPicksMoved === 1 ? "1 scelta Draft" : `${totalPicksMoved} scelte Draft`
      );
    }
    const assetSummary = assetParts.length > 0 ? ` • ${assetParts.join(" e ")}` : "";
    const snippet = `${tradeLabel}${assetSummary} tra ${involvedTeams.size} club.`;

    const latestTradeMs = new Date(
      weekTrades[0].completed_at || weekTrades[0].updated_at || weekTrades[0].created_at
    ).getTime();
    const recapMorningMs = recapDay.getTime() + 9 * 60 * 60 * 1000;
    const candidateMs = Math.max(
      recapMorningMs,
      Number.isNaN(latestTradeMs) ? recapMorningMs : latestTradeMs + 1000
    );
    const timestampMs = Math.min(nowMs, windowEndMs - 1000, candidateMs);

    recapItems.push({
      id: `market_weekly_recap_s${season}_${weekEndIso}`,
      category: "trades",
      title: `📊 Recap Settimanale Mercato (${periodLabel})`,
      snippet,
      senderName: "Osservatorio Mercato LCSIM",
      senderRole: "Bollettino Settimanale Trattative",
      timestamp: new Date(timestampMs).toISOString(),
      priority: "normal",
      badgeText: "Recap Settimanale",
      badgeColor:
        "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30",
      weeklyTradeRecapData: {
        season,
        weekStartDate: weekStartIso,
        weekEndDate: weekEndIso,
        periodLabel,
        totalTrades: weekTrades.length,
        totalPlayersMoved,
        totalPicksMoved,
        involvedTeamCount: involvedTeams.size,
        trades: weekTrades,
      },
    });
  }

  return recapItems;
}

/**
 * Aggrega in un unico feed FM24 tutte le notizie di lega, rumor, conferenze stampa,
 * preview editoriale con spunti di analisi della prossima giornata e messaggi di trattativa.
 */
export async function fetchInboxFeed(params: {
  teamId?: string | null;
  isAdmin?: boolean;
  season?: number;
}): Promise<InboxItem[]> {
  const { teamId, isAdmin, season = 11 } = params;
  const items: InboxItem[] = [];

  try {
    // 1. Chiamate parallele a tutte le sorgenti informative
    const [
      pressList,
      pendingPress,
      rumorsList,
      userTradesList,
      completedTradesList,
      deadlineRes,
      scheduleRes,
      standingsList,
      teamsRes,
      announcementsList,
      isMarketOpen,
    ] = await Promise.all([
      fetchPressConferences(undefined, season, true),
      teamId ? fetchPendingConferenceForTeam(teamId, season) : Promise.resolve(null),
      fetchMarketRumors(25),
      teamId
        ? fetchTeamTrades(teamId)
        : isAdmin
        ? fetchAdminPendingTrades()
        : Promise.resolve([]),
      fetchCompletedTrades(),
      supabase
        .from("league_deadlines")
        .select("week, stag, is_active")
        .eq("stag", season)
        .eq("is_active", true)
        .order("week", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("an_schedule")
        .select("week, stag, home, away, stadium, referee, weather, date, match_time, standings_processed")
        .eq("stag", season)
        .order("week", { ascending: true })
        .order("date", { ascending: true })
        .order("match_time", { ascending: true }),
      fetchStandings(season).catch(() => []),
      supabase
        .from("an_team")
        .select("TEAM_ID, NAME, NAME_ABBR"),
      fetchAnnouncements().catch(() => [] as LeagueAnnouncement[]),
      checkIsMarketOpen().catch(() => false),
    ]);

    // Unifica le trattative completate visibili a tutta la Lega con le trattative del club
    const tradesMap = new Map<string, EnrichedTrade>();
    completedTradesList.forEach((t) => tradesMap.set(t.id, t));
    userTradesList.forEach((t) => tradesMap.set(t.id, t));
    const tradesList = Array.from(tradesMap.values());

    // 1b. Comunicazioni Ufficiali di Lega (Admin / Commissione)
    announcementsList.forEach((ann) => {
      const isUrgent = ann.priority === "urgent";
      items.push({
        id: `league-${ann.id}`,
        category: "league",
        title: ann.title,
        snippet: ann.content || "Comunicato ufficiale della Direzione di Lega.",
        senderName: ann.created_by || "Direzione di Lega",
        senderRole: isUrgent ? "Avviso Urgente Lega" : "Comunicazione Ufficiale",
        timestamp: ann.created_at,
        priority: isUrgent ? "urgent" : "normal",
        badgeText: "Comunicazioni di Lega",
        badgeColor: isUrgent
          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
          : "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
        announcementData: ann,
      });
    });

    // 2. Intervista in attesa per la squadra dell'utente (Massima priorità)
    if (pendingPress) {
      items.push({
        id: `press_pending_${pendingPress.id}`,
        category: "press",
        title:
          pendingPress.matchday === 0
            ? "🎤 Richiesta di Dichiarazione Ufficiale: Speciale Draft"
            : `🎤 Richiesta di Dichiarazione Ufficiale: Giornata ${pendingPress.matchday}`,
        snippet: pendingPress.question,
        senderName: "Giornalista Ufficiale Lega LCSIM",
        senderRole: "Sala Stampa LCSIM",
        senderTeamId: pendingPress.team_id,
        timestamp: pendingPress.created_at,
        matchday: pendingPress.matchday,
        priority: "urgent",
        badgeText: "In Attesa di Risposta",
        badgeColor: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
        pressData: pendingPress,
      });
    }

    // 3. Interviste rilasciate (Sala Stampa)
    pressList.forEach((conf) => {
      const teamName = conf.team?.NAME || conf.team_id;
      const managerName = conf.manager_name || conf.team?.MANAGER || "Presidente";
      const snippet = conf.answer
        ? `"${conf.answer.length > 130 ? conf.answer.slice(0, 130) + "..." : conf.answer}"`
        : conf.question;

      items.push({
        id: `press_${conf.id}`,
        category: "press",
        title: `Dichiarazione Ufficiale: ${teamName} (${managerName})`,
        snippet,
        senderName: `${managerName} (${teamName})`,
        senderRole: conf.matchday === 0 ? "Dichiarazione Pre-Draft" : "Dichiarazione Post-Partita",
        senderTeamId: conf.team_id,
        timestamp: conf.answered_at || conf.created_at,
        matchday: conf.matchday,
        priority: "normal",
        badgeText:
          conf.matchday === 0 ? "Speciale Draft • Sala Stampa" : `G${conf.matchday} • Sala Stampa`,
        badgeColor: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
        pressData: conf,
      });
    });

    // 4. Rumor & Indiscrezioni di Calciomercato (Badge unificato "Voci di Mercato")
    rumorsList.forEach((rumor) => {
      items.push({
        id: `rumor_${rumor.id}`,
        category: "rumors",
        title: rumor.headline,
        snippet: rumor.content.length > 130 ? rumor.content.slice(0, 130) + "..." : rumor.content,
        senderName: rumor.source_label || "LCSIM Gossip / Notizie di Mercato",
        senderRole: "Indiscrezione di Mercato",
        senderTeamId: rumor.involved_team_ids?.[0],
        timestamp: rumor.created_at,
        priority: "normal",
        badgeText: "Voci di Mercato",
        badgeColor: "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30",
        rumorData: rumor,
      });
    });

    // 5. Notizia Editoriale di Analisi della Prossima Giornata
    const scheduleRows = scheduleRes?.data || [];
    const teams = teamsRes?.data || [];
    const standings = standingsList || [];

    const teamMap = new Map<string, { name: string; abbr?: string }>();
    teams.forEach((t) => {
      teamMap.set(t.TEAM_ID, { name: t.NAME || t.TEAM_ID, abbr: t.NAME_ABBR });
    });

    const standingMap = new Map<string, { rank: number; points: number }>();
    standings.forEach((st, idx) => {
      const tid = st.team?.TEAM_ID;
      if (tid) {
        standingMap.set(tid, {
          rank: idx + 1,
          points: st.points ?? 0,
        });
      }
    });

    // Determina targetWeek del prossimo turno
    let targetWeek: number | null = deadlineRes?.data?.week ?? null;
    if (!targetWeek && scheduleRows.length > 0) {
      const unplayed = scheduleRows.find((m) => !m.standings_processed);
      targetWeek = unplayed ? unplayed.week : scheduleRows[scheduleRows.length - 1].week;
    }

    if (targetWeek) {
      const weekMatches = scheduleRows.filter((m) => m.week === targetWeek && m.home && m.away);

      // Verifica che manchino al massimo 5 giorni alla prima partita in programma per la giornata
      const firstMatchDateMs = weekMatches.reduce<number | null>((earliest, m) => {
        if (!m.date) return earliest;
        const dateOnly = String(m.date).slice(0, 10);
        const parsed = new Date(`${dateOnly}T00:00:00`).getTime();
        if (Number.isNaN(parsed)) return earliest;
        return earliest === null || parsed < earliest ? parsed : earliest;
      }, null);

      const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
      const isWithinPreviewWindow =
        firstMatchDateMs !== null && Date.now() >= firstMatchDateMs - FIVE_DAYS_MS;

      // Reminder dinamico: compare dalle 5 ore precedenti al calcio d'inizio della prima partita della giornata
      const firstMatchExact = weekMatches.reduce<{ ms: number; dateOnly: string; timeStr: string } | null>(
        (earliest, m) => {
          if (!m.date) return earliest;
          const dateOnly = String(m.date).slice(0, 10);
          const timeStr = m.match_time ? String(m.match_time).slice(0, 5) : "21:00";
          const parsed = new Date(`${dateOnly}T${timeStr}:00`).getTime();
          if (Number.isNaN(parsed)) return earliest;
          return earliest === null || parsed < earliest.ms
            ? { ms: parsed, dateOnly, timeStr }
            : earliest;
        },
        null
      );

      const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
      const nowMs = Date.now();
      if (
        firstMatchExact &&
        nowMs >= firstMatchExact.ms - FIVE_HOURS_MS &&
        nowMs < firstMatchExact.ms
      ) {
        const diffMin = Math.max(1, Math.round((firstMatchExact.ms - nowMs) / 60000));
        const remHours = Math.floor(diffMin / 60);
        const remMins = diffMin % 60;
        const remainingLabel =
          remHours > 0
            ? remMins > 0
              ? `${remHours}h ${remMins}m`
              : `${remHours}h`
            : `${remMins}m`;
        const dateFormatted = new Date(`${firstMatchExact.dateOnly}T00:00:00`).toLocaleDateString(
          "it-IT",
          { weekday: "long", day: "numeric", month: "long" }
        );

        items.push({
          id: `matchday_reminder_s${season}_g${targetWeek}`,
          category: "league",
          title: `⏰ Promemoria Giornata ${targetWeek}: Inizio tra ${remainingLabel}`,
          snippet: `La Giornata ${targetWeek} della Serie A LCSIM inizia alle ${firstMatchExact.timeStr} (${dateFormatted}).`,
          senderName: "Direzione di Lega LCSIM",
          senderRole: "Promemoria Giornata",
          timestamp: new Date(firstMatchExact.ms - FIVE_HOURS_MS).toISOString(),
          matchday: targetWeek,
          priority: "urgent",
          badgeText: `Tra ${remainingLabel}`,
          badgeColor:
            "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 font-bold",
          bodyText: `La Giornata ${targetWeek} della Serie A LCSIM prenderà il via ${dateFormatted} alle ore ${firstMatchExact.timeStr}.\n\nConsulta il programma completo degli incontri, gli orari ufficiali e gli eventuali collegamenti YouTube nella sezione Calendario.`,
        });
      }

      if (weekMatches.length > 0 && isWithinPreviewWindow) {
        const matchItems: MatchdayScheduleMatch[] = weekMatches.map((m) => {
          const homeInfo = standingMap.get(m.home);
          const awayInfo = standingMap.get(m.away);
          return {
            homeTeamId: m.home,
            homeTeamName: teamMap.get(m.home)?.name || m.home,
            homeRank: homeInfo?.rank,
            homePoints: homeInfo?.points,
            awayTeamId: m.away,
            awayTeamName: teamMap.get(m.away)?.name || m.away,
            awayRank: awayInfo?.rank,
            awayPoints: awayInfo?.points,
            stadium: m.stadium || undefined,
            referee: m.referee || undefined,
            weather: m.weather || undefined,
            date: m.date ? String(m.date) : undefined,
            matchTime: m.match_time || undefined,
            isPlayed: Boolean(m.standings_processed),
          };
        });

        // 5.1 Identifica il Big Match della giornata (somma posizioni in classifica più bassa)
        const sortedByRankSum = [...matchItems].sort((a, b) => {
          const rankA = (a.homeRank ?? 15) + (a.awayRank ?? 15);
          const rankB = (b.homeRank ?? 15) + (b.awayRank ?? 15);
          return rankA - rankB;
        });
        const bigMatch = sortedByRankSum[0] || matchItems[0];

        // 5.2 Scontri diretti e distanze corte (distanza <= 3 punti)
        const closeMatches = matchItems.filter(
          (m) =>
            m !== bigMatch &&
            m.homePoints !== undefined &&
            m.awayPoints !== undefined &&
            Math.abs(m.homePoints - m.awayPoints) <= 3
        );

        // 5.3 Match della squadra utente & eventuale rivalità SKA-MAR
        const userMatch = teamId
          ? matchItems.find((m) => m.homeTeamId === teamId || m.awayTeamId === teamId)
          : null;

        const karalisMarsMatch = matchItems.find(
          (m) =>
            (m.homeTeamId === "SKA" && m.awayTeamId === "MAR") ||
            (m.homeTeamId === "MAR" && m.awayTeamId === "SKA")
        );

        // 5.4 Costruzione spunti di analisi editoriale
        const talkingPoints: MatchdayTalkingPoint[] = [];

        // Spunto Rivalità Accesa: Karalis (SKA) vs Mar's Attack (MAR)
        if (karalisMarsMatch) {
          const stadiumName = karalisMarsMatch.stadium || "lo stadio";
          talkingPoints.push({
            title: `🔥 Allerta Rivalità: ${karalisMarsMatch.homeTeamName} vs ${karalisMarsMatch.awayTeamName}`,
            content: `Clima rovente in vista della sfida più sentita e tesa della Lega: tra ${karalisMarsMatch.homeTeamName} e ${karalisMarsMatch.awayTeamName} non è mai una gara qualunque. Alla vigilia si respira elettricità pura dentro e fuori ${stadiumName}, con le autorità in allerta per possibili tensioni e scontri tra le due tifoserie rivali e una battaglia senza esclusione di colpi sul rettangolo di gioco.`,
            highlight: "Rivalità Infuocata",
          });
        }

        // Spunto 1: Big Match
        if (bigMatch && bigMatch !== karalisMarsMatch) {
          const diffPt = Math.abs((bigMatch.homePoints ?? 0) - (bigMatch.awayPoints ?? 0));
          const homeRankStr = bigMatch.homeRank ? `#${bigMatch.homeRank}` : "";
          const awayRankStr = bigMatch.awayRank ? `#${bigMatch.awayRank}` : "";
          talkingPoints.push({
            title: `Riflettori sul Big Match: ${bigMatch.homeTeamName} contro ${bigMatch.awayTeamName}`,
            content: `La sfida di cartello del turno mette a confronto due tra le formazioni più ambiziose della lega (${homeRankStr} contro ${awayRankStr}). Distanziate da ${
              diffPt === 0 ? "pari punti" : `soli ${diffPt} punti`
            }, la posta in palio allo Stadio ${bigMatch.stadium || "Comunale"} vale un deciso scatto nella corsa al vertice.`,
            highlight: "Scontro al Vertice",
          });
        }

        // Spunto 2: Scontri diretti
        if (closeMatches.length > 0) {
          const matchupsNames = closeMatches
            .slice(0, 2)
            .map((m) => `${m.homeTeamName} vs ${m.awayTeamName}`)
            .join(" e ");
          talkingPoints.push({
            title: "Scontri Diretti e Punti Salvezza/Playoff",
            content: `Turno ad altissima intensità con duelli sul filo di lana: ${matchupsNames}. La cortissima forbice in graduatoria trasforma ogni singolo dettaglio in potenziale spartiacque per la griglia finale.`,
            highlight: "Equilibrio Totale",
          });
        }

        // Spunto 3: Fattore campo & Tattica
        talkingPoints.push({
          title: "Fattore Campo e Gestione delle Rotazioni",
          content: `In questa ${targetWeek}ª giornata il rendimento tra le mura amiche e la solidità delle difese saranno l'ago della bilancia. Chi riuscirà a mantenere alta l'intensità atletica senza sbilanciarsi trarrà il massimo dividendo dal turno.`,
          highlight: "Chiave Tattica",
        });

        // Spunto 4: Focus sul club dell'utente (se applicabile)
        if (userMatch && userMatch !== bigMatch) {
          const isHome = userMatch.homeTeamId === teamId;
          const oppName = isHome ? userMatch.awayTeamName : userMatch.homeTeamName;
          talkingPoints.push({
            title: `Focus Squadra: L'impegno contro ${oppName}`,
            content: `Per il tuo club si profila una prova di maturità importante ${
              isHome ? "davanti ai propri tifosi" : "in trasferta"
            }. Impostare un pressing ragionato e concretizzare le ripartenze saranno i fattori chiave del match.`,
            highlight: "Il Tuo Club",
          });
        }

        const headline = karalisMarsMatch
          ? `Speciale Giornata ${targetWeek}: Clima Rovente per ${karalisMarsMatch.homeTeamName}-${karalisMarsMatch.awayTeamName}`
          : `Speciale Giornata ${targetWeek}: Analisi, Big Match e Spunti del Prossimo Turno`;
        const leadParagraph = karalisMarsMatch
          ? `Il campionato di Serie A LCSIM si prepara a vivere una ${targetWeek}ª giornata ad altissima tensione. Tutti gli occhi sono puntati sull'infuocato scontro tra ${karalisMarsMatch.homeTeamName} e ${karalisMarsMatch.awayTeamName}, una rivalità viscerale che accende gli animi tra sfottò, rischio di scontri tra tifoserie e una posta in palio pesantissima.`
          : `Il campionato di Serie A LCSIM si prepara a vivere la sua ${targetWeek}ª giornata. Con ${matchItems.length} partite in programma, il turno offre incroci determinanti per le gerarchie della classifica e la lotta alle posizioni nobili.`;

        items.push({
          id: `preview_matchday_${targetWeek}`,
          category: "preview",
          title: karalisMarsMatch
            ? `🔥 Speciale Giornata ${targetWeek}: Alta Tensione per ${karalisMarsMatch.homeTeamName}-${karalisMarsMatch.awayTeamName}`
            : `🗞️ Speciale Giornata ${targetWeek}: Analisi del Turno e Spunti Tattici`,
          snippet: karalisMarsMatch
            ? `Rivalità incandescente tra ${karalisMarsMatch.homeTeamName} e ${karalisMarsMatch.awayTeamName}: vigilia tesa, rischio scontri tra tifoserie e il programma completo della giornata.`
            : `Riflettori puntati sul big match ${bigMatch.homeTeamName}-${bigMatch.awayTeamName} e i temi caldi del prossimo turno di campionato.`,
          senderName: "Redazione Sportiva LCSIM",
          senderRole: "Ufficio Stampa & Analisi",
          timestamp: new Date().toISOString(),
          matchday: targetWeek,
          priority: "high",
          badgeText: `G${targetWeek} • Speciale Turno`,
          badgeColor: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
          previewData: {
            week: targetWeek,
            season,
            headline,
            leadParagraph,
            bigMatch,
            talkingPoints,
            matches: matchItems,
          },
        });
      }
    }

    // 6. Messaggi & Trattative di Squadra (o approvazioni Admin)
    tradesList.forEach((trade) => {
      const isReceived = teamId && trade.receiver_team === teamId && trade.status === "pending";

      let tradeTitle = `Trattativa: ${trade.sender_team} ↔ ${trade.receiver_team}`;
      let tradeBadge = "Trattativa";
      let tradeColor = "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30";
      let priority: "urgent" | "high" | "normal" = "normal";

      if (isReceived) {
        tradeTitle = `📥 Nuova Offerta di Scambio ricevuta da ${trade.sender_team_name || trade.sender_team}`;
        tradeBadge = "Offerta Ricevuta";
        tradeColor = "bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/40 font-bold";
        priority = "urgent";
      } else if (trade.status === "pending_admin") {
        tradeTitle = `🤝 Accordo Raggiunto: in attesa di firma Admin (${trade.sender_team} ↔ ${trade.receiver_team})`;
        tradeBadge = "In Convalida Lega";
        tradeColor = "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
        priority = isAdmin ? "urgent" : "high";
      } else if (trade.status === "completed") {
        tradeTitle = `🏆 Ufficiale: Accordo di Mercato tra ${trade.sender_team_name || trade.sender_team} e ${trade.receiver_team_name || trade.receiver_team}`;
        tradeBadge = "Trasferimento Ufficiale";
        tradeColor = "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
      } else if (trade.status === "rejected" || trade.status === "admin_rejected") {
        tradeTitle = `❌ Scambio Declinato: ${trade.sender_team} ↔ ${trade.receiver_team}`;
        tradeBadge = "Non Concluso";
        tradeColor = "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
      } else if (trade.status === "cancelled") {
        tradeTitle = `🚫 Scambio Annullato: ${trade.sender_team} ↔ ${trade.receiver_team}`;
        tradeBadge = "Annullato";
        tradeColor = "bg-muted text-muted-foreground border-border/60";
      }

      const formatAssetSnippet = (
        players?: { Cognome: string }[],
        picks?: { pick_overall: number }[]
      ) => {
        const playerNames = (players || []).map((p) => p.Cognome);
        const pickCount = (picks || []).length;

        if (playerNames.length > 0 && pickCount > 0) {
          const pickLabel = pickCount === 1 ? "+1 Scelta" : `+${pickCount} Scelte`;
          return `${playerNames.join(", ")} (${pickLabel})`;
        } else if (playerNames.length > 0) {
          return playerNames.join(", ");
        } else if (pickCount > 0) {
          return pickCount === 1 ? "1 Scelta Draft" : `${pickCount} Scelte Draft`;
        }
        return "Nessun asset";
      };

      const offeredSnippet = formatAssetSnippet(trade.offered_players, trade.offered_picks);
      const requestedSnippet = formatAssetSnippet(trade.requested_players, trade.requested_picks);
      const baseSnippet = `Offerti: ${offeredSnippet} ➔ Richiesti: ${requestedSnippet}`;
      const rejectReason = trade.rejection_reason?.trim();
      const snippet =
        rejectReason &&
        (trade.status === "rejected" ||
          trade.status === "admin_rejected" ||
          trade.status === "cancelled")
          ? `${baseSnippet} • Motivo: "${rejectReason}"`
          : baseSnippet;

      items.push({
        id: `trade_${trade.id}`,
        category: "trades",
        title: tradeTitle,
        snippet,
        senderName: trade.sender_team_name || trade.sender_team,
        senderRole: "Canale Calciomercato",
        senderTeamId: trade.sender_team,
        timestamp: trade.updated_at || trade.created_at,
        priority,
        badgeText: tradeBadge,
        badgeColor: tradeColor,
        tradeData: trade,
      });
    });

    // 6b. Recap settimanale delle trattative concluse (ogni 7 giorni dal 23/11/2026, solo a mercato aperto)
    const weeklyRecaps = buildWeeklyTradeRecapItems({
      completedTrades: completedTradesList,
      isMarketOpen,
      season,
    });
    weeklyRecaps.forEach((recap) => items.push(recap));

    // 7. Ordinamento cronologico ponderato per priorità:
    // Urgenti sempre in cima, poi in ordine di data decrescente
    items.sort((a, b) => {
      const pScore = (p?: string) => (p === "urgent" ? 3 : p === "high" ? 2 : 1);
      const scoreDiff = pScore(b.priority) - pScore(a.priority);
      if (scoreDiff !== 0) return scoreDiff;

      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  } catch (err) {
    console.error("Errore aggregazione feed inbox:", err);
  }

  return items;
}
