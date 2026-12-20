import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, api, clearScreenCache, get } from "./lib/api";
import { signInWithToken, signOutUser, watchAuth } from "./lib/firebase";
import { clearMe, clearToken, readMe, saveMe, saveToken } from "./lib/session";
import type { Me } from "./lib/types";

interface AuthState {
  me: Me | null;
  ready: boolean;
  login: (mobile: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const cached = readMe<Me>();
  const [me, setMe] = useState<Me | null>(cached);
  const [ready, setReady] = useState(cached !== null);

  const refresh = useCallback(async () => {
    const next = await get<Me>("/api/me");
    saveMe(next);
    setMe(next);
  }, []);

  useEffect(() => {
    let live = true;
    const slow = window.setTimeout(() => {
      if (live) setReady(true);
    }, 2000);
    const unsub = watchAuth((user) => {
      if (!user) {
        clearToken();
        clearMe();
        clearScreenCache();
        if (live) {
          setMe(null);
          setReady(true);
        }
        return;
      }
      void (async () => {
        try {
          saveToken(await user.getIdToken());
          const next = await get<Me>("/api/me");
          saveMe(next);
          if (live) setMe(next);
        } catch (e) {
          const rejected = e instanceof ApiError && (e.status === 401 || e.status === 403);
          if (rejected || !readMe<Me>()) {
            clearToken();
            clearMe();
            clearScreenCache();
            void signOutUser();
            if (live) setMe(null);
          }
        } finally {
          if (live) setReady(true);
        }
      })();
    });
    return () => {
      live = false;
      window.clearTimeout(slow);
      unsub();
    };
  }, []);

  const login = useCallback(async (mobile: string, pin: string) => {
    const portal = window.location.pathname.startsWith("/admin") ? "admin" : "app";
    const res = await api<{ token: string; me?: Me }>("POST", "/api/auth/login", { mobile, pin, portal }, false);
    const cred = await signInWithToken(res.token);
    saveToken(await cred.user.getIdToken());
    const next = res.me ?? (await get<Me>("/api/me"));
    saveMe(next);
    setMe(next);
  }, []);

  const logout = useCallback(async () => {
    clearScreenCache();
    clearToken();
    clearMe();
    await signOutUser();
    setMe(null);
    window.location.hash = "";
  }, []);

  return <Ctx.Provider value={{ me, ready, login, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("AuthProvider missing");
  return v;
}

/** Signed-in user, guaranteed by the App shell. */
export function useMe(): Me {
  const { me } = useAuth();
  if (!me) throw new Error("Not signed in");
  return me;
}

export const hasRole = (me: Me, ...roles: string[]): boolean => me.employee.roles.some((r) => roles.includes(r));
export const isAdminish = (me: Me): boolean => hasRole(me, "admin", "superAdmin");
export const isManagerish = (me: Me): boolean => hasRole(me, "manager", "admin", "superAdmin");
export const isSuper = (me: Me): boolean => hasRole(me, "superAdmin");
