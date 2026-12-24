import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Compass,
  Dumbbell,
  Loader2,
  Lock,
  Save,
  Scissors,
  ShieldCheck,
  Store,
  TrendingDown,
  Trophy,
  Unlock,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  confirmAllTrainings,
  fetchLeagueStatusSchedules,
  fetchPendingTrainingsSummary,
  LeagueStatusActionId,
  LeagueStatusMode,
  LeagueStatusSchedule,
  saveLeagueStatusSchedule,
} from "@/services/leagueStatusScheduleService";
import type { DraftState } from "@/services/draftStateService";
import type { ScoutingState } from "@/services/scoutingStateService";
import type { CutsComplianceReport } from "@/services/cutsService";

interface AutomationStateItem {
  id: string;
  action_name: string;
  last_run_at: string | null;
  last_run_by: string | null;
  details?: Record<string, any>;
}

interface LeagueStatusHubProps {
  stateMap: Record<string, AutomationStateItem>;
  draftState: DraftState | null;
  scoutingState: ScoutingState | null;
  isTogglingDraftState: boolean;
  isTogglingScoutingState: boolean;
  cutsReport?: CutsComplianceReport | null;
  isLoadingCuts: boolean;
  authorName: string;
  formatLastRun: (dateStr?: string | null, by?: string | null) => string;
  onRecordAutomationRun: (actionId: string, details: Record<string, any>) => Promise<void>;
  onToggleDraftState: () => Promise<void>;
  onToggleScoutingState: () => Promise<void>;
  onOpenCutsConfirm: () => void;
  onOpenAgingModal: () => void;
  onOpenDecayModal: () => void;
  onRefreshAll: () => Promise<void>;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(23, 59, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatScheduledDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ScheduleEditorRowProps {
  actionId: LeagueStatusActionId;
  schedule?: LeagueStatusSchedule;
  targetOptions?: { value: string; label: string }[];
  defaultTarget?: string;
  authorName: string;
  onSaved: () => Promise<void>;
}

function ScheduleEditorRow({
  actionId,
  schedule,
  targetOptions,
  defaultTarget,
  authorName,
  onSaved,
}: ScheduleEditorRowProps) {
  const [mode, setMode] = useState<LeagueStatusMode>(schedule?.mode || "manual");
  const [dateStr, setDateStr] = useState<string>(toDatetimeLocalValue(schedule?.scheduled_at));
  const [targetAction, setTargetAction] = useState<string>(
    schedule?.target_action || defaultTarget || ""
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMode(schedule?.mode || "manual");
    setDateStr(toDatetimeLocalValue(schedule?.scheduled_at));
    setTargetAction(schedule?.target_action || defaultTarget || "");
  }, [schedule?.mode, schedule?.scheduled_at, schedule?.target_action, defaultTarget]);

  const handleSave = async (nextMode: LeagueStatusMode) => {
    setIsSaving(true);
    try {
      let isoDate: string | null = null;
      if (nextMode === "scheduled") {
        if (!dateStr) {
          toast.error("Inserisci una data e ora valida per la pianificazione automatica.");
          return;
        }
        const parsed = new Date(dateStr);
        if (Number.isNaN(parsed.getTime())) {
          toast.error("Formato data/ora non valido.");
          return;
        }
        isoDate = parsed.toISOString();
      }

      const res = await saveLeagueStatusSchedule({
        actionId,
        mode: nextMode,
        targetAction: nextMode === "scheduled" && targetOptions ? targetAction : null,
        scheduledAt: isoDate,
        adminName: authorName,
      });

      if (!res.success) {
        toast.error(res.error || "Impossibile salvare la pianificazione.");
        return;
      }

      setMode(nextMode);
      toast.success(
        nextMode === "scheduled"
          ? `Pianificazione automatica salvata per ${formatScheduledDate(isoDate)}.`
          : "Modalità impostata su Manuale."
      );
      await onSaved();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border/60 bg-muted/25 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Modalità:
          </span>
          <Button
            type="button"
            size="sm"
            variant={mode === "manual" ? "default" : "outline"}
            className="h-6 px-2 text-[10px] font-bold"
            disabled={isSaving}
            onClick={() => void handleSave("manual")}
          >
            Manuale
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "scheduled" ? "default" : "outline"}
            className="h-6 px-2 text-[10px] font-bold gap-1"
            disabled={isSaving}
            onClick={() => setMode("scheduled")}
          >
            <CalendarClock className="h-3 w-3" />
            Automatica
          </Button>
        </div>

        {schedule?.mode === "scheduled" && schedule.scheduled_at && (
          <Badge
            variant="outline"
            className={`text-[10px] font-mono ${
              schedule.is_executed
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
            }`}
          >
            {schedule.is_executed
              ? `Eseguita il ${formatScheduledDate(schedule.last_executed_at || schedule.scheduled_at)}`
              : `Programmata: ${formatScheduledDate(schedule.scheduled_at)}`}
          </Badge>
        )}
      </div>

      {mode === "scheduled" && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          {targetOptions && targetOptions.length > 0 && (
            <Select value={targetAction} onValueChange={setTargetAction}>
              <SelectTrigger className="h-8 text-xs font-semibold sm:w-44 bg-background">
                <SelectValue placeholder="Azione" />
              </SelectTrigger>
              <SelectContent>
                {targetOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Input
            type="datetime-local"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="h-8 text-xs bg-background flex-1"
          />

          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave("scheduled")}
            disabled={isSaving}
            className="h-8 text-xs font-bold gap-1 shrink-0"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salva Pianificazione
          </Button>
        </div>
      )}
    </div>
  );
}

export function LeagueStatusHub({
  stateMap,
  draftState,
  scoutingState,
  isTogglingDraftState,
  isTogglingScoutingState,
  cutsReport,
  isLoadingCuts,
  authorName,
  formatLastRun,
  onRecordAutomationRun,
  onToggleDraftState,
  onToggleScoutingState,
  onOpenCutsConfirm,
  onOpenAgingModal,
  onOpenDecayModal,
  onRefreshAll,
}: LeagueStatusHubProps) {
  const queryClient = useQueryClient();
  const [confirmTrainingsOpen, setConfirmTrainingsOpen] = useState(false);
  const [isConfirmingTrainings, setIsConfirmingTrainings] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const { data: schedulesMap = {}, refetch: refetchSchedules } = useQuery({
    queryKey: ["league_status_schedules"],
    queryFn: fetchLeagueStatusSchedules,
    staleTime: 15_000,
  });

  const { data: trainingsSummary, refetch: refetchTrainingsSummary } = useQuery({
    queryKey: ["pending_trainings_summary"],
    queryFn: fetchPendingTrainingsSummary,
    staleTime: 15_000,
  });

  const isRosterLocked = stateMap["roster_lock"]?.details?.status === "locked";
  const isMarketOpen = stateMap["market_toggle"]?.details?.status === "open";
  const isScoutingClosed = Boolean(scoutingState?.isClosed);
  const isDraftClosed = Boolean(draftState?.isClosed);

  const activeSchedulesCount = Object.values(schedulesMap).filter(
    (s) => s.mode === "scheduled" && !s.is_executed
  ).length;

  const handleConfirmTrainings = async () => {
    setIsConfirmingTrainings(true);
    try {
      const res = await confirmAllTrainings(authorName);
      if (!res.success) {
        toast.error(res.error || "Errore durante la conferma degli allenamenti.");
        return;
      }
      toast.success(
        `Allenamenti confermati e applicati! Consolidati ${res.confirmed_count ?? 0} calciatori (${res.total_xp_spent ?? 0} XP spesi) su an_player e ea_player_db.`,
        { duration: 6000 }
      );
      setConfirmTrainingsOpen(false);
      await Promise.all([
        refetchTrainingsSummary(),
        refetchSchedules(),
        onRefreshAll(),
        queryClient.invalidateQueries({ queryKey: ["players"] }),
      ]);
    } finally {
      setIsConfirmingTrainings(false);
    }
  };

  const handleManualToggle = async (
    actionId: "roster_lock" | "market_toggle",
    details: Record<string, any>,
    message: string,
    isErrorToast = false
  ) => {
    setBusyAction(actionId);
    try {
      await onRecordAutomationRun(actionId, details);
      if (isErrorToast) toast.error(message);
      else toast.success(message);
      await refetchSchedules();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <Card className="md:col-span-2 border-primary/35 bg-gradient-to-br from-card via-card/95 to-primary/5 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-56 h-56 bg-primary/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />

        <CardHeader className="pb-4 border-b border-border/70">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-primary/15 text-primary border border-primary/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  Centro Controllo Unificato
                </Badge>
                {activeSchedulesCount > 0 && (
                  <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 text-[10px] font-bold gap-1">
                    <CalendarClock className="h-3 w-3" />
                    {activeSchedulesCount} {activeSchedulesCount === 1 ? "automazione attiva" : "automazioni attive"}
                  </Badge>
                )}
              </div>
              <CardTitle className="text-2xl font-black tracking-tight">
                Gestione Status Lega
              </CardTitle>
              <CardDescription className="text-xs">
                Controllo centralizzato di Rose, Calciomercato, Scouting, Draft, Conferma Allenamenti, Tagli, Invecchiamento e Peggioramenti. Ogni voce supporta sia esecuzione <strong>manuale immediata</strong> sia <strong>programmazione automatica</strong> (controllata da <code>pg_cron</code> ogni 5 minuti).
              </CardDescription>
            </div>

            {/* Live Status Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  isRosterLocked
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                }`}
              >
                Rose: {isRosterLocked ? "Bloccate" : "Sbloccate"}
              </Badge>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  isMarketOpen
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-500"
                }`}
              >
                Mercato: {isMarketOpen ? "Aperto" : "Chiuso"}
              </Badge>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  isScoutingClosed
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                }`}
              >
                Scouting: {isScoutingClosed ? "Chiuso" : "Aperto"}
              </Badge>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  isDraftClosed
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                }`}
              >
                Draft: {isDraftClosed ? "Chiuso" : "Aperto"}
              </Badge>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  (trainingsSummary?.draftCount ?? 0) > 0
                    ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-500"
                    : "border-border text-muted-foreground"
                }`}
              >
                Bozze Allen.: {trainingsSummary?.draftCount ?? 0}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 sm:p-6">
          <Tabs defaultValue="toggles" className="w-full space-y-5">
            <TabsList className="grid grid-cols-2 w-full max-w-xl bg-muted/60 p-1">
              <TabsTrigger value="toggles" className="text-xs font-bold gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Interruttori di Stato (4)
              </TabsTrigger>
              <TabsTrigger value="actions" className="text-xs font-bold gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                Azioni di Fase &amp; Stagione (4)
              </TabsTrigger>
            </TabsList>

            {/* ================= TAB 1: INTERRUTTORI DI STATO ================= */}
            <TabsContent value="toggles" className="m-0 grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* 1. Controllo Congelamento Rose */}
              <div
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isRosterLocked
                    ? "border-rose-500/40 bg-rose-500/[0.04]"
                    : "border-border/80 bg-card/80"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-black uppercase ${
                          isRosterLocked
                            ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {isRosterLocked ? "Rose Bloccate" : "Rose Sbloccate"}
                      </Badge>
                      <h3 className="text-base font-black">Controllo Congelamento Rose</h3>
                      <p className="text-xs text-muted-foreground">
                        Blocca o riapre per i manager la modifica della lista tagli e il salvataggio dei piani di allenamento.
                      </p>
                    </div>
                    <Lock className={`h-5 w-5 shrink-0 ${isRosterLocked ? "text-rose-500" : "text-purple-500"}`} />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={isRosterLocked ? "default" : "outline"}
                      disabled={busyAction === "roster_lock"}
                      onClick={() =>
                        void handleManualToggle(
                          "roster_lock",
                          { status: "locked" },
                          "Rose di Lega BLOCCATE. Tagli e salvataggio allenamenti sospesi.",
                          true
                        )
                      }
                      className="flex-1 text-xs font-bold gap-1.5 border-rose-500/30"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Blocca Rose
                    </Button>
                    <Button
                      size="sm"
                      variant={!isRosterLocked ? "default" : "outline"}
                      disabled={busyAction === "roster_lock"}
                      onClick={() =>
                        void handleManualToggle(
                          "roster_lock",
                          { status: "unlocked" },
                          "Rose di Lega SBLOCCATE. Tagli e allenamenti riattivati."
                        )
                      }
                      className="flex-1 text-xs font-bold gap-1.5 border-emerald-500/30"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Sblocca Rose
                    </Button>
                  </div>

                  <ScheduleEditorRow
                    actionId="roster_lock"
                    schedule={schedulesMap["roster_lock"]}
                    targetOptions={[
                      { value: "locked", label: "Blocca Rose" },
                      { value: "unlocked", label: "Sblocca Rose" },
                    ]}
                    defaultTarget={isRosterLocked ? "unlocked" : "locked"}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(stateMap["roster_lock"]?.last_run_at, stateMap["roster_lock"]?.last_run_by)}
                  </span>
                </div>
              </div>

              {/* 2. Controllo Finestra Calciomercato */}
              <div
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isMarketOpen
                    ? "border-emerald-500/40 bg-emerald-500/[0.04]"
                    : "border-rose-500/40 bg-rose-500/[0.04]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-black uppercase ${
                          isMarketOpen
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {isMarketOpen ? "Mercato Aperto" : "Mercato Chiuso"}
                      </Badge>
                      <h3 className="text-base font-black">Controllo Finestra Calciomercato</h3>
                      <p className="text-xs text-muted-foreground">
                        Abilita o sospende l&apos;invio e l&apos;accettazione di nuove proposte di scambio tra club.
                      </p>
                    </div>
                    <Store className={`h-5 w-5 shrink-0 ${isMarketOpen ? "text-emerald-500" : "text-rose-500"}`} />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={isMarketOpen ? "default" : "outline"}
                      disabled={busyAction === "market_toggle"}
                      onClick={() =>
                        void handleManualToggle(
                          "market_toggle",
                          { status: "open" },
                          "Calciomercato APERTO per tutta la lega!"
                        )
                      }
                      className="flex-1 text-xs font-bold gap-1.5 border-emerald-500/30"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Apri Mercato
                    </Button>
                    <Button
                      size="sm"
                      variant={!isMarketOpen ? "default" : "outline"}
                      disabled={busyAction === "market_toggle"}
                      onClick={() =>
                        void handleManualToggle(
                          "market_toggle",
                          { status: "closed" },
                          "Calciomercato CHIUSO. Trattative sospese.",
                          true
                        )
                      }
                      className="flex-1 text-xs font-bold gap-1.5 border-rose-500/30"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Chiudi Mercato
                    </Button>
                  </div>

                  <ScheduleEditorRow
                    actionId="market_toggle"
                    schedule={schedulesMap["market_toggle"]}
                    targetOptions={[
                      { value: "open", label: "Apri Mercato" },
                      { value: "closed", label: "Chiudi Mercato" },
                    ]}
                    defaultTarget={isMarketOpen ? "closed" : "open"}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(stateMap["market_toggle"]?.last_run_at, stateMap["market_toggle"]?.last_run_by)}
                  </span>
                </div>
              </div>

              {/* 3. Apertura / Chiusura Scouting */}
              <div
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isScoutingClosed
                    ? "border-amber-500/40 bg-amber-500/[0.04]"
                    : "border-emerald-500/40 bg-emerald-500/[0.04]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-black uppercase ${
                          isScoutingClosed
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {isScoutingClosed ? "Scouting Chiuso" : "Scouting Aperto"}
                      </Badge>
                      <h3 className="text-base font-black">Apertura / Chiusura Scouting</h3>
                      <p className="text-xs text-muted-foreground">
                        Controlla la spesa di gettoni nello Scouting Rookie (report già sbloccati e graduatoria restano consultabili).
                      </p>
                    </div>
                    <Compass className={`h-5 w-5 shrink-0 ${isScoutingClosed ? "text-amber-500" : "text-emerald-500"}`} />
                  </div>

                  <Button
                    size="sm"
                    onClick={() => void onToggleScoutingState()}
                    disabled={isTogglingScoutingState}
                    className={`w-full text-xs font-bold gap-1.5 ${
                      isScoutingClosed
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-600 hover:bg-amber-700 text-white"
                    }`}
                  >
                    {isTogglingScoutingState ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isScoutingClosed ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {isScoutingClosed ? "Apri Scouting" : "Chiudi Scouting"}
                  </Button>

                  <ScheduleEditorRow
                    actionId="scouting_state"
                    schedule={schedulesMap["scouting_state"]}
                    targetOptions={[
                      { value: "open", label: "Apri Scouting" },
                      { value: "closed", label: "Chiudi Scouting" },
                    ]}
                    defaultTarget={isScoutingClosed ? "open" : "closed"}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima modifica:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(scoutingState?.lastRunAt, scoutingState?.lastRunBy)}
                  </span>
                </div>
              </div>

              {/* 4. Apertura / Chiusura Draft */}
              <div
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isDraftClosed
                    ? "border-amber-500/40 bg-amber-500/[0.04]"
                    : "border-emerald-500/40 bg-emerald-500/[0.04]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-black uppercase ${
                          isDraftClosed
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {isDraftClosed ? "Draft Chiuso" : "Draft Aperto"}
                      </Badge>
                      <h3 className="text-base font-black">Apertura / Chiusura Draft</h3>
                      <p className="text-xs text-muted-foreground">
                        Abilita o blocca conferme di scelta e autopick al Draft ufficiale.
                      </p>
                    </div>
                    <Trophy className={`h-5 w-5 shrink-0 ${isDraftClosed ? "text-amber-500" : "text-emerald-500"}`} />
                  </div>

                  <Button
                    size="sm"
                    onClick={() => void onToggleDraftState()}
                    disabled={isTogglingDraftState}
                    className={`w-full text-xs font-bold gap-1.5 ${
                      isDraftClosed
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-600 hover:bg-amber-700 text-white"
                    }`}
                  >
                    {isTogglingDraftState ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isDraftClosed ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {isDraftClosed ? "Apri Draft" : "Chiudi Draft"}
                  </Button>

                  <ScheduleEditorRow
                    actionId="test_mode"
                    schedule={schedulesMap["test_mode"]}
                    targetOptions={[
                      { value: "open", label: "Apri Draft" },
                      { value: "closed", label: "Chiudi Draft" },
                    ]}
                    defaultTarget={isDraftClosed ? "open" : "closed"}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima modifica:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(draftState?.lastRunAt, draftState?.lastRunBy)}
                  </span>
                </div>
              </div>
            </TabsContent>

            {/* ================= TAB 2: AZIONI DI FASE & STAGIONE ================= */}
            <TabsContent value="actions" className="m-0 grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* 5. Conferma & Applica Allenamenti */}
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/[0.04] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className="border-indigo-500/40 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase"
                      >
                        Nuovo • Consolidamento Totale
                      </Badge>
                      <h3 className="text-base font-black">Conferma &amp; Applica Allenamenti</h3>
                      <p className="text-xs text-muted-foreground">
                        Applica tutte le bozze di allenamento direttamente su <code>an_player</code> (visibile ovunque sul sito) e <code>ea_player_db</code> (export EA FC 25), marcandole come <code>confirmed</code>.
                      </p>
                    </div>
                    <Dumbbell className="h-5 w-5 shrink-0 text-indigo-500" />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-border/60 bg-background/60 p-2 text-center">
                      <div className="text-[10px] text-muted-foreground font-bold uppercase">Bozze</div>
                      <div className="text-base font-black text-indigo-500">
                        {trainingsSummary?.draftCount ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-background/60 p-2 text-center">
                      <div className="text-[10px] text-muted-foreground font-bold uppercase">Club</div>
                      <div className="text-base font-black text-foreground">
                        {trainingsSummary?.teamsWithDrafts ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-background/60 p-2 text-center">
                      <div className="text-[10px] text-muted-foreground font-bold uppercase">XP Totali</div>
                      <div className="text-base font-black text-foreground">
                        {trainingsSummary?.totalDraftXp ?? 0}
                      </div>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    disabled={(trainingsSummary?.draftCount ?? 0) === 0 || isConfirmingTrainings}
                    onClick={() => setConfirmTrainingsOpen(true)}
                    className="w-full text-xs font-bold gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {(trainingsSummary?.draftCount ?? 0) > 0
                      ? `Conferma & Applica Ora (${trainingsSummary?.draftCount})`
                      : "Nessuna Bozza da Applicare"}
                  </Button>

                  <ScheduleEditorRow
                    actionId="confirm_trainings"
                    schedule={schedulesMap["confirm_trainings"]}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(
                      stateMap["confirm_trainings"]?.last_run_at,
                      stateMap["confirm_trainings"]?.last_run_by
                    )}
                  </span>
                </div>
              </div>

              {/* 6. Ufficializza Tagli di Lega */}
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/[0.03] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-black uppercase ${
                          cutsReport?.allCompliant
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {isLoadingCuts
                          ? "Verifica..."
                          : cutsReport?.allCompliant
                          ? "Tutte Conformi"
                          : `Inadempienze (${cutsReport?.nonCompliantTeams?.length ?? 0})`}
                      </Badge>
                      <h3 className="text-base font-black">Ufficializza Tagli di Lega</h3>
                      <p className="text-xs text-muted-foreground">
                        Svincola definitivamente i calciatori in lista tagli, assegna scelte compensatorie e pubblica il comunicato ufficiale.
                      </p>
                    </div>
                    <Scissors className="h-5 w-5 shrink-0 text-rose-500" />
                  </div>

                  <div className="rounded-lg border border-border/60 bg-background/60 p-2.5 text-xs flex items-center justify-between">
                    <span className="text-muted-foreground">Giocatori in lista tagli:</span>
                    <span className="font-mono font-bold text-foreground">
                      {cutsReport?.totalCuts ?? 0} totali
                    </span>
                  </div>

                  {!cutsReport?.allCompliant && (cutsReport?.nonCompliantTeams?.length ?? 0) > 0 && (
                    <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                      {cutsReport?.nonCompliantTeams?.slice(0, 6).map((t) => (
                        <div
                          key={t.teamId}
                          className="text-[11px] flex items-center justify-between px-2 py-1 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        >
                          <span className="font-semibold truncate">{t.teamName}</span>
                          <span className="font-mono shrink-0">Tagliati: {t.cutsCount}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <Button
                    size="sm"
                    disabled={!cutsReport?.allCompliant || (cutsReport?.totalCuts ?? 0) === 0}
                    onClick={onOpenCutsConfirm}
                    className="w-full text-xs font-bold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white disabled:bg-muted disabled:text-muted-foreground"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    {cutsReport?.allCompliant && (cutsReport?.totalCuts ?? 0) > 0
                      ? "Ufficializza Tagli Ora"
                      : "Ufficializza Tagli (In attesa delle squadre)"}
                  </Button>

                  <ScheduleEditorRow
                    actionId="official_cuts"
                    schedule={schedulesMap["official_cuts"]}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(stateMap["official_cuts"]?.last_run_at, stateMap["official_cuts"]?.last_run_by)}
                  </span>
                </div>
              </div>

              {/* 7. Applica Invecchiamento Calciatori */}
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.03] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase"
                      >
                        Stagione &amp; Ritiri
                      </Badge>
                      <h3 className="text-base font-black">Applica Invecchiamento Calciatori</h3>
                      <p className="text-xs text-muted-foreground">
                        Incremento anagrafico (+1 anno), decadimenti over 30 e ritiri ai 35 anni (leggende Hall of Fame automaticamente esentate).
                      </p>
                    </div>
                    <CalendarClock className="h-5 w-5 shrink-0 text-amber-500" />
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onOpenAgingModal}
                    className="w-full text-xs font-bold gap-1.5 border-amber-500/40 hover:bg-amber-500/10"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
                    Configura &amp; Applica Invecchiamento
                  </Button>

                  <ScheduleEditorRow
                    actionId="aging_players"
                    schedule={schedulesMap["aging_players"]}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(stateMap["aging_players"]?.last_run_at, stateMap["aging_players"]?.last_run_by)}
                  </span>
                </div>
              </div>

              {/* 8. Peggioramenti Prestazionali In-Season */}
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/[0.03] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className="border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-black uppercase"
                      >
                        In-Season • Decadimento
                      </Badge>
                      <h3 className="text-base font-black">Peggioramenti Prestazionali In-Season</h3>
                      <p className="text-xs text-muted-foreground">
                        Calcolo e applicazione penalità agli attributi (-1 o -2) per i calciatori con assenze prolungate nelle gare disputate.
                      </p>
                    </div>
                    <TrendingDown className="h-5 w-5 shrink-0 text-rose-500" />
                  </div>

                  <Button
                    size="sm"
                    onClick={onOpenDecayModal}
                    className="w-full text-xs font-bold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                  >
                    <TrendingDown className="h-3.5 w-3.5" />
                    Simula &amp; Applica Peggioramenti
                  </Button>

                  <ScheduleEditorRow
                    actionId="performance_decay"
                    schedule={schedulesMap["performance_decay"]}
                    authorName={authorName}
                    onSaved={async () => {
                      await refetchSchedules();
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-border/50 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 font-sans">
                    <Clock className="h-3 w-3" /> Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[230px]">
                    {formatLastRun(
                      stateMap["performance_decay"]?.last_run_at,
                      stateMap["performance_decay"]?.last_run_by
                    )}
                  </span>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Dialog Conferma Applicazione Allenamenti */}
      <Dialog open={confirmTrainingsOpen} onOpenChange={setConfirmTrainingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Dumbbell className="h-5 w-5 text-indigo-500" />
              Conferma &amp; Applica Allenamenti
            </DialogTitle>
            <DialogDescription>
              Stai per consolidare definitivamente <strong>{trainingsSummary?.draftCount ?? 0} bozze</strong> ({trainingsSummary?.teamsWithDrafts ?? 0} club, {trainingsSummary?.totalDraftXp ?? 0} XP totali).
            </DialogDescription>
          </DialogHeader>

          <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs flex items-start gap-2 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              I nuovi attributi, OVR, ruoli, tratti e XP residui verranno scritti in modo definitivo su <code>an_player</code> e sincronizzati su <code>ea_player_db</code>. Tutte le bozze passeranno a <code>confirmed</code>.
            </span>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setConfirmTrainingsOpen(false)}
              disabled={isConfirmingTrainings}
            >
              Annulla
            </Button>
            <Button
              onClick={handleConfirmTrainings}
              disabled={isConfirmingTrainings}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1.5"
            >
              {isConfirmingTrainings && <Loader2 className="h-4 w-4 animate-spin" />}
              Conferma &amp; Applica Tutto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
