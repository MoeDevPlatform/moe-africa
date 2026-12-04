import { createContext, useContext, useState, useEffect, ReactNode, useCallback, type Context } from "react";
import {
  authService,
  CustomerProfile,
  UserRole,
  artisanService,
  type RegisterResult,
} from "@/lib/apiServices";
import { clearNotificationCache } from "@/lib/notificationCache";
import { isDemoSession } from "@/lib/moeApi";

interface AuthContextType {
  user: CustomerProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isArtisan: boolean;
  isAdmin: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    role?: UserRole,
    serviceCategories?: string[],
    acceptedTerms?: boolean,
  ) => Promise<RegisterResult>;
  /** Persist tokens + hydrate profile (used by OTP verify + Google OAuth callback). */
  loginWithTokens: (token: string, refreshToken: string) => Promise<CustomerProfile | null>;
  /**
   * Show a signed-in UI immediately from a Clerk session, before (or if)
   * POST /auth/clerk-verify has issued MOE tokens. Does not write tokens.
   */
  setProvisionalUser: (profile: CustomerProfile) => void;
  logout: () => void;
  updateUser: (updates: Partial<CustomerProfile>) => void;
  refreshProfile: () => Promise<CustomerProfile | null>;
}

// Keep a single context instance across hot reloads. Without this, editing
// this file creates a new context object while already-mounted consumers
// (e.g. NotificationProvider) still look up the old one, which throws
// "useAuth must be used within AuthProvider" and blanks the screen.
const globalForAuth = globalThis as unknown as {
  __moeAuthContext?: Context<AuthContextType | undefined>;
};
const AuthContext =
  globalForAuth.__moeAuthContext ??
  (globalForAuth.__moeAuthContext = createContext<AuthContextType | undefined>(undefined));

const ACCESS_TOKEN_KEY = "moe_access_token";
const REFRESH_TOKEN_KEY = "moe_refresh_token";
const REMEMBER_KEY = "moe_remember_me";
const SESSION_ALIVE_KEY = "moe_session_alive";
const authKey = (key: string) => isDemoSession() ? `demo_${key}` : key;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await authService.getProfile();
      // Hydrate artisanProfile if backend `/auth/profile` doesn't embed it.
      // We rely on artisanProfile.id elsewhere to detect self-views and hide
      // the "Message" button on the artisan's own storefront/products.
      if (profile && profile.role === "artisan" && !profile.artisanProfile?.id) {
        try {
          const ap = await artisanService.getMyProfile();
          if (ap?.id) {
            profile.artisanProfile = { ...(profile.artisanProfile ?? {}), ...ap } as typeof profile.artisanProfile;
            try { localStorage.setItem("moe_self_artisan_id", String(ap.id)); } catch { /* noop */ }
          }
        } catch { /* non-fatal */ }
      } else if (profile?.artisanProfile?.id) {
        try { localStorage.setItem("moe_self_artisan_id", String(profile.artisanProfile.id)); } catch { /* noop */ }
      }
      setUser(profile);
      return profile;
    } catch {
      localStorage.removeItem(authKey(ACCESS_TOKEN_KEY));
      localStorage.removeItem(authKey(REFRESH_TOKEN_KEY));
      setUser(null);
      return null;
    }
  }, []);

  // Restore session on mount
  useEffect(() => {
    try {
      if (localStorage.getItem(authKey(REMEMBER_KEY)) === "0" && !sessionStorage.getItem(authKey(SESSION_ALIVE_KEY))) {
        localStorage.removeItem(authKey(ACCESS_TOKEN_KEY));
        localStorage.removeItem(authKey(REFRESH_TOKEN_KEY));
        localStorage.removeItem(authKey(REMEMBER_KEY));
      }
    } catch { /* noop */ }
    const token = localStorage.getItem(authKey(ACCESS_TOKEN_KEY));
    if (token) {
      refreshProfile().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [refreshProfile]);

  const clearArtisanStash = () => {
    localStorage.removeItem("moe_artisan_cover_url");
    localStorage.removeItem("moe_artisan_store_url");
    localStorage.removeItem("moe_self_user_id");
  };

  const loginWithTokens = useCallback(async (token: string, refreshToken: string) => {
    clearArtisanStash();
    clearNotificationCache();
    localStorage.setItem(authKey(ACCESS_TOKEN_KEY), token);
    localStorage.setItem(authKey(REFRESH_TOKEN_KEY), refreshToken);
    return refreshProfile();
  }, [refreshProfile]);

  const setProvisionalUser = useCallback((profile: CustomerProfile) => {
    // Only fill the gap when we have no MOE session yet — never clobber a
    // real backend-backed profile with Clerk-only data.
    setUser((prev) => {
      if (prev && !prev.isClerkUser) return prev;
      return { ...profile, isClerkUser: true };
    });
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe = false) => {
    const res = await authService.login({ email, password });
    // Remember me: unchecked sessions end when the tab/browser is closed.
    try {
      localStorage.setItem(authKey(REMEMBER_KEY), rememberMe ? "1" : "0");
      sessionStorage.setItem(authKey(SESSION_ALIVE_KEY), "1");
    } catch { /* noop */ }
    clearArtisanStash();
    clearNotificationCache();
    localStorage.setItem(authKey(ACCESS_TOKEN_KEY), res.token);
    localStorage.setItem(authKey(REFRESH_TOKEN_KEY), res.refreshToken);
    setUser(res.user);
  }, []);

  const register = useCallback(async (
    name: string,
    email: string,
    password: string,
    role?: UserRole,
    serviceCategories?: string[],
    acceptedTerms?: boolean,
  ): Promise<RegisterResult> => {
    const res = await authService.register({
      name,
      email,
      password,
      role,
      serviceCategories,
      acceptedTerms,
    });
    if ("token" in res && res.token && res.refreshToken) {
      clearArtisanStash();
      clearNotificationCache();
      localStorage.setItem(authKey(ACCESS_TOKEN_KEY), res.token);
      localStorage.setItem(authKey(REFRESH_TOKEN_KEY), res.refreshToken);
      setUser(res.user);
    }
    return res;
  }, []);

  const logout = useCallback(() => {
    authService.logout().catch(() => {});
    localStorage.removeItem(authKey(ACCESS_TOKEN_KEY));
    localStorage.removeItem(authKey(REFRESH_TOKEN_KEY));
    // Clear per-artisan local stashes so the next account on this browser
    // doesn't inherit the previous user's cover/store images.
    localStorage.removeItem("moe_artisan_cover_url");
    localStorage.removeItem("moe_artisan_store_url");
    localStorage.removeItem("moe_self_user_id");
    // Clear messaging caches so the next account doesn't see prior drafts/list.
    Object.keys(localStorage)
      .filter((k) => k.startsWith("conversation_") || k.startsWith("conversations_") || k === "conversations")
      .forEach((k) => localStorage.removeItem(k));
    clearNotificationCache();
    setUser(null);
  }, []);

  const updateUser = useCallback((updates: Partial<CustomerProfile>) => {
    setUser(prev => prev ? { ...prev, ...updates } : null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isArtisan: user?.role === "artisan",
        isAdmin: user?.role === "admin",
        login,
        register,
        loginWithTokens,
        setProvisionalUser,
        logout,
        updateUser,
        refreshProfile,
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
