import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View, type GestureResponderEvent } from "react-native";
import { font, radius, useColors } from "../theme";
import { T } from "./ui";

export const MIN_ZOOM = 0.85;
export const MAX_ZOOM = 3.5;
const DOUBLE_TAP_ZOOM = 1.85;

function clampZoom(z: number, min = MIN_ZOOM, max = MAX_ZOOM) {
  return Math.max(min, Math.min(max, Number(z.toFixed(3))));
}

function snapZoom(z: number) {
  return z >= 0.94 && z <= 1.06 ? 1 : Number(z.toFixed(2));
}

function findScrollable(root: HTMLElement): HTMLElement | null {
  const queue: HTMLElement[] = [root];
  while (queue.length) {
    const el = queue.shift()!;
    if (el !== root) {
      const st = window.getComputedStyle(el);
      if (st.overflowY === "auto" || st.overflowY === "scroll" || st.overflowX === "auto" || st.overflowX === "scroll") {
        return el;
      }
    }
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i];
      if (child instanceof HTMLElement) queue.push(child);
    }
  }
  return null;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, [role="button"], [role="tab"], [data-no-doubletap="true"]',
    ),
  );
}

/**
 * GoodNotes / Apple Books style pinch-to-zoom & double-tap zoom wrapper for slide/PDF views.
 * - Web (iPadOS/iOS Safari PWA, macOS Safari, Chrome/Edge):
 *   1) 2-finger touchscreen pinch (touchstart/touchmove/touchend, passive:false) with 60fps GPU preview
 *      and focal-point scroll anchoring on release — works even while Pen/Highlighter is selected!
 *   2) macOS/iPadOS Safari trackpad pinch (gesturestart/gesturechange/gestureend).
 *   3) macOS/Windows Chrome/Edge/Firefox trackpad pinch & Ctrl+Wheel (wheel with ctrlKey).
 *   4) Double-tap on slide background to toggle 100% <-> 185% zoom around tap point.
 * - Native (iOS / Android):
 *   2-finger touch pinch & double-tap toggle via RN touch events.
 */
