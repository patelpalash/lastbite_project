import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, onIdTokenChanged } from "firebase/auth";
import type { Auth, User } from "firebase/auth";
import { roleFromClaim } from "@lastbite/contracts";
import type { ClientConfig, Role } from "@lastbite/contracts";
import { api, ApiError } from "./api";

interface Session {
  auth: Auth | null;
  user: User | null;
  role: Role;
  demo: boolean;
  loading: boolean;
  error: string;
}

const initial: Session = { auth: null, user: null, role: "consumer", demo: false, loading: true, error: "" };
const AuthContext = createContext<Session>(initial);

async function loadClientConfig(signal: AbortSignal) {
  try {
    return await api<ClientConfig>("/config", { signal });
  } catch (error) {
    if (signal.aborted || !(error instanceof ApiError) || ![502, 503, 504].includes(error.status)) throw error;
    return api<ClientConfig>("/config", { signal });
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(initial);
  useEffect(() => {
    const controller = new AbortController();
    let unsubscribe: (() => void) | undefined;
    let version = 0;
    loadClientConfig(controller.signal).then((config) => {
      if (controller.signal.aborted) return;
      const auth = getAuth(initializeApp(config.firebase));
      if (config.authEmulatorUrl && !auth.emulatorConfig) {
        connectAuthEmulator(auth, config.authEmulatorUrl, { disableWarnings: true });
      }
      const demo = Boolean(config.authEmulatorUrl);
      unsubscribe = onIdTokenChanged(auth, async (user) => {
        const current = ++version;
        let role: Role = "consumer";
        let error = "";
        try {
          if (user) role = roleFromClaim((await user.getIdTokenResult()).claims.role);
        } catch {
          error = "Your session could not be verified. Please sign out and try again.";
        }
        if (!controller.signal.aborted && current === version) {
          setSession({ auth, user, role, demo, loading: false, error });
        }
      });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setSession({ ...initial, loading: false, error: "Sign-in is unavailable. Check that the LastBite API is running." });
      }
    });
    return () => {
      controller.abort();
      unsubscribe?.();
    };
  }, []);
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function workspaceFor(role: Role) {
  if (role === "admin") return "/admin";
  if (role === "provider") return "/provider";
  return "/food";
}
