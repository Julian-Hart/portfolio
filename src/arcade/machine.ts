// The arcade "motherboard": owns the screen canvas, the scene stack, input,
// sound and settings. It knows nothing about Three.js or React; the 3D
// cabinet just shows its canvas as a texture.

import { AudioEngine, type SfxName } from "./audio";
import { C, Gfx } from "./gfx";
import { loadSettings, saveSettings, type Settings } from "./store";

export type Action = "up" | "down" | "left" | "right" | "a" | "b" | "start";

export interface Scene {
  /** Short id that the React overlay uses to choose hints and controls. */
  readonly id: string;
  enter?(): void;
  leave?(): void;
  resize?(): void;
  update(dt: number): void;
  render(g: Gfx): void;
  action?(a: Action, repeat: boolean): void;
  pointer?(x: number, y: number, kind: "move" | "down"): void;
  wheel?(dy: number): void;
  typed?(ch: string): void;
  /** True when the pointer is over something clickable (for the cursor). */
  hot?(x: number, y: number): boolean;
  /** Called when the player walks away from the cabinet mid-game. */
  pause?(): void;
}

export interface ArcadeState {
  sceneId: string;
  settings: Settings;
}

type Listener = () => void;

export class Arcade {
  readonly canvas: HTMLCanvasElement;
  g!: Gfx;
  w = 0;
  h = 0;
  t = 0;
  settings: Settings;
  readonly audio = new AudioEngine();
  readonly held = new Set<Action>();
  /** Bumped every time the canvas size changes (the texture watches it). */
  sizeVersion = 0;

  private stack: Scene[] = [];
  private listeners = new Set<Listener>();
  private exitListeners = new Set<Listener>();
  private toastText = "";
  private toastTime = 0;
  private wipe = 0;
  private state: ArcadeState;

  constructor(makeRoot: (m: Arcade) => Scene) {
    this.canvas = document.createElement("canvas");
    this.settings = loadSettings();
    this.audio.configure(this.settings);
    this.setSize(512, 384);
    this.stack = [makeRoot(this)];
    this.state = this.snapshot();
    this.stack[0].enter?.();
  }

  // ---- size -------------------------------------------------------------

  setSize(w: number, h: number) {
    w = Math.round(w);
    h = Math.round(h);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.g = new Gfx(this.canvas, w, h);
    this.sizeVersion++;
    this.sinceDraw = Infinity;
    for (const s of this.stack) s.resize?.();
  }

  // ---- scenes -----------------------------------------------------------

  get top(): Scene {
    return this.stack[this.stack.length - 1];
  }

  get depth() {
    return this.stack.length;
  }

  push(scene: Scene) {
    this.top.leave?.();
    this.stack.push(scene);
    scene.enter?.();
    this.wipe = 0.16;
    this.changed();
  }

  pop() {
    if (this.stack.length <= 1) {
      this.requestExit();
      return;
    }
    this.stack.pop()?.leave?.();
    this.top.enter?.();
    this.wipe = 0.16;
    this.changed();
  }

  /** Swap the whole stack for a new root scene. */
  reset(scene: Scene) {
    for (const s of this.stack) s.leave?.();
    this.stack = [scene];
    scene.enter?.();
    this.wipe = 0.2;
    this.changed();
  }

  replace(scene: Scene) {
    this.stack.pop()?.leave?.();
    this.stack.push(scene);
    scene.enter?.();
    this.wipe = 0.16;
    this.changed();
  }

  // ---- input ------------------------------------------------------------

  press(a: Action, repeat = false) {
    this.audio.unlock();
    if (!repeat) this.held.add(a);
    this.top.action?.(a, repeat);
    this.sinceDraw = Infinity; // show the response on the very next frame
  }

  release(a: Action) {
    this.held.delete(a);
  }

  releaseAll() {
    this.held.clear();
  }

  pointer(x: number, y: number, kind: "move" | "down") {
    if (kind === "down") this.audio.unlock();
    this.top.pointer?.(x, y, kind);
  }

  wheel(dy: number) {
    this.top.wheel?.(dy);
  }

  hot(x: number, y: number) {
    return this.top.hot?.(x, y) ?? false;
  }

  pause() {
    this.releaseAll();
    this.top.pause?.();
  }

  typed(ch: string) {
    this.top.typed?.(ch);
  }

  // ---- output -----------------------------------------------------------

  sfx(name: SfxName) {
    this.audio.play(name);
  }

  toast(text: string) {
    this.toastText = text;
    this.toastTime = 1.8;
  }

  openLink(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  download(url: string, fileName: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.audio.configure(this.settings);
    this.changed();
  }

  // ---- frame ------------------------------------------------------------

  /** Bumped every time the screen is redrawn; the 3D texture only re-uploads when it changes. */
  version = 0;
  /** How many times a second the screen is redrawn. The simulation still steps every frame. */
  renderHz = 30;
  private sinceDraw = Infinity;
  private raf = 0;

  /** Runs the machine on its own animation loop, independent of the 3D renderer. */
  start() {
    if (this.raf) return;
    let last = 0;
    const loop = (now: number) => {
      this.step(last ? (now - last) / 1000 : 0);
      last = now;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Advance the simulation, and redraw the screen if it is due. */
  step(dt: number) {
    dt = Math.min(dt, 1 / 20);
    this.t += dt;
    this.top.update(dt);
    if (this.wipe > 0) this.wipe -= dt;
    if (this.toastTime > 0) this.toastTime -= dt;
    this.sinceDraw += dt;
    if (this.sinceDraw >= 1 / this.renderHz - 0.004) {
      this.sinceDraw = 0;
      this.draw();
    }
  }

  /** Step and draw unconditionally (used by tests and benchmarks). */
  frame(dt: number) {
    this.step(dt);
    this.draw();
  }

  private draw() {
    this.top.render(this.g);
    this.version++;

    const g = this.g;
    if (this.wipe > 0) {
      const k = Math.max(0, this.wipe / 0.16);
      for (let y = 0; y < this.h; y += 4) {
        if ((y / 4) % 2 === 0) g.rect(0, y, this.w * k, 2, C.bg);
        else g.rect(this.w * (1 - k), y, this.w * k, 2, C.bg);
      }
    }
    if (this.toastTime > 0) {
      const tw = g.textWidth(this.toastText) + 16;
      const x = (this.w - tw) / 2;
      const y = this.h - 34;
      g.rect(x, y, tw, 18, C.bg);
      g.frame(x, y, tw, 18, C.white);
      g.text(this.toastText, this.w / 2, y + 5, C.white, { align: "center" });
    }
  }

  // ---- React glue -------------------------------------------------------

  private snapshot(): ArcadeState {
    return { sceneId: this.top?.id ?? "", settings: this.settings };
  }

  changed() {
    this.sinceDraw = Infinity;
    this.state = this.snapshot();
    for (const l of this.listeners) l();
  }

  getState = () => this.state;

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  onExit(fn: Listener) {
    this.exitListeners.add(fn);
    return () => {
      this.exitListeners.delete(fn);
    };
  }

  requestExit() {
    for (const l of this.exitListeners) l();
  }
}
