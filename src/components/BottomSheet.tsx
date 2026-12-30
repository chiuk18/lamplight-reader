import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { elevation, radius, useColors } from "../theme";

export type SheetSnap = "closed" | "peek" | "half" | "full";
export interface BottomSheetHandle {
  snap(to: SheetSnap): void;
}

/**
 * A sheet that rests over the page. Supports 4 positions: closed (off-screen for immersion
 * or when PassagePanel is active), peek, half, and full.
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

  return (
    <Animated.View
      pointerEvents={snap === "closed" ? "none" : "auto"}
      style={[styles.sheet, elevation(c, 3), { height: full, backgroundColor: c.surface, borderTopColor: c.line, transform: [{ translateY: y }] }]}
    >
      <View {...pan.panHandlers}>
        <Pressable accessibilityRole="button" accessibilityLabel="설명 펼치기" onPress={() => go(snap === "peek" ? "half" : "peek")} style={styles.handleArea}>
          <View style={[styles.handle, { backgroundColor: c.lineStrong }]} />
        </Pressable>
        {header}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  handleArea: { alignItems: "center", paddingTop: 8, paddingBottom: 6 },
  handle: { width: 38, height: 5, borderRadius: 3 },
});
