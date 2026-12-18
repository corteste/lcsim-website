import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/supabaseClient";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { getTeamSocialBg } from "@/utils/functions";
import { EditCoachModal } from "@/components/team/EditCoachModal";
import { ClubProfileTab } from "@/components/team/ClubProfileTab";
import {
  ClubHistoryInlineControls,
  ClubHistoryExpandedDrawer,
} from "@/components/team/ClubHistoryCard";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Users,
  Search,
  LayoutGrid,
  List,
  Tag,
  ShieldCheck,
  Trophy,
  User,
  Crown,
  Shield,
  Landmark,
  X,
  ChevronRight,
  RotateCcw,
  Volume2,
  VolumeX,
  Pause,
  ArrowLeft,
  ArrowRight,
Pencil,
} from "lucide-react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  getRoleColor,
  getValueColor,
  getNationalityFlag,
  getTeamBackground,
  getPlayerImage,
  getTeamLogo,
  getAnthemUrl,
  LCSIM_LOGO_SMALL,
} from "@/utils/functions";
import { getTeams } from "@/hooks/use-teams";
import { getTeamJerseys, TeamJersey } from "@/utils/jerseysConfig";
import { Player } from "@/types/player";
import { Team } from "@/types/team";
import {
  getMarketStatusCode,
  getMarketStatusOption,
} from "@/types/marketStatus";

// Role Priority sorting order (matches Roster page)
const ROLE_PRIORITY: Record<string, number> = {
  POR: 0,
  DC: 1,
  TD: 2,
  TS: 3,
  CDC: 4,
  CC: 5,
  ED: 6,
  ES: 7,
  COC: 8,
  AD: 9,
  AS: 10,
  AT: 11,
  ATT: 12,
};

const ROLE_GROUPS = [
  { id: "ALL", label: "Tutti i Ruoli", roles: [] as string[] },
  { id: "POR", label: "Portieri", roles: ["POR"] },
  { id: "DIF", label: "Difensori", roles: ["DC", "TD", "TS"] },
  { id: "CEN", label: "Centrocampisti", roles: ["CDC", "CC", "ED", "ES", "COC"] },
  { id: "ATT", label: "Attaccanti", roles: ["AD", "AS", "ATT"] },
];

type PlayerSpecialization = {
  label: string;
  value: string;
};

const getPlayerSpecializations = (player: Player): PlayerSpecialization[] => {
  const candidates: Array<{ label: string; value?: string | null }> = [
    { label: "Specializzazione Primaria", value: player.Role1 },
    { label: "Specializzazione Secondaria", value: player.Role2 },
    { label: "Specializzazione Terziaria", value: player.Role3 },
  ];

  return candidates.reduce<PlayerSpecialization[]>((acc, item) => {
    const trimmed = item.value?.trim();
    if (!trimmed) return acc;
    const normalized = trimmed.toLowerCase();
    if (normalized === "-" || normalized === "none") return acc;
    acc.push({ label: item.label, value: trimmed });
    return acc;
  }, []);
};

const getSpecializationBadgeClass = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed.endsWith("++")) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35";
  }
  if (trimmed.endsWith("+")) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35";
  }
  return "bg-muted/70 text-foreground/80 border-border";
};

// Known teams with an official anthem available in public/sounds
const KNOWN_ANTHEMS = new Set(["ACD", "APD", "COS", "MAR", "PFC", "SKA", "ASK"]);

const TEAM_STADIUMS: Record<string, string> = {
  MAR: "Red Passion Arena",
  APD: "Maniac ArenA",
  VFC: "Oops Stadium",
  PFC: "Panormus Stadium",
  SKA: "Fortaleza dos Leoes",
  ASK: "Fortaleza dos Leoes",
  OLD: "RSA Arena",
  ALV: "Alvi Stadium",
  ACF: "Oguorz Arena",
  ACD: "Arena Conti",
  RMB: "Stadio Adriana Cassini",
  COS: "Cosmo Arena",
  EUR: "Eurosbin Stadium",
};

