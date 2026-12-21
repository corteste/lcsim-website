import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Calendar,
  CloudSun,
  Loader2,
  Lock,
  MapPin,
  MessageSquareQuote,
  Mic,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  BarChart3,
  Crown,
  Award,
  ArrowLeftRight,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  fetchAvailableSeasonsAndWeeks,
  fetchWeekMatches,
} from "@/services/foglioCommentoService";
import {
  MatchdayAiCacheRecord,
  MatchdayNotesBundle,
  MatchdayPlayerNoteEntry,
  TeamSeasonSnapshot,
  fetchMatchdayNotesBundle,
  loadOrGenerateMatchdayAiNotes,
} from "@/services/matchdayNotesService";
import { PlayerStatsHoverCard } from "@/components/matchday/PlayerStatsHoverCard";
import { MatchdayNotesPrintSheet } from "@/components/matchday/MatchdayNotesPrintSheet";
import { getRoleColor, getTeamLogo } from "@/utils/functions";
import { toast } from "sonner";

function formatMv(v: number | null): string {
  return v !== null ? v.toFixed(2) : "—";
}

function formatWeekLabel(week: number): string {
  return week === 0 ? "Supercoppa" : `Giornata ${week}`;
}

export const MatchdayNotes: React.FC = () => {
  const params = useParams<{
    stag?: string;
    week?: string;
    home?: string;
    away?: string;
  }>();
  const navigate = useNavigate();
  const { user, isAdmin, openLogin } = useAuth();

  const [bundle, setBundle] = useState<MatchdayNotesBundle | null>(null);
  const [aiRecord, setAiRecord] = useState<MatchdayAiCacheRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [generatingAi, setGeneratingAi] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [h2hFilter, setH2hFilter] = useState<"all" | "playoff">("all");
  const [activeTeamTab, setActiveTeamTab] = useState<"both" | "home" | "away">("both");

  // Se la rotta non ha parametri espliciti, risolve la prima partita della giornata corrente
  useEffect(() => {
    if (!user) return;
    if (params.stag && params.week && params.home && params.away) return;

    let cancelled = false;
    async function redirectToDefaultMatch() {
      setLoading(true);
      try {
        const meta = await fetchAvailableSeasonsAndWeeks();
        const defaultStag = meta.seasons[0] || 11;
        const weeks = meta.weeksBySeason[defaultStag] || [1];
        const defaultWeek = weeks[0] ?? 1;
        const weekMatches = await fetchWeekMatches(defaultStag, defaultWeek);
        if (cancelled) return;
        if (weekMatches.length > 0) {
          const first = weekMatches[0];
          navigate(
            `/matchday-notes/${defaultStag}/${defaultWeek}/${first.homeTeamId}/${first.awayTeamId}`,
            { replace: true }
          );
        } else {
          setErrorMsg("Nessuna partita disponibile per generare le Matchday Notes.");
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg("Errore nel caricamento delle giornate disponibili.");
          setLoading(false);
        }
      }
    }

    void redirectToDefaultMatch();
    return () => {
      cancelled = true;
    };
  }, [user, params.stag, params.week, params.home, params.away, navigate]);

  // Carica bundle completo dati pubblici/storici
  useEffect(() => {
    if (!user) return;
    if (!params.stag || !params.week || !params.home || !params.away) return;

    const stagNum = Number(params.stag);
    const weekNum = Number(params.week);
    if (Number.isNaN(stagNum) || Number.isNaN(weekNum)) {
      setErrorMsg("Parametri della partita non validi.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadData() {
      setLoading(true);
      setErrorMsg(null);
      setAiRecord(null);
      try {
        const data = await fetchMatchdayNotesBundle(
          stagNum,
          weekNum,
          params.home!,
          params.away!,
          isAdmin
        );
        if (cancelled) return;
        setBundle(data);
        setH2hFilter("all");
      } catch (err) {
        console.error("Errore fetchMatchdayNotesBundle:", err);
        if (!cancelled) {
          setErrorMsg("Impossibile caricare le Matchday Notes per questa partita.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadData();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, params.stag, params.week, params.home, params.away]);

  // Carica/genera appunti AI dalla cache condivisa dopo che le formazioni sono sbloccate
  useEffect(() => {
    if (!user?.username || !bundle || bundle.isLockedForUser) return;

    let cancelled = false;
    async function loadAi() {
      setGeneratingAi(true);
      try {
        const rec = await loadOrGenerateMatchdayAiNotes(bundle!, user!.username);
        if (!cancelled) setAiRecord(rec);
      } catch (err) {
        console.error("Errore caricamento appunti AI:", err);
      } finally {
        if (!cancelled) setGeneratingAi(false);
      }
    }

    void loadAi();
    return () => {
      cancelled = true;
    };
  }, [user?.username, bundle]);

  const handleRegenerateAi = async () => {
    if (!user?.username || !bundle || bundle.isLockedForUser) return;
    setGeneratingAi(true);
    try {
      const rec = await loadOrGenerateMatchdayAiNotes(bundle, user.username, {
        forceRegenerate: true,
      });
      setAiRecord(rec);
      if (rec?.source === "gemini") {
        toast.success(`Appunti AI rigenerati con ${rec.modelName || "Gemini Flash"}.`);
      } else {
        toast.info("Appunti aggiornati dai dati ufficiali (fallback locale gratuito).");
      }
    } catch (err) {
      toast.error("Errore durante la rigenerazione degli appunti.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const formattedDeadline = useMemo(() => {
    if (!bundle?.deadlineInfo.deadlineIso) return "";
    try {
      return new Date(bundle.deadlineInfo.deadlineIso).toLocaleString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }, [bundle?.deadlineInfo.deadlineIso]);

  const visibleH2hMatches = useMemo(() => {
    if (!bundle) return [];
    if (h2hFilter === "playoff") {
      return bundle.h2h.matches.filter((m) => m.phase === "Playoff");
    }
    return bundle.h2h.matches;
  }, [bundle, h2hFilter]);

  const renderTeamComparisonCard = (home: TeamSeasonSnapshot, away: TeamSeasonSnapshot) => {
    const metrics: { label: string; h: string; a: string }[] = [
      { label: "Mister", h: home.manager, a: away.manager },
      {
        label: "Classifica",
        h: `${home.rank ? `${home.rank}°` : "—"} • ${home.points} pt`,
        a: `${away.rank ? `${away.rank}°` : "—"} • ${away.points} pt`,
      },
      {
        label: "Bilancio (V-N-P)",
        h: `${home.wins}-${home.draws}-${home.losses} (${home.gamesPlayed} G)`,
        a: `${away.wins}-${away.draws}-${away.losses} (${away.gamesPlayed} G)`,
      },
      {
        label: "Gol Fatti / Subiti",
        h: `${home.goalsFor} / ${home.goalsAgainst} (DR ${home.goalDiff >= 0 ? "+" : ""}${home.goalDiff})`,
        a: `${away.goalsFor} / ${away.goalsAgainst} (DR ${away.goalDiff >= 0 ? "+" : ""}${away.goalDiff})`,
      },
      { label: "Media Voto", h: formatMv(home.avgRating), a: formatMv(away.avgRating) },
      {
        label: "Possesso Medio",
        h: home.avgPossession !== null ? `${home.avgPossession}%` : "—",
        a: away.avgPossession !== null ? `${away.avgPossession}%` : "—",
      },
      {
        label: "Tiri Porta / Gara",
        h: home.shotsOnTargetPerGame !== null ? String(home.shotsOnTargetPerGame) : "—",
        a: away.shotsOnTargetPerGame !== null ? String(away.shotsOnTargetPerGame) : "—",
      },
      {
        label: "Prec. Passaggi",
        h: home.passAccuracyPct !== null ? `${home.passAccuracyPct}%` : "—",
        a: away.passAccuracyPct !== null ? `${away.passAccuracyPct}%` : "—",
      },
      { label: "Clean Sheets", h: String(home.cleanSheets), a: String(away.cleanSheets) },
      {
        label: "Cartellini (G / R)",
        h: `${home.yellows}G / ${home.reds}R`,
        a: `${away.yellows}G / ${away.reds}R`,
      },
    ];

    return (
      <Card className="border-border/80 bg-card shadow-sm overflow-hidden">
        <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
          <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Confronto Statistiche Stagionali &amp; Mister
          </CardTitle>
          <CardDescription className="text-xs">
            Dati ufficiali sbloccati della Stagione {bundle?.match.stag} (esclusa Supercoppa)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border/50 text-xs">
            {metrics.map((m) => (
              <div
                key={m.label}
                className="grid grid-cols-3 items-center px-4 py-2.5 hover:bg-muted/30 transition-colors gap-2"
              >
                <div className="font-mono font-bold text-foreground text-left truncate">
                  {m.h}
                </div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground text-center">
                  {m.label}
                </div>
                <div className="font-mono font-bold text-foreground text-right truncate">
                  {m.a}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderPlayerCard = (
    entry: MatchdayPlayerNoteEntry,
    teamName: string,
    opponentAbbr: string
  ) => {
    const { player, seasonStats, facts, disciplinary } = entry;
    const isGk = player.Posiz === "POR";
    const aiEntry = aiRecord?.payload.players?.[String(player.ID)];
    const notes = aiEntry?.notes || entry.aiNotes || [];
    const hooks = aiEntry?.commentary_hooks || entry.commentaryHooks || [];

    return (
      <div
        key={player.ID}
        className="p-3.5 rounded-xl border border-border/80 bg-card hover:border-emerald-500/40 transition-colors space-y-2"
      >
        {/* Riga fissa dai dati con HoverCard statistica */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-muted border border-border shrink-0">
              #{player.NumeroMaglia ?? "—"}
            </span>
            <Badge
              variant="outline"
              className={`text-[10px] font-bold px-1.5 py-0 shrink-0 ${getRoleColor(player.Posiz)}`}
            >
              {player.Posiz}
            </Badge>
            <PlayerStatsHoverCard
              entry={entry}
              season={bundle!.match.stag}
              teamName={teamName}
            >
              <Link
                to={`/giocatore/${player.ID}`}
                className="font-extrabold text-sm text-foreground hover:text-primary hover:underline truncate cursor-pointer"
              >
                {player.Nome} {player.Cognome}
              </Link>
            </PlayerStatsHoverCard>
            <span className="text-[11px] text-muted-foreground shrink-0">
              {player.Età ?? "—"} anni
            </span>
          </div>

          {/* Statistiche compatte riga fissa */}
          <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
            <span className="px-1.5 py-0.5 rounded bg-muted/60 text-foreground">
              {seasonStats.presenze} pres
            </span>
            {isGk ? (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                {seasonStats.cleanSheets} CS · {seasonStats.parate} par
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                {seasonStats.gol} G · {seasonStats.assist} A
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 font-bold">
              MV {formatMv(seasonStats.mediaVoto)}
            </span>
          </div>
        </div>

        {/* Badge fattuali rapidi */}
        {(facts.isExOpponent ||
          facts.formerTeammatesOnOpponent.length > 0 ||
          facts.isHof ||
          facts.awards.length > 0 ||
          disciplinary?.isSuspended ||
          disciplinary?.isWarned) && (
          <div className="flex flex-wrap gap-1.5">
            {facts.isExOpponent && (
              <Badge
                variant="outline"
                className="text-[10px] py-0 px-1.5 border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300 gap-1"
              >
                <ArrowLeftRight className="h-2.5 w-2.5" />
                Ex {opponentAbbr}
              </Badge>
            )}
            {facts.formerTeammatesOnOpponent.map((m) => (
              <Badge
                key={m.playerId}
                variant="outline"
                className="text-[10px] py-0 px-1.5 border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 gap-1"
              >
                <Users className="h-2.5 w-2.5" />
                Ex comp. {m.playerName}
              </Badge>
            ))}
            {facts.isHof && (
              <Badge
                variant="outline"
                className="text-[10px] py-0 px-1.5 border-yellow-500/40 bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 gap-1"
              >
                <Crown className="h-2.5 w-2.5" />
                HoF
              </Badge>
            )}
            {facts.awards.slice(0, 1).map((a, idx) => (
              <Badge
                key={idx}
                variant="outline"
                className="text-[10px] py-0 px-1.5 gap-1"
              >
                <Award className="h-2.5 w-2.5 text-amber-500" />
                {a}
              </Badge>
            ))}
            {disciplinary?.isSuspended && (
              <Badge variant="destructive" className="text-[10px] py-0 px-1.5 gap-1">
                <ShieldAlert className="h-2.5 w-2.5" />
                Squalificato
              </Badge>
            )}
            {!disciplinary?.isSuspended && disciplinary?.isWarned && (
              <Badge
                variant="outline"
                className="text-[10px] py-0 px-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                Diffidato
              </Badge>
            )}
          </div>
        )}

        {/* Appunti AI & Spunti commento */}
        {generatingAi && !aiRecord ? (
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-1">
            <Loader2 className="h-3 w-3 animate-spin" />
            Elaborazione appunti dai dati ufficiali...
          </div>
        ) : (
          <div className="space-y-1 text-xs pt-0.5">
            {notes.map((n, idx) => (
              <div key={idx} className="text-foreground/90 leading-snug">
                • {n}
              </div>
            ))}
            {hooks.map((h, idx) => (
              <div
                key={`hook-${idx}`}
                className="text-emerald-700 dark:text-emerald-400 font-semibold leading-snug flex items-start gap-1.5 pt-0.5"
              >
                <Mic className="h-3 w-3 mt-0.5 shrink-0" />
                <span>{h}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderTeamSection = (
    sideLabel: string,
    team: TeamSeasonSnapshot,
    opponentAbbr: string,
    formationName: string,
    players: MatchdayPlayerNoteEntry[]
  ) => {
    const starters = players.filter((p) => p.isStarter);
    const bench = players.filter((p) => !p.isStarter);

    return (
      <Card className="border-border/80 bg-card shadow-sm overflow-hidden">
        <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getTeamLogo(team.teamId)}
                alt={team.teamAbbr}
                className="h-10 w-10 object-contain shrink-0"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  {sideLabel} • Modulo {formationName}
                </div>
                <CardTitle className="text-lg font-black truncate">
                  {team.teamName}
                </CardTitle>
                <div className="text-[11px] text-muted-foreground">
                  Mister: <strong className="text-foreground">{team.manager}</strong>
                </div>
              </div>
            </div>
            <Badge variant="outline" className="font-mono font-bold text-xs shrink-0">
              {team.rank ? `${team.rank}°` : "—"} · {team.points} pt
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          <div className="space-y-2.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Titolari &amp; Appunti ({starters.length})
            </div>
            {starters.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                Nessun titolare disponibile.
              </p>
            ) : (
              <div className="space-y-2">
                {starters.map((entry) =>
                  renderPlayerCard(entry, team.teamName, opponentAbbr)
                )}
              </div>
            )}
          </div>

          {bench.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-border/60">
              <div className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                Panchina ({bench.length}) — passa il mouse per le statistiche
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {bench.map((entry) => {
                  const isGk = entry.player.Posiz === "POR";
                  return (
                    <PlayerStatsHoverCard
                      key={entry.player.ID}
                      entry={entry}
                      season={bundle!.match.stag}
                      teamName={team.teamName}
                    >
                      <Link
                        to={`/giocatore/${entry.player.ID}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border/60 bg-muted/20 hover:bg-muted/50 hover:border-emerald-500/40 transition-colors text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-bold text-[10px] text-muted-foreground w-6 shrink-0">
                            #{entry.player.NumeroMaglia ?? "—"}
                          </span>
                          <span className="font-bold text-foreground truncate">
                            {entry.player.Nome} {entry.player.Cognome}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {entry.player.Posiz}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                          {entry.seasonStats.presenze}P ·{" "}
                          {isGk
                            ? `${entry.seasonStats.cleanSheets}CS`
                            : `${entry.seasonStats.gol}G/${entry.seasonStats.assist}A`}{" "}
                          · {formatMv(entry.seasonStats.mediaVoto)}
                        </span>
                      </Link>
                    </PlayerStatsHoverCard>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="container mx-auto px-4 py-8 space-y-6 print:hidden">
        {/* Barra superiore di navigazione */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/probabili-formazioni")}
            className="text-xs font-bold gap-1.5 self-start"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Torna a Probabili Formazioni
          </Button>

          {user && bundle && (
            <div className="flex flex-wrap items-center gap-2">
              {!bundle.isLockedForUser && (
                <>
                  {aiRecord && (
                    <Badge
                      variant="outline"
                      className="text-[10px] font-bold gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 h-8 px-2.5"
                    >
                      <Sparkles className="h-3 w-3" />
                      {aiRecord.source === "gemini"
                        ? `Appunti AI (${aiRecord.modelName || "Gemini"})`
                        : "Appunti Dati Ufficiali"}
                      {aiRecord.fromCache ? " • Cache" : ""}
                    </Badge>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRegenerateAi}
                    disabled={generatingAi}
                    className="h-8 text-xs font-bold gap-1.5"
                  >
                    {generatingAi ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Rigenera Appunti
                  </Button>
                </>
              )}

              <Button
                type="button"
                size="sm"
                onClick={() => window.print()}
                className="h-8 text-xs font-bold gap-1.5 bg-foreground text-background hover:bg-foreground/90"
              >
                <Printer className="h-3.5 w-3.5" />
                Stampa PDF
              </Button>
            </div>
          )}
        </div>

        {/* Accesso riservato agli utenti autenticati */}
        {!user ? (
          <Card className="border-border/80 bg-card p-10 text-center space-y-4 max-w-xl mx-auto shadow-md">
            <div className="p-4 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 w-16 h-16 mx-auto flex items-center justify-center border border-purple-500/20">
              <Lock className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-black">Matchday Notes Riservate</h1>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Le schede per i commentatori sono visibili a tutti i partecipanti del campionato con il proprio login personale.
              </p>
            </div>
            <Button
              onClick={() => openLogin("login")}
              className="text-xs font-bold gap-1.5"
            >
              Accedi al tuo account
            </Button>
          </Card>
        ) : loading ? (
          <Card className="border-border/80 bg-card p-14 text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-semibold text-muted-foreground">
              Caricamento Matchday Notes e statistiche storiche...
            </p>
          </Card>
        ) : errorMsg || !bundle ? (
          <Card className="border-border/80 bg-card p-10 text-center space-y-3">
            <p className="text-sm font-bold text-destructive">
              {errorMsg || "Partita non trovata."}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/probabili-formazioni")}
            >
              Torna a Probabili Formazioni
            </Button>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Header Partita */}
            <Card className="border-border/80 bg-card shadow-md overflow-hidden">
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase tracking-widest gap-1">
                      <Mic className="h-3 w-3" />
                      Matchday Notes • Telecronaca
                    </Badge>
                    <Badge variant="outline" className="text-[10px] font-mono font-bold">
                      Stagione {bundle.match.stag} • {formatWeekLabel(bundle.match.week)}
                    </Badge>
                    {bundle.deadlineInfo.isLockedForManagers && isAdmin && (
                      <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase tracking-wider gap-1">
                        <ShieldCheck className="h-3 w-3" />
                        Anteprima Admin
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {bundle.match.date && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {bundle.match.date}
                        {bundle.match.matchTime ? ` • ${bundle.match.matchTime}` : ""}
                      </span>
                    )}
                    {bundle.match.stadium && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        {bundle.match.stadium}
                      </span>
                    )}
                    {bundle.match.referee && (
                      <span className="flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-blue-500" />
                        {bundle.match.referee}
                      </span>
                    )}
                    {bundle.match.weather && (
                      <span className="flex items-center gap-1">
                        <CloudSun className="h-3.5 w-3.5 text-amber-500" />
                        {bundle.match.weather}
                      </span>
                    )}
                  </div>
                </div>

                {/* Scoreboard Match */}
                <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4">
                  <div className="flex items-center gap-3 justify-center md:justify-start">
                    <img
                      src={getTeamLogo(bundle.homeTeam.teamId)}
                      alt={bundle.homeTeam.teamAbbr}
                      className="h-12 w-12 object-contain shrink-0"
                    />
                    <div>
                      <div className="text-[10px] uppercase font-bold text-muted-foreground">
                        Casa • Mister {bundle.homeTeam.manager}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                        {bundle.homeTeam.teamName}
                      </h1>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center">
                    <div className="px-5 py-2 rounded-2xl bg-muted border border-border font-mono font-black text-2xl">
                      {bundle.match.isPlayed
                        ? `${bundle.match.homeScore} - ${bundle.match.awayScore}`
                        : "VS"}
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-1">
                      {bundle.match.isPlayed ? "Risultato Ufficiale" : "In programma"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 justify-center md:justify-end">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-bold text-muted-foreground">
                        Trasferta • Mister {bundle.awayTeam.manager}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                        {bundle.awayTeam.teamName}
                      </h1>
                    </div>
                    <img
                      src={getTeamLogo(bundle.awayTeam.teamId)}
                      alt={bundle.awayTeam.teamAbbr}
                      className="h-12 w-12 object-contain shrink-0"
                    />
                  </div>
                </div>

                {/* Switch rapido partite della stessa giornata */}
                {bundle.weekMatches.length > 1 && (
                  <div className="pt-3 border-t border-border/50 flex flex-wrap gap-1.5">
                    {bundle.weekMatches.map((m) => {
                      const active =
                        m.homeTeamId.toUpperCase() === bundle.homeTeam.teamId &&
                        m.awayTeamId.toUpperCase() === bundle.awayTeam.teamId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            navigate(
                              `/matchday-notes/${m.stag}/${m.week}/${m.homeTeamId}/${m.awayTeamId}`
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-muted/40 border-border hover:bg-muted text-foreground"
                          }`}
                        >
                          {m.homeTeamAbbr} vs {m.awayTeamAbbr}
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Spunti chiave pre-match (solo post-scadenza / admin) */}
            {!bundle.isLockedForUser &&
              aiRecord?.payload.match_storylines &&
              aiRecord.payload.match_storylines.length > 0 && (
                <Card className="border-emerald-500/30 bg-emerald-500/5 shadow-xs">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      Spunti Chiave per l&apos;Apertura della Telecronaca
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-sm">
                    {aiRecord.payload.match_storylines.map((line, i) => (
                      <div key={i} className="leading-snug text-foreground">
                        • {line}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

            {/* Blocco 1: Contesto Gara (Stats Squadre + Precedenti H2H) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {renderTeamComparisonCard(bundle.homeTeam, bundle.awayTeam)}

              {/* Card H2H Precedenti Storici */}
              <Card className="border-border/80 bg-card shadow-sm overflow-hidden flex flex-col">
                <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                        <Swords className="h-4 w-4 text-amber-500" />
                        Precedenti Storici (H2H)
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Tutte le sfide tra le due franchigie (inclusi Playoff e rebrand storici)
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={h2hFilter === "all" ? "default" : "outline"}
                        onClick={() => setH2hFilter("all")}
                        className="h-7 text-[11px] font-bold px-2.5"
                      >
                        Tutti ({bundle.h2h.totalMatches})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={h2hFilter === "playoff" ? "default" : "outline"}
                        onClick={() => setH2hFilter("playoff")}
                        className="h-7 text-[11px] font-bold px-2.5"
                      >
                        Playoff ({bundle.h2h.playoffMatches})
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-4 flex-1">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-muted/50 border border-border/70">
                      <div className="font-mono font-black text-lg">
                        {bundle.h2h.homeWins}
                      </div>
                      <div className="text-[10px] font-bold text-muted-foreground">
                        Vittorie {bundle.homeTeam.teamAbbr}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-muted/50 border border-border/70">
                      <div className="font-mono font-black text-lg">
                        {bundle.h2h.draws}
                      </div>
                      <div className="text-[10px] font-bold text-muted-foreground">
                        Pareggi
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-muted/50 border border-border/70">
                      <div className="font-mono font-black text-lg">
                        {bundle.h2h.awayWins}
                      </div>
                      <div className="text-[10px] font-bold text-muted-foreground">
                        Vittorie {bundle.awayTeam.teamAbbr}
                      </div>
                    </div>
                  </div>

                  {visibleH2hMatches.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic text-center py-6">
                      {h2hFilter === "playoff"
                        ? "Nessun precedente nei Playoff tra queste due franchigie."
                        : "Sfida inedita nella storia LCSIM."}
                    </p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-border/50 text-xs pr-1">
                      {visibleH2hMatches.map((m, idx) => (
                        <div
                          key={idx}
                          className="py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-muted-foreground shrink-0">
                              S{m.stag} G{m.week}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[9px] py-0 px-1.5 shrink-0 ${
                                m.phase === "Playoff"
                                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                  : m.phase === "Supercoppa"
                                  ? "border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                                  : ""
                              }`}
                            >
                              {m.phase}
                            </Badge>
                          </div>
                          <div className="font-mono font-bold shrink-0">
                            {m.homeCode}{" "}
                            <span className="px-1.5 py-0.5 rounded bg-muted mx-1">
                              {m.homeGoals} - {m.awayGoals}
                            </span>{" "}
                            {m.awayCode}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Dichiarazioni Giornalistiche */}
            <Card className="border-border/80 bg-card shadow-sm overflow-hidden">
              <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <MessageSquareQuote className="h-4 w-4 text-sky-500" />
                  Dichiarazioni Giornalistiche
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { team: bundle.homeTeam, list: bundle.homeDeclarations },
                  { team: bundle.awayTeam, list: bundle.awayDeclarations },
                ].map(({ team, list }) => (
                  <div
                    key={team.teamId}
                    className="p-3.5 rounded-xl border border-border/70 bg-muted/15 space-y-3"
                  >
                    <div className="flex items-center gap-2 border-b border-border/60 pb-2">
                      <img
                        src={getTeamLogo(team.teamId)}
                        alt={team.teamAbbr}
                        className="h-5 w-5 object-contain"
                      />
                      <span className="font-extrabold text-sm">{team.teamName}</span>
                    </div>
                    {list.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nessuna dichiarazione pubblicata in questa stagione.
                      </p>
                    ) : (
                      list.map((d) => (
                        <div key={d.id} className="space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span className="font-bold text-foreground">
                              {d.managerName}
                            </span>
                            <Badge variant="outline" className="text-[9px] py-0">
                              Giornata {d.matchday}
                            </Badge>
                          </div>
                          {d.question && (
                            <p className="text-[11px] text-muted-foreground">
                              <em>D: {d.question}</em>
                            </p>
                          )}
                          <p className="italic text-foreground/95 leading-relaxed border-l-2 border-emerald-500 pl-2.5">
                            &quot;{d.answer}&quot;
                          </p>
                          {d.replies.length > 0 && (
                            <div className="pl-3 pt-1 space-y-1">
                              {d.replies.map((r, ri) => (
                                <div
                                  key={ri}
                                  className="text-[11px] text-muted-foreground"
                                >
                                  <strong className="text-foreground">
                                    {r.managerName} ({r.teamId}):
                                  </strong>{" "}
                                  &quot;{r.replyText}&quot;
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Blocco 2: Formazioni & Appunti Giocatori */}
            {bundle.isLockedForUser ? (
              <Card className="border-border/80 bg-card p-10 text-center space-y-3 shadow-sm">
                <div className="p-3.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 w-14 h-14 mx-auto flex items-center justify-center border border-amber-500/20">
                  <Lock className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-black">
                  Formazioni e Appunti AI Bloccati fino alla Scadenza
                </h2>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                  Per garantire la regolarità del campionato, gli 11 titolari e gli appunti AI vengono pubblicati automaticamente dopo la scadenza delle consegne.
                </p>
                {formattedDeadline && (
                  <div className="font-mono font-bold text-sm text-foreground">
                    Sblocco previsto: {formattedDeadline}
                  </div>
                )}
              </Card>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-lg font-black flex items-center gap-2">
                    <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    Formazioni in Campo &amp; Appunti Giocatori
                  </h2>
                  <Tabs
                    value={activeTeamTab}
                    onValueChange={(v) => setActiveTeamTab(v as "both" | "home" | "away")}
                  >
                    <TabsList className="h-8 p-0.5">
                      <TabsTrigger value="both" className="text-xs h-7 px-3 font-bold">
                        Entrambe
                      </TabsTrigger>
                      <TabsTrigger value="home" className="text-xs h-7 px-3 font-bold">
                        {bundle.homeTeam.teamAbbr}
                      </TabsTrigger>
                      <TabsTrigger value="away" className="text-xs h-7 px-3 font-bold">
                        {bundle.awayTeam.teamAbbr}
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="both" className="hidden" />
                    <TabsContent value="home" className="hidden" />
                    <TabsContent value="away" className="hidden" />
                  </Tabs>
                </div>

                <div
                  className={`grid gap-6 ${
                    activeTeamTab === "both"
                      ? "grid-cols-1 xl:grid-cols-2"
                      : "grid-cols-1"
                  }`}
                >
                  {(activeTeamTab === "both" || activeTeamTab === "home") &&
                    bundle.homeFormation &&
                    renderTeamSection(
                      "Squadra di Casa",
                      bundle.homeTeam,
                      bundle.awayTeam.teamAbbr,
                      bundle.homeFormation.formationName,
                      bundle.homePlayers
                    )}

                  {(activeTeamTab === "both" || activeTeamTab === "away") &&
                    bundle.awayFormation &&
                    renderTeamSection(
                      "Squadra Ospite",
                      bundle.awayTeam,
                      bundle.homeTeam.teamAbbr,
                      bundle.awayFormation.formationName,
                      bundle.awayPlayers
                    )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Versione Stampabile PDF a basso consumo (3 pagine: Contesto + Casa + Trasferta) */}
      {user && bundle && (
        <MatchdayNotesPrintSheet bundle={bundle} aiRecord={aiRecord} />
      )}
    </div>
  );
};

export default MatchdayNotes;
