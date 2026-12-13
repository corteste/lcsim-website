import { useState, useMemo, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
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
import {
  Archive,
  Star,
  Search,
  ChevronRight,
} from "lucide-react";
import {
  getRoleColor,
  getPlayerImage,
  getValueColor,
} from "@/utils/functions";
import { HistoricalTeamBadge } from "@/components/archive/HistoricalTeamBadge";
import {
  fetchAllPlayersCareerSummary,
  PlayerCareerSummary,
} from "@/services/archiveService";

const ROLE_GROUPS = [
  { id: "ALL", label: "Tutti i Ruoli", roles: [] as string[] },
  { id: "POR", label: "Portieri (POR)", roles: ["POR"] },
  { id: "DIF", label: "Difensori (DC, TD, TS)", roles: ["DC", "TD", "TS"] },
  {
    id: "CEN",
    label: "Centrocampisti (CDC, CC, COC, ED, ES)",
    roles: ["CDC", "CC", "COC", "ED", "ES"],
  },
  { id: "ATT", label: "Attaccanti (ATT, AT, AD, AS)", roles: ["ATT", "AT", "AD", "AS"] },
];

const FRANCHISE_FILTER_OPTIONS = [
  { id: "ALL", label: "Tutte le Franchigie (Storiche e Attuali)" },
  { id: "ACD", label: "ACD — AC Denti (incl. GAP)" },
  { id: "ACF", label: "ACF — AC Fantasy (incl. QFM)" },
  { id: "ALV", label: "ALV — Alvisopoli FC" },
  { id: "APD", label: "APD — Average Pegiò Drivers" },
  { id: "COS", label: "COS — Cosmo FC" },
  { id: "EUR", label: "EUR — Eurosbin FC" },
  { id: "MAR", label: "MAR — Mar's Attack (incl. SBM)" },
  { id: "OLD", label: "OLD — Old Bois (incl. PRO, YBO)" },
  { id: "PFC", label: "PFC — Panormus FC (incl. PAN, HTV)" },
  { id: "RMB", label: "RMB — Redmamba GPT (incl. BLA)" },
  { id: "SKA", label: "SKA — Sporting Karalis (incl. HVI, ASK)" },
  { id: "VFC", label: "VFC — Valle FC" },
  { id: "KAR", label: "KAR — Karalis FC / Poppo FC (S1-S4)" },
];

const ArchivioGiocatori = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const selectedPlayerIdParam = searchParams.get("player") || "";

  useEffect(() => {
    const pid = Number(selectedPlayerIdParam);
    if (selectedPlayerIdParam && Number.isInteger(pid) && pid > 0) {
      navigate(`/giocatore/${pid}`, { replace: true });
    }
  }, [selectedPlayerIdParam, navigate]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [franchiseFilter, setFranchiseFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<
    "presenze" | "minuti" | "gol" | "assist" | "media_voto" | "capitano" | "ovr"
  >("presenze");

  const { data: allPlayers = [], isLoading: loadingPlayers } = useQuery({
    queryKey: ["archive_players_career_summary"],
    queryFn: fetchAllPlayersCareerSummary,
    staleTime: 60 * 1000,
  });

  const filteredPlayers = useMemo(() => {
    return allPlayers
      .filter((p) => {
        if (statusFilter === "ACTIVE_A") {
          if (!p.squadra_attuale || p.squadra_attuale === "RITIRATO" || p.squadra_attuale.startsWith("B -")) {
            return false;
          }
        } else if (statusFilter === "RETIRED") {
          if (p.squadra_attuale !== "RITIRATO") return false;
        } else if (statusFilter === "FREE_AGENT") {
          if (p.squadra_attuale !== null && p.squadra_attuale !== "") return false;
        } else if (statusFilter === "SERIE_B") {
          if (!p.squadra_attuale || !p.squadra_attuale.startsWith("B -")) return false;
        } else if (statusFilter === "HOF") {
          if (!p.is_hof) return false;
        }

        if (roleFilter !== "ALL") {
          const grp = ROLE_GROUPS.find((g) => g.id === roleFilter);
          if (grp && !grp.roles.includes(p.posiz)) return false;
        }

        if (franchiseFilter !== "ALL") {
          const matchesFranchise =
            p.franchises.includes(franchiseFilter) ||
            p.season_teams.includes(franchiseFilter) ||
            p.squadra_attuale === franchiseFilter;
          if (!matchesFranchise) return false;
        }

        if (searchQuery.trim() !== "") {
          const q = searchQuery.toLowerCase().trim();
          const full = `${p.nome} ${p.cognome} ${p.cognome} ${p.nome} ${p.player_id} ${p.posiz}`.toLowerCase();
          if (!full.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "presenze") return b.presenze - a.presenze || b.minuti - a.minuti;
        if (sortBy === "minuti") return b.minuti - a.minuti;
        if (sortBy === "gol") return b.gol - a.gol || b.presenze - a.presenze;
        if (sortBy === "assist") return b.assist - a.assist || b.presenze - a.presenze;
        if (sortBy === "media_voto") {
          const mvA = a.presenze >= 5 ? a.media_voto ?? 0 : 0;
          const mvB = b.presenze >= 5 ? b.media_voto ?? 0 : 0;
          return mvB - mvA || b.presenze - a.presenze;
        }
        if (sortBy === "capitano") return b.presenze_capitano - a.presenze_capitano || b.presenze - a.presenze;
        if (sortBy === "ovr") return b.ovr - a.ovr || b.presenze - a.presenze;
        return 0;
      });
  }, [allPlayers, statusFilter, roleFilter, franchiseFilter, searchQuery, sortBy]);

  const handleSelectPlayer = (playerId: number) => {
    navigate(`/giocatore/${playerId}`);
  };

  const renderPlayerStatusBadge = (p: PlayerCareerSummary) => {
    if (p.is_hof) {
      return (
        <Badge className="bg-yellow-500 text-yellow-950 font-black border-yellow-400">
          <Star className="h-3 w-3 mr-1 fill-yellow-950" />
          Hall of Fame ({p.hof_class})
        </Badge>
      );
    }
    if (p.squadra_attuale === "RITIRATO") {
      return (
        <Badge variant="outline" className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30 font-bold">
          Ritirato
        </Badge>
      );
    }
    if (!p.squadra_attuale) {
      return (
        <Badge variant="outline" className="bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30 font-semibold">
          Svincolato
        </Badge>
      );
    }
    return <HistoricalTeamBadge teamCode={p.squadra_attuale} showFranchiseHint={false} />;
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="container mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/60 pb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20">
              <Archive className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                Archivio Storico Calciatori
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Database storico completo (S1–S11): carriere, stagioni in rosa, statistiche, fasce da capitano e trasferimenti ufficiali
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <Card className="shadow-md border-border/80">
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative sm:col-span-2 lg:col-span-1">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    placeholder="Cerca nome, cognome o ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Stato Carriera" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Tutti gli Stati ({allPlayers.length})</SelectItem>
                    <SelectItem value="ACTIVE_A">In Attività (Serie A)</SelectItem>
                    <SelectItem value="RETIRED">Ritirati</SelectItem>
                    <SelectItem value="FREE_AGENT">Svincolati</SelectItem>
                    <SelectItem value="SERIE_B">Serie B</SelectItem>
                    <SelectItem value="HOF">🌟 Membri Hall of Fame</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Reparto / Ruolo" />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_GROUPS.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={franchiseFilter} onValueChange={setFranchiseFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Franchigia Storica" />
                  </SelectTrigger>
                  <SelectContent>
                    {FRANCHISE_FILTER_OPTIONS.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Ordina per..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="presenze">Ordina per: Presenze All-Time</SelectItem>
                    <SelectItem value="minuti">Ordina per: Minuti Giocati</SelectItem>
                    <SelectItem value="gol">Ordina per: Gol Segnati</SelectItem>
                    <SelectItem value="assist">Ordina per: Assist</SelectItem>
                    <SelectItem value="media_voto">Ordina per: Media Voto (min. 5 pres)</SelectItem>
                    <SelectItem value="capitano">Ordina per: Presenze da Capitano</SelectItem>
                    <SelectItem value="ovr">Ordina per: Overall (OVR)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                <span>
                  Trovati <strong className="text-foreground">{filteredPlayers.length}</strong> calciatori nell'archivio storico
                </span>
                {(searchQuery || statusFilter !== "ALL" || roleFilter !== "ALL" || franchiseFilter !== "ALL") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("ALL");
                      setRoleFilter("ALL");
                      setFranchiseFilter("ALL");
                    }}
                  >
                    Reimposta filtri
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-lg border-border/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="text-left p-3 font-bold">Calciatore</th>
                    <th className="text-center p-3 font-bold">Ruolo</th>
                    <th className="text-center p-3 font-bold">OVR</th>
                    <th className="text-left p-3 font-bold">Stato Attuale</th>
                    <th className="text-left p-3 font-bold">Carriera &amp; Squadre Storiche</th>
                    <th className="text-center p-3 font-bold">Stag.</th>
                    <th className="text-center p-3 font-bold">Pres (Tit)</th>
                    <th className="text-center p-3 font-bold">Min</th>
                    <th className="text-center p-3 font-bold">MV</th>
                    <th className="text-center p-3 font-bold">Gol</th>
                    <th className="text-center p-3 font-bold">Assist</th>
                    <th className="text-center p-3 font-bold">© Cap</th>
                    <th className="text-right p-3 font-bold">Scheda</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingPlayers ? (
                    <tr>
                      <td colSpan={13} className="py-16 text-center text-muted-foreground">
                        Caricamento archivio storico in corso...
                      </td>
                    </tr>
                  ) : filteredPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-16 text-center text-muted-foreground">
                        Nessun calciatore trovato con i filtri selezionati.
                      </td>
                    </tr>
                  ) : (
                    filteredPlayers.slice(0, 150).map((p) => {
                      const distinctTeams = Array.from(new Set(p.season_teams));
                      return (
                        <tr
                          key={p.player_id}
                          onClick={() => handleSelectPlayer(p.player_id)}
                          className="border-b border-border/50 hover:bg-muted/40 transition-colors cursor-pointer group"
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={getPlayerImage(p.player_id)}
                                alt={`${p.nome} ${p.cognome}`}
                                className="h-10 w-10 rounded-lg object-cover border border-border shrink-0"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = "/placeholder.svg";
                                }}
                              />
                              <div>
                                <div className="font-bold text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                                  <span>
                                    {p.cognome}, {p.nome}
                                  </span>
                                  {p.is_hof && <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500 shrink-0" />}
                                </div>
                                <span className="text-[11px] text-muted-foreground font-mono">
                                  #{p.player_id}
                                  {p.draft_pick ? ` • Pick #${p.draft_pick} (S${p.draft_stag})` : ""}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="text-center p-3">
                            <Badge variant="outline" className={`${getRoleColor(p.posiz)} font-bold text-xs`}>
                              {p.posiz}
                            </Badge>
                          </td>
                          <td className="text-center p-3">
                            <span className={`font-black ${getValueColor(p.ovr)}`}>{p.ovr}</span>
                          </td>
                          <td className="p-3">{renderPlayerStatusBadge(p)}</td>
                          <td className="p-3">
                            <div className="flex items-center gap-1 flex-wrap max-w-xs">
                              {distinctTeams.length > 0 ? (
                                distinctTeams.map((t) => (
                                  <HistoricalTeamBadge key={t} teamCode={t} showFranchiseHint={false} />
                                ))
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </div>
                          </td>
                          <td className="text-center p-3 font-medium">
                            {p.stagioni_rosa > 0 ? (
                              <span title={`S${p.first_stag} - S${p.last_stag}`}>{p.stagioni_rosa}</span>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="text-center p-3 font-bold">
                            {p.presenze}{" "}
                            <span className="text-xs text-muted-foreground font-normal">({p.titolare})</span>
                          </td>
                          <td className="text-center p-3 font-mono text-xs">{p.minuti.toLocaleString()}'</td>
                          <td className="text-center p-3 font-black text-primary">
                            {p.media_voto ? p.media_voto.toFixed(2) : "—"}
                          </td>
                          <td className="text-center p-3 font-bold text-emerald-600 dark:text-emerald-400">{p.gol}</td>
                          <td className="text-center p-3 font-bold text-blue-600 dark:text-blue-400">{p.assist}</td>
                          <td className="text-center p-3">
                            {p.presenze_capitano > 0 ? (
                              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 font-bold text-xs">
                                © {p.presenze_capitano}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground/40">—</span>
                            )}
                          </td>
                          <td className="text-right p-3">
                            <Button variant="ghost" size="sm" className="h-8 text-xs font-bold gap-1">
                              Scheda
                              <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredPlayers.length > 150 && (
              <div className="p-3 text-center text-xs text-muted-foreground bg-muted/30 border-t border-border">
                Visualizzati i primi 150 risultati su {filteredPlayers.length}. Usa la barra di ricerca o i filtri sopra per affinare la selezione.
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
};

export default ArchivioGiocatori;
