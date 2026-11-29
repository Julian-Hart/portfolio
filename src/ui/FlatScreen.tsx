// Phone / narrow-window view: once the camera reaches the cabinet, the arcade
// screen is shown flat and full-width so the pixel text stays readable.

import { useEffect, useRef } from "react";
import type { Arcade } from "../arcade/machine";

export function FlatScreen({ arcade, crt }: { arcade: Arcade; crt: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  // Mount the arcade's own canvas and size its resolution to the space we have.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const cnv = arcade.canvas;
    el.appendChild(cnv);
    const fit = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const logicalW = rect.width < 340 ? 240 : rect.width > 560 ? 320 : 256;
      const scale = rect.width / logicalW;
      const logicalH = Math.max(200, Math.floor(rect.height / scale));
      arcade.setSize(logicalW, logicalH);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cnv.remove();
    };
  }, [arcade]);

  // Tap to select, drag to scroll.
  useEffect(() => {
    const cnv = arcade.canvas;
    let start: { x: number; y: number; lastY: number; moved: boolean; id: number } | null = null;
    const toCanvas = (e: PointerEvent) => {
      const r = cnv.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * arcade.w, ((e.clientY - r.top) / r.height) * arcade.h] as const;
    };
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY, lastY: e.clientY, moved: false, id: e.pointerId };
      cnv.setPointerCapture(e.pointerId);
      const [x, y] = toCanvas(e);
      arcade.pointer(x, y, "move");
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) {
        if (e.pointerType === "mouse") {
          const [x, y] = toCanvas(e);
          arcade.pointer(x, y, "move");
          cnv.style.cursor = arcade.hot(x, y) ? "pointer" : "";
        }
        return;
      }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) start.moved = true;
      if (start.moved) {
        const scale = cnv.getBoundingClientRect().height / arcade.h;
        arcade.wheel(((start.lastY - e.clientY) / scale) / 0.6);
      }
      start.lastY = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (start && !start.moved && e.pointerId === start.id) {
        const [x, y] = toCanvas(e);
        arcade.pointer(x, y, "down");
      }
      start = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      arcade.wheel(e.deltaY);
    };
    cnv.addEventListener("pointerdown", down);
    cnv.addEventListener("pointermove", move);
    cnv.addEventListener("pointerup", up);
    cnv.addEventListener("pointercancel", () => (start = null));
    cnv.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cnv.removeEventListener("pointerdown", down);
      cnv.removeEventListener("pointermove", move);
      cnv.removeEventListener("pointerup", up);
      cnv.removeEventListener("wheel", wheel);
    };
  }, [arcade]);

  return (
    <div className={`flat-screen ${crt ? "crt" : ""}`}>
      <div className="flat-bezel">
        <div className="flat-canvas" ref={host} />
      </div>
    </div>
  );
}
