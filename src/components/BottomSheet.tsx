import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { elevation, radius, space, useColors } from "../theme";
import { cursorPointer, Icon } from "./ui";

export type SheetSnap = "closed" | "peek" | "half" | "full";
export interface BottomSheetHandle {
  snap(to: SheetSnap): void;
}

const touchNone = Platform.OS === "web" ? ({ touchAction: "none" } as unknown as ViewStyle) : null;

/**
 * A sheet that rests over the page. Supports 4 positions: closed, peek, half, and full.
 * Works smoothly via touch drag (including iOS Safari with touch-action: none) AND tap/buttons.
 */
export const BottomSheet = forwardRef<BottomSheetHandle, { peek: number; header: ReactNode; children: ReactNode; onSnap?: (s: SheetSnap) => void }>(function BottomSheet({ peek, header, children, onSnap }, ref) {
  const c = useColors();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const full = height - insets.top - 56;
  const heights = useMemo(
    () => ({ closed: 0, peek: peek + insets.bottom, half: Math.round(height * 0.56), full }),
    [peek, insets.bottom, height, full],
  );
  const offsetFor = (s: SheetSnap) => full - heights[s];
  const y = useRef(new Animated.Value(offsetFor("peek"))).current;
  const [snap, setSnap] = useState<SheetSnap>("peek");
  const startY = useRef(0);
  const cur = useRef(offsetFor("peek"));
  useEffect(() => {
    const id = y.addListener(({ value }) => (cur.current = value));
    return () => y.removeListener(id);
  }, [y]);

  useEffect(() => {
    y.setValue(offsetFor(snap));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heights]);

  function go(s: SheetSnap) {
    setSnap(s);
    onSnap?.(s);
    Animated.spring(y, { toValue: offsetFor(s), useNativeDriver: true, damping: 26, stiffness: 260, mass: 0.9 }).start();
  }
  useImperativeHandle(ref, () => ({ snap: go }));

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          y.stopAnimation();
          startY.current = cur.current;
        },
        onPanResponderMove: (_e, g) => y.setValue(Math.max(0, Math.min(full, startY.current + g.dy))),
        onPanResponderRelease: (_e, g) => {
          const at = full - (startY.current + g.dy);
          const options: SheetSnap[] = ["closed", "peek", "half", "full"];
          let best: SheetSnap = "peek";
          for (const o of options) {
            if (Math.abs(heights[o] - at - g.vy * 120) < Math.abs(heights[best] - at - g.vy * 120)) best = o;
          }
          go(best);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heights, full],
  );

  // Cycle peek -> half -> full -> peek on handle tap so full-screen is always reachable
  const nextTap: SheetSnap = snap === "peek" ? "half" : snap === "half" ? "full" : "peek";
  const tapLabel = snap === "full" ? "설명 접기" : "설명 펼치기";

  return (
    <Animated.View
      pointerEvents={snap === "closed" ? "none" : "auto"}
      style={[styles.sheet, elevation(c, 3), { height: full, backgroundColor: c.surface, borderTopColor: c.line, transform: [{ translateY: y }] }]}
    >
      <View {...pan.panHandlers} style={touchNone}>
        <View style={styles.handleBar}>
          <View style={{ width: 56 }} />
          <Pressable accessibilityRole="button" accessibilityLabel={tapLabel} onPress={() => go(nextTap)} style={[styles.handleArea, cursorPointer]}>
            <View style={[styles.handle, { backgroundColor: c.lineStrong }]} />
          </Pressable>
          <View style={styles.handleBtns}>
            {snap !== "full" && (
              <Pressable accessibilityRole="button" accessibilityLabel="전체로 펼치기" hitSlop={8} onPress={() => go(snap === "peek" ? "half" : "full")} style={[styles.miniBtn, cursorPointer]}>
                <Icon name="chevron-up" size={16} color={c.muted} />
              </Pressable>
            )}
            {snap !== "peek" && (
              <Pressable accessibilityRole="button" accessibilityLabel="미리보기로 접기" hitSlop={8} onPress={() => go("peek")} style={[styles.miniBtn, cursorPointer]}>
                <Icon name="chevron-down" size={16} color={c.muted} />
              </Pressable>
            )}
          </View>
        </View>
        {header}
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 15, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  handleBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, paddingTop: 5, paddingBottom: 2 },
  handleArea: { flex: 1, alignItems: "center", paddingVertical: 8 },
  handle: { width: 36, height: 4.5, borderRadius: 3 },
  handleBtns: { width: 56, flexDirection: "row", justifyContent: "flex-end", gap: 4 },
  miniBtn: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
