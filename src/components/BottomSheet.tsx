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
 * Deterministic, Apple-style Bottom Sheet.
 * - Never jumps on viewport address-bar jitter or fights user gestures.
 * - Starts at `initialSnap` (default "closed") and only moves when the user explicitly drags the handle or taps a button.
 * - Always provides clear expand/collapse and explicit close (✕) buttons for effortless 1-tap control.
 */
export const BottomSheet = forwardRef<
  BottomSheetHandle,
  {
    peek: number;
    initialSnap?: SheetSnap;
    header: ReactNode;
    children: ReactNode;
    onSnap?: (s: SheetSnap) => void;
  }
>(function BottomSheet({ peek, initialSnap = "closed", header, children, onSnap }, ref) {
  const c = useColors();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const full = Math.max(320, height - insets.top - 52);

  const heights = useMemo(
    () => ({
      closed: 0,
      peek: peek + insets.bottom,
      half: Math.round(height * 0.62),
      full,
    }),
    [peek, insets.bottom, height, full],
  );

  const offsetFor = (s: SheetSnap) => full - heights[s];
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const snapRef = useRef<SheetSnap>(initialSnap);
  const y = useRef(new Animated.Value(offsetFor(initialSnap))).current;
  const startY = useRef(offsetFor(initialSnap));
  const cur = useRef(offsetFor(initialSnap));

  useEffect(() => {
    const id = y.addListener(({ value }) => {
      cur.current = value;
    });
    return () => y.removeListener(id);
  }, [y]);

  // Only reposition smoothly if window height changes meaningfully (e.g. device rotation)
  const lastFull = useRef(full);
  useEffect(() => {
    if (Math.abs(full - lastFull.current) < 40) return;
    lastFull.current = full;
    y.setValue(offsetFor(snapRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  function go(s: SheetSnap) {
    snapRef.current = s;
    setSnap(s);
    onSnap?.(s);
    Animated.spring(y, {
      toValue: offsetFor(s),
      useNativeDriver: true,
      damping: 28,
      stiffness: 280,
      mass: 0.85,
    }).start();
  }

  useImperativeHandle(ref, () => ({ snap: go }));

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4,
        onPanResponderGrant: () => {
          y.stopAnimation();
          startY.current = cur.current;
        },
        onPanResponderMove: (_e, g) => {
          y.setValue(Math.max(0, Math.min(full, startY.current + g.dy)));
        },
        onPanResponderRelease: (_e, g) => {
          // Predictable, gentle threshold without erratic velocity overshoot
          const draggedDown = g.dy > 55 || g.vy > 0.65;
          const draggedUp = g.dy < -55 || g.vy < -0.65;
          const curSnap = snapRef.current;

          if (draggedDown) {
            if (curSnap === "full") go("half");
            else go("closed");
            return;
          }
          if (draggedUp) {
            if (curSnap === "closed" || curSnap === "peek") go("half");
            else go("full");
            return;
          }
          // Small unintentional jitter -> snap right back to where user was
          go(curSnap);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heights, full],
  );

  const isClosed = snap === "closed";

  return (
    <>
      {/* Subtle scrim when sheet is open so tapping outside closes it predictably (just like iOS sheets!) */}
      {!isClosed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="해설 시트 닫기"
          onPress={() => go("closed")}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim, zIndex: 14 }]}
        />
      )}

      <Animated.View
        pointerEvents={isClosed ? "none" : "auto"}
        style={[
          styles.sheet,
          elevation(c, 3),
          {
            height: full,
            backgroundColor: c.surface,
            borderTopColor: c.line,
            opacity: isClosed ? 0 : 1,
            transform: [{ translateY: y }],
          },
        ]}
      >
        <View {...pan.panHandlers} style={touchNone}>
          <View style={styles.handleBar}>
            <View style={{ width: 64 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={snap === "full" ? "절반 크기로" : "전체로 펼치기"}
              onPress={() => go(snap === "full" ? "half" : "full")}
              style={[styles.handleArea, cursorPointer]}
            >
              <View style={[styles.handle, { backgroundColor: c.lineStrong }]} />
            </Pressable>
            <View style={styles.handleBtns}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={snap === "full" ? "절반 크기" : "전체로 펼치기"}
                hitSlop={8}
                onPress={() => go(snap === "full" ? "half" : "full")}
                style={[styles.miniBtn, cursorPointer, { backgroundColor: c.surface2 }]}
              >
                <Icon name={snap === "full" ? "chevron-down" : "chevron-up"} size={15} color={c.ink2} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="닫기"
                hitSlop={8}
                onPress={() => go("closed")}
                style={[styles.miniBtn, cursorPointer, { backgroundColor: c.surface2 }]}
              >
                <Icon name="close" size={15} color={c.ink2} />
              </Pressable>
            </View>
          </View>
          {header}
        </View>
        <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
      </Animated.View>
    </>
  );
});

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 15,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  handleBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
    paddingTop: 6,
    paddingBottom: 2,
  },
  handleArea: { flex: 1, alignItems: "center", paddingVertical: 8 },
  handle: { width: 36, height: 4.5, borderRadius: 3 },
  handleBtns: { width: 64, flexDirection: "row", justifyContent: "flex-end", gap: 6 },
  miniBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
