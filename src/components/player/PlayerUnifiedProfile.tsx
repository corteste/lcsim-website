import React, { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from "recharts";
import {
  User,
  Ruler,
  Weight,
  Footprints,
  Shield,
  Zap,
  Target,
  Activity,
  Sparkles,
  Star,
  Award,
  Compass,
  Swords,
  Flame,
  TrendingUp,
  Calendar,
  Clock,
  CheckCircle2,
  BarChart3,
  Timer,
  Trophy,
  History,
  ArrowLeftRight,
  Crown,
  UserX,
  ChevronRight,
} from "lucide-react";
import { supabase } from "@/supabaseClient";
import { SUPABASE_STORAGE_URL } from "@/constants/App";
import { Player } from "@/types/player";
import { MarketStatus, isEligibleForMarketStatus } from "@/types/marketStatus";
import { PlayerStatsSum } from "@/types/playerStats";
import {
  getPlayerImage,
  getRoleColor,
  getTeamBackground,
  getNationalityFlag,
  isRetiringSoon,
} from "@/utils/functions";
import { getStandardTraits, getIconTraits, getStatDisplayByTokens } from "@/utils/scoutingConfig";
import {
  fetchSeasonMatchStats,
  computePlayerSeasonXp,
  PlayerSeasonXpSummary,
  getSeasonFormatConfig,
} from "@/services/playerXpService";
import { fetchPlayerSumBySeason } from "@/services/playerStatsService";
import { fetchPlayerPalmares } from "@/services/playerPalmaresService";
import { fetchSerieBPlayerMatches, isSerieBTeamId } from "@/services/serieBStatsService";
import {
  PlayerCareerSummary,
  PlayerSeasonSummary,
  PlayerTransaction,
  formatCareerPath,
} from "@/services/archiveService";
import { GroupedJerseyStint } from "@/services/playerJerseyHistoryService";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RetiringBadge } from "@/components/player/RetiringBadge";
import { PlayerXpBreakdownModal } from "@/components/player/PlayerXpBreakdownModal";
import { PlayerPalmaresTab } from "@/components/player/PlayerPalmaresTab";
import { PlayerPalmaresBadges } from "@/components/player/PlayerPalmaresBadges";
import { SerieBStatsPanel } from "@/components/player/SerieBStatsPanel";
import { HistoricalTeamBadge } from "@/components/archive/HistoricalTeamBadge";
import { PlayerJerseyHistoryStrip } from "@/components/player/PlayerJerseyHistoryStrip";

export interface PlayerArchiveDetailData {
  seasons: PlayerSeasonSummary[];
  transactions: PlayerTransaction[];
}

interface PlayerUnifiedProfileProps {
  currentPlayer: Player;
  careerSummary?: PlayerCareerSummary;
  archiveDetail?: PlayerArchiveDetailData;
  loadingArchiveDetail?: boolean;
  jerseyStints?: GroupedJerseyStint[];
  defaultTab?: string;
  initialStats?: PlayerStatsSum | null;
}

const pctString = (si: number, tot: number) => {
  if (!tot || tot <= 0) return "0.0%";
  return `${((si / tot) * 100).toFixed(1)}%`;
};

const getMarketStatus = (market?: MarketStatus | null) => {
  if (!market?.Status) return "bg-muted text-muted-foreground border-border";
  switch (market.Status) {
    case "int":
      return "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30";
    case "ced":
      return "bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30";
    case "tra":
      return "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/30";
    case "fis":
      return "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
};

const getMarketStatusDisplay = (market?: MarketStatus | null) => {
  if (!market?.Status) return "N/A";
  switch (market.Status) {
    case "int":
      return "Intoccabile";
    case "ced":
      return "Cedibile";
    case "tra":
      return "In Trattativa";
    case "fis":
      return "Elemento Fisso";
    default:
      return "N/A";
  }
};

const getMotivoBadge = (motivo: string, pick?: number | null) => {
  switch (motivo) {
    case "Draft":
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold">
          <Sparkles className="h-3 w-3 mr-1" />
          Draft {pick ? `#${pick}` : ""}
        </Badge>
      );
    case "Scambio":
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 font-bold">
          <ArrowLeftRight className="h-3 w-3 mr-1" />
          Scambio
        </Badge>
      );
    case "Espansione":
      return (
        <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-bold">
          <Shield className="h-3 w-3 mr-1" />
          Draft Espansione
        </Badge>
      );
    case "Taglio":
      return (
        <Badge className="bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30 font-bold">
          <UserX className="h-3 w-3 mr-1" />
          Taglio
        </Badge>
      );
    case "Fallimento":
      return (
        <Badge className="bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30 font-bold">
          Fallimento Club
        </Badge>
      );
    case "Ritiro":
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-bold">
          Ritiro Ufficiale
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-xs font-medium">
          {motivo}
        </Badge>
      );
  }
};

const StatBar = ({
  label,
  value,
  isRookie,
  tokensSpent,
}: {
  label: string;
  value: number | null | undefined;
  code?: string;
  isRookie?: boolean;
  tokensSpent?: number;
}) => {
  let displayLabel: string;
  let barValue: number;
  let isUnlocked = true;

  if (isRookie) {
    const disp = getStatDisplayByTokens(value, tokensSpent ?? 0);
    isUnlocked = disp.isUnlocked;
    displayLabel = disp.label;
    barValue = disp.midpoint;
  } else {
    displayLabel = value !== null && value !== undefined ? String(value) : "-";
    barValue = value ?? 0;
  }

  const percentage = Math.min(Math.max(barValue, 0), 99);
  const isCompactRange = displayLabel.length > 3;

  const valueBoxColorClass = !isUnlocked || displayLabel === "-"
    ? "bg-muted/35 text-muted-foreground"
    : barValue >= 90
      ? "bg-purple-500/15 text-purple-700 dark:text-purple-400"
      : barValue >= 85
        ? "bg-blue-500/15 text-blue-700 dark:text-blue-400"
        : barValue >= 80
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          : barValue >= 75
            ? "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400"
            : barValue >= 50
              ? "bg-orange-500/15 text-orange-700 dark:text-orange-400"
              : "bg-rose-500/15 text-rose-700 dark:text-rose-400";

  return (
    <div
      className={`group flex items-stretch overflow-hidden rounded-lg border transition-all duration-200 shadow-xs ${
        isRookie && !isUnlocked
          ? "bg-muted/20 border-dashed border-border/50 opacity-75"
          : "bg-card/70 hover:bg-muted/50 border-border/50 hover:border-primary/40"
      }`}
    >
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1 py-1.5 pl-2.5 pr-2">
        <span className="text-xs font-semibold text-foreground truncate" title={label}>
          {label}
        </span>
        <div className="h-1.5 bg-muted/90 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              !isUnlocked
                ? "bg-muted-foreground/20"
                : barValue >= 90
                  ? "bg-gradient-to-r from-purple-500 to-indigo-500"
                  : barValue >= 85
                    ? "bg-gradient-to-r from-blue-500 to-cyan-500"
                    : barValue >= 80
                      ? "bg-gradient-to-r from-emerald-500 to-green-500"
                      : barValue >= 75
                        ? "bg-gradient-to-r from-yellow-500 to-amber-500"
                        : barValue >= 50
                          ? "bg-gradient-to-r from-orange-500 to-amber-600"
                          : "bg-gradient-to-r from-red-500 to-rose-600"
            }`}
            style={{ width: `${isUnlocked ? percentage : 0}%` }}
          />
        </div>
      </div>

      <div
        className={`min-w-[40px] px-1 shrink-0 flex items-center justify-center border-l border-border/50 ${valueBoxColorClass}`}
      >
        <span
          className={`font-mono font-black leading-none ${
            isCompactRange ? "text-[10px]" : "text-lg"
          }`}
        >
          {displayLabel}
        </span>
      </div>
    </div>
  );
};

const StatCardGroup = ({
  title,
  icon: Icon,
  colorClass,
  children,
}: {
  title: string;
  icon: React.ElementType;
  colorClass: string;
  children: React.ReactNode;
}) => (
  <Card className="border border-border/60 bg-card/50 backdrop-blur-sm shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col">
    <div className={`px-3 py-2 border-b border-border/50 flex items-center justify-between ${colorClass}`}>
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" />
        <h4 className="text-xs font-bold uppercase tracking-wider">{title}</h4>
      </div>
    </div>
    <CardContent className="p-2 flex flex-col gap-1.5 flex-1 justify-start">{children}</CardContent>
  </Card>
);

const StatItemCard = ({
  label,
  value,
  subValue,
  icon: Icon,
  colorClass,
}: {
  label: string;
  value: string | number;
  subValue?: string | React.ReactNode;
  icon?: React.ElementType;
  colorClass?: string;
}) => (
  <div className="p-3 rounded-xl bg-card border border-border/70 shadow-xs hover:border-primary/40 transition-colors flex flex-col justify-between">
    <div className="flex items-center gap-1.5 mb-1 text-muted-foreground">
      {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
      <span className="text-[11px] font-medium tracking-wide truncate">{label}</span>
    </div>
    <div>
      <div className={`text-xl sm:text-2xl font-black font-mono leading-tight ${colorClass || "text-foreground"}`}>
        {value}
      </div>
      {subValue && (
        <div className="text-[10px] font-mono text-muted-foreground mt-1 truncate">{subValue}</div>
      )}
    </div>
  </div>
);

const StatBox = ({
  label,
  value,
  subValue,
  highlight = false,
}: {
  label: string;
  value: string | number;
  subValue?: string;
  highlight?: boolean;
}) => (
  <div
    className={`flex flex-col items-center justify-center p-3.5 rounded-xl border transition-all ${
      highlight ? "bg-primary/10 border-primary/30 shadow-xs" : "bg-muted/30 border-border/60"
    }`}
  >
    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1 text-center">
      {label}
    </span>
    <span className={`text-xl font-black ${highlight ? "text-primary" : "text-foreground"}`}>{value}</span>
    {subValue && (
      <span className="text-[11px] text-muted-foreground font-medium mt-0.5 text-center">{subValue}</span>
    )}
  </div>
);

const AccuracyBar = ({
  label,
  success,
  total,
  percentage,
}: {
  label: string;
  success: number;
  total: number;
  percentage: number;
}) => (
  <div className="p-3.5 rounded-xl bg-card border border-border/70 shadow-xs space-y-2">
    <div className="flex items-center justify-between text-xs">
      <span className="font-semibold text-foreground">{label}</span>
      <span className="font-mono text-muted-foreground font-medium">
        {success} / {total} <strong className="text-foreground ml-1">({percentage}%)</strong>
      </span>
    </div>
    <div className="h-2 bg-muted rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-500 ${
          percentage >= 70
            ? "bg-emerald-500"
            : percentage >= 50
              ? "bg-amber-500"
              : percentage >= 30
                ? "bg-orange-500"
                : "bg-rose-500"
        }`}
        style={{ width: `${Math.min(Math.max(percentage, 0), 100)}%` }}
      />
    </div>
  </div>
);

