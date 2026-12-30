import { useRef, useState } from "react";
import { Platform, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Polyline, Rect as SvgRect } from "react-native-svg";
import type { InkStroke } from "../lib/annotations";
import type { Rect, TextItem } from "../../supabase/functions/_shared/types.ts";

export type DrawTool = "off" | "highlighter" | "pen" | "snip";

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

/**
 * Lightweight SVG vector ink & Moonlight-style "Snip-to-Ask" region overlay.
 * - When tool === "off": pointerEvents="none" so native 60fps iOS Safari scrolling is 100% untouched.
 * - When tool is active: captures Apple Pencil / finger / mouse gestures cleanly in normalized 0..1 coordinates.
 */
export function AnnotationOverlay({
  width,
  height,
  strokes,
  tool,
  color,
  items,
  onAddStroke,
  onSnip,
}: {
  width: number;
  height: number;
  strokes: InkStroke[];
  tool: DrawTool;
  color: string;
  items: TextItem[];
  onAddStroke: (stroke: InkStroke) => void;
  onSnip: (res: SnipResult) => void;
}) {
  const [livePoints, setLivePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [snipBox, setSnipBox] = useState<Rect | null>(null);
  const startPt = useRef<{ x: number; y: number } | null>(null);
  const ptsRef = useRef<Array<{ x: number; y: number }>>([]);

  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

  function pointFromEvent(e: GestureResponderEvent): { x: number; y: number } {
    const ne = e.nativeEvent as unknown as {
      locationX?: number;
      locationY?: number;
      offsetX?: number;
      offsetY?: number;
    };
    const lx = typeof ne.locationX === "number" ? ne.locationX : typeof ne.offsetX === "number" ? ne.offsetX : 0;
    const ly = typeof ne.locationY === "number" ? ne.locationY : typeof ne.offsetY === "number" ? ne.offsetY : 0;
    return { x: clamp01(lx / Math.max(1, width)), y: clamp01(ly / Math.max(1, height)) };
  }

  function onGrant(e: GestureResponderEvent) {
    if (tool === "off") return;
    if ((e.nativeEvent.touches?.length ?? 1) >= 2) {
      startPt.current = null;
      ptsRef.current = [];
      setLivePoints([]);
      setSnipBox(null);
      return;
    }
    const pt = pointFromEvent(e);
    startPt.current = pt;
    if (tool === "snip") {
      setSnipBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
    } else {
      ptsRef.current = [pt];
      setLivePoints([pt]);
    }
  }

  function onMove(e: GestureResponderEvent) {
    if (tool === "off" || !startPt.current) return;
    if ((e.nativeEvent.touches?.length ?? 1) >= 2) {
      startPt.current = null;
      ptsRef.current = [];
      setLivePoints([]);
      setSnipBox(null);
      return;
    }
    const pt = pointFromEvent(e);
    if (tool === "snip") {
      const x = Math.min(startPt.current.x, pt.x);
      const y = Math.min(startPt.current.y, pt.y);
      const w = Math.abs(pt.x - startPt.current.x);
      const h = Math.abs(pt.y - startPt.current.y);
      setSnipBox({ x, y, w, h });
    } else {
      const last = ptsRef.current[ptsRef.current.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.004) {
        ptsRef.current = [...ptsRef.current, pt];
        setLivePoints(ptsRef.current);
      }
    }
  }

  function onRelease() {
    if (tool === "off" || !startPt.current) return;
    if (tool === "snip") {
      const box = snipBox;
      startPt.current = null;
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

    const pts = ptsRef.current;
    startPt.current = null;
    ptsRef.current = [];
    setLivePoints([]);
    if (pts.length >= 2) {
      onAddStroke({
        id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool,
        color,
        width: tool === "highlighter" ? 0.024 : 0.0045,
        points: pts,
      });
    }
  }

  const toPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${(p.x * width).toFixed(1)},${(p.y * height).toFixed(1)}`).join(" ");

  const active = tool !== "off";
  const webStyle =
    Platform.OS === "web" && active
      ? ({ touchAction: "none", cursor: tool === "snip" ? "crosshair" : "crosshair", userSelect: "none" } as object)
      : null;

  return (
    <View
      pointerEvents={active ? "auto" : "none"}
      onStartShouldSetResponder={(e) => active && (e.nativeEvent.touches?.length ?? 1) <= 1}
      onMoveShouldSetResponder={(e) => active && (e.nativeEvent.touches?.length ?? 1) <= 1}
      onResponderGrant={onGrant}
      onResponderMove={onMove}
      onResponderRelease={onRelease}
      onResponderTerminate={onRelease}
      style={[StyleSheet.absoluteFill, { zIndex: active ? 9 : 4 }, webStyle]}
    >
      <Svg width={width} height={height} pointerEvents="none">
        {strokes.map((st) => (
          <Polyline
            key={st.id}
            points={toPolyline(st.points)}
            fill="none"
            stroke={st.color}
            strokeWidth={Math.max(2, st.width * width)}
            strokeOpacity={st.tool === "highlighter" ? 0.38 : 0.92}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {livePoints.length >= 2 && tool !== "snip" && (
          <Polyline
            points={toPolyline(livePoints)}
            fill="none"
            stroke={color}
            strokeWidth={Math.max(2, (tool === "highlighter" ? 0.024 : 0.0045) * width)}
            strokeOpacity={tool === "highlighter" ? 0.38 : 0.92}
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
            fill="rgba(245, 158, 11, 0.16)"
            stroke="#F59E0B"
            strokeWidth={2.2}
            strokeDasharray="6 4"
          />
        )}
      </Svg>
    </View>
  );
}
