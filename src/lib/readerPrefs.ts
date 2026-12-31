import "expo-sqlite/localStorage/install";

export type ThemeMode = "system" | "light" | "sepia" | "dark";
export type ReaderFont = "serif" | "sans";
export type PdfTint = "none" | "sepia" | "dim";

export interface ReaderPrefs {
  themeMode: ThemeMode;
  fontSize: number; // 14..24
  lineScale: number; // 1.45..2.0
  fontFamily: ReaderFont;
  pdfTint: PdfTint;
  /** Remember wide-screen outline drawer preference on iPad/Mac */
  showOutline: boolean;
}

export const DEFAULT_PREFS: ReaderPrefs = {
  themeMode: "system",
  fontSize: 17,
  lineScale: 1.65,
  fontFamily: "serif",
  pdfTint: "none",
  showOutline: false,
};

const KEY = "lamplight.prefs.v2";

export function loadPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<ReaderPrefs>;
    return {
      themeMode: p.themeMode === "light" || p.themeMode === "sepia" || p.themeMode === "dark" || p.themeMode === "system" ? p.themeMode : DEFAULT_PREFS.themeMode,
      fontSize: typeof p.fontSize === "number" ? Math.max(14, Math.min(24, Math.round(p.fontSize))) : DEFAULT_PREFS.fontSize,
      lineScale: typeof p.lineScale === "number" ? Math.max(1.45, Math.min(2.0, Number(p.lineScale.toFixed(2)))) : DEFAULT_PREFS.lineScale,
      fontFamily: p.fontFamily === "sans" || p.fontFamily === "serif" ? p.fontFamily : DEFAULT_PREFS.fontFamily,
      pdfTint: p.pdfTint === "sepia" || p.pdfTint === "dim" || p.pdfTint === "none" ? p.pdfTint : DEFAULT_PREFS.pdfTint,
      showOutline: typeof p.showOutline === "boolean" ? p.showOutline : DEFAULT_PREFS.showOutline,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: ReaderPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // best effort
  }
}
