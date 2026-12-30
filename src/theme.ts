import { useResolvedTheme, type ResolvedTheme } from "./lib/store";
import type { HighlightKind } from "../supabase/functions/_shared/types.ts";

// Lamplight: warm paper, book sepia, and charcoal ink dark — with one amber lamp accent.
const light = {
  mode: "light" as ResolvedTheme,
  isDark: false,
  bg: "#F7F6F2",
  surface: "#FFFFFF",
  surface2: "#EFECE6",
  surfaceHover: "#F5F3EE",
  ink: "#16161A",
  ink2: "#4A4A53",
  muted: "#868690",
  line: "rgba(22, 22, 26, 0.09)",
  lineStrong: "rgba(22, 22, 26, 0.16)",
  primary: "#16161A",
  onPrimary: "#FFFFFF",
  brand: "#E59500",
  brandSoft: "#FFF4D9",
  brandInk: "#8A5600",
  danger: "#C4321D",
  dangerSoft: "#FDECE9",
  good: "#198749",
  goodSoft: "#E4F5EB",
  info: "#2563EB",
  infoSoft: "#E8F0FE",
  shadow: "rgba(22, 22, 26, 0.10)",
  glass: "rgba(247, 246, 242, 0.88)",
  scrim: "rgba(10, 10, 12, 0.36)",
};

const sepia: typeof light = {
  mode: "sepia",
  isDark: false,
  bg: "#F2E9D8",
  surface: "#FAF4E8",
  surface2: "#E8DEC9",
  surfaceHover: "#EFE6D4",
  ink: "#2B241B",
  ink2: "#574B3C",
  muted: "#8B7D6B",
  line: "rgba(43, 36, 27, 0.11)",
  lineStrong: "rgba(43, 36, 27, 0.20)",
  primary: "#2B241B",
  onPrimary: "#FAF4E8",
  brand: "#C97D06",
  brandSoft: "#F5E4BF",
  brandInk: "#7A4A00",
  danger: "#B33320",
  dangerSoft: "#F6DDD7",
  good: "#1D7844",
  goodSoft: "#DCECE1",
  info: "#2457B8",
  infoSoft: "#DFEAFA",
  shadow: "rgba(43, 36, 27, 0.12)",
  glass: "rgba(242, 233, 216, 0.90)",
  scrim: "rgba(28, 22, 14, 0.42)",
};

const dark: typeof light = {
  mode: "dark",
  isDark: true,
  bg: "#0E0E11",
  surface: "#17171B",
  surface2: "#222228",
  surfaceHover: "#2A2A32",
  ink: "#F4F4F6",
  ink2: "#C4C4CC",
  muted: "#878793",
  line: "rgba(255, 255, 255, 0.09)",
  lineStrong: "rgba(255, 255, 255, 0.17)",
  primary: "#F4F4F6",
  onPrimary: "#111114",
  brand: "#F4B13E",
  brandSoft: "#33260F",
  brandInk: "#F6C873",
  danger: "#FF8975",
  dangerSoft: "#3B1C17",
  good: "#5FD68E",
  goodSoft: "#143020",
  info: "#7CB2FF",
  infoSoft: "#172742",
  shadow: "rgba(0, 0, 0, 0.55)",
  glass: "rgba(14, 14, 17, 0.86)",
  scrim: "rgba(0, 0, 0, 0.56)",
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
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

export const font = {
  regular: "Pretendard-Regular",
  medium: "Pretendard-Medium",
  semibold: "Pretendard-SemiBold",
  bold: "Pretendard-Bold",
  serif: "SourceSerif4-Regular",
  serifItalic: "SourceSerif4-Italic",
};

export const type = {
  display: { fontFamily: font.bold, fontSize: 30, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: font.bold, fontSize: 22, lineHeight: 29, letterSpacing: -0.5 },
  h2: { fontFamily: font.semibold, fontSize: 16, lineHeight: 23, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 15.5, lineHeight: 25, letterSpacing: -0.1 },
  medium: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  small: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 20 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  serif: { fontFamily: font.serif, fontSize: 17, lineHeight: 28 },
};

/** Soft, layered shadow for floating surfaces. */
export function elevation(c: Colors, level: 1 | 2 | 3 = 1) {
  const r = [0, 8, 18, 30][level];
  return { shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: r, shadowOffset: { width: 0, height: level * 3 }, elevation: level * 3 };
}