export function PinchZoomContainer({
  zoom,
  onZoomChange,
  enabled = true,
  allowDoubleTap = true,
  topPad = 64,
  children,
}: {
  zoom: number;
  onZoomChange: (next: number) => void;
  enabled?: boolean;
  allowDoubleTap?: boolean;
  topPad?: number;
  children: ReactNode;
}) {
  const c = useColors();
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onZoomRef = useRef(onZoomChange);
  onZoomRef.current = onZoomChange;
  const allowDoubleTapRef = useRef(allowDoubleTap);
  allowDoubleTapRef.current = allowDoubleTap;
  const topPadRef = useRef(topPad);
  topPadRef.current = topPad;

  const [hudPct, setHudPct] = useState<number | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Native multi-touch pinch state
  const nativePinch = useRef<{ startDist: number; startZoom: number } | null>(null);
  const nativeLastTap = useRef<{ time: number; x: number; y: number } | null>(null);

  function showHud(z: number, autoHideMs?: number) {
    setHudPct(Math.round(z * 100));
    if (hudTimer.current) clearTimeout(hudTimer.current);
    if (autoHideMs) {
      hudTimer.current = setTimeout(() => setHudPct(null), autoHideMs);
    }
  }

  useEffect(() => {
    return () => {
      if (hudTimer.current) clearTimeout(hudTimer.current);
    };
  }, []);

  // Web DOM multi-touch pinch + Safari gesture + trackpad ctrl-wheel + double-tap
  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host || typeof host.addEventListener !== "function") return;

    type PinchSession = {
      scrollEl: HTMLElement;
      contentEl: HTMLElement;
      startZoom: number;
      lastZoom: number;
      startDist: number;
      startVx: number;
      startVy: number;
      lastVx: number;
      lastVy: number;
      cx: number;
      cy: number;
      source: "touch" | "gesture" | "wheel";
    };

    let session: PinchSession | null = null;
    let wheelCommitTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTap: { time: number; x: number; y: number } | null = null;
    let singleStart: { x: number; y: number; moved: boolean } | null = null;

    const startSession = (
      clientX: number,
      clientY: number,
      startDist: number,
      source: PinchSession["source"],
    ): PinchSession | null => {
      const scrollEl = findScrollable(host);
      const contentEl = scrollEl?.firstElementChild as HTMLElement | null;
      if (!scrollEl || !contentEl) return null;
      const rect = scrollEl.getBoundingClientRect();
      const vx = clientX - rect.left;
      const vy = clientY - rect.top;
      const cx = scrollEl.scrollLeft + vx;
      const cy = scrollEl.scrollTop + vy;
      return {
        scrollEl,
        contentEl,
        startZoom: zoomRef.current,
        lastZoom: zoomRef.current,
        startDist,
        startVx: vx,
        startVy: vy,
        lastVx: vx,
        lastVy: vy,
        cx,
        cy,
        source,
      };
    };

    const applyLivePreview = (s: PinchSession, nextZoom: number, curVx = s.startVx, curVy = s.startVy) => {
      s.lastZoom = nextZoom;
      s.lastVx = curVx;
      s.lastVy = curVy;
      const liveScale = nextZoom / s.startZoom;
      const dx = curVx - s.startVx;
      const dy = curVy - s.startVy;
      s.contentEl.style.transformOrigin = `${s.cx.toFixed(1)}px ${s.cy.toFixed(1)}px`;
      s.contentEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${liveScale.toFixed(4)})`;
      s.contentEl.style.willChange = "transform";
      showHud(nextZoom);
    };

    const commitSession = (s: PinchSession) => {
      const finalZoom = snapZoom(clampZoom(s.lastZoom, s.source === "touch" ? 1 : MIN_ZOOM, MAX_ZOOM));
      const ratio = finalZoom / s.startZoom;
      const pad = topPadRef.current;
      const targetLeft = Math.max(0, s.cx * ratio - s.lastVx);
      const targetTop = Math.max(0, Math.max(0, s.cy - pad) * ratio + pad - s.lastVy);

      s.contentEl.style.transform = "";
      s.contentEl.style.transformOrigin = "";
      s.contentEl.style.willChange = "";

      if (Math.abs(finalZoom - s.startZoom) > 0.005) {
        onZoomRef.current(finalZoom);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            s.scrollEl.scrollLeft = targetLeft;
            s.scrollEl.scrollTop = targetTop;
          });
        });
      }
      showHud(finalZoom, 650);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        lastTap = null;
        singleStart = null;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY) || 1;
        const mx = (t1.clientX + t2.clientX) / 2;
        const my = (t1.clientY + t2.clientY) / 2;
        session = startSession(mx, my, dist, "touch");
      } else if (e.touches.length === 1) {
        singleStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        singleStart = null;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY) || 1;
        const mx = (t1.clientX + t2.clientX) / 2;
        const my = (t1.clientY + t2.clientY) / 2;
        if (!session || session.source !== "touch") {
          session = startSession(mx, my, dist, "touch");
          if (!session) return;
        }
        const rect = session.scrollEl.getBoundingClientRect();
        const nextZoom = clampZoom(session.startZoom * (dist / session.startDist), 0.9, MAX_ZOOM);
        applyLivePreview(session, nextZoom, mx - rect.left, my - rect.top);
      } else if (e.touches.length === 1 && singleStart && !singleStart.moved) {
        if (Math.hypot(e.touches[0].clientX - singleStart.x, e.touches[0].clientY - singleStart.y) > 10) {
          singleStart.moved = true;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (session && session.source === "touch" && e.touches.length < 2) {
        const s = session;
        session = null;
        singleStart = null;
        commitSession(s);
        return;
      }

      // Double-tap on slide to toggle 100% <-> 185% zoom (ignoring scroll flicks & buttons)
      const wasCleanTap = singleStart && !singleStart.moved;
      singleStart = null;
      if (
        wasCleanTap &&
        allowDoubleTapRef.current &&
        e.touches.length === 0 &&
        e.changedTouches.length === 1 &&
        !isInteractiveTarget(e.target)
      ) {
        const t = e.changedTouches[0];
        const now = Date.now();
        if (lastTap && now - lastTap.time < 290 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 32) {
          lastTap = null;
          e.preventDefault();
          const s = startSession(t.clientX, t.clientY, 1, "touch");
          if (s) {
            s.lastZoom = zoomRef.current > 1.1 ? 1 : DOUBLE_TAP_ZOOM;
            commitSession(s);
          }
        } else {
          lastTap = { time: now, x: t.clientX, y: t.clientY };
        }
      } else if (!wasCleanTap) {
        lastTap = null;
      }
    };

    // Desktop double-click on slide background to toggle zoom
    const onDblClick = (e: MouseEvent) => {
      if (!allowDoubleTapRef.current || isInteractiveTarget(e.target)) return;
      const s = startSession(e.clientX, e.clientY, 1, "wheel");
      if (!s) return;
      s.lastZoom = zoomRef.current > 1.1 ? 1 : DOUBLE_TAP_ZOOM;
      commitSession(s);
    };

    // Mac / Windows Chrome, Edge, Firefox trackpad pinch (ctrlKey + wheel)
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (session && session.source !== "wheel") return;
      if (!session) {
        session = startSession(e.clientX, e.clientY, 1, "wheel");
        if (!session) return;
      }
      // Smooth exponential zoom matching macOS Preview trackpad sensitivity
      const delta = Math.max(-60, Math.min(60, e.deltaY));
      const nextZoom = clampZoom(session.lastZoom * Math.exp(-delta * 0.0085), MIN_ZOOM, MAX_ZOOM);
      applyLivePreview(session, nextZoom);

      if (wheelCommitTimer) clearTimeout(wheelCommitTimer);
      wheelCommitTimer = setTimeout(() => {
        if (session && session.source === "wheel") {
          const s = session;
          session = null;
          commitSession(s);
        }
      }, 130);
    };

    // macOS / iPadOS Safari trackpad gesture events (ignored if touch pinch already active)
    type SafariGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };
    const onGestureStart = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      if (session && session.source === "touch") return;
      const rect = host.getBoundingClientRect();
      const cx = typeof e.clientX === "number" && e.clientX > 0 ? e.clientX : rect.left + rect.width / 2;
      const cy = typeof e.clientY === "number" && e.clientY > 0 ? e.clientY : rect.top + rect.height / 2;
      session = startSession(cx, cy, 1, "gesture");
    };

    const onGestureChange = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      if (!session || session.source !== "gesture") return;
      const scale = typeof e.scale === "number" && e.scale > 0 ? e.scale : 1;
      const nextZoom = clampZoom(session.startZoom * scale, MIN_ZOOM, MAX_ZOOM);
      applyLivePreview(session, nextZoom);
    };

    const onGestureEnd = (ev: Event) => {
      ev.preventDefault();
      if (session && session.source === "gesture") {
        const s = session;
        session = null;
        commitSession(s);
      }
    };

    host.addEventListener("touchstart", onTouchStart, { passive: false });
    host.addEventListener("touchmove", onTouchMove, { passive: false });
    host.addEventListener("touchend", onTouchEnd, { passive: false });
    host.addEventListener("touchcancel", onTouchEnd, { passive: false });
    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("dblclick", onDblClick);
    host.addEventListener("gesturestart", onGestureStart, { passive: false } as AddEventListenerOptions);
    host.addEventListener("gesturechange", onGestureChange, { passive: false } as AddEventListenerOptions);
    host.addEventListener("gestureend", onGestureEnd, { passive: false } as AddEventListenerOptions);

    return () => {
      if (wheelCommitTimer) clearTimeout(wheelCommitTimer);
      host.removeEventListener("touchstart", onTouchStart);
      host.removeEventListener("touchmove", onTouchMove);
      host.removeEventListener("touchend", onTouchEnd);
      host.removeEventListener("touchcancel", onTouchEnd);
      host.removeEventListener("wheel", onWheel);
      host.removeEventListener("dblclick", onDblClick);
      host.removeEventListener("gesturestart", onGestureStart);
      host.removeEventListener("gesturechange", onGestureChange);
      host.removeEventListener("gestureend", onGestureEnd);
    };
  }, [enabled]);

  // Native iOS / Android 2-finger pinch + double-tap handler
  const handleNativeTouchStart = (e: GestureResponderEvent) => {
    if (Platform.OS === "web" || !enabled) return;
    const touches = e.nativeEvent.touches;
    if (touches.length === 2) {
      const dist = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) || 1;
      nativePinch.current = { startDist: dist, startZoom: zoomRef.current };
      nativeLastTap.current = null;
    } else if (touches.length === 1 && allowDoubleTapRef.current) {
      const now = Date.now();
      const x = touches[0].pageX;
      const y = touches[0].pageY;
      const prev = nativeLastTap.current;
      if (prev && now - prev.time < 280 && Math.hypot(x - prev.x, y - prev.y) < 32) {
        nativeLastTap.current = null;
        const next = zoomRef.current > 1.1 ? 1 : DOUBLE_TAP_ZOOM;
        onZoomRef.current(next);
        showHud(next, 650);
      } else {
        nativeLastTap.current = { time: now, x, y };
      }
    }
  };

  const handleNativeTouchMove = (e: GestureResponderEvent) => {
    if (Platform.OS === "web" || !enabled) return;
    const touches = e.nativeEvent.touches;
    if (touches.length === 2) {
      const dist = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) || 1;
      if (!nativePinch.current) {
        nativePinch.current = { startDist: dist, startZoom: zoomRef.current };
        return;
      }
      const next = clampZoom(nativePinch.current.startZoom * (dist / nativePinch.current.startDist), 1, MAX_ZOOM);
      onZoomRef.current(next);
      showHud(next);
    }
  };

  const handleNativeTouchEnd = (e: GestureResponderEvent) => {
    if (Platform.OS === "web" || !enabled) return;
    if (nativePinch.current && e.nativeEvent.touches.length < 2) {
      nativePinch.current = null;
      const snapped = snapZoom(zoomRef.current);
      if (snapped !== zoomRef.current) onZoomRef.current(snapped);
      showHud(snapped, 650);
    }
  };

  return (
    <View
      ref={hostRef}
      style={styles.fill}
      onTouchStart={Platform.OS !== "web" ? handleNativeTouchStart : undefined}
      onTouchMove={Platform.OS !== "web" ? handleNativeTouchMove : undefined}
      onTouchEnd={Platform.OS !== "web" ? handleNativeTouchEnd : undefined}
      onTouchCancel={Platform.OS !== "web" ? handleNativeTouchEnd : undefined}
    >
      {children}

      {hudPct !== null && (
        <View pointerEvents="none" style={[styles.hud, { top: topPad + 14 }]}>
          <View style={[styles.hudPill, { backgroundColor: c.isDark ? "rgba(24,24,27,0.88)" : "rgba(24,24,27,0.80)" }]}>
            <T v="caption" color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 12.5 }}>
              {hudPct}%
            </T>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, position: "relative" },
  hud: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 50,
  },
  hudPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
});
