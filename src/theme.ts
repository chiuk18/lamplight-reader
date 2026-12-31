import { Platform, type ViewStyle } from "react-native";
import { useResolvedTheme, type ResolvedTheme } from "./lib/store";
import type { HighlightKind } from "../supabase/functions/_shared/types.ts";

// Apple HIG-inspired System Palette: Crisp iOS Light, Warm Apple Books Sepia, and True Space-Black Dark.
const light = {
  mode: "light" as ResolvedTheme,
  isDark: false,
  bg: "#F5F5F7",
  surface: "#FFFFFF",
  surface2: "#EFEFF4",
  surface3: "#E5E5EA",
  surfaceHover: "#F2F2F7",
  ink: "#1D1D1F",
  ink2: "#48484A",
  muted: "#8E8E93",
  line: "rgba(60, 60, 67, 0.09)",
  lineStrong: "rgba(60, 60, 67, 0.16)",
  primary: "#1D1D1F",
  onPrimary: "#FFFFFF",
  brand: "#007AFF",
  onBrand: "#FFFFFF",
  brandSoft: "rgba(0, 122, 255, 0.10)",
  brandBorder: "rgba(0, 122, 255, 0.22)",
  brandInk: "#0066D6",
  danger: "#FF3B30",
  dangerSoft: "rgba(255, 59, 48, 0.09)",
  good: "#34C759",
  goodSoft: "rgba(52, 199, 89, 0.12)",
  info: "#007AFF",
  infoSoft: "rgba(0, 122, 255, 0.10)",
  shadow: "rgba(0, 0, 0, 0.06)",
  glass: "rgba(255, 255, 255, 0.78)",
  scrim: "rgba(0, 0, 0, 0.34)",
};

const sepia: typeof light = {
  mode: "sepia",
  isDark: false,
  bg: "#F6F0E4",
  surface: "#FCF8F0",
  surface2: "#EDE4D3",
  surface3: "#E2D7C3",
  surfaceHover: "#F1E9DA",
  ink: "#261F17",
  ink2: "#55493A",
  muted: "#877968",
  line: "rgba(38, 31, 23, 0.09)",
  lineStrong: "rgba(38, 31, 23, 0.17)",
  primary: "#261F17",
  onPrimary: "#FCF8F0",
  brand: "#B86B00",
  onBrand: "#FFFFFF",
  brandSoft: "rgba(184, 107, 0, 0.11)",
  brandBorder: "rgba(184, 107, 0, 0.24)",
  brandInk: "#8C5000",
  danger: "#C93524",
  dangerSoft: "rgba(201, 53, 36, 0.10)",
  good: "#248A3D",
  goodSoft: "rgba(36, 138, 61, 0.12)",
  info: "#0066D6",
  infoSoft: "rgba(0, 102, 214, 0.10)",
  shadow: "rgba(38, 31, 23, 0.07)",
  glass: "rgba(246, 240, 228, 0.82)",
  scrim: "rgba(26, 20, 12, 0.38)",
};

const dark: typeof light = {
  mode: "dark",
  isDark: true,
  bg: "#000000",
  surface: "#1C1C1E",
  surface2: "#2C2C2E",
  surface3: "#3A3A3C",
  surfaceHover: "#262629",
  ink: "#F5F5F7",
  ink2: "#AEAEB2",
  muted: "#8E8E93",
  line: "rgba(255, 255, 255, 0.09)",
  lineStrong: "rgba(255, 255, 255, 0.16)",
  primary: "#F5F5F7",
  onPrimary: "#000000",
  brand: "#0A84FF",
  onBrand: "#FFFFFF",
  brandSoft: "rgba(10, 132, 255, 0.18)",
  brandBorder: "rgba(10, 132, 255, 0.32)",
  brandInk: "#5AC8FA",
  danger: "#FF453A",
  dangerSoft: "rgba(255, 69, 58, 0.16)",
  good: "#30D158",
  goodSoft: "rgba(48, 209, 88, 0.16)",
  info: "#0A84FF",
  infoSoft: "rgba(10, 132, 255, 0.18)",
  shadow: "rgba(0, 0, 0, 0.50)",
  glass: "rgba(28, 28, 30, 0.78)",
  scrim: "rgba(0, 0, 0, 0.56)",
};

export type Colors = typeof light;

export const PALETTES: Record<ResolvedTheme, Colors> = { light, sepia, dark };

export function useColors(): Colors {
  const resolved = useResolvedTheme();
  return PALETTES[resolved];
}

/** Refined Apple Books / Preview marker colours on the page, plus readable label tones. */
export const HL: Record<HighlightKind, { fill: string; ink: string; darkInk: string; ko: string; en: string }> = {
  definition: { fill: "#FFE27A", ink: "#996500", darkInk: "#FFD60A", ko: "정의", en: "Definition" },
  claim: { fill: "#A6D4FF", ink: "#005EC4", darkInk: "#64D2FF", ko: "핵심 주장", en: "Claim" },
  method: { fill: "#9AE8B8", ink: "#1B7A43", darkInk: "#30D158", ko: "방법", en: "Method" },
  result: { fill: "#FFC599", ink: "#B54E00", darkInk: "#FF9F0A", ko: "결과", en: "Result" },
  example: { fill: "#DFC4FF", ink: "#7D3AC1", darkInk: "#BF5AF2", ko: "예시", en: "Example" },
};

export const NOTE_COLORS = {
  amber: { fill: "#FFE27A", ink: "#996500", bg: "#FFF8DC" },
  blue: { fill: "#A6D4FF", ink: "#005EC4", bg: "#EBF5FF" },
  green: { fill: "#9AE8B8", ink: "#1B7A43", bg: "#EAFBF0" },
  purple: { fill: "#DFC4FF", ink: "#7D3AC1", bg: "#F5EEFF" },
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
  display: { fontFamily: font.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.85 },
  title: { fontFamily: font.bold, fontSize: 21, lineHeight: 28, letterSpacing: -0.45 },
  h2: { fontFamily: font.semibold, fontSize: 16, lineHeight: 23, letterSpacing: -0.25 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 28, letterSpacing: -0.15 },
  medium: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, letterSpacing: -0.12 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 22, letterSpacing: -0.05 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  serif: { fontFamily: font.serif, fontSize: 16, lineHeight: 26 },
};

/** Subtle Apple-style ambient shadow for elevated surfaces. */
export function elevation(c: Colors, level: 1 | 2 | 3 = 1) {
  const r = [0, 6, 16, 28][level];
  const y = [0, 1, 4, 10][level];
  return {
    shadowColor: c.shadow,
    shadowOpacity: 1,
    shadowRadius: r,
    shadowOffset: { width: 0, height: y },
    elevation: level * 2,
  };
}

/** Authentic Apple translucent frosted glass surface (CSS backdrop-filter on Web, translucent fill on Native). */
export function glassSurface(c: Colors): ViewStyle {
  if (Platform.OS === "web") {
    return {
      backgroundColor: c.glass,
      backdropFilter: "saturate(180%) blur(22px)",
      WebkitBackdropFilter: "saturate(180%) blur(22px)",
    } as unknown as ViewStyle;
  }
  return { backgroundColor: c.glass };
}
