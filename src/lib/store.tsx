import "expo-sqlite/localStorage/install";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import type { Backend } from "./backend";
import { createDemoBackend } from "./demoBackend";
import { createServerBackend } from "./serverBackend";
import { supabase } from "./supabase";
import { SERVER_CONFIGURED } from "./config";
import { loadPrefs, savePrefs, type ReaderPrefs } from "./readerPrefs";
import type { Lang } from "../../supabase/functions/_shared/types.ts";

type Mode = "none" | "demo" | "server";
export type ResolvedTheme = "light" | "sepia" | "dark";

interface AppState {
  ready: boolean;
  mode: Mode;
  backend: Backend | null;
  email: string | null;
  lang: Lang;
  consented: boolean;
  pendingUpload: boolean;
  serverConfigured: boolean;
  prefs: ReaderPrefs;
  resolvedTheme: ResolvedTheme;
  setLang(l: Lang): void;
  updatePrefs(patch: Partial<ReaderPrefs>): void;
  requestUploadAfterConsent(): void;
  clearPendingUpload(): void;
  giveConsent(): Promise<void>;
  enterDemo(): void;
  leave(): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

const KEY = { lang: "reader.lang", consent: "reader.consent", demo: "reader.demo" };
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // storage is best effort
  }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(read(KEY.demo) === "1");
  const [lang, setLangState] = useState<Lang>(read(KEY.lang) === "en" ? "en" : "ko");
  const [consented, setConsented] = useState(read(KEY.consent) === "1");
  const [pendingUpload, setPendingUpload] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadPrefs());

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const mode: Mode = session ? "server" : demo ? "demo" : "none";
  const backend = useMemo<Backend | null>(() => {
    if (mode === "server" && supabase && session) return createServerBackend(supabase, session.user.id);
    if (mode === "demo") return createDemoBackend();
    return null;
  }, [mode, session?.user.id]);

  // Sync server ai_consent_at whenever signed into a server account
  useEffect(() => {
    if (mode !== "server" || !backend?.getConsent) return;
    let cancelled = false;
    backend
      .getConsent()
      .then((ok) => {
        if (cancelled) return;
        setConsented(ok);
        write(KEY.consent, ok ? "1" : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, backend]);

  const resolvedTheme: ResolvedTheme =
    prefs.themeMode === "system" ? (systemScheme === "dark" ? "dark" : "light") : prefs.themeMode;

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  const setLang = useCallback(
    (l: Lang) => {
      setLangState(l);
      write(KEY.lang, l);
      backend?.setLang?.(l).catch(() => {});
    },
    [backend],
  );

  const giveConsent = useCallback(async () => {
    await backend?.recordConsent?.();
    setConsented(true);
    write(KEY.consent, "1");
  }, [backend]);

  const requestUploadAfterConsent = useCallback(() => setPendingUpload(true), []);
  const clearPendingUpload = useCallback(() => setPendingUpload(false), []);

  const enterDemo = useCallback(() => {
    setDemo(true);
    write(KEY.demo, "1");
  }, []);

  const leave = useCallback(async () => {
    setDemo(false);
    setConsented(false);
    setPendingUpload(false);
    write(KEY.demo, null);
    write(KEY.consent, null);
    if (supabase && session) await supabase.auth.signOut();
  }, [session]);

  const value: AppState = {
    ready,
    mode,
    backend,
    email: session?.user.email ?? null,
    lang,
    consented,
    pendingUpload,
    serverConfigured: SERVER_CONFIGURED,
    prefs,
    resolvedTheme,
    setLang,
    updatePrefs,
    requestUploadAfterConsent,
    clearPendingUpload,
    giveConsent,
    enterDemo,
    leave,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

/** Optional hook for theme.ts without circular dependency crashes outside provider. */
export function useResolvedTheme(): ResolvedTheme {
  const sys = useColorScheme();
  const v = useContext(Ctx);
  if (!v) return sys === "dark" ? "dark" : "light";
  return v.resolvedTheme;
}
