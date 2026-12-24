import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import RequireAuthPrompt from "@/components/RequireAuthPrompt";
import {
  Download,
  Database,
  CalendarClock,
  Store,
  Lock,
  Unlock,
  ShieldCheck,
  AlertTriangle,
  FileSpreadsheet,
  Cpu,
  Info,
  UploadCloud,
  FileText,
  Clock,
  Sparkles,
  CheckCircle2,
  Scissors,
  Loader2,
  Users,
  FlaskConical,
  Bug,
  Check,
  RotateCcw,
  ExternalLink,
  RefreshCw,
  MessageSquare,
  GitCompareArrows
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/supabaseClient";
import { exportEADatabaseTSV } from "@/services/eaPlayerDbService";
import { ImportRookieModal } from "@/components/admin/ImportRookieModal";
import { AgingModal } from "@/components/admin/AgingModal";
import { MatchResultsManagerModal } from "@/components/admin/MatchResultsManagerModal";
import { PerformanceDecayModal } from "@/components/admin/PerformanceDecayModal";
import { ScheduleGeneratorModal } from "@/components/admin/ScheduleGeneratorModal";
import { AdminLineupDiffModal } from "@/components/admin/AdminLineupDiffModal";
import { MatchYoutubeManagerCard } from "@/components/admin/MatchYoutubeManagerCard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCutsComplianceReport, executeOfficialCutsRpc } from "@/services/cutsService";
import { generatePressQuestionsForMatchday, generateRandomMarketRumors } from "@/services/aiJournalistService";
import { Newspaper, Mic2, Flame, Camera, Trophy, TrendingDown, UserCheck, Pencil, CalendarDays, Compass } from "lucide-react";
import { EditCoachModal } from "@/components/team/EditCoachModal";
import { SUPABASE_STORAGE_URL } from "@/constants/App";
import { getDraftState, setDraftState, DraftState } from "@/services/draftStateService";
import { getScoutingState, setScoutingState, ScoutingState } from "@/services/scoutingStateService";
import { fetchBugReports, updateBugReportStatus, BugReport, BUG_CATEGORIES } from "@/services/bugReportService";

interface AutomationStateItem {
  id: string;
  action_name: string;
  last_run_at: string | null;
  last_run_by: string | null;
  details?: Record<string, any>;
}

export default function AdminAutomazioni() {
  const { user, isAdmin } = useAuth();

  // State timestamps
  const [stateMap, setStateMap] = useState<Record<string, AutomationStateItem>>({});
  const [isLoadingState, setIsLoadingState] = useState(true);

  const [editingCoachTeam, setEditingCoachTeam] = useState<{
    teamId: string;
    name: string;
    manager: string | null;
  } | null>(null);

  const { data: adminTeamsList = [], refetch: refetchAdminTeams } = useQuery({
    queryKey: ["admin_teams_coach_list"],
    queryFn: async () => {
      const { data } = await supabase.rpc("rpc_get_all_teams_status");
      return (data || []) as Array<{
        team_id: string;
        name: string;
        name_abbr: string;
        manager: string | null;
        is_claimed: boolean;
        claimed_by_name: string | null;
        claimed_by_username: string | null;
      }>;
    },
    staleTime: 30 * 1000,
  });

  // Export States
  const [isExportingFull, setIsExportingFull] = useState(false);
  const [isExportingSnippet, setIsExportingSnippet] = useState(false);
  const [patchModalOpen, setPatchModalOpen] = useState(false);
  const [patchFile, setPatchFile] = useState<File | null>(null);
  const [isPatching, setIsPatching] = useState(false);
  const [rookieModalOpen, setRookieModalOpen] = useState(false);
  const [agingModalOpen, setAgingModalOpen] = useState(false);
  const [matchResultsModalOpen, setMatchResultsModalOpen] = useState(false);
  const [decayModalOpen, setDecayModalOpen] = useState(false);
  const [scheduleGeneratorModalOpen, setScheduleGeneratorModalOpen] = useState(false);
  const [lineupDiffModalOpen, setLineupDiffModalOpen] = useState(false);

  // Official cuts state & query
  const queryClient = useQueryClient();
  const [cutsConfirmOpen, setCutsConfirmOpen] = useState(false);
  const [isExecutingCuts, setIsExecutingCuts] = useState(false);

  const {
    data: cutsReport,
    isLoading: isLoadingCuts,
    refetch: refetchCutsReport,
  } = useQuery({
    queryKey: ["cuts_compliance_report"],
    queryFn: () => getCutsComplianceReport(),
    enabled: Boolean(user && isAdmin),
  });

  const handleExecuteOfficialCuts = async () => {
    setIsExecutingCuts(true);
    try {
      const adminName = user?.name || user?.team || "Super Admin";
      const res = await executeOfficialCutsRpc(adminName);

      if (!res.success) {
        throw new Error(res.error || "Operazione non riuscita");
      }

      toast.success(
        `Tagli ufficializzati con successo! Svincolati ${res.released_count ?? 0} calciatori.`,
        { icon: "✂️" }
      );

      setCutsConfirmOpen(false);
      await loadAutomationStates();
      await refetchCutsReport();
      await queryClient.invalidateQueries({ queryKey: ["cuts_compliance_report"] });
      await queryClient.invalidateQueries({ queryKey: ["team_cuts"] });
      await queryClient.invalidateQueries({ queryKey: ["players"] });
    } catch (err: any) {
      toast.error(err.message || "Errore durante l'ufficializzazione dei tagli");
    } finally {
      setIsExecutingCuts(false);
    }
  };

  // Placeholder Dialog States
  const [infoModal, setInfoModal] = useState<{
    id: string;
    title: string;
    description: string;
    puntoApertoIndex: number;
    points: string[];
    actionLabel?: string;
    detailsToRecord?: Record<string, any>;
  } | null>(null);

  // Draft State (Aperto / Chiuso)
  const [draftState, setDraftStateData] = useState<DraftState | null>(null);
  const [isTogglingDraftState, setIsTogglingDraftState] = useState(false);

  // Scouting State (Aperto / Chiuso)
  const [scoutingState, setScoutingStateData] = useState<ScoutingState | null>(null);
  const [isTogglingScoutingState, setIsTogglingScoutingState] = useState(false);

  // Bug Reports State
  const [bugReports, setBugReports] = useState<BugReport[]>([]);
  const [isLoadingBugReports, setIsLoadingBugReports] = useState(false);
  const [bugReportFilter, setBugReportFilter] = useState<"all" | "open" | "resolved">("open");

  // Fetch automation states
  const loadAutomationStates = async () => {
    try {
      setIsLoadingState(true);
      const { data, error } = await supabase
        .from("league_automation_state")
        .select("*");

      if (error) throw error;

      const map: Record<string, AutomationStateItem> = {};
      for (const item of (data || []) as AutomationStateItem[]) {
        map[item.id] = item;
      }
      setStateMap(map);
    } catch (err) {
      console.warn("Impossibile caricare league_automation_state, uso fallback locale:", err);
      try {
        const raw = localStorage.getItem("lcsim_automation_state");
        if (raw) setStateMap(JSON.parse(raw));
      } catch (_) { }
    } finally {
      setIsLoadingState(false);
    }
  };

  const loadTestModeAndBugs = async () => {
    try {
      const ds = await getDraftState();
      setDraftStateData(ds);
    } catch (e) {
      console.warn("Error loading draft state:", e);
    }

    try {
      const ss = await getScoutingState();
      setScoutingStateData(ss);
    } catch (e) {
      console.warn("Error loading scouting state:", e);
    }

    try {
      setIsLoadingBugReports(true);
      const reports = await fetchBugReports("all");
      setBugReports(reports);
    } catch (e) {
      console.warn("Error loading bug reports:", e);
    } finally {
      setIsLoadingBugReports(false);
    }
  };

  useEffect(() => {
    loadAutomationStates();
    loadTestModeAndBugs();

    const handleDraftStateUpdate = () => {
      getDraftState().then(setDraftStateData);
    };
    const handleScoutingStateUpdate = () => {
      getScoutingState().then(setScoutingStateData);
    };
    const handleBugReportsUpdate = () => {
      fetchBugReports("all").then(setBugReports);
    };

    window.addEventListener("lcsim-draft-state-updated", handleDraftStateUpdate);
    window.addEventListener("lcsim-test-mode-updated", handleDraftStateUpdate);
    window.addEventListener("lcsim-scouting-state-updated", handleScoutingStateUpdate);
    window.addEventListener("lcsim-bug-report-created", handleBugReportsUpdate);
    window.addEventListener("lcsim-bug-report-updated", handleBugReportsUpdate);

    const channel = supabase
      .channel("admin-automazioni-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "league_automation_state" },
        () => {
          loadAutomationStates();
          getDraftState().then(setDraftStateData);
          getScoutingState().then(setScoutingStateData);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "league_bug_reports" },
        () => {
          fetchBugReports("all").then(setBugReports);
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("lcsim-draft-state-updated", handleDraftStateUpdate);
      window.removeEventListener("lcsim-test-mode-updated", handleDraftStateUpdate);
      window.removeEventListener("lcsim-scouting-state-updated", handleScoutingStateUpdate);
      window.removeEventListener("lcsim-bug-report-created", handleBugReportsUpdate);
      window.removeEventListener("lcsim-bug-report-updated", handleBugReportsUpdate);
      supabase.removeChannel(channel);
    };
  }, []);

  const handleToggleDraftState = async () => {
    const nextIsOpen = !draftState?.isOpen;
    setIsTogglingDraftState(true);
    try {
      const author = user?.name || user?.team || "Super Admin";
      const res = await setDraftState(nextIsOpen, author);
      if (!res.success) {
        throw new Error(res.error || "Errore aggiornamento stato draft");
      }
      if (res.state) {
        setDraftStateData(res.state);
      }
      if (nextIsOpen) {
        toast.success(
          "DRAFT APERTO: le squadre possono ora effettuare le scelte e l'autopick è attivo.",
          { icon: "🏆", duration: 5000 }
        );
      } else {
        toast.warning(
          "DRAFT CHIUSO: le scelte dei calciatori e l'autopick sono ora bloccati per tutte le squadre.",
          { icon: "🔒", duration: 5000 }
        );
      }
    } catch (err: any) {
      toast.error(err.message || "Errore durante il cambio di stato del draft");
    } finally {
      setIsTogglingDraftState(false);
    }
  };

  const handleToggleScoutingState = async () => {
    const nextIsOpen = !scoutingState?.isOpen;
    setIsTogglingScoutingState(true);
    try {
      const author = user?.name || user?.team || "Super Admin";
      const res = await setScoutingState(nextIsOpen, author);
      if (!res.success) {
        throw new Error(res.error || "Errore aggiornamento stato scouting");
      }
      if (res.state) {
        setScoutingStateData(res.state);
      }
      if (nextIsOpen) {
        toast.success(
          "SCOUTING APERTO: i manager possono ora investire gettoni per sbloccare i report rookie.",
          { icon: "🧭", duration: 5000 }
        );
      } else {
        toast.warning(
          "SCOUTING CHIUSO: la spesa di nuovi gettoni è bloccata per tutte le squadre (report già sbloccati, Recap e Graduatoria restano consultabili).",
          { icon: "🔒", duration: 5000 }
        );
      }
    } catch (err: any) {
      toast.error(err.message || "Errore durante il cambio di stato dello scouting");
    } finally {
      setIsTogglingScoutingState(false);
    }
  };

  const handleToggleBugStatus = async (report: BugReport) => {
    const nextStatus = report.status === "open" ? "resolved" : "open";
    try {
      const author = user?.name || user?.team || "Super Admin";
      const res = await updateBugReportStatus(report.id, nextStatus, undefined, author);
      if (!res.success) throw new Error(res.error);
      setBugReports((prev) =>
        prev.map((r) =>
          r.id === report.id
            ? {
                ...r,
                status: nextStatus,
                resolved_at: nextStatus === "resolved" ? new Date().toISOString() : null,
                resolved_by: nextStatus === "resolved" ? author : null,
              }
            : r
        )
      );
      toast.success(
        nextStatus === "resolved"
          ? "Segnalazione contrassegnata come RISOLTA"
          : "Segnalazione riaperta"
      );
    } catch (err: any) {
      toast.error(err.message || "Errore aggiornamento segnalazione");
    }
  };

  // Update and record an automation execution
  const recordAutomationRun = async (id: string, details: Record<string, any> = {}) => {
    const nowIso = new Date().toISOString();
    const author = user?.name || user?.team || "Super Admin";

    // Update local state immediately
    setStateMap((prev) => {
      const updated = {
        ...prev,
        [id]: {
          ...(prev[id] || { id, action_name: id }),
          last_run_at: nowIso,
          last_run_by: author,
          details: { ...(prev[id]?.details || {}), ...details },
        },
      };
      try {
        localStorage.setItem("lcsim_automation_state", JSON.stringify(updated));
      } catch (_) { }
      return updated;
    });

    // Persist to Supabase
    try {
      await supabase.from("league_automation_state").upsert({
        id,
        action_name: stateMap[id]?.action_name || id,
        last_run_at: nowIso,
        last_run_by: author,
        details,
        updated_at: nowIso,
      });
    } catch (err) {
      console.error("Errore salvataggio timestamp automazione su DB:", err);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="container mx-auto px-4 py-8">
          <RequireAuthPrompt
            title="Accesso Riservato Amministrazione"
            description="Questa sezione è accessibile solo agli amministratori della Lega LCSIM."
          />
        </main>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="container mx-auto px-4 py-16 text-center max-w-xl">
          <div className="p-4 rounded-full bg-rose-500/10 text-rose-500 w-16 h-16 mx-auto mb-4 flex items-center justify-center border border-rose-500/20">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-black mb-2">Accesso Non Autorizzato</h1>
          <p className="text-sm text-muted-foreground mb-6">
            Questa pagina è riservata esclusivamente al Super Admin di Lega. Per gestire la tua squadra, visita la sezione dedicata.
          </p>
          <Button asChild variant="outline">
            <a href="/mia-squadra/roster">Vai a La Mia Squadra</a>
          </Button>
        </main>
      </div>
    );
  }

  // Format timestamp helper
  const formatLastRun = (isoStr: string | null | undefined, author: string | null | undefined) => {
    if (!isoStr) return "Nessuna esecuzione registrata";
    try {
      const d = new Date(isoStr);
      const datePart = d.toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
      const timePart = d.toLocaleTimeString("it-IT", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const byPart = author ? ` • ${author}` : "";
      return `${datePart} ore ${timePart}${byPart}`;
    } catch {
      return isoStr;
    }
  };

  // Handler: Export Master Table (full 21,067 rows vs 318 rows)
  const handleExport = async (fullMaster: boolean) => {
    const isFull = fullMaster;
    const setLoading = isFull ? setIsExportingFull : setIsExportingSnippet;

    try {
      setLoading(true);
      toast.info(
        isFull
          ? "Unione automatica del template master (21.067 righe) con i dati LCSIM da Supabase..."
          : "Estrazione delle 318 righe calciatori LCSIM da Supabase..."
      );

      const result = await exportEADatabaseTSV({ fullMaster: isFull });

      const blob = new Blob([result.content], { type: "text/tab-separated-values;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);

      // Filename: DB_NEW.txt is the default expected by EA FC 25
      link.href = url;
      link.download = isFull ? `DB_NEW.txt` : `DB_NEW_LCSIM_ROSTERS_${dateStr}.tsv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Record timestamp
      await recordAutomationRun("export_master_table", {
        type: isFull ? "full_master_export" : "lcsim_rosters_only",
        total_rows: result.totalRows,
        lcsim_rows: result.lcsimRowsCount,
        format: isFull ? "txt (EA FC 25)" : "tsv",
      });

      toast.success(
        isFull
          ? `File master DB_NEW.txt generato con successo! ${result.totalRows.toLocaleString()} calciatori inclusi con le 318 righe LCSIM aggiornate.`
          : `Estratto LCSIM esportato con successo! Scaricati ${result.lcsimRowsCount} calciatori e 137 colonne.`
      );
    } catch (err: any) {
      console.error("Errore export Master Table:", err);
      toast.error(err.message || "Errore durante l'esportazione della Master Table.");
    } finally {
      setLoading(false);
    }
  };

  // Handler: Patch custom external file
  const handlePatchFullFile = async () => {
    if (!patchFile) {
      toast.error("Seleziona prima il file master originale DB_NEW.txt");
      return;
    }
    try {
      setIsPatching(true);
      toast.info("Lettura e iniezione dei dati LCSIM nel file caricato...");

      const rawText = await patchFile.text();
      const result = await exportEADatabaseTSV({ baseTsvContent: rawText });

      const blob = new Blob([result.content], { type: "text/tab-separated-values;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `DB_NEW.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Record timestamp
      await recordAutomationRun("export_master_table", {
        type: "custom_file_patch",
        source_filename: patchFile.name,
        total_rows: result.totalRows,
        lcsim_rows: result.lcsimRowsCount,
      });

      toast.success(`File patchato con successo! ${result.totalRows.toLocaleString()} righe pronte per EA FC 25.`);
      setPatchModalOpen(false);
      setPatchFile(null);
    } catch (err: any) {
      console.error("Errore patching file master:", err);
      toast.error(err.message || "Errore durante il patching del file.");
    } finally {
      setIsPatching(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="container mx-auto px-4 py-8 space-y-8 max-w-7xl">
        {/* Header Broadcast */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-border/80">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Badge
                variant="outline"
                className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 font-bold px-2.5 py-0.5 text-[11px] uppercase tracking-wider flex items-center gap-1.5"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Pannello Admin • Lega Calcio Simulato
              </Badge>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight flex items-center gap-3">
              <Cpu className="h-8 w-8 text-amber-500" />
              Centro Automazioni di Lega
            </h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
              Supervisione e avvio delle procedure batch di lega, controllo del mercato, congelamento rose ed esportazione del Master Database sincronizzato per EA Sports FC 25.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={() => handleExport(true)}
              disabled={isExportingFull || isExportingSnippet}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 shadow-md shadow-emerald-600/20"
            >
              <Download className="h-4 w-4" />
              {isExportingFull ? "Elaborazione..." : "Scarica players.txt Completo"}
            </Button>
          </div>
        </div>

        {/* Griglia Funzionalità Automazioni */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* 0. CARICAMENTO RISULTATI, TABELLINI & SCREENSHOT PARTITE (#1 & #27) */}
          <Card className="border-indigo-500/40 bg-gradient-to-br from-card via-card/95 to-indigo-500/10 shadow-lg relative overflow-hidden flex flex-col justify-between md:col-span-2">
            <div className="absolute top-0 right-0 w-40 h-40 bg-indigo-500/15 rounded-full blur-3xl -mr-12 -mt-12 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge className="bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Camera className="h-3 w-3" /> OCR Locale Gratuito + Editor Referti + Sblocco +45 min
                  </Badge>
                  <Trophy className="h-6 w-6 text-indigo-500" />
                </div>
                <CardTitle className="text-xl font-black">Caricamento Risultati, Tabellini &amp; Screenshot Partite</CardTitle>
                <CardDescription className="text-xs">
                  Gestione completa dei referti gara: carica cartelle da 32 o 422+ screenshot EA Sports FC 25 con estrazione automatica OCR, importa/esporta il CSV del match o modifica manualmente tabellino, telemetria avanzata e orario di sblocco programmato (+45 minuti dall'inizio gara).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs">
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Screenshot Supportati:</span>
                    <span className="font-mono font-bold text-foreground">Da 32 a 422+ file per match</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Sblocco Automatico (Embargo):</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">Data + Ora Inizio + 45 min</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Telemetria Salvata:</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">Tutte le 6 schede EA FC 25</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Import / Export &amp; Manuale:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">CSV Blocchi + Griglia Web</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <Button
                    onClick={() => setMatchResultsModalOpen(true)}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-indigo-600/20"
                  >
                    <Camera className="h-4 w-4" />
                    Apri Gestione Risultati, Screenshot &amp; Referti Partite
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                Ultimo salvataggio referto:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[320px]">
                {formatLastRun(stateMap["import_match_results"]?.last_run_at, stateMap["import_match_results"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 0B. GENERATORE CALENDARIO STAGIONALE (11 GIORNATE) */}
          <Card className="border-cyan-500/40 bg-gradient-to-br from-card via-card/95 to-cyan-500/10 shadow-lg relative overflow-hidden flex flex-col justify-between md:col-span-2">
            <div className="absolute top-0 right-0 w-40 h-40 bg-cyan-500/15 rounded-full blur-3xl -mr-12 -mt-12 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge className="bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> 11 Giornate Bilanciate • 5 Casa / 5 Trasferta • G6 Neutro (PhoneHub Arena)
                  </Badge>
                  <CalendarDays className="h-6 w-6 text-cyan-500" />
                </div>
                <CardTitle className="text-xl font-black">Genera Calendario Stagionale (Regular Season)</CardTitle>
                <CardDescription className="text-xs">
                  Generazione automatica del calendario a girone unico (11 giornate, 6 partite per turno su Lunedì e Martedì) con bilanciamento matematico Casa/Trasferta (max 2 consecutive esclusa la 6ª giornata in campo neutro alla PhoneHub Arena), anteprima date e approvazione finale prima del salvataggio a DB.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs">
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Formato Regular Season:</span>
                    <span className="font-mono font-bold text-foreground">11 Giornate (66 Partite)</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Bilanciamento Squadre:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">5 Casa • 5 Trasferta • 1 Neutro</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">6ª Giornata Campo Neutro:</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">PhoneHub Arena (Esclusa Streak)</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-muted-foreground block text-[11px]">Programmazione Turno:</span>
                    <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">Lunedì &amp; Martedì (Configurabili)</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <Button
                    onClick={() => setScheduleGeneratorModalOpen(true)}
                    className="w-full bg-cyan-600 hover:bg-cyan-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-cyan-600/20"
                  >
                    <CalendarDays className="h-4 w-4" />
                    Genera &amp; Configura Calendario Stagionale
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-cyan-500" />
                Ultima generazione calendario:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[320px]">
                {formatLastRun(stateMap["generate_season_schedule"]?.last_run_at, stateMap["generate_season_schedule"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 0C. GESTIONE VIDEO YOUTUBE PARTITE PER GIORNATA (#86) */}
          <MatchYoutubeManagerCard />

          {/* 1. EXPORT MASTER TABLE */}
          <Card className="border-emerald-500/30 bg-gradient-to-br from-card via-card/95 to-emerald-500/5 shadow-lg relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge className="bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Auto-Merge Template Attivo
                  </Badge>
                  <FileSpreadsheet className="h-6 w-6 text-emerald-500" />
                </div>
                <CardTitle className="text-xl font-black">Export Master Database EA FC 25</CardTitle>
                <CardDescription className="text-xs">
                  Genera il file completo pronto per la cartella di EA FC 25 unendo automaticamente il database base con gli aggiornamenti LCSIM e i rookie.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs space-y-2">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Righe generate:</span>
                    <span className="font-mono font-bold text-foreground">21.067+ (EA FC 25 + Rookie aggiunti)</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Calciatori & Rookie LCSIM:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">Aggiornati in tempo reale da ea_player_db</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Tracciato colonne:</span>
                    <span className="font-mono font-bold text-foreground">137 Colonne native EA FC 25</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Destinazione file:</span>
                    <span className="font-mono text-muted-foreground text-[11px]">Cartella di gioco EA FC 25 (`players.txt`)</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    onClick={() => handleExport(true)}
                    disabled={isExportingFull || isExportingSnippet}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-emerald-600/20"
                  >
                    <Download className="h-4 w-4" />
                    {isExportingFull ? "Elaborazione in corso..." : "Scarica Database Completo"}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => handleExport(false)}
                    disabled={isExportingFull || isExportingSnippet}
                    className="w-full border-border/80 hover:bg-muted text-foreground font-semibold gap-2 text-xs"
                  >
                    <FileText className="h-3.5 w-3.5 text-blue-500" />
                    {isExportingSnippet ? "Esportazione..." : "Scarica solo Calciatori LCSIM (.tsv)"}
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                Ultima esecuzione:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[240px]">
                {formatLastRun(stateMap["export_master_table"]?.last_run_at, stateMap["export_master_table"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 2. IMPORTA CLASSE ROOKIE */}
          <Card className="border-blue-500/30 bg-gradient-to-br from-card via-card/95 to-blue-500/5 shadow-lg relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge className="bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Procedura Ufficiale Draft
                  </Badge>
                  <Users className="h-6 w-6 text-blue-500" />
                </div>
                <CardTitle className="text-xl font-black">Importa Classe Rookie</CardTitle>
                <CardDescription className="text-xs">
                  Carica i 2 file sincronizzati (Master Data 137 colonne + Anagrafica) per aggiungere i rookie alla Master Table e popolare la tabella an_rookie.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs space-y-2">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">File 1 (Master Data):</span>
                    <span className="font-mono font-bold text-foreground">137 Colonne EA (Aggiunte a Master Table)</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">File 2 (Anagrafica):</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">4 Colonne (ID, Nome, Cognome, Squadra)</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Destinazione Draft:</span>
                    <span className="font-mono font-bold text-foreground">Tabella public.an_rookie</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Integrità archivio:</span>
                    <span className="font-mono text-muted-foreground text-[11px]">Nessuna sovrascrittura su calciatori attivi</span>
                  </div>
                </div>

                <div className="pt-1">
                  <Button
                    onClick={() => setRookieModalOpen(true)}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-blue-600/20"
                  >
                    <UploadCloud className="h-4 w-4" />
                    Avvia Importazione Classe Rookie (2 File)
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-blue-500" />
                Ultima esecuzione:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[240px]">
                {formatLastRun(stateMap["import_rookie_class"]?.last_run_at, stateMap["import_rookie_class"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 2. APPLICA INVECCHIAMENTI */}
          <Card className="border-border/80 bg-card shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] font-bold uppercase tracking-wider">
                    🟢 Stagione &amp; Ritiri • Operativo
                  </Badge>
                  <CalendarClock className="h-6 w-6 text-amber-500" />
                </div>
                <CardTitle className="text-xl font-black">Applica Invecchiamento Calciatori</CardTitle>
                <CardDescription className="text-xs">
                  Passaggio di stagione: incremento anagrafico (+1 anno), traslazione date EA FC 25, applicazione curve decadimento e annuncio ritiri.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border/70 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
                  <p>
                    Aumenta l'età (+1) di tutti i calciatori attivi, adegua la data di nascita (DOB -365), applica le penalità fisiche/tecniche su 11 attributi agli over 30 (con soglia minima di salvaguardia a 30) e ufficializza i ritiri per chi compie 35 anni.
                  </p>
                  <p className="font-semibold text-foreground flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Include anteprima interattiva dei decadimenti, elenco ritiri e pubblicazione automatica in bacheca.
                  </p>
                </div>

                <div className="pt-1">
                  <Button
                    variant="secondary"
                    onClick={() => setAgingModalOpen(true)}
                    className="w-full font-bold gap-2 text-xs hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 border border-amber-500/20"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
                    Configura &amp; Applica Invecchiamento Calciatori
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Ultima esecuzione:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[240px]">
                {formatLastRun(stateMap["aging_players"]?.last_run_at, stateMap["aging_players"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* DIFFERENZE FORMAZIONI & TATTICHE (SOLO ADMIN) */}
          <Card className="border-violet-500/30 bg-gradient-to-br from-card via-card/95 to-violet-500/5 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-violet-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge variant="outline" className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <GitCompareArrows className="h-3 w-3" />
                    Solo Admin • Pre-Partita
                  </Badge>
                  <GitCompareArrows className="h-6 w-6 text-violet-500" />
                </div>
                <CardTitle className="text-xl font-black">Differenze Formazioni &amp; Tattiche</CardTitle>
                <CardDescription className="text-xs">
                  Confronto di tutte le 12 squadre rispetto allo snapshot della giornata precedente. Evidenzia solo le modifiche e riporta il timestamp dell&apos;ultima modifica effettuata.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border/70 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Confronto completo:</span>
                    <span className="text-foreground">Modulo, XI, Panchina, Tattiche</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span>Dettaglio ruoli:</span>
                    <span className="text-foreground">Istruzioni &amp; Calci Piazzati</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span>Visualizzazione:</span>
                    <span className="text-violet-600 dark:text-violet-400">Solo differenze rilevate</span>
                  </div>
                </div>

                <Button
                  onClick={() => setLineupDiffModalOpen(true)}
                  className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-violet-600/20"
                >
                  <GitCompareArrows className="h-4 w-4" />
                  Apri Confronto Formazioni
                </Button>
              </CardContent>
            </div>

            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-violet-500" />
                Fonte dati:
              </span>
              <span className="font-mono font-semibold text-foreground">
                team_lineup_snapshots
              </span>
            </div>
          </Card>

                    {/* PEGGIORAMENTI PRESTAZIONALI IN-SEASON (#25) */}
          <Card className="border-rose-500/30 bg-gradient-to-br from-card via-card/95 to-rose-500/5 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge variant="outline" className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <TrendingDown className="h-3 w-3" />
                    In-Season • Assenze &amp; Decadimento
                  </Badge>
                  <TrendingDown className="h-6 w-6 text-rose-500" />
                </div>
                <CardTitle className="text-xl font-black">Peggioramenti Prestazionali In-Season</CardTitle>
                <CardDescription className="text-xs">
                  Calcolo e applicazione penalità agli attributi (-1 o -2 punti) per i calciatori con assenze prolungate nelle gare disputate dalla squadra.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border/70 text-xs text-muted-foreground space-y-2 leading-relaxed">
                  <div className="grid grid-cols-2 gap-2 pb-1 border-b border-border/50 text-[11px]">
                    <div>
                      <span className="font-semibold text-foreground block">Soglia Media &gt; 2.0:</span>
                      <span className="text-rose-600 dark:text-rose-400 font-bold">-2 su tutti gli attributi</span>
                    </div>
                    <div>
                      <span className="font-semibold text-foreground block">Soglia Media &gt; 1.5:</span>
                      <span className="text-amber-600 dark:text-amber-400 font-bold">-1 su tutti gli attributi</span>
                    </div>
                  </div>
                  <p className="text-[11px]">
                    <strong>Formula progressiva:</strong> 0 min = +1 (1ª assenza), +2 (2ª consecutiva), +3 (dalla 3ª consecutiva). Minuti &ge; 1 azzerano la serie consecutiva. Escluse partite non disputate (bye week) e club Serie B. Soglia minima di sicurezza attributo fissata a 30.
                  </p>
                  <p className="font-semibold text-foreground flex items-center gap-1.5 pt-1 text-[11px]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    Include simulatore dettagliato turno per turno e ricalcolo OVR in tempo reale.
                  </p>
                </div>

                <div className="pt-1">
                  <Button
                    onClick={() => setDecayModalOpen(true)}
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-rose-600/20"
                  >
                    <TrendingDown className="h-4 w-4" />
                    Simula &amp; Applica Peggioramenti Prestazionali
                  </Button>
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-rose-500" />
                Ultima esecuzione:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[240px]">
                {formatLastRun(stateMap["performance_decay"]?.last_run_at, stateMap["performance_decay"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 3. START / STOP CALCIOMERCATO */}
          {(() => {
            const isMarketClosed = stateMap["market_toggle"]?.details?.status === "closed";
            return (
              <Card className={`bg-card shadow-md relative overflow-hidden flex flex-col justify-between transition-colors ${isMarketClosed ? "border-rose-500/40 bg-gradient-to-br from-card via-card to-rose-500/5" : "border-emerald-500/30 bg-gradient-to-br from-card via-card to-emerald-500/5"
                }`}>
                <div>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between mb-1">
                      <Badge
                        variant="outline"
                        className={
                          isMarketClosed
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                        }
                      >
                        {isMarketClosed ? "🔴 Mercato di Lega Chiuso" : "🟢 Mercato di Lega Aperto"}
                      </Badge>
                      <Store className={`h-6 w-6 ${isMarketClosed ? "text-rose-500" : "text-emerald-500"}`} />
                    </div>
                    <CardTitle className="text-xl font-black">Controllo Finestra Calciomercato</CardTitle>
                    <CardDescription className="text-xs">
                      Interruttore generale per aprire o chiudere ufficialmente le trattative e le proposte di scambio tra squadre.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-muted/40 border border-border/70 text-xs space-y-2">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-muted-foreground">Stato attuale mercato:</span>
                        <Badge
                          className={
                            isMarketClosed
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[10px] font-bold uppercase tracking-wider"
                              : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider"
                          }
                        >
                          {isMarketClosed ? "CHIUSO" : "APERTO"}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">
                        {isMarketClosed
                          ? "Il mercato è CHIUSO: ai manager è impedito l'invio di nuove proposte e l'accettazione o il rifiuto delle offerte."
                          : "Il mercato è APERTO: tutti i club possono formulare nuove proposte e accettare o rifiutare le trattative."}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <Button
                        variant={isMarketClosed ? "default" : "outline"}
                        onClick={async () => {
                          await recordAutomationRun("market_toggle", { status: "closed" });
                          toast.error("Finestra di Calciomercato CHIUSA. Proposte e trattative sospese per tutti i club.", {
                            icon: "🔒",
                          });
                        }}
                        className={`flex-1 font-bold gap-2 text-xs border-rose-500/30 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 ${isMarketClosed ? "bg-rose-500/15 border-rose-500/50 shadow-sm" : ""
                          }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Chiudi Mercato di Lega
                      </Button>

                      <Button
                        variant={!isMarketClosed ? "default" : "outline"}
                        onClick={async () => {
                          await recordAutomationRun("market_toggle", { status: "open" });
                          toast.success("Finestra di Calciomercato APERTA. Scambi e trattative abilitati per tutti i club.", {
                            icon: "🔓",
                          });
                        }}
                        className={`flex-1 font-bold gap-2 text-xs border-emerald-500/30 hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ${!isMarketClosed ? "bg-emerald-500/15 border-emerald-500/50 shadow-sm" : ""
                          }`}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Apri Mercato di Lega
                      </Button>
                    </div>
                  </CardContent>
                </div>

                {/* Timestamp Footer */}
                <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1.5 font-sans">
                    <Clock className="h-3.5 w-3.5 text-blue-500" />
                    Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[240px]">
                    {formatLastRun(stateMap["market_toggle"]?.last_run_at, stateMap["market_toggle"]?.last_run_by)}
                  </span>
                </div>
              </Card>
            );
          })()}

          {/* 4. BLOCCA / SBLOCCA ROSE */}
          {(() => {
            const isRosterLocked = stateMap["roster_lock"]?.details?.status === "locked";
            return (
              <Card
                className={`border shadow-md relative overflow-hidden flex flex-col justify-between transition-all ${isRosterLocked
                  ? "border-rose-500/40 bg-gradient-to-br from-card via-card to-rose-500/5"
                  : "border-purple-500/30 bg-gradient-to-br from-card via-card to-purple-500/5"
                  }`}
              >
                <div>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between mb-1">
                      <Badge
                        variant="outline"
                        className={
                          isRosterLocked
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                        }
                      >
                        {isRosterLocked ? "🔒 Rose di Lega Bloccate (Congelate)" : "🔓 Rose di Lega Sbloccate"}
                      </Badge>
                      <Lock className={`h-6 w-6 ${isRosterLocked ? "text-rose-500" : "text-purple-500"}`} />
                    </div>
                    <CardTitle className="text-xl font-black">Controllo Congelamento Rose</CardTitle>
                    <CardDescription className="text-xs">
                      Interruttore per congelare le rose di lega: impedisce la selezione/modifica dei tagli dei giocatori e il salvataggio di nuovi allenamenti.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${isRosterLocked
                        ? "bg-rose-500/10 border-rose-500/20 text-rose-800 dark:text-rose-300"
                        : "bg-muted/40 border-border/70 text-muted-foreground"
                        }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>Stato Operazioni Rose:</span>
                        <span className="font-mono uppercase">
                          {isRosterLocked ? "Operazioni Sospese" : "Operazioni Abilitate"}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {isRosterLocked
                          ? "I manager non possono aggiungere o rimuovere calciatori dalla lista tagli in Roster, né salvare nuovi piani di allenamento."
                          : "Tutti i club possono liberamente modificare la lista tagli e salvare i piani di allenamento (attributi, ruoli e tratti)."}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <Button
                        variant={isRosterLocked ? "default" : "outline"}
                        onClick={async () => {
                          await recordAutomationRun("roster_lock", { status: "locked" });
                          toast.error("Rose di Lega BLOCCATE. Tagli e salvataggio allenamenti sospesi per tutti i club.", {
                            icon: "🔒",
                          });
                        }}
                        className={`flex-1 font-bold gap-2 text-xs border-rose-500/30 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 ${isRosterLocked ? "bg-rose-500/15 border-rose-500/50 shadow-sm" : ""
                          }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Blocca Tutte le Rose
                      </Button>

                      <Button
                        variant={!isRosterLocked ? "default" : "outline"}
                        onClick={async () => {
                          await recordAutomationRun("roster_lock", { status: "unlocked" });
                          toast.success("Rose di Lega SBLOCCATE. Tagli e allenamenti nuovamente attivi.", {
                            icon: "🔓",
                          });
                        }}
                        className={`flex-1 font-bold gap-2 text-xs border-emerald-500/30 hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ${!isRosterLocked ? "bg-emerald-500/15 border-emerald-500/50 shadow-sm" : ""
                          }`}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Sblocca Tutte le Rose
                      </Button>
                    </div>
                  </CardContent>
                </div>

                {/* Timestamp Footer */}
                <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
                  <span className="flex items-center gap-1.5 font-sans">
                    <Clock className="h-3.5 w-3.5 text-purple-500" />
                    Ultima esecuzione:
                  </span>
                  <span className="font-semibold text-foreground truncate max-w-[240px]">
                    {formatLastRun(stateMap["roster_lock"]?.last_run_at, stateMap["roster_lock"]?.last_run_by)}
                  </span>
                </div>
              </Card>
            );
          })()}

          {/* 6. UFFICIALIZZA TAGLI DI LEGA */}
          <Card className="border-rose-500/30 bg-gradient-to-br from-card via-card/95 to-rose-500/5 shadow-lg relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  {isLoadingCuts ? (
                    <Badge variant="outline" className="text-[10px] font-bold">
                      Verifica in corso...
                    </Badge>
                  ) : cutsReport?.nonCompliantTeams && cutsReport.nonCompliantTeams.length > 0 ? (
                    <Badge variant="destructive" className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> Inadempienze ({cutsReport.nonCompliantTeams.length})
                    </Badge>
                  ) : cutsReport?.allCompliant ? (
                    <Badge className="bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Tutte le Squadre in Regola
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] font-bold">
                      Nessun Taglio
                    </Badge>
                  )}
                  <Scissors className="h-6 w-6 text-rose-500" />
                </div>
                <CardTitle className="text-xl font-black">Ufficializza Tagli di Lega</CardTitle>
                <CardDescription className="text-xs">
                  Svincola definitivamente i calciatori inseriti nelle liste tagli dai club, azzera le posizioni tattiche e pubblica l'annuncio ufficiale.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs space-y-2">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Parametri rosa post-tagli:</span>
                    <span className="font-mono font-bold text-foreground">13-16 giocatori, max 21 asset (con scelte compensatorie), min. 2 portieri (salvo ritiro/espansione)</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-muted-foreground">Calciatori in lista tagli:</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      {cutsReport?.totalCuts || 0} totali
                    </span>
                  </div>
                </div>

                {isLoadingCuts ? (
                  <div className="flex items-center justify-center p-4 text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifica tagli delle squadre...
                  </div>
                ) : cutsReport && cutsReport.nonCompliantTeams.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-destructive flex items-center justify-between">
                      <span>Squadre Inadempienti:</span>
                      <Badge variant="outline" className="text-[10px] text-destructive border-destructive/40 font-mono">
                        {cutsReport.nonCompliantTeams.length} su {cutsReport.teams.length}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {cutsReport.nonCompliantTeams.map((team) => (
                        <div
                          key={team.teamId}
                          className="flex items-center justify-between p-2 rounded-lg bg-destructive/10 border border-destructive/20 text-xs"
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <span className="font-bold text-foreground truncate">{team.teamName}</span>
                            {team.rosterReason && (
                              <span className="text-[10px] text-destructive font-semibold">
                                {team.rosterReason}
                              </span>
                            )}
                            {team.postGk !== undefined && team.gkReason && (
                              <span className="text-[10px] text-destructive font-semibold">
                                {team.gkReason}
                              </span>
                            )}
                            {team.assetReason && (
                              <span className="text-[10px] text-destructive font-semibold">
                                {team.assetReason}
                              </span>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono font-bold text-destructive block">
                              Tagliati: {team.cutsCount}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              Rosa: {team.postRoster} (POR: {team.postGk}) • Asset: {team.postAssets}/21
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground italic">
                      L'ufficializzazione è bloccata finché tutte le squadre non avranno, dopo i tagli, tra 13 e 16 giocatori, al massimo 21 asset tra giocatori e scelte draft, e almeno 2 portieri (consentito 1 portiere per eccezione di ritiro o espansione, con obbligo di draftare un portiere al Draft).
                    </p>
                    <Button
                      disabled={true}
                      className="w-full bg-muted text-muted-foreground cursor-not-allowed font-bold gap-2 text-xs py-2.5"
                    >
                      <Scissors className="h-4 w-4" />
                      Ufficializza Tagli (In attesa delle squadre)
                    </Button>
                  </div>
                ) : cutsReport && cutsReport.allCompliant ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Tutte le {cutsReport.teams.length} squadre sono in regola!
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Pronte allo svincolo: <strong>{cutsReport.totalCuts} calciatori</strong> da rimuovere definitivamente dalle rose.
                      </p>
                    </div>

                    <Button
                      onClick={() => setCutsConfirmOpen(true)}
                      disabled={isExecutingCuts}
                      className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-rose-600/20"
                    >
                      {isExecutingCuts ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Svincolo in corso...
                        </>
                      ) : (
                        <>
                          <Scissors className="h-4 w-4" />
                          Ufficializza Tagli ({cutsReport.totalCuts} Calciatori)
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg bg-muted/50 border border-border/70 text-xs text-muted-foreground">
                      Nessun calciatore inserito nella lista tagli al momento.
                    </div>
                    <Button
                      disabled={true}
                      className="w-full bg-muted text-muted-foreground cursor-not-allowed font-bold gap-2 text-xs py-2.5"
                    >
                      <Scissors className="h-4 w-4" />
                      Nessun Taglio da Ufficializzare
                    </Button>
                  </div>
                )}
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-rose-500" />
                Ultima esecuzione:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[240px]">
                {formatLastRun(stateMap["official_cuts"]?.last_run_at, stateMap["official_cuts"]?.last_run_by)}
              </span>
            </div>
          </Card>

          {/* 7. SALA STAMPA & GIORNALISTA AI */}
          <Card className="border border-amber-500/30 bg-gradient-to-br from-card via-card to-amber-500/5 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-1">
                  <Badge variant="outline" className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    Agente AI Gratuito & Media
                  </Badge>
                  <Newspaper className="h-6 w-6 text-amber-500" />
                </div>
                <CardTitle className="text-xl font-black">Sala Stampa & Giornalista AI</CardTitle>
                <CardDescription className="text-xs">
                  Generazione delle interviste di giornata per i presidenti dei 12 club e pubblicazione rumor di calciomercato.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="p-3.5 rounded-xl border border-border/70 bg-muted/40 text-xs space-y-1.5 text-muted-foreground">
                  <div className="flex items-center justify-between font-bold text-foreground">
                    <span>Modello Attivo:</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      Google Gemini Flash / Procedurale
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Le domande vengono generate ad ogni nuovo turno in base al rendimento e alla prossima avversaria. I rumor vengono generati randomicamente quando il mercato è aperto.
                  </p>
                </div>

                <div className="pt-1">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      toast.info("Generazione domande personalizzate per i 12 club in corso...");
                      const res = await generatePressQuestionsForMatchday(1);
                      if (res.error) toast.error(res.error);
                      else toast.success(`Generate ${res.generated} domande differenziate (${res.skipped} già presenti).`);
                    }}
                    className="w-full font-bold gap-2 text-xs border-primary/30 hover:bg-primary/10 text-primary py-2.5"
                  >
                    <Mic2 className="h-4 w-4" />
                    Genera Domande Differenziate per i 12 Club (Giornata 1)
                  </Button>

                  <Button
                    variant="outline"
                    onClick={async () => {
                      toast.info("Generazione scoop e voci di mercato in corso...");
                      const res = await generateRandomMarketRumors(1, true);
                      if (res.error) toast.error(res.error);
                      else toast.success("Nuovo rumor di mercato generato e pubblicato nel feed!");
                    }}
                    className="w-full font-bold gap-2 text-xs border-amber-500/30 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 py-2.5 mt-2"
                  >
                    <Flame className="h-4 w-4 text-amber-500" />
                    Genera 1 Notizia / Rumor di Mercato
                  </Button>
                </div>

                <Button
                  asChild
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold gap-2 text-xs py-2.5 shadow-sm shadow-amber-600/20"
                >
                  <Link to="/inbox">
                    <Newspaper className="h-4 w-4" />
                    Vai alla Sala Stampa & Media Hub
                  </Link>
                </Button>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Stato Feed:
              </span>
              <span className="font-semibold text-foreground">
                Attivo & Realtime
              </span>
            </div>
          </Card>

          {/* CARD 10: GESTIONE ALLENATORI SERIE A */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2">
                  <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20">
                    Staff Tecnico
                  </Badge>
                  <UserCheck className="h-6 w-6 text-emerald-500" />
                </div>
                <CardTitle className="text-xl font-black">Gestione Allenatori Serie A</CardTitle>
                <CardDescription className="text-xs">
                  Visualizza e aggiorna il tecnico in panchina (Sig. / Mister) e la distinzione con il Manager di ciascun club.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {adminTeamsList.map((t) => (
                    <div
                      key={t.team_id}
                      className="p-2.5 rounded-xl border border-border/60 bg-muted/20 hover:bg-muted/40 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={`${SUPABASE_STORAGE_URL}/images/teams/${t.team_id}_Logo.png`}
                          alt={t.name}
                          className="h-7 w-7 object-contain shrink-0"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = `${SUPABASE_STORAGE_URL}/images/LCSIM_Logo_SMALL.png`;
                          }}
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-foreground truncate">{t.name}</h4>
                          <div className="text-[11px] text-muted-foreground truncate">
                            <span className="font-medium">All:</span>{" "}
                            <strong className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {t.manager || "Da Assegnare"}
                            </strong>
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            <span>Pres: </span>
                            <span className="text-foreground/80 font-medium">
                              {t.claimed_by_name || "In attesa"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setEditingCoachTeam({
                            teamId: t.team_id,
                            name: t.name,
                            manager: t.manager,
                          })
                        }
                        className="h-7 px-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 shrink-0 gap-1"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Modifica</span>
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                Aggiornamento Immediato:
              </span>
              <span className="font-semibold text-foreground">
                12 Club di Serie A
              </span>
            </div>
          </Card>

          {/* CARD 11: APERTURA / CHIUSURA DRAFT */}
          <Card className={`overflow-hidden border shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${
            draftState?.isClosed
              ? "border-amber-500/60 bg-gradient-to-br from-card via-card/95 to-amber-500/10 shadow-amber-500/10"
              : "border-emerald-500/60 bg-gradient-to-br from-card via-card/95 to-emerald-500/10 shadow-emerald-500/10"
          }`}>
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2">
                  <Badge
                    variant={draftState?.isClosed ? "outline" : "default"}
                    className={
                      draftState?.isClosed
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40 font-black uppercase tracking-wider text-[10px] flex items-center gap-1 shadow-xs"
                        : "bg-emerald-600 text-white font-black uppercase tracking-wider text-[10px] flex items-center gap-1 shadow-xs"
                    }
                  >
                    {draftState?.isClosed ? (
                      <>
                        <Lock className="h-3 w-3" />
                        Draft Chiuso
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" />
                        Draft Aperto
                      </>
                    )}
                  </Badge>
                  {draftState?.isClosed ? (
                    <Lock className="h-6 w-6 text-amber-500" />
                  ) : (
                    <Trophy className="h-6 w-6 text-emerald-500" />
                  )}
                </div>
                <CardTitle className="text-xl font-black">Apertura / Chiusura Draft</CardTitle>
                <CardDescription className="text-xs">
                  Controlla lo stato del Draft ufficiale. Quando il Draft è chiuso, le scelte e l'autopick sono bloccati per tutte le squadre, mentre board, scouting e graduatorie rimangono liberamente consultabili.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="p-3 rounded-xl bg-muted/30 border border-border/60 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Conferma Scelta Draft:</span>
                    <span className={`font-mono font-bold text-[11px] ${draftState?.isClosed ? "text-amber-500 font-black" : "text-emerald-500 font-black"}`}>
                      {draftState?.isClosed ? "🔒 Inibita (Draft Chiuso)" : "✅ Abilitata (Draft Aperto)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Autopick Draft:</span>
                    <span className={`font-mono font-bold text-[11px] ${draftState?.isClosed ? "text-amber-500 font-black" : "text-emerald-500 font-black"}`}>
                      {draftState?.isClosed ? "🔒 Bloccato" : "✅ Attivo"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Consultazione Board &amp; Scouting:</span>
                    <span className="font-mono font-bold text-[11px] text-emerald-500">
                      ✅ Sempre Attiva
                    </span>
                  </div>
                </div>

                <Button
                  onClick={handleToggleDraftState}
                  disabled={isTogglingDraftState}
                  className={`w-full font-bold gap-2 text-xs py-2.5 transition-all shadow-sm ${
                    draftState?.isClosed
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                      : "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20"
                  }`}
                >
                  {isTogglingDraftState ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Aggiornamento in corso...
                    </>
                  ) : draftState?.isClosed ? (
                    <>
                      <Unlock className="h-4 w-4" />
                      Apri Draft
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Chiudi Draft
                    </>
                  )}
                </Button>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Ultima modifica:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[200px]">
                {formatLastRun(draftState?.lastRunAt, draftState?.lastRunBy)}
              </span>
            </div>
          </Card>

          {/* CARD 12: APERTURA / CHIUSURA SCOUTING */}
          <Card className={`overflow-hidden border shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${
            scoutingState?.isClosed
              ? "border-amber-500/60 bg-gradient-to-br from-card via-card/95 to-amber-500/10 shadow-amber-500/10"
              : "border-emerald-500/60 bg-gradient-to-br from-card via-card/95 to-emerald-500/10 shadow-emerald-500/10"
          }`}>
            <div>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2">
                  <Badge
                    variant={scoutingState?.isClosed ? "outline" : "default"}
                    className={
                      scoutingState?.isClosed
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40 font-black uppercase tracking-wider text-[10px] flex items-center gap-1 shadow-xs"
                        : "bg-emerald-600 text-white font-black uppercase tracking-wider text-[10px] flex items-center gap-1 shadow-xs"
                    }
                  >
                    {scoutingState?.isClosed ? (
                      <>
                        <Lock className="h-3 w-3" />
                        Scouting Chiuso
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" />
                        Scouting Aperto
                      </>
                    )}
                  </Badge>
                  {scoutingState?.isClosed ? (
                    <Lock className="h-6 w-6 text-amber-500" />
                  ) : (
                    <Compass className="h-6 w-6 text-emerald-500" />
                  )}
                </div>
                <CardTitle className="text-xl font-black">Apertura / Chiusura Scouting</CardTitle>
                <CardDescription className="text-xs">
                  Controlla il periodo di investimento gettoni nello Scouting Rookie. Quando chiuso, la spesa di nuovi gettoni è bloccata per tutte le squadre, mentre report già sbloccati, Recap e Graduatoria Draft restano consultabili.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="p-3 rounded-xl bg-muted/30 border border-border/60 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Spesa Gettoni Scouting:</span>
                    <span className={`font-mono font-bold text-[11px] ${scoutingState?.isClosed ? "text-amber-500 font-black" : "text-emerald-500 font-black"}`}>
                      {scoutingState?.isClosed ? "🔒 Bloccata (Scouting Chiuso)" : "✅ Abilitata (Scouting Aperto)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Report Sbloccati &amp; Recap:</span>
                    <span className="font-mono font-bold text-[11px] text-emerald-500">
                      ✅ Sempre Consultabili
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Graduatoria Draft &amp; Autopick:</span>
                    <span className="font-mono font-bold text-[11px] text-emerald-500">
                      ✅ Sempre Attiva
                    </span>
                  </div>
                </div>

                <Button
                  onClick={handleToggleScoutingState}
                  disabled={isTogglingScoutingState}
                  className={`w-full font-bold gap-2 text-xs py-2.5 transition-all shadow-sm ${
                    scoutingState?.isClosed
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                      : "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20"
                  }`}
                >
                  {isTogglingScoutingState ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Aggiornamento in corso...
                    </>
                  ) : scoutingState?.isClosed ? (
                    <>
                      <Unlock className="h-4 w-4" />
                      Apri Scouting
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Chiudi Scouting
                    </>
                  )}
                </Button>
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Ultima modifica:
              </span>
              <span className="font-semibold text-foreground truncate max-w-[200px]">
                {formatLastRun(scoutingState?.lastRunAt, scoutingState?.lastRunBy)}
              </span>
            </div>
          </Card>

          {/* CARD REGISTRO SEGNALAZIONI BUG & FEEDBACK */}
          <Card className="border-rose-500/40 bg-gradient-to-br from-card via-card/95 to-rose-500/5 shadow-lg relative overflow-hidden flex flex-col justify-between md:col-span-2">
            <div className="absolute top-0 right-0 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl -mr-12 -mt-12 pointer-events-none" />
            <div>
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge className="bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <Bug className="h-3 w-3" /> Canale Feedback &amp; Bug Report
                    </Badge>
                    <Badge variant="outline" className="text-[10px] font-mono font-bold">
                      {bugReports.filter((b) => b.status === "open").length} Aperti / {bugReports.length} Totali
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-muted/80 p-0.5 rounded-lg border border-border/60 text-xs">
                      <button
                        type="button"
                        onClick={() => setBugReportFilter("open")}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                          bugReportFilter === "open"
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Aperti ({bugReports.filter((b) => b.status === "open").length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBugReportFilter("all")}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                          bugReportFilter === "all"
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Tutti ({bugReports.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBugReportFilter("resolved")}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                          bugReportFilter === "resolved"
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Risolti ({bugReports.filter((b) => b.status === "resolved").length})
                      </button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setIsLoadingBugReports(true);
                        fetchBugReports("all").then((res) => {
                          setBugReports(res);
                          setIsLoadingBugReports(false);
                          toast.success("Segnalazioni aggiornate");
                        });
                      }}
                      disabled={isLoadingBugReports}
                      className="h-8 px-2 text-xs gap-1 border-border/70"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isLoadingBugReports ? "animate-spin" : ""}`} />
                    </Button>
                  </div>
                </div>
                <CardTitle className="text-xl font-black">Registro Segnalazioni Bug &amp; Feedback Utenti</CardTitle>
                <CardDescription className="text-xs">
                  Tutte le segnalazioni e note inviate dai manager e dagli utenti tramite il tasto rapido in sovraimpressione. I nuovi report generano automaticamente una notifica nel campanello dell'Admin.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(() => {
                  const filtered = bugReports.filter((r) => {
                    if (bugReportFilter === "open") return r.status === "open";
                    if (bugReportFilter === "resolved") return r.status === "resolved";
                    return true;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="p-8 text-center rounded-xl bg-muted/40 border border-border/60 text-muted-foreground text-xs space-y-1">
                        <CheckCircle2 className="h-6 w-6 mx-auto text-emerald-500 mb-2 opacity-80" />
                        <p className="font-semibold text-foreground">Nessuna segnalazione trovata in questa vista</p>
                        <p className="text-[11px]">Non ci sono segnalazioni {bugReportFilter === "open" ? "aperte" : bugReportFilter === "resolved" ? "risolte" : "registrate"}.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                      {filtered.map((report) => {
                        const catMeta = BUG_CATEGORIES[report.category] || BUG_CATEGORIES.bug;
                        const isOpen = report.status === "open";
                        return (
                          <div
                            key={report.id}
                            className={`p-3.5 rounded-xl border transition-all text-xs space-y-2 ${
                              isOpen
                                ? "bg-card border-border/80 hover:border-border shadow-sm"
                                : "bg-muted/30 border-border/40 opacity-75"
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant="outline" className={`text-[10px] font-bold ${catMeta.badgeClass}`}>
                                  {catMeta.icon} {catMeta.label}
                                </Badge>
                                <span className="font-bold text-foreground text-sm">{report.title}</span>
                                {isOpen ? (
                                  <Badge className="bg-rose-500/20 text-rose-500 border border-rose-500/40 text-[9px] font-bold uppercase tracking-wider">
                                    Aperto
                                  </Badge>
                                ) : (
                                  <Badge className="bg-emerald-500/20 text-emerald-500 border border-emerald-500/40 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
                                    <Check className="h-2.5 w-2.5" /> Risolto
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Button
                                  size="sm"
                                  variant={isOpen ? "outline" : "ghost"}
                                  onClick={() => handleToggleBugStatus(report)}
                                  className={`h-7 px-2.5 text-[11px] font-bold gap-1.5 ${
                                    isOpen
                                      ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {isOpen ? (
                                    <>
                                      <Check className="h-3 w-3" />
                                      Segna Risolto
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw className="h-3 w-3" />
                                      Riapri
                                    </>
                                  )}
                                </Button>
                              </div>
                            </div>

                            <p className="text-muted-foreground text-xs whitespace-pre-wrap leading-relaxed bg-muted/40 p-2.5 rounded-lg border border-border/50">
                              {report.description}
                            </p>

                            <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground gap-2 pt-0.5">
                              <div className="flex items-center gap-2">
                                <span>
                                  Inviato da: <strong className="text-foreground">{report.sender_username || "Utente"}</strong>
                                  {report.sender_team && <span> ({report.sender_team})</span>}
                                </span>
                                <span>•</span>
                                <span>{new Date(report.created_at).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                              </div>
                              {report.page_url && (
                                <div className="flex items-center gap-1 font-mono text-[10px] bg-muted px-2 py-0.5 rounded border border-border/60">
                                  <span>Pagina:</span>
                                  <a
                                    href={report.page_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary hover:underline flex items-center gap-0.5"
                                  >
                                    {report.page_url}
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                </div>
                              )}
                            </div>
                            {report.resolved_at && report.resolved_by && (
                              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium italic">
                                Risolto il {new Date(report.resolved_at).toLocaleString("it-IT")} da {report.resolved_by}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </CardContent>
            </div>

            {/* Timestamp Footer */}
            <div className="px-6 py-2.5 bg-muted/30 border-t border-border/60 text-[11px] flex items-center justify-between text-muted-foreground font-mono">
              <span className="flex items-center gap-1.5 font-sans">
                <Clock className="h-3.5 w-3.5 text-rose-500" />
                Aggiornamento live:
              </span>
              <span className="font-semibold text-foreground">
                Sincronizzato Realtime
              </span>
            </div>
          </Card>

        </div>

        {/* Informazioni Architettura Master Table */}
        <div className="rounded-2xl border border-border/70 bg-card/60 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-foreground">Sincronizzazione Bidirezionale EA Sports FC 25 Attiva</div>
              <div className="text-xs text-muted-foreground">
                Tutte le modifiche salvate in Allenamenti, Rosa e Tattica aggiornano in tempo reale la tabella master <code className="text-foreground font-mono bg-muted px-1.5 py-0.5 rounded">ea_player_db</code>.
              </div>
            </div>
          </div>
          <Badge variant="outline" className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shrink-0">
            Trigger SQL Sincronizzati
          </Badge>
        </div>
      </main>

      {/* DIALOG: PATCH FILE MASTER PERSONALIZZATO */}
      <Dialog open={patchModalOpen} onOpenChange={setPatchModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <UploadCloud className="h-5 w-5 text-emerald-500" />
              Patcha File Master Esterno (.txt)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Carica una versione personalizzata di <code className="font-mono font-bold">DB_NEW.txt</code>: il sistema inietterà istantaneamente i 318 calciatori aggiornati della Lega e scaricherà il file pronto per il gioco.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="border-2 border-dashed border-border rounded-xl p-6 text-center hover:border-emerald-500/50 transition-colors">
              <input
                type="file"
                id="patchFileInput"
                accept=".txt,.tsv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setPatchFile(file);
                }}
              />
              <label htmlFor="patchFileInput" className="cursor-pointer flex flex-col items-center gap-2">
                <FileText className="h-8 w-8 text-muted-foreground" />
                <span className="text-xs font-bold text-foreground">
                  {patchFile ? patchFile.name : "Clicca per selezionare un file .txt / .tsv"}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  Formato accettato: .txt / .tsv (separato da tabulazione)
                </span>
              </label>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setPatchModalOpen(false)}>
              Annulla
            </Button>
            <Button
              onClick={handlePatchFullFile}
              disabled={!patchFile || isPatching}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {isPatching ? "Elaborazione..." : "Inietta & Scarica DB Completo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE: IMPORTA CLASSE ROOKIE */}
      <ImportRookieModal
        open={rookieModalOpen}
        onOpenChange={setRookieModalOpen}
        onSuccess={loadAutomationStates}
        authorName={user?.name || user?.team || "Super Admin"}
      />

      {/* MODALE: INVECCHIAMENTO CALCIATORI & GESTIONE RITIRI */}
      <AgingModal
        open={agingModalOpen}
        onOpenChange={setAgingModalOpen}
        onSuccess={async () => {
          await loadAutomationStates();
          await queryClient.invalidateQueries({ queryKey: ["cuts_compliance_report"] });
          await queryClient.invalidateQueries({ queryKey: ["players"] });
        }}
        authorName={user?.name || user?.team || "Super Admin"}
      />

      {/* MODALE: CARICAMENTO RISULTATI, SCREENSHOT & REFERTI PARTITE (#1 & #27) */}
      <MatchResultsManagerModal
        open={matchResultsModalOpen}
        onOpenChange={setMatchResultsModalOpen}
        adminName={user?.name || user?.team || "Super Admin"}
        onSaved={async () => {
          await loadAutomationStates();
          await queryClient.invalidateQueries({ queryKey: ["schedule"] });
          await queryClient.invalidateQueries({ queryKey: ["standings"] });
          await queryClient.invalidateQueries({ queryKey: ["teamStats"] });
          await queryClient.invalidateQueries({ queryKey: ["playerStats"] });
        }}
      />

      {/* MODALE: PEGGIORAMENTI PRESTAZIONALI IN-SEASON (#25) */}
      <PerformanceDecayModal
        open={decayModalOpen}
        onOpenChange={setDecayModalOpen}
        onSuccess={async () => {
          await loadAutomationStates();
          await queryClient.invalidateQueries({ queryKey: ["players"] });
        }}
      />

      {/* MODALE: DIFFERENZE FORMAZIONI & TATTICHE (SOLO ADMIN) */}
      <AdminLineupDiffModal
        open={lineupDiffModalOpen}
        onOpenChange={setLineupDiffModalOpen}
      />

      {/* MODALE: GENERATORE CALENDARIO STAGIONALE */}
      <ScheduleGeneratorModal
        open={scheduleGeneratorModalOpen}
        onOpenChange={setScheduleGeneratorModalOpen}
        adminName={user?.name || user?.team || "Super Admin"}
        onSaved={async () => {
          await loadAutomationStates();
          await queryClient.invalidateQueries({ queryKey: ["schedule"] });
          await queryClient.invalidateQueries({ queryKey: ["season_schedule"] });
          await queryClient.invalidateQueries({ queryKey: ["standings"] });
        }}
      />

      {/* DIALOG: INFO PUNTO APERTO PLACEHOLDER */}
      <Dialog open={!!infoModal} onOpenChange={(open) => !open && setInfoModal(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <Info className="h-5 w-5 text-amber-500" />
              {infoModal?.title}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {infoModal?.description}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 py-2">
            {infoModal?.points.map((pt, idx) => (
              <div key={idx} className="flex items-start gap-2.5 text-xs text-foreground bg-muted/50 p-2.5 rounded-lg border border-border/60">
                <div className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                <span className="leading-relaxed">{pt}</span>
              </div>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button onClick={() => setInfoModal(null)} variant="outline">
              Chiudi
            </Button>
            {infoModal?.actionLabel && (
              <Button
                onClick={() => {
                  if (infoModal.id && infoModal.detailsToRecord) {
                    recordAutomationRun(infoModal.id, infoModal.detailsToRecord);
                    toast.success("Timestamp aggiornato con successo!");
                  }
                  setInfoModal(null);
                }}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
              >
                {infoModal.actionLabel}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: CONFERMA UFFICIALIZZAZIONE TAGLI */}
      <Dialog open={cutsConfirmOpen} onOpenChange={setCutsConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <Scissors className="h-5 w-5 text-rose-500" />
              Ufficializza Tagli di Lega
            </DialogTitle>
            <DialogDescription className="text-xs">
              Confermi lo svincolo definitivo dei calciatori inseriti nelle liste tagli di tutti i club?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Operazione Irreversibile
              </div>
              <p className="text-[11px] leading-relaxed">
                Verranno svincolati <strong>{cutsReport?.totalCuts} calciatori</strong>. I giocatori non apparterranno più ad alcun club (Squadra = NULL) e le posizioni titolari o in panchina verranno ripristinate a NULL.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-muted border border-border/70 space-y-1.5 text-muted-foreground">
              <div className="font-semibold text-foreground">Operazioni automatiche incluse:</div>
              <ul className="list-disc list-inside space-y-1 text-[11px]">
                <li>Aggiornamento anagrafica giocatori (Squadra e Numero Maglia azzerati)</li>
                <li>Rimozione dei giocatori svincolati dalla tabella di mercato (as_player_market)</li>
                <li>Pulizia formazioni titolari e panchina in an_team_tactic</li>
                <li>Pubblicazione annuncio ufficiale di svincolo nella bacheca di Lega</li>
                <li>Svuotamento registro dei tagli di lega</li>
              </ul>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setCutsConfirmOpen(false)} disabled={isExecutingCuts}>
              Annulla
            </Button>
            <Button
              onClick={handleExecuteOfficialCuts}
              disabled={isExecutingCuts}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              {isExecutingCuts ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  Ufficializzazione in corso...
                </>
              ) : (
                "Conferma Ufficializzazione"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {editingCoachTeam && (
        <EditCoachModal
          open={Boolean(editingCoachTeam)}
          onOpenChange={(op) => {
            if (!op) setEditingCoachTeam(null);
          }}
          teamId={editingCoachTeam.teamId}
          teamName={editingCoachTeam.name}
          currentCoachName={editingCoachTeam.manager}
          onSuccess={() => {
            refetchAdminTeams();
          }}
        />
      )}
    </div>
  );
}
