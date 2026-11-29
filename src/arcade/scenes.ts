// Title screen, boot sequence, main menu and high-score table.

import { PROFILE } from "../data/resume";
import { C, Gfx } from "./gfx";
import { FOOTER_H, Starfield, blink, drawFooter, drawHeader } from "./fx";
import type { Action, Arcade, Scene } from "./machine";
import { loadScores } from "./store";
import {
  aboutPage, contactPage, experienceList, projectList, resumePage, settingsPage, skillsPage,
} from "./pages";
import { GameScene } from "./game";

const ordinal = (n: number) => `${n}${n === 1 ? "ST" : n === 2 ? "ND" : n === 3 ? "RD" : "TH"}`;

export function hiScore() {
  return loadScores()[0]?.score ?? 0;
}

export function drawScoreTable(g: Gfx, top: number, t: number, highlight = -1) {
  const scores = loadScores();
  const rowH = Math.min(16, Math.floor((g.h - top - FOOTER_H - 8) / 10));
  const tableW = 4 * 8 + 16 + 7 * 8 + 16 + 3 * 8;
  const x0 = Math.round((g.w - tableW) / 2);
  scores.forEach((s, i) => {
    const y = top + i * rowH;
    const mark = i === highlight;
    if (mark && blink(t, 3)) g.rect(x0 - 6, y - 3, tableW + 12, 14, C.white);
    const col = mark && blink(t, 3) ? C.black : i < 3 ? C.white : C.light;
    g.text(ordinal(i + 1).padStart(4), x0, y, mark ? col : i < 3 ? C.white : C.gray);
    g.text(String(s.score).padStart(7), x0 + 48, y, col);
    g.text(s.name, x0 + 48 + 56 + 16, y, col);
  });
}

// ---- Title screen ------------------------------------------------------------

export class AttractScene implements Scene {
  readonly id = "attract";
  private stars = new Starfield(70);
  private clock = 0;

  constructor(private m: Arcade) {}

  enter() {
    this.m.audio.playMusic(null);
  }

  update(dt: number) {
    this.clock += dt;
    this.stars.update(dt, 0.6);
  }

  private start() {
    this.m.audio.unlock();
    this.m.sfx("start");
    this.m.reset(new BootScene(this.m));
  }

  action(a: Action, repeat: boolean) {
    if (repeat) return;
    if (a === "a" || a === "start") this.start();
    else if (a === "b") this.m.requestExit();
  }

  pointer(_x: number, _y: number, kind: "move" | "down") {
    if (kind === "down") this.start();
  }

  hot() {
    return true;
  }

  render(g: Gfx) {
    const m = this.m;
    g.clear(C.bg);
    this.stars.render(g);

    const showScores = this.clock % 16 > 10;
    if (showScores) {
      g.text("HIGH SCORES", g.w / 2, 36, C.white, { align: "center", scale: 2 });
      drawScoreTable(g, 70, m.t);
    } else {
      const name = PROFILE.name.toUpperCase();
      if (g.w >= 420) {
        const scale = Math.min(4, Math.floor((g.w - 40) / (name.length * 8)));
        g.text(name, g.w / 2, g.h * 0.26, C.white, { align: "center", scale, shadow: C.dark });
      } else {
        const [first, last] = name.split(" ");
        const scale = Math.max(2, Math.min(4, Math.floor((g.w - 30) / (first.length * 8))));
        g.text(first, g.w / 2, g.h * 0.2, C.white, { align: "center", scale, shadow: C.dark });
        g.text(last, g.w / 2, g.h * 0.2 + scale * 10, C.white, { align: "center", scale, shadow: C.dark });
      }
      g.text(PROFILE.title.toUpperCase(), g.w / 2, g.h * 0.46, C.light, { align: "center" });
      g.text("UCONN CS '27", g.w / 2, g.h * 0.46 + 14, C.dim, { align: "center" });
    }

    if (blink(m.t, 1.2)) {
      const y = showScores ? g.h - 30 : g.h * 0.68;
      g.text("PRESS START", g.w / 2, y, C.white, { align: "center" });
    }
  }
}

// ---- Boot sequence ---------------------------------------------------------

const BOOT_LINES = [
  ["JH-BIOS V2.7  (C) 2026 J. HART", C.dim],
  ["CPU ....... ALGORITHMS & THEORY", C.light],
  ["RAM ....... 640K OK", C.light],
  ["VIDEO ..... MONOCHROME", C.light],
  ["LOADING PLAYER 1 ....... OK", C.white],
  ["", C.white],
  ["READY.", C.white],
] as const;

export class BootScene implements Scene {
  readonly id = "boot";
  private time = 0;
  private shown = 0;

  constructor(private m: Arcade) {}

  update(dt: number) {
    this.time += dt;
    const target = Math.min(BOOT_LINES.length, Math.floor((this.time - 0.2) / 0.2) + 1);
    if (target > this.shown) {
      this.shown = target;
      this.m.sfx("tick");
    }
    if (this.time > 0.2 + BOOT_LINES.length * 0.2 + 0.5) this.finish();
  }

  private finish() {
    this.m.reset(new MenuScene(this.m));
  }

  action(_a: Action, repeat: boolean) {
    if (!repeat) this.finish();
  }

  pointer(_x: number, _y: number, kind: "move" | "down") {
    if (kind === "down") this.finish();
  }

