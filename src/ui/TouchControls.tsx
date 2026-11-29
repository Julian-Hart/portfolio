// On-screen arcade controls for touch devices: D-pad, A/B and START.

import { useEffect, useRef, type MouseEvent, type PointerEvent as RPointerEvent } from "react";
import type { Action, Arcade } from "../arcade/machine";

function useHoldButton(arcade: Arcade, action: Action) {
  const timers = useRef<{ delay?: number; repeat?: number }>({});
  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.repeat);
    arcade.release(action);
  };
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: RPointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      arcade.press(action);
      navigator.vibrate?.(8);
      // auto-repeat for scrolling through menus
      if (action === "up" || action === "down" || action === "left" || action === "right") {
        timers.current.delay = window.setTimeout(() => {
          timers.current.repeat = window.setInterval(() => arcade.press(action, true), 90);
        }, 380);
      }
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };
}

function Btn({ arcade, action, className, label, aria }: { arcade: Arcade; action: Action; className: string; label: string; aria: string }) {
  const handlers = useHoldButton(arcade, action);
  return (
    <button type="button" className={className} aria-label={aria} {...handlers}>
      {label}
    </button>
  );
}

export function TouchControls({ arcade }: { arcade: Arcade }) {
  return (
    <div className="touch-controls" aria-label="Arcade controls">
      <div className="dpad">
        <Btn arcade={arcade} action="up" className="dpad-btn up" label="▲" aria="Up" />
        <Btn arcade={arcade} action="left" className="dpad-btn left" label="◀" aria="Left" />
        <Btn arcade={arcade} action="right" className="dpad-btn right" label="▶" aria="Right" />
        <Btn arcade={arcade} action="down" className="dpad-btn down" label="▼" aria="Down" />
        <span className="dpad-center" />
      </div>
      <div className="mid-buttons">
        <Btn arcade={arcade} action="start" className="pill" label="START" aria="Start" />
      </div>
      <div className="ab">
        <Btn arcade={arcade} action="b" className="round b" label="B" aria="B: back" />
        <Btn arcade={arcade} action="a" className="round a" label="A" aria="A: select or fire" />
      </div>
    </div>
  );
}