function computeDetailedStats(matches: any[], fallbackSum: PlayerStatsSum | null) {
  let sum_minuti = 0,
    sum_voto = 0,
    sum_gol = 0,
    sum_asst = 0,
    sum_agol = 0;
  let sum_tiri_in = 0,
    sum_tiri_tot = 0,
    sum_pass_si = 0,
    sum_pass_tot = 0;
  let sum_drib_si = 0,
    sum_drib_tot = 0,
    sum_cros_si = 0,
    sum_cros_tot = 0;
  let sum_ctrs_si = 0,
    sum_ctrs_tot = 0,
    sum_falli = 0,
    sum_para = 0,
    sum_gsub = 0;
  let sum_gialli = 0,
    sum_rossi = 0,
    sum_fgioco = 0;
  let sum_motm = 0,
    sum_sub = 0,
    sum_poss_vinti = 0,
    sum_palle_perse = 0;
  let sum_dist_tot = 0,
    sum_dist_scatto = 0;
  const extraSums: Record<string, number> = {};
  let hasExtraData = false;
  let matchCount = matches?.length || 0;
  let best: { voto: number; stag: number; week: number } | null = null;
  let cleanSheets = 0;
  const seasonsSet = new Set<number>();

  if (matchCount > 0) {
    for (const r of matches) {
      if (r.STAG) seasonsSet.add(Number(r.STAG));
      sum_minuti += r.MINUTI || 0;
      sum_voto += r.VOTO || 0;
      sum_gol += r.GOL || 0;
      sum_asst += r.ASST || 0;
      sum_agol += r.AGOL || 0;
      sum_tiri_in += r.TIRI_IN || 0;
      sum_tiri_tot += r.TIRI_TOT || 0;
      sum_pass_si += r.PASS_SI || 0;
      sum_pass_tot += r.PASS_TOT || 0;
      sum_drib_si += r.DRIB_SI || 0;
      sum_drib_tot += r.DRIB_TOT || 0;
      sum_cros_si += r.CROS_SI || 0;
      sum_cros_tot += r.CROS_TOT || 0;
      sum_ctrs_si += r.CTRS_SI || 0;
      sum_ctrs_tot += r.CTRS_TOT || 0;
      sum_falli += r.FALLI || 0;
      sum_para += r.PARA || 0;
      sum_gsub += r.GSUB || 0;
      sum_gialli += r.GIALLI || 0;
      sum_rossi += r.ROSSI || 0;
      sum_fgioco += r.FGIOCO || 0;
      if (r.MOTM) sum_motm++;
      if (r.SUB) sum_sub++;
      if (r.POSS_VINTI) {
        sum_poss_vinti += Number(r.POSS_VINTI) || 0;
        hasExtraData = true;
      }
      if (r.PALLE_PERSE) {
        sum_palle_perse += Number(r.PALLE_PERSE) || 0;
        hasExtraData = true;
      }
      if (r.DIST_TOT) {
        sum_dist_tot += Number(r.DIST_TOT) || 0;
        hasExtraData = true;
      }
      if (r.DIST_SCATTO) {
        sum_dist_scatto += Number(r.DIST_SCATTO) || 0;
        hasExtraData = true;
      }
      if (r.EXTRA_STATS && typeof r.EXTRA_STATS === "object") {
        for (const [k, v] of Object.entries(r.EXTRA_STATS)) {
          const num = Number(v);
          if (!isNaN(num) && num !== 0) {
            extraSums[k] = (extraSums[k] || 0) + num;
            hasExtraData = true;
          }
        }
      }

      if (r.VOTO && (!best || r.VOTO > best.voto)) {
        best = { voto: Number(r.VOTO), stag: Number(r.STAG), week: Number(r.WEEK) };
      }
      if ((r.MINUTI || 0) >= 45 && (r.GSUB || 0) === 0) {
        cleanSheets++;
      }
    }
  } else if (fallbackSum && fallbackSum.matches_played > 0) {
    matchCount = fallbackSum.matches_played;
    sum_minuti = fallbackSum.sum_minuti || 0;
    sum_voto = fallbackSum.sum_voto || 0;
    sum_gol = fallbackSum.sum_gol || 0;
    sum_asst = fallbackSum.sum_asst || 0;
    sum_agol = fallbackSum.sum_agol || 0;
    sum_tiri_in = fallbackSum.sum_tiri_in || 0;
    sum_tiri_tot = fallbackSum.sum_tiri_tot || 0;
    sum_pass_si = fallbackSum.sum_pass_si || 0;
    sum_pass_tot = fallbackSum.sum_pass_tot || 0;
    sum_drib_si = fallbackSum.sum_drib_si || 0;
    sum_drib_tot = fallbackSum.sum_drib_tot || 0;
    sum_cros_si = fallbackSum.sum_cros_si || 0;
    sum_cros_tot = fallbackSum.sum_cros_tot || 0;
    sum_ctrs_si = fallbackSum.sum_ctrs_si || 0;
    sum_ctrs_tot = fallbackSum.sum_ctrs_tot || 0;
    sum_falli = fallbackSum.sum_falli || 0;
    sum_para = fallbackSum.sum_para || 0;
    sum_gsub = fallbackSum.sum_gsub || 0;
    sum_gialli = fallbackSum.sum_gialli || 0;
    sum_rossi = fallbackSum.sum_rossi || 0;
    sum_fgioco = fallbackSum.sum_fgioco || 0;
  }

  if (matchCount === 0) return null;

  const p90 = (val: number) => (sum_minuti > 0 ? ((val / sum_minuti) * 90).toFixed(2) : "0.00");
  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);

  const goalContrib = sum_gol + sum_asst;
  const tiriOut = Math.max(0, sum_tiri_tot - sum_tiri_in);
  const passNo = Math.max(0, sum_pass_tot - sum_pass_si);
  const dribNo = Math.max(0, sum_drib_tot - sum_drib_si);
  const crosNo = Math.max(0, sum_cros_tot - sum_cros_si);
  const ctrsNo = Math.max(0, sum_ctrs_tot - sum_ctrs_si);
  const totalShotsAgainst = sum_para + sum_gsub;

  return {
    matches: matchCount,
    seasonsCount: seasonsSet.size || 1,
    minuti: sum_minuti,
    avgRating: matchCount > 0 && sum_voto > 0 ? (sum_voto / matchCount).toFixed(2) : "S.V.",
    bestRating: best,
    avgMinPerMatch: matchCount > 0 ? Math.round(sum_minuti / matchCount) : 0,

    gol: sum_gol,
    asst: sum_asst,
    goalContrib,
    golP90: p90(sum_gol),
    asstP90: p90(sum_asst),
    goalContribP90: p90(goalContrib),
    minPerGol: sum_gol > 0 ? Math.round(sum_minuti / sum_gol) : null,
    minPerAsst: sum_asst > 0 ? Math.round(sum_minuti / sum_asst) : null,
    minPerContrib: goalContrib > 0 ? Math.round(sum_minuti / goalContrib) : null,

    tiriIn: sum_tiri_in,
    tiriTot: sum_tiri_tot,
    tiriOut,
    shotPct: pct(sum_tiri_in, sum_tiri_tot),
    conversionPct: pct(sum_gol, sum_tiri_tot),
    tiriP90: p90(sum_tiri_tot),
    tiriInP90: p90(sum_tiri_in),

    passSi: sum_pass_si,
    passTot: sum_pass_tot,
    passNo,
    passPct: pct(sum_pass_si, sum_pass_tot),
    passP90: p90(sum_pass_si),

    dribSi: sum_drib_si,
    dribTot: sum_drib_tot,
    dribNo,
    dribPct: pct(sum_drib_si, sum_drib_tot),
    dribP90: p90(sum_drib_si),

    crosSi: sum_cros_si,
    crosTot: sum_cros_tot,
    crosNo,
    crosPct: pct(sum_cros_si, sum_cros_tot),
    crosP90: p90(sum_cros_si),

    ctrsSi: sum_ctrs_si,
    ctrsTot: sum_ctrs_tot,
    ctrsNo,
    ctrsPct: pct(sum_ctrs_si, sum_ctrs_tot),
    ctrsP90: p90(sum_ctrs_si),
    agol: sum_agol,

    falli: sum_falli,
    falliP90: p90(sum_falli),
    fgioco: sum_fgioco,
    fgiocoP90: p90(sum_fgioco),
    gialli: sum_gialli,
    rossi: sum_rossi,

    para: sum_para,
    paraP90: p90(sum_para),
    gsub: sum_gsub,
    gsubP90: p90(sum_gsub),
    savePct: pct(sum_para, totalShotsAgainst),
    minPerGsub: sum_gsub > 0 ? Math.round(sum_minuti / sum_gsub) : null,
    cleanSheets,
    motm: sum_motm,
    sub: sum_sub,
    possVinti: sum_poss_vinti,
    pallePerse: sum_palle_perse,
    distTot: Number(sum_dist_tot.toFixed(1)),
    distScatto: Number(sum_dist_scatto.toFixed(1)),
    extraSums,
    hasExtraData: hasExtraData || sum_motm > 0 || sum_sub > 0,
  };
}

