import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Path, Rect as SvgRect } from "react-native-svg";
import type { InkStroke } from "../lib/annotations";
import type { Rect, TextItem } from "../../supabase/functions/_shared/types.ts";

export type DrawTool = "off" | "highlighter" | "pen" | "eraser" | "snip";

export const HIGHLIGHTER_COLORS = [
  { id: "yellow", color: "#FDE047", label: "노랑" },
  { id: "green", color: "#4ADE80", label: "초록" },
  { id: "pink", color: "#FB7185", label: "분홍" },
  { id: "blue", color: "#60A5FA", label: "파랑" },
];

export const PEN_COLORS = [
  { id: "red", color: "#DC2626", label: "빨강" },
  { id: "navy", color: "#1D4ED8", label: "파랑" },
  { id: "ink", color: "#111827", label: "검정" },
];

export interface SnipResult {
  rect: Rect;
  extractedText: string;
}

/** Smooth quadratic Bézier SVG path (Apple PencilKit feel instead of jagged polylines). */
export function toSmoothPath(pts: Array<{ x: number; y: number }>, width: number, height: number): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) {
    const x = (pts[0].x * width).toFixed(1);
    const y = (pts[0].y * height).toFixed(1);
    return `M ${x} ${y} L ${x} ${y}`;
  }
  let d = `M ${(pts[0].x * width).toFixed(1)} ${(pts[0].y * height).toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const xc = (((pts[i].x + pts[i + 1].x) / 2) * width).toFixed(1);
    const yc = (((pts[i].y + pts[i + 1].y) / 2) * height).toFixed(1);
    d += ` Q ${(pts[i].x * width).toFixed(1)} ${(pts[i].y * height).toFixed(1)} ${xc} ${yc}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${(last.x * width).toFixed(1)} ${(last.y * height).toFixed(1)}`;
  return d;
}

function pointToSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function strokeHitAt(stroke: InkStroke, pt: { x: number; y: number }, radius = 0.026): boolean {
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    if (pointToSegDist(pt.x, pt.y, a.x, a.y, b.x, b.y) <= radius) return true;
  }
  return false;
}

/**
 * Apple Pencil-grade SVG vector ink + Stroke Eraser + Palm Rejection + Straight Highlighter Snap + Snip-to-Ask overlay.
 */
export function AnnotationOverlay({
  width,
  height,
  strokes,
  tool,
  color,
  pencilOnly = false,
  items,
  onAddStroke,
  onRemoveStroke,
  onSnip,
}: {
  width: number;
  height: number;
  strokes: InkStroke[];
  tool: DrawTool;
  color: string;
  pencilOnly?: boolean;
  items: TextItem[];
  onAddStroke: (stroke: InkStroke) => void;
  onRemoveStroke?: (strokeId: string) => void;
  onSnip: (res: SnipResult) => void;
}) {
  const [livePoints, setLivePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [snipBox, setSnipBox] = useState<Rect | null>(null);
  const snipBoxRef = useRef<Rect | null>(null);
  const startPt = useRef<{ x: number; y: number } | null>(null);
  const ptsRef = useRef<Array<{ x: number; y: number }>>([]);
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const erasedRef = useRef<Set<string>>(new Set());
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

  const eraseAt = useCallback(
    (pt: { x: number; y: number }) => {
      if (!onRemoveStroke) return;
      for (const st of strokesRef.current) {
        if (erasedRef.current.has(st.id)) continue;
        if (strokeHitAt(st, pt, st.tool === "highlighter" ? 0.032 : 0.024)) {
          erasedRef.current.add(st.id);
          onRemoveStroke(st.id);
        }
      }
    },
    [onRemoveStroke],
  );

  const beginDraw = useCallback(
    (pt: { x: number; y: number }) => {
      if (tool === "off") return;
      startPt.current = pt;
      erasedRef.current.clear();
      if (tool === "snip") {
        const init = { x: pt.x, y: pt.y, w: 0, h: 0 };
        snipBoxRef.current = init;
        setSnipBox(init);
      } else if (tool === "eraser") {
        eraseAt(pt);
      } else {
        ptsRef.current = [pt];
        setLivePoints([pt]);
      }
    },
    [tool, eraseAt],
  );

  const moveDraw = useCallback(
    (pt: { x: number; y: number }) => {
      if (tool === "off" || !startPt.current) return;
      if (tool === "snip") {
        const x = Math.min(startPt.current.x, pt.x);
        const y = Math.min(startPt.current.y, pt.y);
        const w = Math.abs(pt.x - startPt.current.x);
        const h = Math.abs(pt.y - startPt.current.y);
        const next = { x, y, w, h };
        snipBoxRef.current = next;
        setSnipBox(next);
      } else if (tool === "eraser") {
        eraseAt(pt);
      } else {
        const last = ptsRef.current[ptsRef.current.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.0035) {
          ptsRef.current = [...ptsRef.current, pt];
          setLivePoints(ptsRef.current);
        }
      }
    },
    [tool, eraseAt],
  );

  const finishDraw = useCallback(() => {
    if (tool === "off" || !startPt.current) return;
    if (tool === "snip") {
      const box = snipBoxRef.current;
      startPt.current = null;
      snipBoxRef.current = null;
      setSnipBox(null);
      if (box && box.w * width >= 18 && box.h * height >= 18) {
        const hit = items
          .filter((it) => {
            const cx = it.x + it.w / 2;
            const cy = it.y + it.h / 2;
            return cx >= box.x - 0.03 && cx <= box.x + box.w + 0.03 && cy >= box.y - 0.03 && cy <= box.y + box.h + 0.03;
          })
          .map((it) => it.s)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        onSnip({ rect: box, extractedText: hit });
      }
      return;
    }

    if (tool === "eraser") {
      startPt.current = null;
      erasedRef.current.clear();
      return;
    }

    let pts = ptsRef.current;
    startPt.current = null;
    ptsRef.current = [];
    setLivePoints([]);
    if (pts.length >= 2) {
      // GoodNotes-style straight highlighter snap for horizontal text lines!
      if (tool === "highlighter") {
        const first = pts[0];
        const last = pts[pts.length - 1];
        let minY = 1;
        let maxY = 0;
        for (const p of pts) {
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        if (maxY - minY < 0.036 && Math.abs(last.x - first.x) > 0.035) {
          const avgY = pts.reduce((acc, p) => acc + p.y, 0) / pts.length;
          pts = [
            { x: first.x, y: avgY },
            { x: last.x, y: avgY },
          ];
        }
      }
      onAddStroke({
        id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool,
        color,
        width: tool === "highlighter" ? 0.024 : 0.0042,
        points: pts,
      });
    }
  }, [tool, width, height, items, onSnip, onAddStroke, color]);

  // Web Pointer Events: enables true Apple Pencil Palm Rejection (pointerType === 'pen' vs 'touch')!
  useEffect(() => {
    if (Platform.OS !== "web" || tool === "off") return;
    const node = hostRef.current as unknown as HTMLElement | null;
    if (!node) return;
    let activePointerId: number | null = null;

    const ptFromPointer = (e: PointerEvent) => {
      const r = node.getBoundingClientRect();
      return {
        x: clamp01((e.clientX - r.left) / Math.max(1, r.width)),
        y: clamp01((e.clientY - r.top) / Math.max(1, r.height)),
      };
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Palm Rejection: in Pencil-Only mode, ignore touch (palm/finger) so user can scroll/pinch while resting palm!
      if (pencilOnly && tool !== "snip" && e.pointerType === "touch") return;
      if (activePointerId !== null) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      try {
        node.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      beginDraw(ptFromPointer(e));
    };

    const onMove = (e: PointerEvent) => {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      moveDraw(ptFromPointer(e));
    };

    const onUp = (e: PointerEvent) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      try {
        node.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      finishDraw();
    };

    node.addEventListener("pointerdown", onDown);
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
    return () => {
      node.removeEventListener("pointerdown", onDown);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
  }, [tool, pencilOnly, beginDraw, moveDraw, finishDraw]);

  function pointFromEvent(e: GestureResponderEvent): { x: number; y: number } {
    const ne = e.nativeEvent as unknown as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number };
    const lx = typeof ne.locationX === "number" ? ne.locationX : typeof ne.offsetX === "number" ? ne.offsetX : 0;
    const ly = typeof ne.locationY === "number" ? ne.locationY : typeof ne.offsetY === "number" ? ne.offsetY : 0;
    return { x: clamp01(lx / Math.max(1, width)), y: clamp01(ly / Math.max(1, height)) };
  }

  const active = tool !== "off";
  const allowTouchScroll = Platform.OS === "web" && pencilOnly && tool !== "snip";
  const webStyle =
    Platform.OS === "web" && active
      ? ({
          touchAction: allowTouchScroll ? "pan-x pan-y pinch-zoom" : "none",
          cursor: tool === "eraser" ? "cell" : "crosshair",
          userSelect: "none",
        } as object)
      : null;

  return (
    <View
      ref={hostRef}
      pointerEvents={active ? "auto" : "none"}
      onStartShouldSetResponder={(e) => Platform.OS !== "web" && active && (e.nativeEvent.touches?.length ?? 1) <= 1}
      onMoveShouldSetResponder={(e) => Platform.OS !== "web" && active && (e.nativeEvent.touches?.length ?? 1) <= 1}
      onResponderGrant={(e) => {
        if (Platform.OS === "web") return;
        if ((e.nativeEvent.touches?.length ?? 1) >= 2) return;
        beginDraw(pointFromEvent(e));
      }}
      onResponderMove={(e) => {
        if (Platform.OS === "web") return;
        if ((e.nativeEvent.touches?.length ?? 1) >= 2) {
          startPt.current = null;
          ptsRef.current = [];
          setLivePoints([]);
          setSnipBox(null);
          return;
        }
        moveDraw(pointFromEvent(e));
      }}
      onResponderRelease={() => {
        if (Platform.OS !== "web") finishDraw();
      }}
      onResponderTerminate={() => {
        if (Platform.OS !== "web") finishDraw();
      }}
      style={[StyleSheet.absoluteFill, { zIndex: active ? 9 : 4 }, webStyle]}
    >
      <Svg width={width} height={height} pointerEvents="none">
        {strokes.map((st) => (
          <Path
            key={st.id}
            d={toSmoothPath(st.points, width, height)}
            fill="none"
            stroke={st.color}
            strokeWidth={Math.max(2, st.width * width)}
            strokeOpacity={st.tool === "highlighter" ? 0.36 : 0.92}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {livePoints.length >= 2 && tool !== "snip" && tool !== "eraser" && (
          <Path
            d={toSmoothPath(livePoints, width, height)}
            fill="none"
            stroke={color}
            strokeWidth={Math.max(2, (tool === "highlighter" ? 0.024 : 0.0042) * width)}
            strokeOpacity={tool === "highlighter" ? 0.36 : 0.92}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {snipBox && (
          <SvgRect
            x={snipBox.x * width}
            y={snipBox.y * height}
            width={Math.max(2, snipBox.w * width)}
            height={Math.max(2, snipBox.h * height)}
            rx={6}
            fill="rgba(0, 122, 255, 0.14)"
            stroke="#007AFF"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
      </Svg>
    </View>
  );
}
