import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { elevation, font, radius, space, type as typo, useColors } from "../theme";

type Variant = keyof typeof typo;

const keepAll = Platform.OS === "web" ? ({ wordBreak: "keep-all" } as unknown as TextStyle) : null;

export function T({ v = "body", color, style, children, numberOfLines, selectable }: { v?: Variant; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; selectable?: boolean }) {
  const c = useColors();
  return (
    <Text selectable={selectable} numberOfLines={numberOfLines} style={[typo[v], { color: color ?? c.ink }, keepAll, style]}>
      {children}
    </Text>
  );
}

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const c = useColors();
  return <Ionicons name={name} size={size} color={color ?? c.ink} />;
}

export const noOutline = Platform.OS === "web" ? ({ outlineStyle: "none" } as unknown as ViewStyle) : null;
export const cursorPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as unknown as ViewStyle) : null;

export function Button({
  title,
  onPress,
  kind = "primary",
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "ghost" | "danger" | "brand";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const c = useColors();
  const bg = { primary: c.primary, secondary: c.surface2, ghost: "transparent", danger: c.dangerSoft, brand: c.brand }[kind];
  const fg = { primary: c.onPrimary, secondary: c.ink, ghost: c.brandInk, danger: c.danger, brand: c.onBrand }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        noOutline,
        !off && cursorPointer,
        { backgroundColor: bg, opacity: off ? 0.42 : pressed ? 0.82 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Ionicons name={icon} size={small ? 15 : 17} color={fg} /> : null}
      <Text style={[small ? typo.medium : typo.h2, { color: fg, fontSize: small ? 13.5 : 15, fontFamily: font.semibold }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  label,
  tint,
  size = 20,
  filled,
  active,
  badge,
}: {
  name: IconName;
  onPress: () => void;
  label: string;
  tint?: string;
  size?: number;
  filled?: boolean;
  active?: boolean;
  badge?: number;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        noOutline,
        cursorPointer,
        {
          backgroundColor: active ? c.brandSoft : filled ? c.surface2 : pressed ? c.surface2 : "transparent",
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <Ionicons name={name} size={size} color={active ? c.brand : tint ?? c.ink} />
      {badge && badge > 0 ? (
        <View style={[styles.badge, { backgroundColor: c.danger }]}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>;
}

export function Segmented<K extends string>({ value, options, onChange, compact, fullWidth }: { value: K; options: { key: K; label: string; icon?: IconName }[]; onChange: (k: K) => void; compact?: boolean; fullWidth?: boolean }) {
  const c = useColors();
  const trackBg = c.isDark ? "rgba(118, 118, 128, 0.24)" : "rgba(118, 118, 128, 0.12)";
  const thumbBg = c.isDark ? "#3A3A3C" : "#FFFFFF";
  return (
    <View style={[styles.seg, fullWidth && { width: "100%" }, { backgroundColor: trackBg }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[
              styles.segItem,
              compact && { paddingHorizontal: 10 },
              fullWidth && { flex: 1, justifyContent: "center" },
              noOutline,
              cursorPointer,
              on && [{ backgroundColor: thumbBg }, elevation(c, 1)],
            ]}
          >
            {o.icon ? <Ionicons name={o.icon} size={14} color={on ? c.ink : c.muted} /> : null}
            {(!o.icon || !compact) && (
              <Text style={[typo.caption, { color: on ? c.ink : c.muted, fontFamily: on ? font.semibold : font.medium, fontSize: 13 }]}>
                {o.label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ text, color, bg, icon, onPress }: { text: string; color: string; bg: string; icon?: IconName; onPress?: () => void }) {
  const content = (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={12} color={color} />}
      <Text style={[typo.caption, { color }]}>{text}</Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [noOutline, cursorPointer, { opacity: pressed ? 0.75 : 1 }]}>
      {content}
    </Pressable>
  );
}

export function SearchInput({ value, onChangeText, placeholder, onSubmit }: { value: string; onChangeText: (v: string) => void; placeholder: string; onSubmit?: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.search, { backgroundColor: c.surface2, borderColor: c.line }]}>
      <Ionicons name="search-outline" size={17} color={c.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        style={[styles.searchInput, noOutline, { color: c.ink, fontFamily: font.regular }]}
      />
      {value.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="지우기" onPress={() => onChangeText("")} hitSlop={8}>
          <Ionicons name="close-circle" size={17} color={c.muted} />
        </Pressable>
      )}
    </View>
  );
}

export function Kbd({ keys }: { keys: string }) {
  const c = useColors();
  if (Platform.OS !== "web") return null;
  return (
    <View style={[styles.kbd, { backgroundColor: c.surface2, borderColor: c.lineStrong }]}>
      <Text style={[typo.caption, { color: c.muted, fontSize: 11 }]}>{keys}</Text>
    </View>
  );
}

export function ToastBanner({ message }: { message: string | null }) {
  const c = useColors();
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={[styles.toast, { backgroundColor: c.primary }, elevation(c, 3)]}>
        <Ionicons name="checkmark-circle" size={16} color={c.brand} />
        <Text style={[typo.caption, { color: c.onPrimary, fontSize: 13 }]}>{message}</Text>
      </View>
    </View>
  );
}

export function ProgressBar({ value, color, track, height = 4 }: { value: number; color?: string; track?: string; height?: number }) {
  const c = useColors();
  const clamped = Math.max(0, Math.min(1, value));
  const w = useRef(new Animated.Value(clamped)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: clamped, duration: 280, useNativeDriver: false }).start();
  }, [clamped, w]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.surface2, overflow: "hidden" }}>
      <Animated.View style={{ height, borderRadius: height, backgroundColor: color ?? c.brand, width: w.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
    </View>
  );
}

/** Soft pulsing placeholder lines. */
export function Skeleton({ lines = 3, widths }: { lines?: number; widths?: string[] }) {
  const c = useColors();
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [pulse]);
  return (
    <Animated.View style={{ gap: 9, opacity: pulse }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: 12, borderRadius: 6, backgroundColor: c.surface2, width: (widths?.[i] ?? (i === lines - 1 ? "62%" : "100%")) as `${number}%` }} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 46, borderRadius: 12, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  btnSmall: { minHeight: 34, borderRadius: 10, paddingHorizontal: space.md },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 2, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 10, fontFamily: font.bold },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  seg: { flexDirection: "row", borderRadius: 11, padding: 2.5 },
  segItem: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 5.5, borderRadius: 9 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 38, borderRadius: 11, borderWidth: 0, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: 6 },
  kbd: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  toastWrap: { position: "absolute", left: 0, right: 0, top: 68, alignItems: "center", zIndex: 100 },
  toast: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill },
});