export const PlayerUnifiedProfile: React.FC<PlayerUnifiedProfileProps> = ({
  currentPlayer,
  careerSummary,
  archiveDetail,
  loadingArchiveDetail = false,
  jerseyStints = [],
  defaultTab,
  initialStats,
}) => {
  const isRookie = Boolean(
    (currentPlayer as any).isRookie ||
      currentPlayer.Squadra === "Rookie Draft" ||
      (currentPlayer as any).tokens_spent !== undefined
  );

  const hasEaAttributes = useMemo(() => {
    if (isRookie) return true;
    return (
      (currentPlayer.FINA !== null && currentPlayer.FINA !== undefined) ||
      (currentPlayer.TUFP !== null && currentPlayer.TUFP !== undefined) ||
      (currentPlayer.PASC !== null && currentPlayer.PASC !== undefined) ||
      (currentPlayer.VELO !== null && currentPlayer.VELO !== undefined)
    );
  }, [currentPlayer, isRookie]);

  const initialTab = defaultTab || (hasEaAttributes ? "attributi" : "statistiche");
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [showXpModal, setShowXpModal] = useState<boolean>(false);
  const [xpSummary, setXpSummary] = useState<PlayerSeasonXpSummary | null>(null);
  const [xpLoading, setXpLoading] = useState<boolean>(false);
  const [xpSeason, setXpSeason] = useState<number>(10);
  const [seasonStats, setSeasonStats] = useState<PlayerStatsSum | null>(initialStats || null);
  const [statsLoading, setStatsLoading] = useState<boolean>(!initialStats);
  const [allMatches, setAllMatches] = useState<any[]>([]);
  const [matchesLoading, setMatchesLoading] = useState<boolean>(true);
  const [statsScope, setStatsScope] = useState<"season" | "career">("season");

  useEffect(() => {
    setActiveTab(defaultTab || (hasEaAttributes ? "attributi" : "statistiche"));
  }, [currentPlayer?.ID, defaultTab, hasEaAttributes]);

  const { data: palmares, isLoading: palmaresLoading } = useQuery({
    queryKey: ["player_palmares", currentPlayer.ID],
    queryFn: () => fetchPlayerPalmares(currentPlayer.ID),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(currentPlayer?.ID),
  });

  const { data: serieBMatches = [], isLoading: serieBLoading } = useQuery({
    queryKey: ["player_serie_b_stats", currentPlayer.ID],
    queryFn: () => fetchSerieBPlayerMatches(currentPlayer.ID),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(currentPlayer?.ID),
  });

  const showSerieB = isSerieBTeamId(currentPlayer?.Squadra) || serieBMatches.length > 0;
  const formatConfig = useMemo(() => getSeasonFormatConfig(xpSeason), [xpSeason]);

  useEffect(() => {
    if (!currentPlayer?.ID) return;
    let isMounted = true;
    setXpLoading(true);

    async function loadLatestSeasonStats() {
      try {
        const { data: maxStagRow } = await supabase
          .from("view_player_stats")
          .select("STAG")
          .eq("ID", currentPlayer.ID)
          .gt("WEEK", 0)
          .not("STAG", "is", null)
          .order("STAG", { ascending: false })
          .limit(1);

        const targetStag = maxStagRow && maxStagRow.length > 0 ? Number(maxStagRow[0].STAG) : 10;
        if (!isMounted) return;
        setXpSeason(targetStag);

        const rows = await fetchSeasonMatchStats(targetStag, [Number(currentPlayer.ID)]);
        if (!isMounted) return;

        const summary = computePlayerSeasonXp(currentPlayer, rows, targetStag);
        setXpSummary(summary);
      } catch (err) {
        console.error("Errore caricamento XP calciatore:", err);
      } finally {
        if (isMounted) setXpLoading(false);
      }
    }

    loadLatestSeasonStats();
    return () => {
      isMounted = false;
    };
  }, [currentPlayer?.ID, currentPlayer?.Età]);

  useEffect(() => {
    if (initialStats) {
      setSeasonStats(initialStats);
      setStatsLoading(false);
      return;
    }
    if (!currentPlayer?.ID) return;

    let isMounted = true;
    setStatsLoading(true);

    async function loadPlayerSeasonStats() {
      try {
        const statsList = await fetchPlayerSumBySeason(xpSeason);
        if (!isMounted) return;
        const found = statsList.find((s) => Number(s.ID) === Number(currentPlayer.ID));
        setSeasonStats(found || null);
      } catch (err) {
        console.error("Errore caricamento statistiche giocatore:", err);
      } finally {
        if (isMounted) setStatsLoading(false);
      }
    }

    loadPlayerSeasonStats();
    return () => {
      isMounted = false;
    };
  }, [currentPlayer?.ID, xpSeason, initialStats]);

  useEffect(() => {
    if (!currentPlayer?.ID) return;
    let isMounted = true;
    setMatchesLoading(true);

    async function loadAllPlayerMatches() {
      try {
        const { data, error } = await supabase
          .from("view_player_stats")
          .select("*")
          .eq("ID", Number(currentPlayer.ID))
          .gt("WEEK", 0)
          .not("STAG", "is", null)
          .order("STAG", { ascending: true })
          .order("WEEK", { ascending: true });

        if (error) throw error;
        if (isMounted) {
          setAllMatches(data || []);
        }
      } catch (err) {
        console.error("Errore caricamento match statistiche giocatore:", err);
      } finally {
        if (isMounted) setMatchesLoading(false);
      }
    }

    loadAllPlayerMatches();
    return () => {
      isMounted = false;
    };
  }, [currentPlayer?.ID]);

  const seasonMatches = useMemo(() => {
    return allMatches.filter((m) => Number(m.STAG) === Number(xpSeason) && Number(m.WEEK) > 0);
  }, [allMatches, xpSeason]);

  const activeMatches = statsScope === "season" ? seasonMatches : allMatches;

  const detailedStats = useMemo(() => {
    const fallback =
      statsScope === "season" && seasonMatches.length === 0
        ? seasonStats || initialStats || null
        : null;
    return computeDetailedStats(activeMatches, fallback);
  }, [activeMatches, statsScope, seasonMatches.length, seasonStats, initialStats]);

  const isGoalkeeper = currentPlayer.Posiz === "POR";

  const rookieTokens = useMemo(() => {
    if (!isRookie) return 0;
    if ((currentPlayer as any).tokens_spent !== undefined && (currentPlayer as any).tokens_spent !== null) {
      return Number((currentPlayer as any).tokens_spent);
    }
    if (currentPlayer.CONT !== null && currentPlayer.CONT !== undefined) {
      return 2;
    }
    return 0;
  }, [isRookie, currentPlayer]);

  const renderStatBar = (label: string, code: string, value: number | null | undefined) => (
    <StatBar
      key={code}
      label={label}
      code={code}
      value={value}
      isRookie={isRookie}
      tokensSpent={rookieTokens}
    />
  );

  const hasValidCurrentTeamLogo =
    Boolean(currentPlayer.Squadra) &&
    currentPlayer.Squadra !== "RITIRATO" &&
    currentPlayer.Squadra !== "Rookie Draft";

  const careerPathText = careerSummary
    ? formatCareerPath(
        careerSummary.season_teams,
        careerSummary.is_hof,
        careerSummary.draft_pick,
        careerSummary.draft_stag,
        careerSummary.squadra_attuale
      )
    : "";

  return (
    <div className="w-full rounded-2xl overflow-hidden bg-card border border-border/80 shadow-xl">
      {/* HEADER UNIFICATO (stile popup senza le 6 macro-categorie FIFA + Sezione Maglie) */}
      <div className={`${getTeamBackground(currentPlayer.Squadra || "")} border-b border-border/50 relative`}>
        <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-6 p-4 sm:p-6">
          {/* Player Photo + OVR Badge */}
          <div className="relative shrink-0 flex items-center justify-center sm:justify-start self-center md:self-start">
            <div
              className={`h-28 w-28 sm:h-32 sm:w-32 rounded-2xl overflow-hidden border-2 shadow-xl bg-card/60 backdrop-blur-sm relative group ${
                careerSummary?.is_hof ? "border-yellow-500 shadow-yellow-500/20" : "border-border/80"
              }`}
            >
              <img
                src={getPlayerImage(currentPlayer.ID)}
                onError={(e) => (e.currentTarget.src = `${SUPABASE_STORAGE_URL}/images/players/MConti.png`)}
                alt={`${currentPlayer.Nome} ${currentPlayer.Cognome}`}
                className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
              {currentPlayer.Nazionalità && (
                <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-background/85 backdrop-blur-md border border-border/60 shadow">
                  <img
                    src={getNationalityFlag(currentPlayer.Nazionalità)}
                    alt={currentPlayer.Nazionalità}
                    className="h-3.5 w-5 object-cover rounded-sm"
                    onError={(e) => (e.currentTarget.style.display = "none")}
                  />
                  <span className="text-[10px] font-bold uppercase">{currentPlayer.Nazionalità}</span>
                </div>
              )}
            </div>

            {careerSummary?.is_hof && (
              <div
                className="absolute -top-2 -left-2 bg-yellow-500 rounded-full p-1.5 shadow-lg border-2 border-background"
                title={`Hall of Fame (${careerSummary.hof_class})`}
              >
                <Star className="h-3.5 w-3.5 text-yellow-950 fill-yellow-950" />
              </div>
            )}

            {/* Glowing OVR badge */}
            <div className="absolute -bottom-2 -right-2 h-12 w-12 sm:h-13 sm:w-13 rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground flex flex-col items-center justify-center font-black shadow-xl border-2 border-background">
              <span className="text-[8px] uppercase tracking-widest leading-none opacity-80 font-bold">OVR</span>
              <span className="text-lg sm:text-2xl leading-tight font-black">
                {currentPlayer.OVR !== null && currentPlayer.OVR !== undefined && currentPlayer.OVR > 0
                  ? currentPlayer.OVR
                  : (currentPlayer as any).Stelle
                    ? `${(currentPlayer as any).Stelle}★`
                    : "—"}
              </span>
            </div>
          </div>

          {/* Main Info */}
          <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
            {/* Riga 1: Nome Cognome, Logo Squadra, Posizione */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground tracking-tight">
                {currentPlayer.Nome} {currentPlayer.Cognome}
              </h1>

              {hasValidCurrentTeamLogo && (
                <img
                  src={`${SUPABASE_STORAGE_URL}/images/teams/${currentPlayer.Squadra}_Logo.png`}
                  alt={currentPlayer.Squadra || ""}
                  className="h-10 w-10 object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `${SUPABASE_STORAGE_URL}/images/LCSIM_Logo_SMALL.png`;
                  }}
                />
              )}

              <Badge
                variant="outline"
                className={`${getRoleColor(currentPlayer.Posiz)} text-sm font-bold px-3 py-0.5 border shadow-sm`}
              >
                {currentPlayer.Posiz}
              </Badge>
            </div>

            {/* Riga 2: Badge di Stato, XP, Palmarès e Scelta Draft */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 empty:hidden">
              {currentPlayer.Squadra === "RITIRATO" && (
                <Badge
                  variant="outline"
                  className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 text-xs font-bold"
                >
                  Ritirato
                </Badge>
              )}

              {!currentPlayer.Squadra && !isRookie && (
                <Badge
                  variant="outline"
                  className="bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30 text-xs font-semibold"
                >
                  Svincolato
                </Badge>
              )}

              {isRookie && (
                <Badge
                  variant="outline"
                  className="text-xs font-bold px-2.5 py-0.5 bg-amber-500/10 text-amber-500 border-amber-500/30"
                >
                  Scouting: {rookieTokens}G
                </Badge>
              )}

              {currentPlayer.MarketStatus && isEligibleForMarketStatus(currentPlayer.Squadra) && (
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold ${getMarketStatus(currentPlayer.MarketStatus)}`}
                >
                  {getMarketStatusDisplay(currentPlayer.MarketStatus)}
                </Badge>
              )}

              {isRetiringSoon(currentPlayer) && <RetiringBadge />}

              {currentPlayer.XP !== null && currentPlayer.XP !== undefined && (
                <button
                  type="button"
                  onClick={() => setShowXpModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 hover:border-primary/45 px-2.5 py-0.5 rounded-full transition-all cursor-pointer shadow-xs"
                  title="Clicca per visualizzare il report analitico XP partita per partita"
                >
                  <TrendingUp className="h-3 w-3" />
                  <span>XP: {currentPlayer.XP}</span>
                </button>
              )}

              <PlayerPalmaresBadges
                palmares={palmares}
                onClickPalmaresTab={() => setActiveTab("palmares")}
              />

              {careerSummary?.draft_pick && careerSummary?.draft_stag && (
                <Badge variant="outline" className="text-xs font-mono font-bold bg-background/50">
                  Draft S{careerSummary.draft_stag} #{careerSummary.draft_pick} ({careerSummary.draft_team})
                </Badge>
              )}
            </div>

            {/* Riga 3: Dati Biometrici & Anagrafici */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs sm:text-sm text-muted-foreground pt-0.5">
              {currentPlayer.Età > 0 && (
                <div className="flex items-center gap-1.5">
                  <User className="h-4 w-4 text-primary" />
                  <span className="font-medium text-foreground">{currentPlayer.Età} anni</span>
                </div>
              )}
              {currentPlayer.Altezza && (
                <div className="flex items-center gap-1.5">
                  <Ruler className="h-4 w-4 text-primary" />
                  <span className="font-medium text-foreground">{currentPlayer.Altezza} cm</span>
                </div>
              )}
              {currentPlayer.Peso && (
                <div className="flex items-center gap-1.5">
                  <Weight className="h-4 w-4 text-primary" />
                  <span className="font-medium text-foreground">{currentPlayer.Peso} kg</span>
                </div>
              )}
              {currentPlayer.Piede && (
                <div className="flex items-center gap-1.5">
                  <Footprints className="h-4 w-4 text-primary" />
                  <span>
                    Piede: <strong className="text-foreground">{currentPlayer.Piede}</strong>
                  </span>
                </div>
              )}
              {isRookie && rookieTokens < 3 ? (
                <>
                  <div className="flex items-center gap-1.5" title="Sbloccato con Scouting 3G">
                    <span className="text-muted-foreground">P. Debole:</span>
                    <span className="text-muted-foreground font-mono font-bold">??</span>
                  </div>
                  <div className="flex items-center gap-1.5" title="Sbloccato con Scouting 3G">
                    <span className="text-muted-foreground">Skill:</span>
                    <span className="text-muted-foreground font-mono font-bold">??</span>
                  </div>
                </>
              ) : (
                <>
                  {currentPlayer.PiedeDebole && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-muted-foreground">P. Debole:</span>
                      <span className="text-amber-500 font-bold">{currentPlayer.PiedeDebole}</span>
                    </div>
                  )}
                  {currentPlayer.MABI && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-muted-foreground">Skill:</span>
                      <span className="text-amber-500 font-bold">{currentPlayer.MABI}</span>
                    </div>
                  )}
                </>
              )}

              <span className="text-[11px] font-mono text-muted-foreground/80">ID #{currentPlayer.ID}</span>
            </div>
          </div>

          {/* Sezione Maglie Storiche a destra (max 3 colonne) */}
          {jerseyStints.length > 0 && (
            <div className="shrink-0 md:ml-auto">
              <PlayerJerseyHistoryStrip stints={jerseyStints} />
            </div>
          )}
        </div>
      </div>

      {/* 6 TAB RAGGRUPPATI */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full flex flex-col">
        <div className="px-4 sm:px-6 border-b border-border/60 bg-muted/20 overflow-x-auto">
          <TabsList className="bg-transparent h-12 p-0 gap-3 sm:gap-5 justify-start">
            <TabsTrigger
              value="attributi"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <Activity className="h-4 w-4 mr-1.5 sm:mr-2" />
              Attributi
            </TabsTrigger>
            <TabsTrigger
              value="ruoli"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <Sparkles className="h-4 w-4 mr-1.5 sm:mr-2" />
              Ruoli &amp; Tratti
            </TabsTrigger>
            <TabsTrigger
              value="statistiche"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <BarChart3 className="h-4 w-4 mr-1.5 sm:mr-2 text-blue-500" />
              Statistiche
            </TabsTrigger>
            <TabsTrigger
              value="storico"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <History className="h-4 w-4 mr-1.5 sm:mr-2 text-amber-500" />
              Storico &amp; Movimenti
            </TabsTrigger>
            <TabsTrigger
              value="xp"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <TrendingUp className="h-4 w-4 mr-1.5 sm:mr-2 text-emerald-500" />
              Rendimento &amp; XP
            </TabsTrigger>
            <TabsTrigger
              value="palmares"
              className="h-12 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary font-bold text-xs sm:text-sm px-2 transition-colors shrink-0"
            >
              <Trophy className="h-4 w-4 mr-1.5 sm:mr-2 text-amber-500" />
              Palmarès
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: ATTRIBUTI */}
        <TabsContent value="attributi" className="p-4 sm:p-6 m-0 focus-visible:outline-none">
          {!hasEaAttributes ? (
            <Card className="p-10 text-center border border-border/70 bg-card/60 rounded-2xl space-y-2">
              <Activity className="h-7 w-7 text-muted-foreground mx-auto" />
              <h4 className="text-base font-bold text-foreground">Attributi tecnici non disponibili</h4>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Questo calciatore storico non è più presente nel database attivo di EA Sports FC. Puoi consultare le sue statistiche e la cronistoria completa nei tab{" "}
                <strong>Statistiche</strong>, <strong>Storico &amp; Movimenti</strong> e <strong>Palmarès</strong>.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              <StatCardGroup title="Attacco & Tiro" icon={Target} colorClass="bg-red-500/10 text-red-600 dark:text-red-400">
                {renderStatBar("Finalizzazione", "FINA", currentPlayer.FINA)}
                {renderStatBar("Piazzamento", "PIAZ", currentPlayer.PIAZ)}
                {renderStatBar("Potenza Tiro", "PTIR", currentPlayer.PTIR)}
                {renderStatBar("Tiri Distanza", "TIRD", currentPlayer.TIRD)}
                {renderStatBar("Tiri al Volo", "TIRV", currentPlayer.TIRV)}
                {renderStatBar("Dribbling", "DRBL", currentPlayer.DRBL)}
                {renderStatBar("Colpi di Testa", "TSTA", currentPlayer.TSTA)}
              </StatCardGroup>

              <StatCardGroup title="Passaggi & Regia" icon={Compass} colorClass="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                {renderStatBar("Passaggio Corto", "PASC", currentPlayer.PASC)}
                {renderStatBar("Passaggio Lungo", "PASL", currentPlayer.PASL)}
                {renderStatBar("Cross", "CRSS", currentPlayer.CRSS)}
                {renderStatBar("Controllo Palla", "CTRP", currentPlayer.CTRP)}
                {renderStatBar("Visione Gioco", "VISI", currentPlayer.VISI)}
                {renderStatBar("Effetto", "EFFT", currentPlayer.EFFT)}
              </StatCardGroup>

              <StatCardGroup title="Difesa & Marcatura" icon={Shield} colorClass="bg-blue-500/10 text-blue-600 dark:text-blue-400">
                {renderStatBar("Contrasto", "CONT", currentPlayer.CONT)}
                {renderStatBar("Scivolata", "SCIV", currentPlayer.SCIV)}
                {renderStatBar("Marcatura", "MARC", currentPlayer.MARC)}
                {renderStatBar("Aggressività", "AGGR", currentPlayer.AGGR)}
                {renderStatBar("Intercettazione", "INTR", currentPlayer.INTR)}
              </StatCardGroup>

              <StatCardGroup title="Fisico & Velocità" icon={Zap} colorClass="bg-purple-500/10 text-purple-600 dark:text-purple-400">
                {renderStatBar("Velocità Scatto", "VELO", currentPlayer.VELO)}
                {renderStatBar("Accelerazione", "ACCL", currentPlayer.ACCL)}
                {renderStatBar("Agilità", "AGIL", currentPlayer.AGIL)}
                {renderStatBar("Resistenza", "RESI", currentPlayer.RESI)}
                {renderStatBar("Forza Fisica", "FRZA", currentPlayer.FRZA)}
                {renderStatBar("Elevazione", "ELEV", currentPlayer.ELEV)}
                {renderStatBar("Equilibrio", "EQLB", currentPlayer.EQLB)}
                {renderStatBar("Riflessi", "RIFL", currentPlayer.RIFL)}
              </StatCardGroup>

              <StatCardGroup title="Calci Piazzati" icon={Flame} colorClass="bg-orange-500/10 text-orange-600 dark:text-orange-400">
                {renderStatBar("Punizioni", "PNIZ", currentPlayer.PNIZ)}
                {renderStatBar("Rigori", "CRIG", currentPlayer.CRIG)}
                {renderStatBar("Freddezza", "FRED", currentPlayer.FRED)}
              </StatCardGroup>

              <StatCardGroup title="Portiere" icon={Swords} colorClass="bg-amber-500/10 text-amber-600 dark:text-amber-400">
                {renderStatBar("Presa", "PREP", currentPlayer.PREP)}
                {renderStatBar("Posizionamento", "POSP", currentPlayer.POSP)}
                {renderStatBar("Rinvio", "RINP", currentPlayer.RINP)}
                {renderStatBar("Riflessi Portiere", "RIFP", currentPlayer.RIFP)}
                {renderStatBar("Tuffo", "TUFP", currentPlayer.TUFP)}
              </StatCardGroup>
            </div>
          )}
        </TabsContent>

        {/* TAB 2: RUOLI & TRATTI */}
        <TabsContent value="ruoli" className="p-4 sm:p-6 m-0 focus-visible:outline-none">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="border border-border/60 bg-card/60 backdrop-blur-sm">
              <div className="px-5 py-3 border-b border-border/50 flex items-center gap-2 bg-primary/5">
                <Compass className="h-4 w-4 text-primary" />
                <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">Ruoli e Specializzazioni</h4>
              </div>
              <CardContent className="p-5 space-y-3.5">
                <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20">
                  <span className="text-sm font-medium text-muted-foreground">Ruolo Naturale</span>
                  <Badge variant="outline" className={`${getRoleColor(currentPlayer.Posiz)} text-sm font-bold px-3 py-1`}>
                    {currentPlayer.Posiz}
                  </Badge>
                </div>

                {[currentPlayer.PreferredPosition2, currentPlayer.PreferredPosition3, currentPlayer.PreferredPosition4]
                  .filter((p): p is string => Boolean(p && p.trim() && p !== "-" && p.toUpperCase() !== "NONE")).length > 0 && (
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20 gap-2">
                    <span className="text-sm font-medium text-muted-foreground">Ruoli Alternativi</span>
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      {[currentPlayer.PreferredPosition2, currentPlayer.PreferredPosition3, currentPlayer.PreferredPosition4]
                        .filter((p): p is string => Boolean(p && p.trim() && p !== "-" && p.toUpperCase() !== "NONE"))
                        .map((pos, idx) => (
                          <Badge key={idx} variant="outline" className={`${getRoleColor(pos)} text-xs font-bold`}>
                            {pos}
                          </Badge>
                        ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20">
                  <span className="text-sm font-medium text-muted-foreground">Specializzazione Primaria (Role 1)</span>
                  <span className={`text-sm font-bold ${isRookie && rookieTokens < 3 ? "text-muted-foreground font-mono" : "text-primary"}`}>
                    {isRookie && rookieTokens < 3 ? "Bloccato (Richiede 3G)" : currentPlayer.Role1 || "Standard"}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20">
                  <span className="text-sm font-medium text-muted-foreground">Specializzazione Secondaria (Role 2)</span>
                  <span className={`text-sm font-bold ${isRookie && rookieTokens < 3 ? "text-muted-foreground font-mono" : "text-foreground"}`}>
                    {isRookie && rookieTokens < 3 ? "Bloccato (Richiede 3G)" : currentPlayer.Role2 || "-"}
                  </span>
                </div>

                {currentPlayer.Role3 && (!isRookie || rookieTokens >= 3) && (
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20">
                    <span className="text-sm font-medium text-muted-foreground">Specializzazione Terziaria (Role 3)</span>
                    <span className="text-sm font-bold text-foreground">{currentPlayer.Role3}</span>
                  </div>
                )}

                {currentPlayer.RuoloInCampo && (
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 bg-muted/20">
                    <span className="text-sm font-medium text-muted-foreground">Ruolo Attivo in Tattica</span>
                    <span className="text-sm font-bold text-foreground">{currentPlayer.RuoloInCampo}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border border-border/60 bg-card/60 backdrop-blur-sm">
              <div className="px-5 py-3 border-b border-border/50 flex items-center gap-2 bg-amber-500/5">
                <Star className="h-4 w-4 text-amber-500" />
                <h4 className="text-sm font-bold uppercase tracking-wider text-foreground">Tratti &amp; Caratteristiche</h4>
              </div>
              <CardContent className="p-5 space-y-3">
                {(() => {
                  if (isRookie && rookieTokens < 2) {
                    return (
                      <div className="p-6 rounded-xl border border-dashed border-border/70 bg-muted/20 text-center space-y-1.5">
                        <Sparkles className="h-5 w-5 text-muted-foreground mx-auto" />
                        <h5 className="text-xs font-bold text-foreground uppercase tracking-wider">Tratti &amp; PlayStyles Bloccati</h5>
                        <p className="text-xs text-muted-foreground">
                          Richiede almeno 2 Gettoni di Scouting per svelare il conteggio dei tratti e 3 Gettoni per i nomi specifici.
                        </p>
                      </div>
                    );
                  }

                  if (isRookie && rookieTokens === 2) {
                    const traitsCount = Number((currentPlayer as any).TraitsCount ?? 0);
                    return (
                      <div className="p-4 rounded-xl border border-border/70 bg-muted/20 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-primary" />
                            Conteggio Tratti Rilevati (2G)
                          </span>
                          <Badge variant="outline" className="text-xs font-mono font-bold text-primary">
                            {traitsCount}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground italic">
                          Il calciatore possiede {traitsCount} {traitsCount === 1 ? "tratto" : "tratti"}. I nomi e i dettagli verranno rivelati con Fascia 3G.
                        </p>
                      </div>
                    );
                  }

                  const stdTraits = getStandardTraits(currentPlayer);
                  const iconTraits = getIconTraits(currentPlayer);
                  return (
                    <>
                      <div className="p-3.5 rounded-xl border border-border/70 bg-muted/20 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-primary" />
                            Tratti Standard (PlayStyles)
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {stdTraits.length}
                          </Badge>
                        </div>
                        {stdTraits.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {stdTraits.map((trait, idx) => (
                              <Badge
                                key={idx}
                                variant="secondary"
                                className="px-2.5 py-1 text-xs font-semibold bg-background/80 hover:bg-background border border-border/60 text-foreground shadow-xs"
                              >
                                {trait}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">Nessun tratto standard posseduto</p>
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                            <Award className="h-4 w-4 text-amber-500" />
                            Tratti Icona (PlayStyles+)
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono border-amber-500/30 text-amber-500">
                            {iconTraits.length}
                          </Badge>
                        </div>
                        {iconTraits.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {iconTraits.map((trait, idx) => (
                              <Badge
                                key={idx}
                                className="px-2.5 py-1 text-xs font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 shadow-xs flex items-center gap-1"
                              >
                                <Sparkles className="h-3 w-3 text-amber-500" />
                                {trait}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">Nessun tratto icona posseduto</p>
                        )}
                      </div>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: STATISTICHE (Stagionali + Carriera All-Time + Serie B) */}
        <TabsContent value="statistiche" className="p-4 sm:p-6 m-0 focus-visible:outline-none space-y-8">
          {/* Sezione 1: Statistiche Stagionali / Carriera dettagliate */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-muted/30 border border-border/70 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      {statsScope === "season" ? `Statistiche Stagione ${xpSeason}` : "Statistiche Intera Carriera"}
                    </h3>
                    <Badge variant="outline" className="font-mono text-[10px] font-bold">
                      {statsScope === "season" ? `Stagione ${xpSeason}` : `${detailedStats?.seasonsCount ?? 1} Stagioni LCSIM`}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                    {detailedStats
                      ? `${detailedStats.matches} presenze a referto • ${detailedStats.minuti}' minuti giocati`
                      : matchesLoading
                        ? "Caricamento parametri in corso..."
                        : "Nessuna presenza a referto nell'ambito selezionato"}
                  </p>
                </div>
              </div>

              <div className="flex items-center p-1 bg-background/80 rounded-xl border border-border/70 self-start sm:self-auto shadow-xs">
                <button
                  type="button"
                  onClick={() => setStatsScope("season")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statsScope === "season"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Stagione {xpSeason}
                </button>
                <button
                  type="button"
                  onClick={() => setStatsScope("career")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statsScope === "career"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tutta la Carriera
                </button>
              </div>
            </div>

            {statsLoading && matchesLoading && !detailedStats ? (
              <div className="p-12 text-center text-xs text-muted-foreground font-mono space-y-2">
                <Clock className="h-6 w-6 animate-spin mx-auto text-primary" />
                <p>Caricamento statistiche dettagliate...</p>
              </div>
            ) : !detailedStats || detailedStats.matches === 0 ? (
              <Card className="p-8 text-center border border-border/70 bg-card/60 rounded-2xl space-y-2">
                <BarChart3 className="h-6 w-6 text-muted-foreground mx-auto" />
                <h4 className="text-base font-bold text-foreground">
                  {statsScope === "season"
                    ? `Nessuna statistica registrata nella Stagione ${xpSeason}`
                    : "Nessuna presenza ufficiale registrata in carriera"}
                </h4>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  {statsScope === "season"
                    ? "Il calciatore non ha ancora disputato incontri ufficiali in questa stagione. Puoi consultare il rendimento complessivo cliccando su 'Tutta la Carriera'."
                    : "Nessun dato di gara registrato nei tabellini ufficiali LCSIM per questo giocatore."}
                </p>
              </Card>
            ) : isGoalkeeper ? (
              <div className="space-y-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 border-b border-border/40 pb-1.5">
                    <Shield className="h-3.5 w-3.5" />
                    <span>Rendimento tra i Pali &amp; Efficacia Difensiva</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatItemCard
                      label="Parate Totali"
                      value={detailedStats.para}
                      subValue={`${detailedStats.paraP90} parate / 90'`}
                      icon={Shield}
                      colorClass="text-emerald-600 dark:text-emerald-400"
                    />
                    <StatItemCard
                      label="Gol Subiti"
                      value={detailedStats.gsub}
                      subValue={`${detailedStats.gsubP90} subiti / 90'`}
                      icon={Target}
                      colorClass="text-rose-600 dark:text-rose-400"
                    />
                    <StatItemCard
                      label="% Parate Riuscite"
                      value={`${detailedStats.savePct}%`}
                      subValue={`${detailedStats.para} su ${detailedStats.para + detailedStats.gsub} tiri subiti`}
                      icon={TrendingUp}
                      colorClass={detailedStats.savePct >= 70 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}
                    />
                    <StatItemCard
                      label="Porta Inviolata"
                      value={detailedStats.cleanSheets}
                      subValue={`Clean sheet (${Math.round((detailedStats.cleanSheets / detailedStats.matches) * 100)}% gare)`}
                      icon={Award}
                      colorClass="text-blue-600 dark:text-blue-400"
                    />
                    <StatItemCard
                      label="Minuti per Gol Subito"
                      value={detailedStats.minPerGsub ? `${detailedStats.minPerGsub}'` : "-"}
                      subValue="Frequenza gol incassati"
                      icon={Timer}
                    />
                    <StatItemCard
                      label="Media Voto"
                      value={detailedStats.avgRating}
                      subValue="Rendimento medio in campo"
                      icon={Star}
                      colorClass="text-purple-600 dark:text-purple-400"
                    />
                    <StatItemCard
                      label="Miglior Partita"
                      value={detailedStats.bestRating ? Number(detailedStats.bestRating.voto).toFixed(1) : "-"}
                      subValue={detailedStats.bestRating ? `Stag. ${detailedStats.bestRating.stag} - G. ${detailedStats.bestRating.week}` : "-"}
                      icon={Sparkles}
                      colorClass="text-amber-500"
                    />
                    <StatItemCard
                      label="Presenze & Minuti"
                      value={`${detailedStats.matches}`}
                      subValue={`${detailedStats.minuti}' tot. (${detailedStats.avgMinPerMatch}'/gara)`}
                      icon={Activity}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 border-b border-border/40 pb-1.5">
                    <Compass className="h-3.5 w-3.5" />
                    <span>Distribuzione, Rinvii &amp; Manovra dal Basso</span>
                  </div>
                  <AccuracyBar
                    label="Precisione Passaggi & Rinvii del Portiere"
                    success={detailedStats.passSi}
                    total={detailedStats.passTot}
                    percentage={detailedStats.passPct}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatItemCard label="Passaggi Riusciti" value={detailedStats.passSi} subValue={`${detailedStats.passP90} / 90'`} />
                    <StatItemCard label="Passaggi Sbagliati" value={detailedStats.passNo} subValue={`${100 - detailedStats.passPct}% errori`} colorClass="text-muted-foreground" />
                    <StatItemCard label="Uscite con Palla / Dribbling" value={detailedStats.dribSi} subValue={`su ${detailedStats.dribTot} tentati`} />
                    <StatItemCard label="Falli Commessi" value={detailedStats.falli} subValue={`${detailedStats.falliP90} / 90'`} />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 pb-1.5">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    <span>Disciplina &amp; Sanzioni</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <StatItemCard label="Ammonizioni" value={detailedStats.gialli} colorClass="text-amber-500" />
                    <StatItemCard label="Espulsioni" value={detailedStats.rossi} colorClass="text-rose-500" />
                    <StatItemCard label="Autogol Commessi" value={detailedStats.agol} colorClass={detailedStats.agol > 0 ? "text-rose-600" : "text-muted-foreground"} />
                  </div>
                </div>

                {detailedStats.hasExtraData && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 border-b border-border/40 pb-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Metriche Avanzate Portiere &amp; Telemetria EA Sports FC 25</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {detailedStats.motm > 0 && (
                        <StatItemCard label="Premi MVP (MOTM)" value={detailedStats.motm} subValue="Migliore in campo" colorClass="text-amber-500" />
                      )}
                      {detailedStats.distTot > 0 && (
                        <StatItemCard label="Distanza Percorsa" value={`${detailedStats.distTot} km`} subValue={detailedStats.distScatto > 0 ? `${detailedStats.distScatto} km in scatto` : "Chilometraggio totale"} />
                      )}
                      {Object.entries(detailedStats.extraSums).map(([key, val]) => (
                        <StatItemCard
                          key={key}
                          label={key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                          value={Number.isInteger(val) ? val : val.toFixed(1)}
                          subValue="Telemetria avanzata"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 pb-1.5">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    <span>Panoramica Generale &amp; Rendimento Globale</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatItemCard
                      label="Gol Segnati"
                      value={detailedStats.gol}
                      subValue={`${detailedStats.golP90} P90 ${detailedStats.minPerGol ? `• 1 ogni ${detailedStats.minPerGol}'` : ""}`}
                      icon={Target}
                      colorClass="text-emerald-600 dark:text-emerald-400"
                    />
                    <StatItemCard
                      label="Assist Serviti"
                      value={detailedStats.asst}
                      subValue={`${detailedStats.asstP90} P90 ${detailedStats.minPerAsst ? `• 1 ogni ${detailedStats.minPerAsst}'` : ""}`}
                      icon={TrendingUp}
                      colorClass="text-blue-600 dark:text-blue-400"
                    />
                    <StatItemCard
                      label="Partecipazione ai Gol (G+A)"
                      value={detailedStats.goalContrib}
                      subValue={`${detailedStats.goalContribP90} P90 ${detailedStats.minPerContrib ? `• 1 ogni ${detailedStats.minPerContrib}'` : ""}`}
                      icon={Award}
                      colorClass="text-purple-600 dark:text-purple-400"
                    />
                    <StatItemCard
                      label="Media Voto"
                      value={detailedStats.avgRating}
                      subValue="Rendimento medio gare"
                      icon={Star}
                      colorClass="text-amber-500"
                    />
                    <StatItemCard
                      label="Miglior Partita"
                      value={detailedStats.bestRating ? Number(detailedStats.bestRating.voto).toFixed(1) : "-"}
                      subValue={detailedStats.bestRating ? `Stag. ${detailedStats.bestRating.stag} - G. ${detailedStats.bestRating.week}` : "-"}
                      icon={Sparkles}
                      colorClass="text-amber-500"
                    />
                    <StatItemCard
                      label="Presenze Disputate"
                      value={detailedStats.matches}
                      subValue={`Media ${detailedStats.avgMinPerMatch}' a presenza`}
                      icon={Activity}
                    />
                    <StatItemCard label="Minuti Totali" value={`${detailedStats.minuti}'`} subValue="Tempo effettivo in campo" icon={Timer} />
                    <StatItemCard
                      label="Disciplina"
                      value={`${detailedStats.gialli}G / ${detailedStats.rossi}R`}
                      subValue={`${detailedStats.falli} falli commessi`}
                      colorClass={detailedStats.rossi ? "text-rose-500" : detailedStats.gialli ? "text-amber-500" : "text-muted-foreground"}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-border/40 pb-1.5">
                    <Target className="h-3.5 w-3.5" />
                    <span>Attacco, Tiri &amp; Precisione Balistica</span>
                  </div>
                  <AccuracyBar
                    label="Precisione Conclusioni Nello Specchio"
                    success={detailedStats.tiriIn}
                    total={detailedStats.tiriTot}
                    percentage={detailedStats.shotPct}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                    <StatItemCard label="Tiri Totali" value={detailedStats.tiriTot} subValue={`${detailedStats.tiriP90} tiri / 90'`} colorClass="text-muted-foreground" />
                    <StatItemCard label="Tiri in Porta" value={detailedStats.tiriIn} subValue={`${detailedStats.tiriInP90} nello specchio / 90'`} />
                    <StatItemCard label="Tiri Fuori / Respinti" value={detailedStats.tiriOut} subValue={`${100 - detailedStats.shotPct}% non a bersaglio`} colorClass="text-muted-foreground" />
                    <StatItemCard
                      label="Conversione Tiri / Gol"
                      value={`${detailedStats.conversionPct}%`}
                      subValue="Efficienza realizzativa"
                      colorClass={detailedStats.conversionPct >= 20 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}
                    />
                    <StatItemCard
                      label="Frequenza Gol"
                      value={detailedStats.minPerGol ? `${detailedStats.minPerGol}'` : "-"}
                      subValue="Minuti per 1 gol"
                      colorClass="text-emerald-600 dark:text-emerald-400"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 border-b border-border/40 pb-1.5">
                    <Compass className="h-3.5 w-3.5" />
                    <span>Costruzione del Gioco, Passaggi &amp; Dribbling</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <AccuracyBar label="Precisione Passaggi" success={detailedStats.passSi} total={detailedStats.passTot} percentage={detailedStats.passPct} />
                    <AccuracyBar label="Successo Dribbling" success={detailedStats.dribSi} total={detailedStats.dribTot} percentage={detailedStats.dribPct} />
                    <AccuracyBar label="Precisione Cross" success={detailedStats.crosSi} total={detailedStats.crosTot} percentage={detailedStats.crosPct} />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <StatItemCard label="Passaggi Riusciti" value={detailedStats.passSi} subValue={`${detailedStats.passP90} / 90'`} />
                    <StatItemCard label="Passaggi Sbagliati" value={detailedStats.passNo} subValue={`${100 - detailedStats.passPct}% errori`} colorClass="text-muted-foreground" />
                    <StatItemCard label="Dribbling Riusciti" value={detailedStats.dribSi} subValue={`${detailedStats.dribP90} / 90'`} />
                    <StatItemCard label="Dribbling Fermati" value={detailedStats.dribNo} subValue={`${100 - detailedStats.dribPct}% fermati`} colorClass="text-muted-foreground" />
                    <StatItemCard label="Cross a Segno" value={detailedStats.crosSi} subValue={`${detailedStats.crosP90} / 90'`} />
                    <StatItemCard label="Cross Sprecati" value={detailedStats.crosNo} subValue={`${100 - detailedStats.crosPct}% non riusciti`} colorClass="text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 border-b border-border/40 pb-1.5">
                    <Shield className="h-3.5 w-3.5" />
                    <span>Fase Difensiva &amp; Contrasti</span>
                  </div>
                  <AccuracyBar label="Percentuale Contrasti Vinti" success={detailedStats.ctrsSi} total={detailedStats.ctrsTot} percentage={detailedStats.ctrsPct} />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <StatItemCard label="Contrasti Vinti" value={detailedStats.ctrsSi} subValue={`${detailedStats.ctrsP90} contrasti / 90'`} icon={Shield} colorClass="text-blue-600 dark:text-blue-400" />
                    <StatItemCard label="Contrasti Persi" value={detailedStats.ctrsNo} subValue={`${100 - detailedStats.ctrsPct}% superato`} colorClass="text-muted-foreground" />
                    <StatItemCard label="Autogol" value={detailedStats.agol} subValue={detailedStats.agol > 0 ? "Autoreti commesse" : "Nessuna autorete"} colorClass={detailedStats.agol > 0 ? "text-rose-600" : "text-muted-foreground"} />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 pb-1.5">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    <span>Disciplina, Condotta &amp; Fuorigioco</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatItemCard label="Falli Commessi" value={detailedStats.falli} subValue={`${detailedStats.falliP90} falli / 90'`} />
                    <StatItemCard label="Fuorigioco Rilevati" value={detailedStats.fgioco} subValue={`${detailedStats.fgiocoP90} offside / 90'`} />
                    <StatItemCard label="Cartellini Gialli" value={detailedStats.gialli} subValue="Ammonizioni" colorClass="text-amber-500" />
                    <StatItemCard label="Cartellini Rossi" value={detailedStats.rossi} subValue="Espulsioni dirette/doppio giallo" colorClass="text-rose-500" />
                  </div>
                </div>

                {detailedStats.hasExtraData && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 border-b border-border/40 pb-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Metriche Avanzate &amp; Telemetria EA Sports FC 25</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {detailedStats.motm > 0 && (
                        <StatItemCard label="Premi MVP (MOTM)" value={detailedStats.motm} subValue="Migliore in campo" colorClass="text-amber-500" />
                      )}
                      {detailedStats.possVinti > 0 && (
                        <StatItemCard label="Possessi Vinti" value={detailedStats.possVinti} subValue="Palloni recuperati" colorClass="text-emerald-500" />
                      )}
                      {detailedStats.pallePerse > 0 && (
                        <StatItemCard label="Palle Perse" value={detailedStats.pallePerse} subValue="Possessi persi" colorClass="text-muted-foreground" />
                      )}
                      {detailedStats.distTot > 0 && (
                        <StatItemCard label="Distanza Percorsa" value={`${detailedStats.distTot} km`} subValue={detailedStats.distScatto > 0 ? `${detailedStats.distScatto} km in scatto` : "Chilometraggio totale"} />
                      )}
                      {Object.entries(detailedStats.extraSums).map(([key, val]) => (
                        <StatItemCard
                          key={key}
                          label={key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                          value={Number.isInteger(val) ? val : val.toFixed(1)}
                          subValue="Telemetria avanzata"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sezione 2: Totali Carriera All-Time (da Archivio) */}
          {careerSummary && (
            <div className="space-y-3 pt-4 border-t border-border/60">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                  <Award className="h-4 w-4 text-primary" />
                  <span>Totali Carriera All-Time (Archivio Storico)</span>
                </div>
                {careerSummary.presenze_capitano > 0 && (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 gap-1.5 text-xs font-bold">
                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                    {careerSummary.presenze_capitano}x Capitano in Campo
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                <StatBox
                  label="Presenze Totali"
                  value={careerSummary.presenze}
                  subValue={`${careerSummary.titolare} da titolare`}
                  highlight
                />
                <StatBox
                  label="Minuti Giocati"
                  value={careerSummary.minuti.toLocaleString()}
                  subValue={`${careerSummary.stagioni_giocate} stagioni giocate`}
                />
                <StatBox
                  label="Media Voto"
                  value={careerSummary.media_voto ? careerSummary.media_voto.toFixed(2) : "—"}
                  subValue={careerSummary.motm > 0 ? `${careerSummary.motm}x MOTM` : undefined}
                  highlight
                />
                <StatBox
                  label="Presenze Capitano"
                  value={careerSummary.presenze_capitano}
                  subValue="Fascia al braccio"
                />
                <StatBox label="Gol" value={careerSummary.gol} highlight={careerSummary.gol > 0} />
                <StatBox label="Assist" value={careerSummary.assist} highlight={careerSummary.assist > 0} />
                <StatBox label="Partecipazione Gol" value={careerSummary.gol + careerSummary.assist} subValue="Gol + Assist" />
                <StatBox
                  label="Tiri in Porta"
                  value={`${careerSummary.tiri_in}/${careerSummary.tiri_tot}`}
                  subValue={pctString(careerSummary.tiri_in, careerSummary.tiri_tot)}
                />
                <StatBox
                  label="Passaggi Riusciti"
                  value={`${careerSummary.pass_si}/${careerSummary.pass_tot}`}
                  subValue={pctString(careerSummary.pass_si, careerSummary.pass_tot)}
                />
                <StatBox
                  label="Dribbling Riusciti"
                  value={`${careerSummary.drib_si}/${careerSummary.drib_tot}`}
                  subValue={pctString(careerSummary.drib_si, careerSummary.drib_tot)}
                />
                <StatBox
                  label="Cross Riusciti"
                  value={`${careerSummary.cros_si}/${careerSummary.cros_tot}`}
                  subValue={pctString(careerSummary.cros_si, careerSummary.cros_tot)}
                />
                <StatBox
                  label="Contrasti Vinti"
                  value={`${careerSummary.ctrs_si}/${careerSummary.ctrs_tot}`}
                  subValue={pctString(careerSummary.ctrs_si, careerSummary.ctrs_tot)}
                />
                {isGoalkeeper && (
                  <>
                    <StatBox label="Parate" value={careerSummary.parate} />
                    <StatBox
                      label="Gol Subiti / Clean Sheet"
                      value={`${careerSummary.gol_subiti} / ${careerSummary.clean_sheets}`}
                      subValue="Portiere"
                    />
                  </>
                )}
                <StatBox label="Autogol" value={careerSummary.autogol} />
                <StatBox label="Falli Commessi" value={careerSummary.falli} />
                <StatBox
                  label="Ammonizioni / Espulsioni"
                  value={`${careerSummary.gialli} 🟨 / ${careerSummary.rossi} 🟥`}
                />
                <StatBox label="Fuorigioco" value={careerSummary.fuorigioco} />
              </div>
            </div>
          )}

          {/* Sezione 3: Statistiche Serie B (LCSIM 2) */}
          {showSerieB && (
            <div className="space-y-3 pt-4 border-t border-border/60">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <BarChart3 className="h-4 w-4" />
                <span>Statistiche Serie B (LCSIM 2)</span>
              </div>
              <SerieBStatsPanel
                matches={serieBMatches}
                loading={serieBLoading}
                isGoalkeeper={isGoalkeeper}
              />
            </div>
          )}
        </TabsContent>

        {/* TAB 4: STORICO & MOVIMENTI */}
        <TabsContent value="storico" className="p-4 sm:p-6 m-0 focus-visible:outline-none space-y-8">
          {careerPathText && (
            <div className="p-3.5 rounded-xl bg-muted/30 border border-border/60 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Percorso Carriera</span>
              <span className="text-xs sm:text-sm font-semibold text-foreground">{careerPathText}</span>
            </div>
          )}

          {/* Tabella Stagioni */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border/60 pb-2">
              <Calendar className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Rendimento Per Stagione ({archiveDetail?.seasons.length ?? 0})
              </h3>
            </div>

            {loadingArchiveDetail ? (
              <div className="py-10 text-center text-sm text-muted-foreground">Caricamento stagioni in carriera...</div>
            ) : !archiveDetail?.seasons.length ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Nessuna stagione registrata in archivio per questo calciatore.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-muted/50 border-b border-border">
                    <tr>
                      <th className="text-left p-3 font-bold">Stag</th>
                      <th className="text-left p-3 font-bold">Squadra Storica</th>
                      <th className="text-left p-3 font-bold">Stato Rosa</th>
                      <th className="text-center p-3 font-bold">Pres (Tit)</th>
                      <th className="text-center p-3 font-bold">Min</th>
                      <th className="text-center p-3 font-bold">MV</th>
                      <th className="text-center p-3 font-bold" title="Presenze con la fascia da Capitano">
                        © Cap
                      </th>
                      <th className="text-center p-3 font-bold">Gol</th>
                      <th className="text-center p-3 font-bold">Assist</th>
                      <th className="text-center p-3 font-bold">Tiri</th>
                      <th className="text-center p-3 font-bold">Passaggi</th>
                      <th className="text-center p-3 font-bold">Dribbling</th>
                      <th className="text-center p-3 font-bold">Contrasti</th>
                      {isGoalkeeper && (
                        <>
                          <th className="text-center p-3 font-bold">Parate</th>
                          <th className="text-center p-3 font-bold">GS / CS</th>
                        </>
                      )}
                      <th className="text-center p-3 font-bold">🟨/🟥</th>
                    </tr>
                  </thead>
                  <tbody>
                    {archiveDetail.seasons.map((s) => {
                      const zeroPlayed = s.presenze === 0 || s.minuti === 0;
                      return (
                        <tr
                          key={s.stagione}
                          className={`border-b border-border/50 transition-colors ${
                            zeroPlayed ? "bg-muted/15 text-muted-foreground" : "hover:bg-muted/30"
                          }`}
                        >
                          <td className="p-3 font-black text-foreground">S{s.stagione}</td>
                          <td className="p-3">
                            <HistoricalTeamBadge teamCode={s.team_id} />
                          </td>
                          <td className="p-3">
                            {s.entry_motivo === "Draft" ? (
                              <Badge variant="outline" className="text-[11px] border-amber-500/40 text-amber-600 dark:text-amber-400 font-bold">
                                Draft {s.draft_pick ? `#${s.draft_pick}` : ""}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground font-medium">{s.entry_motivo}</span>
                            )}
                          </td>
                          <td className="text-center p-3">
                            {zeroPlayed ? (
                              <Badge variant="outline" className="text-[11px] bg-muted/40 text-muted-foreground">
                                0 pres (In rosa)
                              </Badge>
                            ) : (
                              <span className="font-bold text-foreground">
                                {s.presenze}{" "}
                                <span className="text-xs text-muted-foreground font-normal">({s.titolare})</span>
                              </span>
                            )}
                          </td>
                          <td className="text-center p-3 font-mono">{zeroPlayed ? "0'" : `${s.minuti}'`}</td>
                          <td className="text-center p-3 font-black text-primary">
                            {s.media_voto ? s.media_voto.toFixed(2) : "—"}
                          </td>
                          <td className="text-center p-3">
                            {s.presenze_capitano > 0 ? (
                              <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30 font-bold text-xs">
                                © {s.presenze_capitano}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground/50">—</span>
                            )}
                          </td>
                          <td className="text-center p-3 font-bold">
                            {s.gol > 0 ? <span className="text-emerald-600 dark:text-emerald-400">{s.gol}</span> : "0"}
                          </td>
                          <td className="text-center p-3 font-bold">
                            {s.assist > 0 ? <span className="text-blue-600 dark:text-blue-400">{s.assist}</span> : "0"}
                          </td>
                          <td className="text-center p-3 text-xs">{zeroPlayed ? "—" : `${s.tiri_in}/${s.tiri_tot}`}</td>
                          <td className="text-center p-3 text-xs">
                            {zeroPlayed ? (
                              "—"
                            ) : (
                              <span>
                                {s.pass_si}/{s.pass_tot}{" "}
                                <span className="text-[10px] text-muted-foreground">({pctString(s.pass_si, s.pass_tot)})</span>
                              </span>
                            )}
                          </td>
                          <td className="text-center p-3 text-xs">
                            {zeroPlayed ? (
                              "—"
                            ) : (
                              <span>
                                {s.drib_si}/{s.drib_tot}{" "}
                                <span className="text-[10px] text-muted-foreground">({pctString(s.drib_si, s.drib_tot)})</span>
                              </span>
                            )}
                          </td>
                          <td className="text-center p-3 text-xs">{zeroPlayed ? "—" : `${s.ctrs_si}/${s.ctrs_tot}`}</td>
                          {isGoalkeeper && (
                            <>
                              <td className="text-center p-3 font-bold">{s.parate}</td>
                              <td className="text-center p-3 text-xs">
                                {s.gol_subiti} sub / <strong className="text-emerald-500">{s.clean_sheets} CS</strong>
                              </td>
                            </>
                          )}
                          <td className="text-center p-3 text-xs">
                            <span className="text-yellow-600 dark:text-yellow-400 font-bold">{s.gialli}</span> /{" "}
                            <span className="text-rose-600 dark:text-rose-400 font-bold">{s.rossi}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {careerSummary && (
                    <tfoot className="bg-muted/60 border-t-2 border-border font-bold">
                      <tr>
                        <td className="p-3" colSpan={3}>
                          TOTALE CARRIERA ({careerSummary.stagioni_rosa} stagioni a roster, {careerSummary.stagioni_giocate} giocate)
                        </td>
                        <td className="text-center p-3">
                          {careerSummary.presenze} ({careerSummary.titolare})
                        </td>
                        <td className="text-center p-3 font-mono">{careerSummary.minuti.toLocaleString()}'</td>
                        <td className="text-center p-3 text-primary">
                          {careerSummary.media_voto ? careerSummary.media_voto.toFixed(2) : "—"}
                        </td>
                        <td className="text-center p-3">
                          {careerSummary.presenze_capitano > 0 ? `© ${careerSummary.presenze_capitano}` : "—"}
                        </td>
                        <td className="text-center p-3 text-emerald-600 dark:text-emerald-400">{careerSummary.gol}</td>
                        <td className="text-center p-3 text-blue-600 dark:text-blue-400">{careerSummary.assist}</td>
                        <td className="text-center p-3 text-xs">
                          {careerSummary.tiri_in}/{careerSummary.tiri_tot}
                        </td>
                        <td className="text-center p-3 text-xs">
                          {careerSummary.pass_si}/{careerSummary.pass_tot} ({pctString(careerSummary.pass_si, careerSummary.pass_tot)})
                        </td>
                        <td className="text-center p-3 text-xs">
                          {careerSummary.drib_si}/{careerSummary.drib_tot} ({pctString(careerSummary.drib_si, careerSummary.drib_tot)})
                        </td>
                        <td className="text-center p-3 text-xs">
                          {careerSummary.ctrs_si}/{careerSummary.ctrs_tot}
                        </td>
                        {isGoalkeeper && (
                          <>
                            <td className="text-center p-3">{careerSummary.parate}</td>
                            <td className="text-center p-3 text-xs">
                              {careerSummary.gol_subiti} sub / {careerSummary.clean_sheets} CS
                            </td>
                          </>
                        )}
                        <td className="text-center p-3 text-xs">
                          {careerSummary.gialli} / {careerSummary.rossi}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* Cronistoria Movimenti & Trasferimenti */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border/60 pb-2">
              <History className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Movimenti &amp; Trasferimenti ({archiveDetail?.transactions.length ?? 0})
              </h3>
            </div>

            {loadingArchiveDetail ? (
              <div className="py-10 text-center text-sm text-muted-foreground">Caricamento movimenti storici...</div>
            ) : !archiveDetail?.transactions.length ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Nessun movimento registrato in cronistoria per questo giocatore.
              </div>
            ) : (
              <div className="relative pl-6 border-l-2 border-primary/30 space-y-4 my-2">
                {archiveDetail.transactions.map((tx: PlayerTransaction) => (
                  <div
                    key={tx.id}
                    className="relative bg-muted/25 hover:bg-muted/40 border border-border/60 rounded-xl p-4 transition-colors"
                  >
                    <div className="absolute -left-[31px] top-5 h-3.5 w-3.5 rounded-full bg-primary border-2 border-background" />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Badge variant="outline" className="font-black text-xs">
                          Stagione {tx.stagione}
                        </Badge>
                        {getMotivoBadge(tx.motivo, tx.draft_pick)}
                        {tx.tx_date && (
                          <span className="text-xs text-muted-foreground font-mono">
                            📅 {tx.tx_date} {tx.tx_time ? `• 🕒 ${tx.tx_time.slice(0, 5)}` : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Da:</span>
                        <HistoricalTeamBadge teamCode={tx.prev_team} />
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">A:</span>
                        <HistoricalTeamBadge teamCode={tx.new_team} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 5: RENDIMENTO & GRAFICO XP */}
        <TabsContent value="xp" className="p-4 sm:p-6 m-0 focus-visible:outline-none space-y-5">
          {xpLoading ? (
            <div className="p-16 text-center text-xs text-muted-foreground font-mono space-y-2">
              <Clock className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p>Caricamento statistiche e calcolo XP dell'ultima stagione...</p>
            </div>
          ) : !xpSummary || xpSummary.matches.length === 0 ? (
            <Card className="p-10 text-center border border-border/70 bg-card/60 rounded-2xl space-y-3">
              <div className="p-3 rounded-full bg-muted/40 w-fit mx-auto border border-border/60">
                <Calendar className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-foreground">
                  Nessuna presenza a referto nella Stagione {xpSeason}
                </h4>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Il calciatore non ha disputato incontri ufficiali registrati nell'ultima stagione. Gli XP partita per partita verranno calcolati automaticamente non appena scenderà in campo.
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-card to-emerald-500/5 border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Rendimento Ultima Stagione
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px] font-bold bg-background">
                      Stagione {xpSeason}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Grafico ed evoluzione dei punti XP guadagnati giornata per giornata secondo la formula ufficiale LCSIM.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                  <span className="px-2 py-1 rounded bg-background/80 border border-border/60">
                    RS: {formatConfig.regularSeasonWeeks} match
                  </span>
                  <span className="px-2 py-1 rounded bg-background/80 border border-border/60">
                    PO: Top {formatConfig.playoffBestMatchesToKeep} match
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card className="border border-border/70 bg-card shadow-xs">
                  <CardContent className="p-3.5">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      XP Totali Stagione
                    </span>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {xpSummary.finalSeasonXp} XP
                    </div>
                    <span className="text-[9px] text-muted-foreground font-mono">
                      {xpSummary.isYouth ? `inclusi +${xpSummary.youthBonusXp} XP giovani (+10%)` : "stagione completa"}
                    </span>
                  </CardContent>
                </Card>

                <Card className="border border-border/70 bg-card shadow-xs">
                  <CardContent className="p-3.5">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Regular Season vs Playoff
                    </span>
                    <div className="text-lg sm:text-xl font-black font-mono text-foreground mt-0.5">
                      {xpSummary.rsXp} <span className="text-xs font-normal text-muted-foreground font-sans">RS</span> + {xpSummary.poXp}{" "}
                      <span className="text-xs font-normal text-muted-foreground font-sans">PO</span>
                    </div>
                    <span className="text-[9px] text-muted-foreground font-mono">
                      {xpSummary.rsMatchesCount} match RS • {xpSummary.poMatchesCount} match PO
                    </span>
                  </CardContent>
                </Card>

                <Card className="border border-border/70 bg-card shadow-xs">
                  <CardContent className="p-3.5">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Presenze &amp; Minutaggio
                    </span>
                    <div className="text-lg sm:text-xl font-black font-mono text-foreground mt-0.5">
                      {xpSummary.matches.length} pres. ({xpSummary.totalMinutes}')
                    </div>
                    <span className="text-[9px] text-muted-foreground font-mono">
                      media {Math.round(xpSummary.totalMinutes / (xpSummary.matches.length || 1))} min/partita
                    </span>
                  </CardContent>
                </Card>

                <Card className="border border-border/70 bg-card shadow-xs">
                  <CardContent className="p-3.5">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Voto Medio
                    </span>
                    <div className="text-lg sm:text-xl font-black font-mono text-foreground mt-0.5">
                      {xpSummary.averageGrade !== null ? xpSummary.averageGrade : "S.V."}
                    </div>
                    <span className="text-[9px] text-muted-foreground font-mono">
                      su {xpSummary.matches.filter((m) => m.voto !== null && m.voto > 0).length} gare valutate
                    </span>
                  </CardContent>
                </Card>
              </div>

              {xpSummary.isYouth && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-between gap-2 text-xs shadow-xs">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                    <span>
                      <strong>Bonus Crescita Under 25 (+10%)</strong>: avendo {xpSummary.age} anni, il giocatore beneficia del moltiplicatore ×1.1.
                    </span>
                  </div>
                  <strong className="font-mono text-sm shrink-0">+{xpSummary.youthBonusXp} XP</strong>
                </div>
              )}

              <Card className="border border-border/70 bg-card shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-border/60 bg-muted/20 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Progressione XP Partita per Partita
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Verde: conteggiata • Trasparente: playoff scartata
                  </span>
                </div>
                <CardContent className="p-4 sm:p-5">
                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={xpSummary.matches.map((m) => ({
                          week: m.week,
                          label: m.isPlayoff ? `PO${m.week - formatConfig.regularSeasonWeeks}` : `G${m.week}`,
                          matchXp: m.matchXp,
                          minuti: m.minuti,
                          voto: m.voto,
                          xpMinuti: m.xpMinuti,
                          xpVoto: m.xpVoto,
                          isPlayoff: m.isPlayoff,
                          isCountedInPlayoff: m.isCountedInPlayoff,
                        }))}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                        <XAxis dataKey="label" stroke="#888888" fontSize={11} tickLine={false} />
                        <YAxis stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                        <RechartsTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const d = payload[0].payload;
                              return (
                                <div className="rounded-xl border border-border/80 bg-card/95 backdrop-blur-md p-3 shadow-xl text-xs space-y-1.5 font-mono">
                                  <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-1 font-bold text-foreground">
                                    <span>Giornata #{d.week}</span>
                                    <span className="text-[10px] uppercase opacity-75">
                                      {d.isPlayoff ? "Playoff" : "Reg. Season"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-4 text-muted-foreground">
                                    <span>Minuti:</span>
                                    <strong className="text-foreground">
                                      {d.minuti}' (+{d.xpMinuti} XP)
                                    </strong>
                                  </div>
                                  <div className="flex justify-between gap-4 text-muted-foreground">
                                    <span>Voto:</span>
                                    <strong className="text-foreground">
                                      {d.voto ?? "S.V."} (+{d.xpVoto} XP)
                                    </strong>
                                  </div>
                                  <div className="pt-1 border-t border-border/50 flex justify-between gap-4 font-black text-emerald-500">
                                    <span>Totale Gara:</span>
                                    <span>+{d.matchXp} XP</span>
                                  </div>
                                  {d.isPlayoff && (
                                    <div className="text-[10px] text-right">
                                      {d.isCountedInPlayoff ? (
                                        <span className="text-emerald-500 font-bold">✓ Conteggiata</span>
                                      ) : (
                                        <span className="text-muted-foreground">✗ Scartata</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="matchXp" radius={[6, 6, 0, 0]}>
                          {xpSummary.matches.map((m, idx) => {
                            const isCounted = !m.isPlayoff || m.isCountedInPlayoff;
                            return (
                              <Cell
                                key={idx}
                                fill={isCounted ? "#10b981" : "#6b7280"}
                                opacity={isCounted ? 1 : 0.35}
                              />
                            );
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <div className="rounded-xl border border-border/70 overflow-hidden shadow-xs">
                <div className="px-4 py-2.5 bg-muted/30 border-b border-border/60 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Dettaglio Referto Partite ({xpSummary.matches.length} match disputati)
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">Stagione {xpSeason}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border/60 text-[10px] uppercase text-muted-foreground bg-muted/15">
                        <th className="py-2 px-3">Giornata</th>
                        <th className="py-2 px-3">Fase</th>
                        <th className="py-2 px-3">Minuti</th>
                        <th className="py-2 px-3">Voto</th>
                        <th className="py-2 px-3">XP Minuti</th>
                        <th className="py-2 px-3">XP Voto</th>
                        <th className="py-2 px-3 font-bold">Totale</th>
                        <th className="py-2 px-3 text-right">Stato</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {xpSummary.matches.map((m) => {
                        const isCounted = !m.isPlayoff || m.isCountedInPlayoff;
                        return (
                          <tr key={m.week} className={`hover:bg-muted/30 transition-colors ${!isCounted ? "opacity-40" : ""}`}>
                            <td className="py-2 px-3 font-bold text-foreground">Giornata #{m.week}</td>
                            <td className="py-2 px-3">
                              {m.isPlayoff ? (
                                <Badge variant="outline" className="text-[9px] px-1 py-0 bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30">
                                  Playoff
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[9px] px-1 py-0">
                                  Reg. Season
                                </Badge>
                              )}
                            </td>
                            <td className="py-2 px-3">{m.minuti > 0 ? `${m.minuti}'` : "0'"}</td>
                            <td className="py-2 px-3 font-bold">{m.voto !== null ? m.voto : "S.V."}</td>
                            <td className="py-2 px-3 text-muted-foreground">+{m.xpMinuti} XP</td>
                            <td className="py-2 px-3 text-muted-foreground">+{m.xpVoto} XP</td>
                            <td className="py-2 px-3 font-black text-foreground">+{m.matchXp} XP</td>
                            <td className="py-2 px-3 text-right">
                              {m.isPlayoff ? (
                                m.isCountedInPlayoff ? (
                                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[9px] gap-1">
                                    <CheckCircle2 className="h-2.5 w-2.5" /> Top {formatConfig.playoffBestMatchesToKeep}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[9px] text-muted-foreground">
                                    Scartata
                                  </Badge>
                                )
                              ) : (
                                <Badge variant="outline" className="text-[9px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                                  Conteggiata
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 6: PALMARÈS */}
        <TabsContent value="palmares" className="p-4 sm:p-6 m-0 focus-visible:outline-none">
          <PlayerPalmaresTab palmares={palmares} isLoading={palmaresLoading} />
        </TabsContent>
      </Tabs>

      <PlayerXpBreakdownModal
        player={currentPlayer}
        open={showXpModal}
        onOpenChange={setShowXpModal}
        defaultSeason={xpSeason}
      />
    </div>
  );
};
