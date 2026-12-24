import { createContext, useContext, useState, useEffect, useRef, ReactNode, useMemo } from "react";
import { toast } from "sonner";
import { supabase } from "@/supabaseClient";
import { AppUser, FreeTeam, TeamOption } from "@/types/auth";

export type { AppUser, FreeTeam, TeamOption } from "@/types/auth";

interface AuthContextType {
  user: AppUser | null;
  isAdmin: boolean;
  effectiveTeam: string;
  effectiveTeamFullName: string;
  adminSelectedTeam: string;
  setAdminSelectedTeam: (teamId: string) => void;
  availableTeams: TeamOption[];
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  claimTeam: (params: { teamId: string; username: string; password: string; name?: string }) => Promise<{ success: boolean; error?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  isLoading: boolean;
  fetchFreeTeams: () => Promise<FreeTeam[]>;
  isLoginOpen: boolean;
  loginTab: "login" | "claim";
  openLogin: (tab?: "login" | "claim") => void;
  closeLogin: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = "lcsim_auth_user";
const ADMIN_TEAM_STORAGE_KEY = "lcsim_admin_selected_team";
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [availableTeams, setAvailableTeams] = useState<TeamOption[]>([]);
  const [adminSelectedTeam, setAdminSelectedTeamState] = useState<string>("APD");
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [loginTab, setLoginTab] = useState<"login" | "claim">("login");
  const sessionVersionRef = useRef(0);

  // Load available active Serie A teams
  useEffect(() => {
    async function loadTeams() {
      try {
        const { data, error } = await supabase
          .from("an_team")
          .select('TEAM_ID, NAME, NAME_ABBR')
          .eq("ACTIVE", true)
          .order("NAME");
        if (!error && data) {
          const list = data.map((t: any) => ({
            team_id: t.TEAM_ID,
            name: t.NAME,
            name_abbr: t.NAME_ABBR || t.NAME,
          }));
          setAvailableTeams(list);
        }
      } catch (err) {
        console.error("Error loading active teams:", err);
      }
    }
    loadTeams();
  }, []);

  // Restore and validate session from localStorage against public.app_user
  useEffect(() => {
    let isCancelled = false;
    let notifyTimeout: ReturnType<typeof setTimeout> | null = null;

    const invalidateStaleSession = (message: string) => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      setUser(null);
      notifyTimeout = setTimeout(() => {
        if (isCancelled) return;
        toast.info(message);
        setLoginTab("login");
        setIsLoginOpen(true);
      }, 150);
    };

    try {
      const storedAdminTeam = localStorage.getItem(ADMIN_TEAM_STORAGE_KEY);
      if (storedAdminTeam) {
        setAdminSelectedTeamState(storedAdminTeam);
      }

      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        setIsLoading(false);
        return;
      }

      const parsed = JSON.parse(stored) as AppUser | null;
      const parsedId = String(parsed?.id ?? "").trim();
      const parsedUsername = String(parsed?.username ?? "").trim();

      if (!parsed || !parsedId || !parsedUsername || !UUID_REGEX.test(parsedId)) {
        invalidateStaleSession(
          "Sessione obsoleta rilevata: effettua nuovamente l'accesso con il tuo account."
        );
        setIsLoading(false);
        return () => {
          isCancelled = true;
          if (notifyTimeout) clearTimeout(notifyTimeout);
        };
      }

      setUser(parsed);
      setIsLoading(false);

      const validationVersion = sessionVersionRef.current;

      void (async () => {
        try {
          const { data, error } = await supabase.rpc("rpc_validate_session", {
            p_user_id: parsedId,
            p_username: parsedUsername,
          });

          if (isCancelled || sessionVersionRef.current !== validationVersion) return;

          if (error) {
            console.warn("Validazione sessione saltata (errore di rete/RPC):", error);
            return;
          }

          if (data && data.valid === false) {
            invalidateStaleSession("Sessione non più valida: effettua nuovamente l'accesso.");
            return;
          }

          if (data && data.valid === true && data.user) {
            const refreshed: AppUser = {
              id: data.user.id,
              username: data.user.username,
              name: data.user.name,
              team: data.user.team || "",
              teamFullName: data.user.teamFullName || "",
              teamAbbr: data.user.teamAbbr || data.user.team || "",
              isAdmin: Boolean(data.user.isAdmin),
            };

            const hasChanged =
              parsed.id !== refreshed.id ||
              parsed.username !== refreshed.username ||
              parsed.name !== refreshed.name ||
              (parsed.team || "") !== refreshed.team ||
              (parsed.teamFullName || "") !== refreshed.teamFullName ||
              (parsed.teamAbbr || "") !== refreshed.teamAbbr ||
              Boolean(parsed.isAdmin) !== refreshed.isAdmin;

            if (hasChanged) {
              setUser(refreshed);
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(refreshed));
              } catch {
                /* ignore */
              }
            }
          }
        } catch (err) {
          console.warn("Eccezione validazione sessione:", err);
        }
      })();
    } catch {
      setIsLoading(false);
    }

    return () => {
      isCancelled = true;
      if (notifyTimeout) clearTimeout(notifyTimeout);
    };
  }, []);

  const setAdminSelectedTeam = (teamId: string) => {
    setAdminSelectedTeamState(teamId);
    try {
      localStorage.setItem(ADMIN_TEAM_STORAGE_KEY, teamId);
    } catch {
      /* ignore */
    }
  };

  const openLogin = (tab: "login" | "claim" = "login") => {
    setLoginTab(tab);
    setIsLoginOpen(true);
  };

  const closeLogin = () => {
    setIsLoginOpen(false);
  };

  const login = async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { data, error } = await supabase.rpc("rpc_login", {
        p_username: username.trim(),
        p_password: password,
      });

      if (error) {
        console.error("rpc_login error:", error);
        return { success: false, error: error.message };
      }

      if (!data) {
        return { success: false, error: "Credenziali non valide. Verifica username e password." };
      }

      const appUser: AppUser = {
        id: data.id,
        username: data.username,
        name: data.name,
        team: data.team || "",
        teamFullName: data.teamFullName || "",
        teamAbbr: data.teamAbbr || data.team || "",
        isAdmin: Boolean(data.isAdmin),
      };

      sessionVersionRef.current += 1;
      setUser(appUser);
      if (appUser.isAdmin && appUser.team) {
        setAdminSelectedTeam(appUser.team);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appUser));
      return { success: true };
    } catch (err: any) {
      console.error("login exception:", err);
      return { success: false, error: err?.message || "Errore imprevisto durante l'accesso." };
    }
  };

  const claimTeam = async (params: {
    teamId: string;
    username: string;
    password: string;
    name?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    try {
      const { data, error } = await supabase.rpc("rpc_claim_team", {
        p_team_id: params.teamId,
        p_username: params.username.trim(),
        p_password: params.password,
        p_name: params.name?.trim() || "",
      });

      if (error) {
        console.error("rpc_claim_team error:", error);
        return { success: false, error: error.message };
      }

      if (!data) {
        return { success: false, error: "Errore durante l'assegnazione della squadra." };
      }

      const appUser: AppUser = {
        id: data.id,
        username: data.username,
        name: data.name,
        team: data.team,
        teamFullName: data.teamFullName,
        teamAbbr: data.teamAbbr || data.team,
        isAdmin: false,
      };

      sessionVersionRef.current += 1;
      setUser(appUser);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appUser));
      return { success: true };
    } catch (err: any) {
      console.error("claimTeam exception:", err);
      return { success: false, error: err?.message || "Errore imprevisto durante la registrazione." };
    }
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user?.username) {
      return { success: false, error: "Nessun utente autenticato." };
    }

    try {
      const { data, error } = await supabase.rpc("rpc_change_password", {
        p_username: user.username,
        p_current_password: currentPassword,
        p_new_password: newPassword,
      });

      if (error) {
        console.error("rpc_change_password error:", error);
        return { success: false, error: error.message };
      }

      if (!data?.success) {
        return {
          success: false,
          error: data?.error || "Impossibile aggiornare la password.",
        };
      }

      return { success: true };
    } catch (err: any) {
      console.error("changePassword exception:", err);
      return {
        success: false,
        error: err?.message || "Errore imprevisto durante l'aggiornamento.",
      };
    }
  };

  const logout = () => {
    sessionVersionRef.current += 1;
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const fetchFreeTeams = async (): Promise<FreeTeam[]> => {
    try {
      const { data, error } = await supabase.rpc("rpc_get_free_teams");
      if (error) {
        console.error("rpc_get_free_teams error:", error);
        return [];
      }
      return data || [];
    } catch (err) {
      console.error("fetchFreeTeams error:", err);
      return [];
    }
  };

  const isAdmin = Boolean(user?.isAdmin);

  // Effective team: if admin, use adminSelectedTeam; else user.team
  const effectiveTeam = useMemo(() => {
    if (!user) return "";
    if (isAdmin) {
      return adminSelectedTeam || user.team || "APD";
    }
    return user.team;
  }, [user, isAdmin, adminSelectedTeam]);

  const effectiveTeamFullName = useMemo(() => {
    if (!effectiveTeam) return "";
    const found = availableTeams.find((t) => t.team_id === effectiveTeam);
    return found ? found.name : user?.teamFullName || effectiveTeam;
  }, [effectiveTeam, availableTeams, user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        effectiveTeam,
        effectiveTeamFullName,
        adminSelectedTeam,
        setAdminSelectedTeam,
        availableTeams,
        login,
        claimTeam,
        changePassword,
        logout,
        isLoading,
        fetchFreeTeams,
        isLoginOpen,
        loginTab,
        openLogin,
        closeLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
