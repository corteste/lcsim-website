import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  GitCompareArrows,
  Info,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserCheck,
  Users,
  Flag,
  LayoutGrid,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  fetchAdminMatchdayLineupDiffs,
  fetchSnapshotSeasonsAndWeeks,
  AdminMatchdayDiffSummary,
  TeamLineupDiffReport,
} from "@/services/adminLineupDiffService";

interface AdminLineupDiffModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type FilterMode = "all" | "changed" | "unchanged";

function formatTimestamp(iso: string | null): string {
  if (!iso) return "N/D";
  try {
    return new Date(iso).toLocaleString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getStatusBadge(report: TeamLineupDiffReport) {
  switch (report.status) {
    case "changed":
      return (
        <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-bold text-[10px]">
          {report.totalChanges} {report.totalChanges === 1 ? "modifica" : "modifiche"}
        </Badge>
      );
    case "unchanged":
      return (
        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold text-[10px] gap-1">
          <CheckCircle2 className="h-3 w-3" />
          Invariata
        </Badge>
      );
    case "no_previous_snapshot":
      return (
        <Badge variant="outline" className="text-muted-foreground border-border text-[10px] font-bold">
          Nessun turno prec.
        </Badge>
      );
    case "no_current_snapshot":
      return (
        <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold text-[10px]">
          Non consegnata
        </Badge>
      );
  }
}

export function AdminLineupDiffModal({ open, onOpenChange }: AdminLineupDiffModalProps) {
  const { isAdmin } = useAuth();

  const [seasons, setSeasons] = useState<number[]>([]);
  const [weeksBySeason, setWeeksBySeason] = useState<Record<number, number[]>>({});
  const [selectedStag, setSelectedStag] = useState<number | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);

  const [summary, setSummary] = useState<AdminMatchdayDiffSummary | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);
  const [isLoadingDiffs, setIsLoadingDiffs] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!open || !isAdmin) return;
    let cancelled = false;
    setIsLoadingMeta(true);
    setErrorMsg(null);

    fetchSnapshotSeasonsAndWeeks()
      .then((meta) => {
        if (cancelled) return;
        setSeasons(meta.seasons);
        setWeeksBySeason(meta.weeksBySeason);
        setSelectedStag((prev) => (prev !== null && meta.seasons.includes(prev) ? prev : meta.defaultStag));
        setSelectedWeek((prev) => {
          const stagKey = meta.defaultStag;
          const avail = meta.weeksBySeason[stagKey] || [];
          if (prev !== null && avail.includes(prev)) return prev;
          return meta.defaultWeek;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err?.message || "Errore nel caricamento stagioni/giornate.");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMeta(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, isAdmin]);

  const loadDiffs = async (stag: number, week: number) => {
    setIsLoadingDiffs(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminMatchdayLineupDiffs(stag, week);
      setSummary(data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Errore durante il calcolo delle differenze.");
      setSummary(null);
    } finally {
      setIsLoadingDiffs(false);
    }
  };

  useEffect(() => {
    if (!open || !isAdmin || selectedStag === null || selectedWeek === null) return;
    void loadDiffs(selectedStag, selectedWeek);
  }, [open, isAdmin, selectedStag, selectedWeek]);

  const availableWeeks = useMemo(() => {
    if (selectedStag === null) return [];
    return weeksBySeason[selectedStag] || [];
  }, [selectedStag, weeksBySeason]);

  const filteredTeams = useMemo(() => {
    if (!summary) return [];
    const q = searchQuery.trim().toLowerCase();
    return summary.teams.filter((t) => {
      if (filterMode === "changed" && t.status !== "changed") return false;
      if (filterMode === "unchanged" && t.status !== "unchanged") return false;
      if (q) {
        return (
          t.teamName.toLowerCase().includes(q) ||
          t.teamId.toLowerCase().includes(q) ||
          t.teamAbbr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [summary, filterMode, searchQuery]);

  if (!isAdmin) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden bg-card border-border shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-5 sm:p-6 pb-4 border-b border-border/80 bg-muted/20 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-violet-500/10 text-violet-500 border border-violet-500/20 shadow-sm shrink-0">
                <GitCompareArrows className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2 flex-wrap">
                  Differenze Formazioni &amp; Tattiche (Admin)
                  <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30 text-[10px] font-black uppercase">
                    Solo Differenze
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Confronto automatico rispetto allo snapshot della giornata precedente. Vengono evidenziate esclusivamente le impostazioni modificate.
                </DialogDescription>
              </div>
            </div>

            {/* Selettori Stagione / Giornata / Refresh */}
            <div className="flex items-center gap-2 flex-wrap">
              <Select
                value={selectedStag !== null ? String(selectedStag) : undefined}
                onValueChange={(val) => {
                  const s = Number(val);
                  setSelectedStag(s);
                  const wList = weeksBySeason[s] || [1];
                  setSelectedWeek(wList[wList.length - 1]);
                }}
                disabled={isLoadingMeta || seasons.length === 0}
              >
                <SelectTrigger className="w-[125px] h-9 text-xs font-bold">
                  <SelectValue placeholder="Stagione" />
                </SelectTrigger>
                <SelectContent>
                  {seasons.map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      Stagione {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={selectedWeek !== null ? String(selectedWeek) : undefined}
                onValueChange={(val) => setSelectedWeek(Number(val))}
                disabled={isLoadingMeta || availableWeeks.length === 0}
              >
                <SelectTrigger className="w-[135px] h-9 text-xs font-bold">
                  <SelectValue placeholder="Giornata" />
                </SelectTrigger>
                <SelectContent>
                  {availableWeeks.map((w) => (
                    <SelectItem key={w} value={String(w)}>
                      {w === 0 ? "Supercoppa (G0)" : `Giornata ${w}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                className="h-9 text-xs font-bold gap-1.5"
                disabled={isLoadingDiffs || selectedStag === null || selectedWeek === null}
                onClick={() => {
                  if (selectedStag !== null && selectedWeek !== null) {
                    void loadDiffs(selectedStag, selectedWeek);
                  }
                }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDiffs ? "animate-spin" : ""}`} />
                Aggiorna
              </Button>
            </div>
          </div>

          {/* KPI Summary */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Con modifiche
                </span>
                <div className="text-lg font-black text-amber-600 dark:text-amber-400">
                  {summary.counts.changed}
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Invariate
                </span>
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {summary.counts.unchanged}
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-border/60 bg-background/50">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Senza turno prec.
                </span>
                <div className="text-lg font-black text-foreground">
                  {summary.counts.noPrevious}
                </div>
              </div>

              <div className="p-2.5 rounded-lg border border-rose-500/20 bg-rose-500/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Non consegnate
                </span>
                <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                  {summary.counts.noCurrent}
                </div>
              </div>
            </div>
          )}

          {/* Filter & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: `Tutte (${summary?.counts.total ?? 0})` },
                  { id: "changed", label: `Solo con modifiche (${summary?.counts.changed ?? 0})` },
                  { id: "unchanged", label: `Senza modifiche (${summary?.counts.unchanged ?? 0})` },
                ] as const
              ).map((f) => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={filterMode === f.id ? "default" : "outline"}
                  className="h-8 text-xs font-bold"
                  onClick={() => setFilterMode(f.id)}
                >
                  {f.label}
                </Button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca squadra..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        </DialogHeader>

        {/* Body */}
        <ScrollArea className="flex-1 px-5 sm:px-6 py-4 max-h-[60vh]">
          {isLoadingMeta || isLoadingDiffs ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
              <span className="text-xs font-semibold">
                Confronto formazioni e impostazioni tattiche in corso...
              </span>
            </div>
          ) : errorMsg ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-center">
              <AlertCircle className="h-8 w-8 text-rose-500" />
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{errorMsg}</p>
            </div>
          ) : filteredTeams.length === 0 ? (
            <div className="py-14 text-center text-xs text-muted-foreground">
              Nessuna squadra corrisponde ai filtri selezionati.
            </div>
          ) : (
            <div className="space-y-3.5 pb-4">
              {filteredTeams.map((team) => (
                <div
                  key={team.teamId}
                  className={`rounded-xl border p-4 space-y-3 transition-colors ${
                    team.status === "changed"
                      ? "border-amber-500/35 bg-amber-500/[0.03]"
                      : team.status === "unchanged"
                      ? "border-emerald-500/25 bg-emerald-500/[0.02]"
                      : team.status === "no_current_snapshot"
                      ? "border-rose-500/25 bg-rose-500/[0.02]"
                      : "border-border/70 bg-muted/15"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-border/60">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-foreground">{team.teamName}</span>
                      <Badge variant="outline" className="font-mono text-[10px] font-bold">
                        {team.teamId}
                      </Badge>
                      {getStatusBadge(team)}
                      {team.prevWeek !== null && team.status !== "no_current_snapshot" && (
                        <span className="text-[11px] font-mono text-muted-foreground">
                          G{team.currentWeek} vs G{team.prevWeek}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Ultima modifica:{" "}
                        <strong className="text-foreground">
                          {formatTimestamp(team.lastModifiedAt)}
                        </strong>
                        {team.submittedBy ? ` (${team.submittedBy})` : ""}
                      </span>
                    </div>
                  </div>

                  {/* Body according to status */}
                  {team.status === "unchanged" && (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-3">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        <strong>Nessuna modifica effettuata</strong> rispetto alla Giornata{" "}
                        {team.prevWeek}: formazione, panchina, tattiche di squadra, istruzioni e
                        calci piazzati sono identici.
                      </span>
                    </div>
                  )}

                  {team.status === "no_previous_snapshot" && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 border border-border/70 rounded-lg p-3">
                      <Info className="h-4 w-4 shrink-0" />
                      <span>
                        Nessuno snapshot della giornata precedente disponibile per il confronto.
                      </span>
                    </div>
                  )}

                  {team.status === "no_current_snapshot" && (
                    <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg p-3">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        Formazione non ancora consegnata per la Giornata {team.currentWeek}.
                      </span>
                    </div>
                  )}

                  {team.status === "changed" && (
                    <div className="space-y-3">
                      {/* 1. Modulo */}
                      {team.formationDiff && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-1.5">
                          <div className="text-[11px] font-black uppercase tracking-wider text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Modulo Modificato
                          </div>
                          <div className="flex items-center gap-2 text-xs font-semibold flex-wrap">
                            <Badge variant="outline" className="font-mono line-through text-muted-foreground">
                              {team.formationDiff.fromName}
                            </Badge>
                            <ArrowRight className="h-3.5 w-3.5 text-amber-500" />
                            <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-300 border border-violet-500/30 font-mono">
                              {team.formationDiff.toName}
                            </Badge>
                          </div>
                        </div>
                      )}

                      {/* 2. Titolari / Slot */}
                      {team.starterDiffs.length > 0 && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5" />
                            Titolari / Slot Modificati ({team.starterDiffs.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {team.starterDiffs.map((d) => (
                              <div
                                key={d.slotIndex}
                                className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-md bg-muted/40 border border-border/60 flex-wrap"
                              >
                                <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                                  #{d.slotIndex + 1}{" "}
                                  {d.fromRole === d.toRole ? d.toRole : `${d.fromRole}→${d.toRole}`}
                                </Badge>
                                <span className="text-muted-foreground line-through">
                                  {d.fromPlayerLabel}
                                </span>
                                <ArrowRight className="h-3 w-3 text-amber-500 shrink-0" />
                                <span className="font-bold text-foreground">
                                  {d.toPlayerLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 3. Panchina */}
                      {team.benchDiffs.length > 0 && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5" />
                            Panchina Modificata ({team.benchDiffs.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {team.benchDiffs.map((d) => (
                              <div
                                key={d.benchIndex}
                                className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-md bg-muted/40 border border-border/60 flex-wrap"
                              >
                                <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                                  {d.slotLabel}
                                </Badge>
                                <span className="text-muted-foreground line-through">
                                  {d.fromPlayerLabel}
                                </span>
                                <ArrowRight className="h-3 w-3 text-sky-500 shrink-0" />
                                <span className="font-bold text-foreground">
                                  {d.toPlayerLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 4. Tattiche di Squadra */}
                      {team.teamTacticsDiffs.length > 0 && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Tattiche di Squadra Modificate ({team.teamTacticsDiffs.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {team.teamTacticsDiffs.map((d) => (
                              <div
                                key={d.field}
                                className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-md bg-muted/40 border border-border/60 flex-wrap"
                              >
                                <span className="font-bold text-foreground">{d.label}:</span>
                                <span className="text-muted-foreground line-through">
                                  {d.fromValue}
                                </span>
                                <ArrowRight className="h-3 w-3 text-emerald-500 shrink-0" />
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {d.toValue}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 5. Istruzioni / Ruoli Giocatore */}
                      {team.instructionDiffs.length > 0 && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5" />
                            Istruzioni / Ruoli Giocatore Modificati ({team.instructionDiffs.length})
                          </div>
                          <div className="space-y-1.5">
                            {team.instructionDiffs.map((d) => (
                              <div
                                key={d.slotIndex}
                                className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-md bg-muted/40 border border-border/60 flex-wrap"
                              >
                                <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                                  #{d.slotIndex + 1} {d.slotRole}
                                </Badge>
                                <span className="font-semibold text-foreground">
                                  {d.playerLabel}:
                                </span>
                                <span className="text-muted-foreground line-through">
                                  {d.fromRoleName} ({d.fromFocusName})
                                </span>
                                <ArrowRight className="h-3 w-3 text-cyan-500 shrink-0" />
                                <span className="font-bold text-cyan-600 dark:text-cyan-400">
                                  {d.toRoleName} ({d.toFocusName})
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 6. Calci Piazzati & Capitano */}
                      {team.setPiecesDiffs.length > 0 && (
                        <div className="rounded-lg border border-border/70 bg-background/60 p-3 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                            <Flag className="h-3.5 w-3.5" />
                            Calci Piazzati &amp; Capitano Modificati ({team.setPiecesDiffs.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {team.setPiecesDiffs.map((d) => (
                              <div
                                key={d.key}
                                className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-md bg-muted/40 border border-border/60 flex-wrap"
                              >
                                <span className="font-bold text-foreground">{d.label}:</span>
                                <span className="text-muted-foreground line-through">
                                  {d.fromPlayerLabel}
                                </span>
                                <ArrowRight className="h-3 w-3 text-orange-500 shrink-0" />
                                <span className="font-bold text-foreground">
                                  {d.toPlayerLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