  render(g: Gfx) {
    g.clear(C.bg);
    const lh = 14;
    const x = Math.max(8, Math.round((g.w - 31 * 8) / 2));
    const y0 = Math.round(g.h / 2 - (BOOT_LINES.length * lh) / 2);
    for (let i = 0; i < this.shown; i++) {
      const [text, color] = BOOT_LINES[i];
      g.text(text, x, y0 + i * lh, color);
    }
    const done = this.shown >= BOOT_LINES.length;
    if (blink(this.time, 4)) g.rect(x + (done ? 7 * 8 : 0), y0 + (done ? this.shown - 1 : this.shown) * lh, 8, 8, C.white);
  }
}

// ---- Main menu -------------------------------------------------------------

interface Item {
  label: string;
  run: () => void;
}

export class MenuScene implements Scene {
  readonly id = "menu";
  private index = 0;
  private items: Item[];
  private stars = new Starfield(40);

  constructor(private m: Arcade) {
    this.items = [
      { label: "PLAY: BUG BLASTER", run: () => m.push(new GameScene(m)) },
      { label: "ABOUT", run: () => m.push(aboutPage(m)) },
      { label: "EXPERIENCE", run: () => m.push(experienceList(m)) },
      { label: "PROJECTS", run: () => m.push(projectList(m)) },
      { label: "SKILLS", run: () => m.push(skillsPage(m)) },
      { label: "RESUME", run: () => m.push(resumePage(m)) },
      { label: "CONTACT", run: () => m.push(contactPage(m)) },
      { label: "HIGH SCORES", run: () => m.push(new ScoresScene(m)) },
      { label: "SETTINGS", run: () => m.push(settingsPage(m)) },
    ];
  }

  enter() {
    this.m.audio.playMusic("menu");
  }

  private geometry() {
    const g = this.m.g;
    const top = g.w >= 420 ? 62 : 58;
    const avail = g.h - top - FOOTER_H - 20;
    const n = this.items.length;
    const scale = g.w >= 420 && avail / n >= 24 ? 2 : 1;
    const rowH = scale === 2 ? Math.min(30, Math.floor(avail / n)) : Math.max(13, Math.min(26, Math.floor(avail / n)));
    const width = Math.max(...this.items.map((i) => i.label.length)) * 8 * scale + 20 + 8 * scale;
    const x = Math.round((g.w - width) / 2);
    return { top, rowH, x, width, scale };
  }

  update(dt: number) {
    this.stars.update(dt, 0.3);
  }

  action(a: Action) {
    const m = this.m;
    if (a === "up" || a === "down") {
      this.index = (this.index + (a === "up" ? -1 : 1) + this.items.length) % this.items.length;
      m.sfx("move");
    } else if (a === "a" || a === "start" || a === "right") {
      m.sfx("select");
      this.items[this.index].run();
    } else if (a === "b") {
      m.sfx("back");
      m.requestExit();
    }
  }

  private itemAt(x: number, y: number) {
    const { top, rowH, x: x0, width } = this.geometry();
    if (x < x0 - 10 || x > x0 + width + 10) return -1;
    const i = Math.floor((y - top + 4) / rowH);
    return i >= 0 && i < this.items.length ? i : -1;
  }

  hot(x: number, y: number) {
    return this.itemAt(x, y) >= 0;
  }

  pointer(x: number, y: number, kind: "move" | "down") {
    const i = this.itemAt(x, y);
    if (i < 0) return;
    if (i !== this.index) {
      this.index = i;
      if (kind === "move") this.m.sfx("move");
    }
    if (kind === "down") {
      this.m.sfx("select");
      this.items[i].run();
    }
  }

  render(g: Gfx) {
    const m = this.m;
    g.clear(C.bg);
    this.stars.render(g);

    g.text("JULIAN HART", g.w / 2, 12, C.white, { align: "center", scale: 2, shadow: C.dark });
    g.text(g.w >= 420 ? "SELECT YOUR MODE" : "SELECT MODE", g.w / 2, 38, C.dim, { align: "center" });

    const { top, rowH, x, width, scale } = this.geometry();
    const boxH = 8 * scale + 8;
    this.items.forEach((item, i) => {
      const y = top + i * rowH;
      const sel = i === this.index;
      if (sel) {
        g.rect(x - 6, y - 4, width + 12, boxH, C.white);
        if (blink(m.t, 2)) g.text(">", x + 2, y, C.black, { scale });
      }
      g.text(item.label, x + 20 + 8 * (scale - 1), y, sel ? C.black : C.light, { scale });
    });

    drawFooter(g, "");
    g.text(`HI ${hiScore()}`, g.w - 12, g.h - 10, C.gray, { align: "right" });
  }
}

// ---- High scores ---------------------------------------------------------------

export class ScoresScene implements Scene {
  readonly id = "scores";
  constructor(
    private m: Arcade,
    private highlight = -1,
  ) {}

  update() {}

  action(a: Action, repeat: boolean) {
    if (repeat) return;
    if (a === "b" || a === "a" || a === "start") {
      this.m.sfx("back");
      this.m.pop();
    }
  }

  pointer(_x: number, _y: number, kind: "move" | "down") {
    if (kind === "down") this.action("b", false);
  }

  render(g: Gfx) {
    g.clear(C.bg);
    drawHeader(g, "HIGH SCORES", "BUG BLASTER");
    g.text("RANK   SCORE  NAME", g.w / 2, 42, C.dim, { align: "center" });
    drawScoreTable(g, 60, this.m.t, this.highlight);
    drawFooter(g, "B BACK");
  }
}
