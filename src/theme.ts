import { useResolvedTheme, type ResolvedTheme } from "./lib/store";
import type { HighlightKind } from "../supabase/functions/_shared/types.ts";

// Lamplight Editorial System: refined warm paper, book sepia, and deep obsidian dark.
const light = {
  mode: "light" as ResolvedTheme,
  isDark: false,
  bg: "#F8F7F4",
  surface: "#FFFFFF",
  surface2: "#F2F0EB",
  surface3: "#EAE7E0",
  surfaceHover: "#F5F3EE",
  ink: "#141418",
  ink2: "#45454F",
  muted: "#7A7A86",
  line: "rgba(20, 20, 24, 0.08)",
  lineStrong: "rgba(20, 20, 24, 0.14)",
  primary: "#141418",
  onPrimary: "#FFFFFF",
  brand: "#D98A00",
  brandSoft: "#FFF6E0",
  brandBorder: "rgba(217, 138, 0, 0.28)",
  brandInk: "#8A5400",
  danger: "#C4321D",
  dangerSoft: "#FDECE9",
  good: "#168045",
  goodSoft: "#E6F6EC",
  info: "#2563EB",
  infoSoft: "#EAF1FF",
  shadow: "rgba(20, 20, 24, 0.08)",
  glass: "rgba(248, 247, 244, 0.92)",
  scrim: "rgba(12, 12, 16, 0.40)",
};

const sepia: typeof light = {
  mode: "sepia",
  isDark: false,
  bg: "#F4ECD8",
  surface: "#FCF7EC",
  surface2: "#EAE0CA",
  surface3: "#E1D5BC",
  surfaceHover: "#EFE6D3",
  ink: "#261F16",
  ink2: "#544839",
  muted: "#847563",
  line: "rgba(38, 31, 22, 0.10)",
  lineStrong: "rgba(38, 31, 22, 0.18)",
  primary: "#261F16",
  onPrimary: "#FCF7EC",
  brand: "#C27803",
  brandSoft: "#F7E6C2",
  brandBorder: "rgba(194, 120, 3, 0.30)",
  brandInk: "#754600",
  danger: "#B33320",
  dangerSoft: "#F6DDD7",
  good: "#1C7441",
  goodSoft: "#DCECE1",
  info: "#2354B3",
  infoSoft: "#DFEAFA",
  shadow: "rgba(38, 31, 22, 0.10)",
  glass: "rgba(244, 236, 216, 0.92)",
  scrim: "rgba(26, 20, 12, 0.44)",
};

const dark: typeof light = {
  mode: "dark",
  isDark: true,
  bg: "#0B0C10",
  surface: "#14161D",
  surface2: "#1C1F28",
  surface3: "#252936",
  surfaceHover: "#222633",
  ink: "#F5F6FA",
  ink2: "#C8CBD6",
  muted: "#8A8F9E",
  line: "rgba(255, 255, 255, 0.08)",
  lineStrong: "rgba(255, 255, 255, 0.15)",
  primary: "#F5F6FA",
  onPrimary: "#0E1015",
  brand: "#F2A93B",
  brandSoft: "#261F13",
  brandBorder: "rgba(242, 169, 59, 0.30)",
  brandInk: "#F8C778",
  danger: "#FF8975",
  dangerSoft: "#361B17",
  good: "#5FD68E",
  goodSoft: "#142D20",
  info: "#7CB2FF",
  infoSoft: "#16243D",
  shadow: "rgba(0, 0, 0, 0.55)",
  glass: "rgba(11, 12, 16, 0.90)",
  scrim: "rgba(0, 0, 0, 0.62)",
};

export type Colors = typeof light;

export const PALETTES: Record<ResolvedTheme, Colors> = { light, sepia, dark };

export function useColors(): Colors {
  const resolved = useResolvedTheme();
  return PALETTES[resolved];
}

/** Marker colours on the white page, plus a deeper tone for labels. */
export const HL: Record<HighlightKind, { fill: string; ink: string; darkInk: string; ko: string; en: string }> = {
  definition: { fill: "#FFD95A", ink: "#946100", darkInk: "#FFE07D", ko: "정의", en: "Definition" },
  claim: { fill: "#9CC7FF", ink: "#1B56B3", darkInk: "#A8CEFF", ko: "핵심 주장", en: "Claim" },
  method: { fill: "#97E8B4", ink: "#14723E", darkInk: "#9CEAB9", ko: "방법", en: "Method" },
  result: { fill: "#FFBE8A", ink: "#AD4D14", darkInk: "#FFC799", ko: "결과", en: "Result" },
  example: { fill: "#DDBDFF", ink: "#7339B8", darkInk: "#E1C4FF", ko: "예시", en: "Example" },
};

export const NOTE_COLORS = {
  amber: { fill: "#FFD95A", ink: "#946100", bg: "#FFF5D6" },
  blue: { fill: "#9CC7FF", ink: "#1B56B3", bg: "#EAF2FF" },
  green: { fill: "#97E8B4", ink: "#14723E", bg: "#E7F8EE" },
  purple: { fill: "#DDBDFF", ink: "#7339B8", bg: "#F4EBFF" },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 14, lg: 18, xl: 22, pill: 999 };

export const font = {
  regular: "Pretendard-Regular",
  medium: "Pretendard-Medium",
  semibold: "Pretendard-SemiBold",
  bold: "Pretendard-Bold",
  serif: "SourceSerif4-Regular",
  serifItalic: "SourceSerif4-Italic",
};

export const type = {
  display: { fontFamily: font.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.7 },
  title: { fontFamily: font.bold, fontSize: 20, lineHeight: 28, letterSpacing: -0.4 },
  h2: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 28, letterSpacing: -0.15 },
  medium: { fontFamily: font.medium, fontSize: 15, lineHeight: 23, letterSpacing: -0.1 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 22, letterSpacing: -0.05 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  serif: { fontFamily: font.serif, fontSize: 16.5, lineHeight: 27 },
};

/** Soft, layered shadow for floating surfaces. */
export function elevation(c: Colors, level: 1 | 2 | 3 = 1) {
  const r = [0, 8, 18, 30][level];
  return { shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: r, shadowOffset: { width: 0, height: level * 3 }, elevation: level * 3 };
}