const Rose = () => {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [isEditCoachOpen, setIsEditCoachOpen] = useState(false);
  const [isClubHistoryOpen, setIsClubHistoryOpen] = useState(false);
  const { teams, loading: loadingTeams, refetch: refetchTeams } = getTeams();

  // Fetch claimed president names
  const { data: teamStatusList } = useQuery({
    queryKey: ["all_teams_status"],
    queryFn: async () => {
      const { data } = await supabase.rpc("rpc_get_all_teams_status");
      return (data || []) as Array<{
        team_id: string;
        name: string;
        manager: string | null;
        is_claimed: boolean;
        claimed_by_name: string | null;
      }>;
    },
    staleTime: 60 * 1000,
  });

  const presidentMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of (teamStatusList || [])) {
      if (item.team_id && item.claimed_by_name) {
        map[item.team_id] = item.claimed_by_name;
      }
    }
    return map;
  }, [teamStatusList]);

  // Fetch official stadiums from schedule with fallback
  const { data: stadiumMap = {} } = useQuery({
    queryKey: ['all_teams_stadiums'],
    queryFn: async () => {
      const { data } = await supabase
        .from('an_schedule')
        .select('home, stadium, stag')
        .not('stadium', 'is', null)
        .order('stag', { ascending: false });

      const map: Record<string, string> = { ...TEAM_STADIUMS };
      (data || []).forEach((row: any) => {
        if (row.home && row.stadium && row.stadium !== 'PhoneHub Arena' && !map[row.home]) {
          map[row.home] = row.stadium;
        }
      });
      return map;
    },
    staleTime: 10 * 60 * 1000,
  });

  // Sort teams alphabetically by name
  const sortedTeams = useMemo(() => {
    return teams.slice().sort((a, b) => a.NAME.localeCompare(b.NAME));
  }, [teams]);

  // URL Search Params sync for Team Selection (?team=XXX)
  const [searchParams, setSearchParams] = useSearchParams();
  const teamParam = searchParams.get("team");

  // Selected Team: undefined if on the all-teams showcase view
  const currentTeam: Team | undefined = useMemo(() => {
    if (!teamParam) return undefined;
    return sortedTeams.find((t) => t.TEAM_ID.toUpperCase() === teamParam.toUpperCase());
  }, [sortedTeams, teamParam]);

  // Team Jerseys & Lightbox Dialog
  // Tab navigazione club: Rosa vs Profilo Club, Palmarès & Stadio (Punto #45)
  const tabParam = searchParams.get("tab") as "roster" | "profile" | null;
  const [activeClubTab, setActiveClubTab] = useState<"roster" | "profile">(
    tabParam === "profile" ? "profile" : "roster"
  );

  const handleSelectClubTab = (tab: "roster" | "profile") => {
    setActiveClubTab(tab);
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      if (tab === "profile") {
        updated.set("tab", "profile");
      } else {
        updated.delete("tab");
      }
      return updated;
    });
  };

  const [selectedJersey, setSelectedJersey] = useState<TeamJersey | null>(null);
  const currentJerseys = useMemo(() => getTeamJerseys(currentTeam?.TEAM_ID), [currentTeam?.TEAM_ID]);

  // Close jersey lightbox with Escape key
  useEffect(() => {
    if (!selectedJersey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedJersey(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedJersey]);

  // Audio Anthem Player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingAnthem, setIsPlayingAnthem] = useState<boolean>(false);

  // Stop anthem playback when team changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingAnthem(false);
    setIsClubHistoryOpen(false);
    if (!searchParams.get("tab")) {
      setActiveClubTab("roster");
    }
  }, [currentTeam?.TEAM_ID]);

  // Clean up audio element on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }
    };
  }, []);

  const hasAnthem = currentTeam ? KNOWN_ANTHEMS.has(currentTeam.TEAM_ID) : false;

  const handleToggleAnthem = () => {
    if (!currentTeam || !hasAnthem) return;

    if (isPlayingAnthem && audioRef.current) {
      audioRef.current.pause();
      setIsPlayingAnthem(false);
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new Audio();
    }

    const audio = audioRef.current;
    const anthemPath = getAnthemUrl(currentTeam.TEAM_ID);

    if (audio.src !== anthemPath) {
      audio.src = anthemPath;
    }

    // Moderate/contained volume
    audio.volume = 0.25;

    audio.onended = () => {
      setIsPlayingAnthem(false);
    };

    audio.onerror = () => {
      setIsPlayingAnthem(false);
    };

    audio
      .play()
      .then(() => {
        setIsPlayingAnthem(true);
      })
      .catch((err) => {
        console.warn("Impossibile riprodurre l'inno della squadra:", err);
        setIsPlayingAnthem(false);
      });
  };

  // View & Filter states
  const [viewLayout, setViewLayout] = useState<"grid" | "table">("grid");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  // Raw players of the selected team
  const rawPlayers: Player[] = currentTeam?.players || [];

  // Filtered and sorted players
  const filteredPlayers = useMemo(() => {
    return rawPlayers
      .filter((p) => {
        if (roleFilter !== "ALL") {
          const group = ROLE_GROUPS.find((g) => g.id === roleFilter);
          if (group && group.roles.length > 0 && !group.roles.includes(p.Posiz)) {
            return false;
          }
        }
        if (searchQuery.trim() !== "") {
          const q = searchQuery.toLowerCase().trim();
          const num = p.NumeroMaglia ? String(p.NumeroMaglia) : "";
          const full = `${p.Nome} ${p.Cognome} ${p.Posiz} ${num}`.toLowerCase();
          return full.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const rp = (ROLE_PRIORITY[a.Posiz] ?? 99) - (ROLE_PRIORITY[b.Posiz] ?? 99);
        if (rp !== 0) return rp;
        return (b.OVR ?? 0) - (a.OVR ?? 0);
      });
  }, [rawPlayers, roleFilter, searchQuery]);

  // Telemetry KPIs for the current team
  const avgOvr = useMemo(() => {
    if (rawPlayers.length === 0) return 0;
    return Math.round(
      rawPlayers.reduce((sum, p) => sum + (p.OVR ?? 0), 0) / rawPlayers.length
    );
  }, [rawPlayers]);

  const avgAge = useMemo(() => {
    if (rawPlayers.length === 0) return "0.0";
    const sum = rawPlayers.reduce((acc, p) => acc + (Number(p.Età) || 0), 0);
    return (sum / rawPlayers.length).toFixed(1);
  }, [rawPlayers]);

  const assignedNumbersCount = useMemo(() => {
    return rawPlayers.filter(
      (p) => p.NumeroMaglia !== null && p.NumeroMaglia !== undefined
    ).length;
  }, [rawPlayers]);

  const marketCounts = useMemo(() => {
    let defined = 0;
    let cedCount = 0;
    for (const p of rawPlayers) {
      const code = getMarketStatusCode(p.MarketStatus, p.Squadra);
      if (code) {
        defined++;
        if (code === "ced") cedCount++;
      }
    }
    return { defined, cedCount };
  }, [rawPlayers]);

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <Navbar />

      <main className="container mx-auto px-4 py-6 sm:py-8 space-y-6">
        {!currentTeam ? (
          <>
            {/* BROADCAST HEADER - SQUADRE SERIE A */}
            <div className="pb-4 border-b border-border/80">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    LCSIM Ufficiale • Serie A
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {sortedTeams.length} Club Professionistici
                  </span>
                </div>
                <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight flex items-center gap-3">
                  <Shield className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  Squadre Serie A
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  I 12 club della Lega Calcio Simulato: organici ufficiali, staff tecnico e schede dettagliate dei giocatori.
                </p>
              </div>
            </div>

            {/* CLUBS SHOWCASE GRID (HORIZONTAL RECTANGULAR BLOCKS WITH SOCIAL COLORS) */}
            {loadingTeams ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="h-44 bg-muted/40 animate-pulse rounded-2xl border border-border/70" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {sortedTeams.map((team) => {
                  return (
                    <div
                      key={team.TEAM_ID}
                      onClick={() => {
                        setSearchParams({ team: team.TEAM_ID });
                        setSearchQuery("");
                        setRoleFilter("ALL");
                      }}
                      className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-card/85 backdrop-blur-md shadow-md hover:shadow-2xl hover:scale-[1.015] hover:border-border transition-all duration-300 overflow-hidden cursor-pointer text-foreground"
                    >
                      {/* Club Social Colors Translucent Overlay (Opzione 1) */}
                      <div className={`absolute inset-0 opacity-20 dark:opacity-25 group-hover:opacity-35 dark:group-hover:opacity-40 transition-opacity duration-300 pointer-events-none ${getTeamSocialBg(team.TEAM_ID)}`} />
                      <div className="absolute inset-0 bg-gradient-to-t from-background/30 dark:from-black/40 via-transparent to-transparent pointer-events-none" />

                      {/* Top Palmares badges (if any) */}
                      {(team.scudetto > 0 || team.supercoppa > 0) && (
                        <div className="absolute top-2.5 right-3 flex items-center gap-1 z-20 pointer-events-none">
                          {team.scudetto > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300 bg-background/80 dark:bg-black/50 backdrop-blur-md px-1.5 py-0.5 rounded-full border border-amber-500/30 dark:border-amber-400/30 shadow-2xs" title={`${team.scudetto} Scudetti`}>
                              <Trophy className="h-3 w-3 text-amber-500 dark:text-amber-400" />
                              <span>{team.scudetto}</span>
                            </span>
                          )}
                          {team.supercoppa > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-blue-600 dark:text-blue-300 bg-background/80 dark:bg-black/50 backdrop-blur-md px-1.5 py-0.5 rounded-full border border-blue-500/30 dark:border-blue-400/30 shadow-2xs" title={`${team.supercoppa} Supercoppe`}>
                              <ShieldCheck className="h-3 w-3 text-blue-500 dark:text-blue-400" />
                              <span>{team.supercoppa}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Main Section: Big Logo on the Left, Details on the Right */}
                      <div className="relative z-10 p-4 sm:p-5 flex items-center gap-4 sm:gap-5">
                        {/* Big Club Logo on the Left */}
                        <div className="relative shrink-0 flex items-center justify-center p-2 rounded-2xl bg-muted/40 dark:bg-black/25 backdrop-blur-md border border-border/60 dark:border-white/15 shadow-inner">
                          <img
                            src={getTeamLogo(team.TEAM_ID)}
                            alt={`${team.NAME} Logo`}
                            className="h-20 w-20 sm:h-24 sm:w-24 object-contain drop-shadow-2xl group-hover:scale-110 transition-transform duration-300"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = LCSIM_LOGO_SMALL;
                            }}
                          />
                        </div>

                        {/* Right side: Team Name + Coach + President */}
                        <div className="flex-1 min-w-0 space-y-2">
                          <h3 className="text-lg sm:text-xl font-black text-foreground tracking-tight leading-tight drop-shadow-xs group-hover:underline">
                            {team.NAME}
                          </h3>

                          {/* Staff: Allenatore & Presidente */}
                          <div className="space-y-1 text-xs">
                            <div className="text-foreground/90 truncate">
                              <span className="text-muted-foreground font-medium">Allenatore:</span>{" "}
                              <strong className="text-foreground font-extrabold">{team.MANAGER || "Da Assegnare"}</strong>
                            </div>
                            <div className="text-foreground/90 truncate">
                              <span className="text-muted-foreground font-medium">Presidente:</span>{" "}
                              <strong className="text-foreground font-extrabold">{presidentMap[team.TEAM_ID] || "In attesa di nomina"}</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Bottom CTA (Club Info) */}
                      <div className="relative z-10 px-4 py-2.5 bg-muted/40 dark:bg-black/10 group-hover:bg-muted/70 dark:group-hover:bg-black/20 border-t border-border/60 dark:border-white/15 flex items-center justify-between text-xs font-bold transition-all duration-200">
                        <span className="tracking-wide uppercase text-[11px] font-black text-foreground/90">Club Info</span>
                        <div className="flex items-center gap-1 text-foreground group-hover:translate-x-1 transition-transform">
                          <span className="text-[11px] font-medium opacity-90 group-hover:opacity-100">Visualizza Rosa</span>
                          <ChevronRight className="h-4 w-4" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {/* BREADCRUMB / BACK NAVIGATION BAR */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/80">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchParams({})}
                className="gap-2 font-bold text-xs rounded-xl border-border/80 bg-card hover:bg-muted self-start"
              >
                <ArrowLeft className="h-4 w-4 text-emerald-500" />
                <span>Torna a tutte le Squadre</span>
              </Button>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="hover:text-foreground cursor-pointer transition-colors"
                  onClick={() => setSearchParams({})}
                >
                  Squadre Serie A
                </span>
                <ChevronRight className="h-3 w-3" />
                <span className="font-extrabold text-foreground">{currentTeam.NAME}</span>
              </div>
            </div>

            {/* TEAM HERO COMMAND CARD */}
            <div
              className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/85 backdrop-blur-md shadow-xl text-foreground"
            >
              {/* Club Social Colors Translucent Overlay (Opzione 1) */}
              <div className={`absolute inset-0 opacity-20 dark:opacity-30 pointer-events-none ${getTeamSocialBg(currentTeam.TEAM_ID)}`} />
              <div className="absolute inset-0 bg-gradient-to-t from-background/30 dark:from-black/40 via-transparent to-transparent pointer-events-none" />

              <div className="relative z-10 p-3.5 sm:p-6">
                <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 sm:gap-6">
                  {/* Left Identity Section: Big Logo + Details */}
                  <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:gap-x-6 sm:gap-y-2.5 min-w-0">
                    {/* Big Crest Box matching small card style */}
                    <div className="relative shrink-0 flex items-center justify-center p-1.5 sm:p-3 rounded-xl sm:rounded-2xl bg-muted/40 dark:bg-black/25 backdrop-blur-md border border-border/60 dark:border-white/20 shadow-inner sm:row-span-3 self-center">
                      <img
                        src={getTeamLogo(currentTeam.TEAM_ID)}
                        alt={`${currentTeam.NAME} Logo`}
                        className="h-12 w-12 sm:h-24 sm:w-24 object-contain drop-shadow-2xl"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = LCSIM_LOGO_SMALL;
                        }}
                      />
                    </div>

                    {/* Club Name */}
                    <h2 className="text-xl sm:text-3xl lg:text-4xl font-black text-foreground tracking-tight drop-shadow-xs truncate col-start-2 row-start-1 self-center">
                      {currentTeam.NAME}
                    </h2>

                    {/* Club Key Figures & Info: Presidente, Manager, Stadio */}
                    <div className="col-span-2 sm:col-span-1 sm:col-start-2 grid grid-cols-3 gap-1.5 sm:gap-2 pt-0.5 sm:pt-1">
                      <div className="bg-muted/40 dark:bg-black/25 backdrop-blur-md px-2 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl border border-border/60 dark:border-white/15 text-xs min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-muted-foreground dark:text-white/70 font-semibold block leading-tight truncate">
                            Presidente
                          </span>
                          {(isAdmin || user?.team === currentTeam.TEAM_ID) && (
                            <button
                              type="button"
                              onClick={() => setIsEditCoachOpen(true)}
                              className="text-muted-foreground hover:text-emerald-500 p-0.5 rounded transition-colors shrink-0"
                              title="Modifica Staff (Allenatore e Presidente)"
                            >
                              <Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                            </button>
                          )}
                        </div>
                        <strong className="text-foreground font-extrabold truncate block text-[11px] sm:text-xs">
                          {presidentMap[currentTeam.TEAM_ID] || "In attesa di nomina"}
                        </strong>
                      </div>

                      <div className="bg-muted/40 dark:bg-black/25 backdrop-blur-md px-2 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl border border-border/60 dark:border-white/15 text-xs min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-muted-foreground dark:text-white/70 font-semibold block leading-tight truncate">
                            Allenatore
                          </span>
                          {(isAdmin || user?.team === currentTeam.TEAM_ID) && (
                            <button
                              type="button"
                              onClick={() => setIsEditCoachOpen(true)}
                              className="text-muted-foreground hover:text-emerald-500 p-0.5 rounded transition-colors shrink-0"
                              title="Modifica Allenatore"
                            >
                              <Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                            </button>
                          )}
                        </div>
                        <strong className="text-foreground font-extrabold truncate block text-[11px] sm:text-xs">
                          {currentTeam.MANAGER || "Da Assegnare"}
                        </strong>
                      </div>

                      <div className="bg-muted/40 dark:bg-black/25 backdrop-blur-md px-2 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl border border-border/60 dark:border-white/15 text-xs min-w-0">
                        <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-muted-foreground dark:text-white/70 font-semibold block leading-tight truncate">
                          Stadio
                        </span>
                        <strong className="text-foreground font-extrabold truncate block text-[11px] sm:text-xs">
                          {stadiumMap[currentTeam.TEAM_ID] || TEAM_STADIUMS[currentTeam.TEAM_ID] || "Stadio Ufficiale"}
                        </strong>
                      </div>
                    </div>

                    {/* Palmares and Team Anthem */}
                    <div className="col-span-2 sm:col-span-1 sm:col-start-2 flex items-center gap-1.5 sm:gap-2 pt-0.5 sm:pt-1 flex-wrap">
                        {currentTeam.scudetto > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-amber-600 dark:text-amber-300 bg-background/80 dark:bg-black/30 backdrop-blur-md px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg border border-amber-500/30 dark:border-amber-400/30 shadow-2xs">
                            <Trophy className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-500 dark:text-amber-400" />
                            {currentTeam.scudetto}{" "}
                            {currentTeam.scudetto === 1 ? "Scudetto" : "Scudetti"}
                          </span>
                        )}
                        {currentTeam.supercoppa > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-blue-600 dark:text-blue-300 bg-background/80 dark:bg-black/30 backdrop-blur-md px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg border border-blue-500/30 dark:border-blue-400/30 shadow-2xs">
                            <ShieldCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-blue-500 dark:text-blue-400" />
                            {currentTeam.supercoppa}{" "}
                            {currentTeam.supercoppa === 1 ? "Supercoppa" : "Supercoppe"}
                          </span>
                        )}

                        {/* Anthem Audio Button */}
                        {hasAnthem ? (
                          <button
                            type="button"
                            onClick={handleToggleAnthem}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all duration-200 border cursor-pointer select-none shadow-sm ${
                              isPlayingAnthem
                                ? "bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/20"
                                : "bg-muted/50 dark:bg-black/25 hover:bg-muted/80 dark:hover:bg-black/40 text-foreground dark:text-white border-border/70 dark:border-white/20"
                            }`}
                            title={
                              isPlayingAnthem
                                ? `Metti in pausa l'inno di ${currentTeam.NAME}`
                                : `Ascolta l'inno ufficiale di ${currentTeam.NAME}`
                            }
                            aria-label={
                              isPlayingAnthem
                                ? `Metti in pausa l'inno di ${currentTeam.NAME}`
                                : `Ascolta l'inno ufficiale di ${currentTeam.NAME}`
                            }
                          >
                            {isPlayingAnthem ? (
                              <>
                                <Pause className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 fill-current" />
                                <span>Inno in Riproduzione</span>
                                <span className="flex items-center gap-0.5 ml-1">
                                  <span className="w-1 h-2.5 bg-white rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                  <span className="w-1 h-3.5 bg-white rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                  <span className="w-1 h-2 bg-white rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                </span>
                              </>
                              ) : (
                                <>
                                  <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-foreground dark:text-white" />
                                  <span>Inno Ufficiale</span>
                                </>
                              )}
                            </button>
                          ) : null}

                          {/* Pulsante rapido Profilo Club & Palmarès */}
                          <button
                            type="button"
                            onClick={() => handleSelectClubTab("profile")}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all duration-200 border cursor-pointer select-none shadow-sm bg-muted/50 dark:bg-black/25 hover:bg-muted/80 dark:hover:bg-black/40 text-foreground dark:text-white border-border/70 dark:border-white/20"
                            title="Apri Profilo Club, Palmarès e Stadio"
                          >
                            <Trophy className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-500 shrink-0" />
                            <span>Profilo &amp; Palmarès</span>
                          </button>
                    </div>
                  </div>

                  {/* Jerseys & Telemetry KPIs */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-start xl:justify-end gap-2 sm:gap-4 xl:gap-6 shrink-0">
                    {/* Divise (Jerseys) */}
                    {currentJerseys.length > 0 && (
                      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        {currentJerseys.map((j) => (
                          <button
                            key={j.type}
                            type="button"
                            onClick={() => setSelectedJersey(j)}
                            className="group relative flex flex-col items-center p-1 sm:p-2 rounded-xl sm:rounded-2xl bg-muted/40 dark:bg-black/25 hover:bg-muted/70 dark:hover:bg-black/45 border border-border/70 dark:border-white/15 hover:border-foreground/20 dark:hover:border-white/30 transition-all duration-200 cursor-pointer shadow-xs hover:shadow-md shrink-0"
                            title={`Visualizza ${j.fullLabel} - Clicca per ingrandire`}
                          >
                            <div className="h-11 w-11 sm:h-20 sm:w-20 2xl:h-24 2xl:w-24 flex items-center justify-center p-0.5 sm:p-1 overflow-hidden">
                              <img
                                src={j.url}
                                alt={`${currentTeam.NAME} - ${j.label}`}
                                className="max-h-full max-w-full object-contain drop-shadow-md group-hover:drop-shadow-xl group-hover:scale-105 transition-transform duration-200"
                                loading="lazy"
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Right Telemetry KPI: OVR Medio & Età Media */}
                    <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                      <div className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-lg sm:rounded-xl bg-muted/40 dark:bg-black/25 backdrop-blur-md border border-border/60 dark:border-white/20 text-center shadow-xs min-w-[64px] sm:min-w-[90px]">
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground dark:text-white/70 block">
                          OVR Medio
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-foreground">
                          {avgOvr}
                        </span>
                      </div>

                      <div className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-lg sm:rounded-xl bg-muted/40 dark:bg-black/25 backdrop-blur-md border border-border/60 dark:border-white/20 text-center shadow-xs min-w-[64px] sm:min-w-[90px]">
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground dark:text-white/70 block">
                          Età Media
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-foreground">
                          {avgAge} <span className="text-[10px] sm:text-xs font-normal text-muted-foreground dark:text-white/70">a</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                  {/* Expanded Club History Drawer inside the Header */}
                  <ClubHistoryExpandedDrawer
                    teamId={currentTeam.TEAM_ID}
                    teamName={currentTeam.NAME}
                    isOpen={isClubHistoryOpen}
                  />
                </div>
              </div>

        {/* BARRA NAVIGAZIONE TAB SQUADRA (STILE FOOTBALL MANAGER - PUNTO #45) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
          <div className="flex items-center gap-2 p-1 rounded-xl bg-muted/50 border border-border/60">
            <button
              type="button"
              onClick={() => handleSelectClubTab("roster")}
              className={`flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeClubTab === "roster"
                  ? "bg-card text-foreground shadow-sm border border-border/80 font-black"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="w-4 h-4 text-primary" />
              <span>Rosa Calciatori</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-muted font-bold text-muted-foreground">
                {rawPlayers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectClubTab("profile")}
              className={`flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeClubTab === "profile"
                  ? "bg-card text-foreground shadow-sm border border-border/80 font-black"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Profilo Club &amp; Palmarès</span>
            </button>
          </div>

          <div className="text-xs text-muted-foreground font-medium hidden md:block">
            {activeClubTab === "roster" ? (
              <span>Organico ufficiale Serie A • {rawPlayers.length} calciatori</span>
            ) : (
              <span>Impianto di gioco, albo d'oro e storia societaria</span>
            )}
          </div>
        </div>

        {/* CONTENUTO TAB 2: PROFILO CLUB, PALMARÈS & STADIO (PUNTO #45) */}
        {activeClubTab === "profile" && (
          <ClubProfileTab
            team={currentTeam}
            presidentName={presidentMap[currentTeam.TEAM_ID]}
            canEdit={isAdmin || user?.team === currentTeam.TEAM_ID}
            onEditStaff={() => setIsEditCoachOpen(true)}
          />
        )}

        {/* CONTENUTO TAB 1: ROSA CALCIATORI */}
        {activeClubTab === "roster" && (
          <div className="space-y-6">
        {/* CONTROLS & FILTERS BAR */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* ROLE FILTER: DROPDOWN ON MOBILE, PILLS ON DESKTOP */}
            <div className="block md:hidden w-full">
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-full h-9 text-xs font-bold bg-card border-border">
                  <SelectValue placeholder="Filtra per ruolo" />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_GROUPS.map((g) => {
                    const count =
                      g.id === "ALL"
                        ? rawPlayers.length
                        : rawPlayers.filter((p) => g.roles.includes(p.Posiz)).length;

                    return (
                      <SelectItem key={g.id} value={g.id} className="text-xs font-semibold">
                        {g.label} ({count})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden md:flex flex-wrap gap-1.5">
              {ROLE_GROUPS.map((g) => {
                const count =
                  g.id === "ALL"
                    ? rawPlayers.length
                    : rawPlayers.filter((p) => g.roles.includes(p.Posiz)).length;

                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setRoleFilter(g.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      roleFilter === g.id
                        ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 shadow-sm"
                        : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <span>{g.label}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        roleFilter === g.id
                          ? "bg-emerald-600 text-white"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* SEARCH & LAYOUT TOGGLE */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Cerca giocatore o #..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-[180px] sm:w-[220px] pl-8 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
                <Button
                  variant={viewLayout === "grid" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setViewLayout("grid")}
                  className="h-7 px-2 text-xs"
                  title="Vista Griglia Schede"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant={viewLayout === "table" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setViewLayout("table")}
                  className="h-7 px-2 text-xs"
                  title="Vista Tabella Compatta"
                >
                  <List className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* PLAYERS LIST (GRID OR TABLE) */}
        {filteredPlayers.length === 0 ? (
          <Card className="p-12 text-center text-muted-foreground">
            Nessun giocatore trovato con questi filtri.
          </Card>
        ) : viewLayout === "grid" ? (
          /* GRID VIEW (SCHEDE STILE EA FC) */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredPlayers.map((player) => {
              const marketOpt = getMarketStatusOption(player.MarketStatus, player.Squadra);
              const specializations = getPlayerSpecializations(player);

              return (
                <Card
                  key={player.ID}
                  className="group border border-border/80 hover:border-emerald-500/50 hover:shadow-lg transition-all duration-200 overflow-hidden bg-card flex flex-col justify-between"
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      {/* Avatar & Jersey Number Pill */}
                      <div className="relative shrink-0">
                        <Avatar className="h-14 w-14 border-2 border-border group-hover:border-emerald-500/40 transition-colors">
                          <AvatarImage
                            src={getPlayerImage(player.ID)}
                            alt={`${player.Nome} ${player.Cognome}`}
                          />
                          <AvatarFallback className="text-xs font-bold bg-muted">
                            {player.Nome?.[0]}
                            {player.Cognome?.[0]}
                          </AvatarFallback>
                        </Avatar>

                        {/* Jersey number badge */}
                        <div
                          className={`absolute -bottom-1 -right-1 h-6 min-w-[24px] px-1 rounded-md flex items-center justify-center font-mono font-black text-xs border shadow ${
                            player.NumeroMaglia
                              ? "bg-emerald-600 text-white border-emerald-400"
                              : "bg-muted text-muted-foreground border-border text-[10px]"
                          }`}
                          title={
                            player.NumeroMaglia
                              ? `Numero di maglia: #${player.NumeroMaglia}`
                              : "Nessun numero assegnato"
                          }
                        >
                          {player.NumeroMaglia ? `#${player.NumeroMaglia}` : "—"}
                        </div>
                      </div>

                      {/* Player Identity */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-extrabold px-1.5 py-0 ${getRoleColor(
                              player.Posiz
                            )}`}
                          >
                            {player.Posiz}
                          </Badge>
                          <span className="font-extrabold text-foreground text-sm sm:text-base truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                            {player.Nome} {player.Cognome}
                          </span>
                          <img
                            src={getNationalityFlag(player.Nazionalità)}
                            alt={player.Nazionalità}
                            className="h-3.5 w-5 object-cover rounded-sm shrink-0"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-1">
                          <span>{player.Età} anni</span>
                          <span>•</span>
                          <span>{player.Altezza} cm</span>
                          <span>•</span>
                          <span>Piede {player.Piede}</span>
                        </div>

                        {/* Specializzazioni (Role1 / Role2 / Role3) */}
                        {specializations.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {specializations.map((spec) => (
                              <Badge
                                key={`${spec.label}-${spec.value}`}
                                variant="outline"
                                className={`text-[10px] font-bold px-1.5 py-0.5 leading-tight ${getSpecializationBadgeClass(
                                  spec.value
                                )}`}
                                title={`${spec.label}: ${spec.value}`}
                              >
                                {spec.value}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {/* Market Status Badge */}
                        <div className="mt-2 flex items-center gap-1.5">
                          {marketOpt ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${marketOpt.badgeClass}`}
                              title={`Status di mercato: ${marketOpt.label} — ${marketOpt.description}`}
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {marketOpt.label}
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border border-dashed border-border/70 text-muted-foreground/60"
                              title="Nessuno status di mercato impostato"
                            >
                              <Tag className="h-2.5 w-2.5 opacity-40" />
                              Non specificato
                            </span>
                          )}
                        </div>
                      </div>

                      {/* OVR Badge */}
                      <div className="shrink-0 text-center">
                        <Badge
                          variant="outline"
                          className={`${getValueColor(
                            player.OVR ?? 0
                          )} text-xl font-black px-2.5 py-1 border shadow-sm font-mono`}
                        >
                          {player.OVR}
                        </Badge>
                        <span className="text-[9px] uppercase font-bold text-muted-foreground block mt-0.5">
                          OVR
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="px-4 py-2 bg-muted/20 border-t border-border/60 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground font-mono">
                      XP: {player.XP ?? 0}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/giocatore/${player.ID}`)}
                      className="h-7 text-xs font-semibold hover:text-emerald-600 gap-1"
                    >
                      <span>Scheda Completa</span>
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          /* TABLE VIEW (TABELLA COMPATTA) */
          <Card className="border border-border/80 shadow-md overflow-hidden bg-card">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-[11px] font-bold uppercase text-muted-foreground tracking-wider select-none">
                    <th className="py-3 px-2 text-center w-12">#</th>
                    <th className="py-3 px-3">Giocatore</th>
                    <th className="py-3 px-2 text-center w-14">Ruolo</th>
                    <th className="py-3 px-3 text-left">Specializzazioni</th>
                    <th className="py-3 px-2 text-center w-14">OVR</th>
                    <th className="py-3 px-2 text-center w-14">Età</th>
                    <th className="py-3 px-2 text-center w-16">Altezza</th>
                    <th className="py-3 px-2 text-center w-14">Piede</th>
                    <th className="py-3 px-2 text-center w-14">XP</th>
                    <th className="py-3 px-3 text-center w-36">Status Mercato</th>
                    <th className="py-3 px-3 text-right">Azione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredPlayers.map((player) => {
                    const marketOpt = getMarketStatusOption(player.MarketStatus, player.Squadra);
                    const specializations = getPlayerSpecializations(player);

                    return (
                      <tr
                        key={player.ID}
                        className="hover:bg-muted/40 transition-colors group cursor-pointer"
                        onClick={() => navigate(`/giocatore/${player.ID}`)}
                        title={`Clicca per aprire la scheda di ${player.Nome} ${player.Cognome}`}
                      >
                        {/* Kit number */}
                        <td className="py-2.5 px-2 text-center font-mono font-black text-xs text-foreground">
                          {player.NumeroMaglia ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold">
                              #{player.NumeroMaglia}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/40">—</span>
                          )}
                        </td>

                        {/* Player Identity */}
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8 border border-border shrink-0">
                              <AvatarImage
                                src={getPlayerImage(player.ID)}
                                alt={`${player.Nome} ${player.Cognome}`}
                              />
                              <AvatarFallback className="text-[10px]">
                                {player.Nome?.[0]}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="font-bold text-foreground group-hover:text-emerald-600 transition-colors flex items-center gap-1.5">
                                <span className="truncate">
                                  {player.Nome} {player.Cognome}
                                </span>
                                <img
                                  src={getNationalityFlag(player.Nazionalità)}
                                  alt={player.Nazionalità}
                                  className="h-3 w-4 object-cover rounded-sm shrink-0"
                                />
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Role */}
                        <td className="py-2.5 px-2 text-center">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold px-1.5 py-0 ${getRoleColor(
                              player.Posiz
                            )}`}
                          >
                            {player.Posiz}
                          </Badge>
                        </td>

                        {/* Specializzazioni */}
                        <td className="py-2.5 px-3 text-left">
                          {specializations.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1 max-w-[280px] whitespace-normal">
                              {specializations.map((spec) => (
                                <Badge
                                  key={`${spec.label}-${spec.value}`}
                                  variant="outline"
                                  className={`text-[10px] font-bold px-1.5 py-0.5 leading-tight whitespace-nowrap ${getSpecializationBadgeClass(
                                    spec.value
                                  )}`}
                                  title={`${spec.label}: ${spec.value}`}
                                >
                                  {spec.value}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground/40">—</span>
                          )}
                        </td>

                        {/* OVR */}
                        <td className="py-2.5 px-2 text-center font-mono font-black text-sm">
                          <span className={getValueColor(player.OVR ?? 0)}>
                            {player.OVR}
                          </span>
                        </td>

                        {/* Age */}
                        <td className="py-2.5 px-2 text-center font-mono text-muted-foreground">
                          {player.Età}
                        </td>

                        {/* Height */}
                        <td className="py-2.5 px-2 text-center font-mono text-muted-foreground">
                          {player.Altezza ? `${player.Altezza} cm` : "—"}
                        </td>

                        {/* Foot */}
                        <td className="py-2.5 px-2 text-center font-bold text-xs">
                          {player.Piede || "—"}
                        </td>

                        {/* XP */}
                        <td className="py-2.5 px-2 text-center font-mono text-muted-foreground">
                          {player.XP ?? 0}
                        </td>

                        {/* Market Status */}
                        <td className="py-2.5 px-3 text-center">
                          {marketOpt ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${marketOpt.badgeClass}`}
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {marketOpt.label}
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground/50 italic">
                              Non specificato
                            </span>
                          )}
                        </td>

                        {/* Action */}
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs font-semibold group-hover:text-emerald-600"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/giocatore/${player.ID}`);
                            }}
                          >
                            Dettagli
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
          </div>
        )}
          </>
        )}
      </main>

      {/* MODAL: PLAYER DETAILS INSPECTOR */}
      {/* JERSEY LIGHTBOX MODAL (Zero-layout-shift clean overlay) */}
      {selectedJersey && currentTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-0 duration-150"
          onClick={() => setSelectedJersey(null)}
        >
          <div
            className="relative w-full max-w-md p-6 bg-card border border-border/80 shadow-2xl rounded-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button X */}
            <button
              type="button"
              onClick={() => setSelectedJersey(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              title="Chiudi"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Header: Club Logo, Name & Badge */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-border/60">
              <div className="flex items-center gap-2.5 min-w-0 pr-6">
                <img
                  src={getTeamLogo(currentTeam.TEAM_ID)}
                  alt={currentTeam.NAME}
                  className="h-8 w-8 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-sm font-black truncate text-foreground leading-tight">
                    {currentTeam.NAME}
                  </h3>
                  <span className="text-xs text-muted-foreground truncate block">
                    {selectedJersey.fullLabel} · Stagione 11
                  </span>
                </div>
              </div>
              <Badge variant="outline" className={`font-mono text-xs font-black shrink-0 ${selectedJersey.badgeClass}`}>
                {selectedJersey.label}
              </Badge>
            </div>

            {/* Big High-Def Jersey Presentation */}
            <div className="mt-4 relative flex items-center justify-center p-6 rounded-2xl bg-gradient-to-b from-muted/30 via-muted/15 to-muted/40 border border-border/60 overflow-hidden">
              <div className={`absolute inset-0 opacity-15 pointer-events-none ${getTeamSocialBg(currentTeam.TEAM_ID)}`} />
              <img
                src={selectedJersey.url}
                alt={`${currentTeam.NAME} - ${selectedJersey.fullLabel}`}
                className="h-56 w-56 sm:h-64 sm:w-64 object-contain drop-shadow-2xl transition-transform duration-300 hover:scale-105"
              />
            </div>
          </div>
        </div>
      )}
      {currentTeam && (
        <EditCoachModal
          open={isEditCoachOpen}
          onOpenChange={(open) => {
            setIsEditCoachOpen(open);
            if (!open) refetchTeams();
          }}
          teamId={currentTeam.TEAM_ID}
          teamName={currentTeam.NAME}
          currentCoachName={currentTeam.MANAGER}
          currentPresidentName={presidentMap[currentTeam.TEAM_ID]}
          currentStadiumName={currentTeam.stadium_name}
          currentStadiumCity={currentTeam.stadium_city}
          currentStadiumCapacity={currentTeam.stadium_capacity}
          currentStadiumSurface={currentTeam.stadium_surface}
          currentStadiumYear={currentTeam.stadium_year}
        />
      )}
    </div>
  );
};

export default Rose;