import { useEffect } from "react";
import type { Action, Arcade } from "../arcade/machine";

// The A and B keys match the A/B labels on the screen and the cabinet.
const KEYMAP: Record<string, Action> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyA: "a",
  Enter: "a",
  NumpadEnter: "a",
  Space: "a",
  KeyZ: "a",
  KeyB: "b",
  Escape: "b",
  Backspace: "b",
  KeyX: "b",
  KeyP: "start",
};

/** Keyboard → arcade actions. Only active while the player is at the machine. */
export function useKeyboard(arcade: Arcade | null, zoomed: boolean, onZoomIn: () => void) {
  useEffect(() => {
    if (!arcade) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      // A button reached by Tab keeps its own Enter/Space. One that only has
      // focus because it was clicked gives the keys back to the arcade.
      if (target && (target.tagName === "BUTTON" || target.tagName === "A")) {
        if (target.matches(":focus-visible") && (e.code === "Enter" || e.code === "Space")) return;
        target.blur();
      }

      if (!zoomed) {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          arcade.audio.unlock();
          onZoomIn();
        }
        return;
      }

      // Initials entry takes letters and digits as typing
      if (arcade.top.id === "name-entry" && /^(Key[A-Z]|Digit[0-9])$/.test(e.code) && e.code !== "KeyP") {
        e.preventDefault();
        if (!e.repeat) arcade.typed(e.key);
        return;
      }
      const action = KEYMAP[e.code];
      if (!action) return;
      e.preventDefault();
      arcade.press(action, e.repeat);
    };
    const onUp = (e: KeyboardEvent) => {
      const action = KEYMAP[e.code];
      if (action) arcade.release(action);
    };
    const onBlur = () => arcade.releaseAll();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [arcade, zoomed, onZoomIn]);
}
