// A scrollable "document" screen: wrapped text, bullets, and selectable rows.
// Used by About, Experience, Projects, Skills, Resume, Contact and Settings.

import { C, GLYPH, Gfx, wrap as wrapLines } from "./gfx";
import { FOOTER_H, HEADER_H, blink, drawFooter, drawHeader } from "./fx";
import type { Action, Arcade, Scene } from "./machine";

export interface Span {
  t: string;
  c?: string;
}

export interface Selectable {
  run: () => void;
  /** Optional left/right handler (e.g. toggles in Settings). */
  nudge?: (dir: -1 | 1) => void;
}

export interface DocLine {
  spans: Span[];
  scale?: number;
  center?: boolean;
  /** Extra pixels below this line. */
  gap?: number;
  /** Indent in characters. */
  indent?: number;
  /** Draws a small square marker in this color before the line. */
  bullet?: string;
  /** Draws a framed button around the line in this color. */
  boxed?: string;
  sel?: Selectable;
}

export interface DocOptions {
  id: string;
  title: string | (() => string);
  right?: () => string;
  hint?: string;
  build: (cols: number) => DocLine[];
  /** Page-level left/right (e.g. previous / next job). */
  nudge?: (dir: -1 | 1) => void;
}

interface Placed {
  line: DocLine;
  y: number;
  h: number;
}

const PAD_X = 12;
const LINE_GAP = 4;

export class DocPage implements Scene {
  readonly id: string;
  private placed: Placed[] = [];
  private sels: Selectable[] = [];
  private selIndex = 0;
  private scroll = 0;
  private target = 0;
  private contentH = 0;

  constructor(
    private m: Arcade,
    private opts: DocOptions,
  ) {
    this.id = opts.id;
    this.layout();
  }

  private get top() {
    return HEADER_H + 8;
  }
  private get viewH() {
    return this.m.h - FOOTER_H - 6 - this.top;
  }
  private get maxScroll() {
    return Math.max(0, this.contentH - this.viewH);
  }

  cols() {
    return Math.floor((this.m.w - PAD_X * 2 - 6) / GLYPH);
  }

  /** Rebuild lines (after resize or when labels change). */
  layout() {
    const lines = this.opts.build(this.cols());
    this.placed = [];
    this.sels = [];
    let y = 0;
    for (const line of lines) {
      const h = GLYPH * (line.scale ?? 1);
      this.placed.push({ line, y, h });
      y += h + LINE_GAP + (line.gap ?? 0);
      if (line.sel && !this.sels.includes(line.sel)) this.sels.push(line.sel);
    }
    this.contentH = y;
    this.selIndex = Math.min(this.selIndex, Math.max(0, this.sels.length - 1));
    this.target = Math.min(this.target, this.maxScroll);
    this.scroll = Math.min(this.scroll, this.maxScroll);
  }

  resize() {
    this.layout();
  }

  refresh() {
    this.layout();
  }

  update(dt: number) {
    this.scroll += (this.target - this.scroll) * Math.min(1, dt * 14);
    if (Math.abs(this.target - this.scroll) < 0.3) this.scroll = this.target;
  }

  private scrollBy(dy: number) {
    this.target = Math.max(0, Math.min(this.maxScroll, this.target + dy));
  }

  private ensureVisible(i: number) {
    const sel = this.sels[i];
    const rows = this.placed.filter((p) => p.line.sel === sel);
    if (!rows.length) return;
    const top = rows[0].y - 4;
    const bottom = rows[rows.length - 1].y + rows[rows.length - 1].h + 6;
    if (top < this.target) this.target = Math.max(0, top);
    else if (bottom > this.target + this.viewH) this.target = Math.min(this.maxScroll, bottom - this.viewH);
  }

  action(a: Action, repeat: boolean) {
    const m = this.m;
    if (a === "up" || a === "down") {
      const dir = a === "up" ? -1 : 1;
      const next = this.selIndex + dir;
      if (this.sels.length && next >= 0 && next < this.sels.length) {
        this.selIndex = next;
        this.ensureVisible(next);
        m.sfx("move");
      } else {
        this.scrollBy(dir * 28);
      }
    } else if (a === "left" || a === "right") {
      if (repeat) return;
      const dir = a === "left" ? -1 : 1;
      const sel = this.sels[this.selIndex];
      if (sel?.nudge) sel.nudge(dir);
      else if (this.opts.nudge) this.opts.nudge(dir);
    } else if (a === "a" || a === "start") {
      if (repeat) return;
      const sel = this.sels[this.selIndex];
      if (sel) {
        m.sfx("select");
        sel.run();
      }
    } else if (a === "b") {
      if (repeat) return;
      m.sfx("back");
      m.pop();
    }
  }

  private lineAt(x: number, y: number): Placed | undefined {
    if (y < this.top || y > this.top + this.viewH || x < 0 || x > this.m.w) return;
    const cy = y - this.top + this.scroll;
    return this.placed.find((p) => cy >= p.y - 2 && cy < p.y + p.h + LINE_GAP);
  }

  hot(x: number, y: number) {
    return !!this.lineAt(x, y)?.line.sel;
  }

  pointer(x: number, y: number, kind: "move" | "down") {
    const p = this.lineAt(x, y);
    if (!p?.line.sel) return;
    const i = this.sels.indexOf(p.line.sel);
    if (i !== this.selIndex) {
      this.selIndex = i;
      if (kind === "move") this.m.sfx("move");
    }
    if (kind === "down") {
      this.m.sfx("select");
      p.line.sel.run();
    }
  }

  wheel(dy: number) {
    this.scrollBy(dy * 0.6);
  }

  render(g: Gfx) {
    const m = this.m;
    g.clear(C.bg);
    const title = typeof this.opts.title === "function" ? this.opts.title() : this.opts.title;
    drawHeader(g, title, this.opts.right?.());

    const ctx = g.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.top - 4, g.w, this.viewH + 8);
    ctx.clip();

    const selected = this.sels[this.selIndex];
    const scroll = Math.round(this.scroll);
    for (const p of this.placed) {
      const y = this.top + p.y - scroll;
      if (y + p.h < this.top - 6 || y > this.top + this.viewH + 6) continue;
      const line = p.line;
      const isSel = !!line.sel && line.sel === selected;
      if (line.boxed) {
        const bx = PAD_X;
        const bw = g.w - PAD_X * 2 - 6;
        if (isSel) g.rect(bx, y - 7, bw, p.h + 14, C.white);
        else g.frame(bx, y - 7, bw, p.h + 14, line.boxed, 2);
      } else if (isSel) {
        // selected rows are drawn inverted: light bar, dark text
        g.rect(4, y - 2, g.w - 14, p.h + LINE_GAP, C.white);
      }
      const scale = line.scale ?? 1;
      let x = PAD_X + (line.indent ?? 0) * GLYPH;
      if (line.bullet) g.rect(x - GLYPH * 1.5 + 2, y + 2, 4, 4, line.bullet);
      const width = line.spans.reduce((n, s) => n + s.t.length, 0) * GLYPH * scale;
      if (line.center) x = Math.round((g.w - width) / 2);
      for (const span of line.spans) {
        const col = isSel ? C.black : span.c ?? C.white;
        x += g.text(span.t, x, y, col, { scale });
      }
    }
    ctx.restore();

    // Scroll bar
    if (this.maxScroll > 0) {
      const trackX = g.w - 6;
      g.rect(trackX, this.top, 2, this.viewH, C.dark);
      const thumbH = Math.max(12, (this.viewH * this.viewH) / this.contentH);
      const thumbY = this.top + (this.scroll / this.maxScroll) * (this.viewH - thumbH);
      g.rect(trackX - 1, thumbY, 4, thumbH, C.light);
      if (this.scroll < this.maxScroll - 1 && blink(m.t, 2)) {
        g.text("v", g.w - 18, this.top + this.viewH - 8, C.gray);
      }
    }

    drawFooter(g, this.opts.hint ?? (this.sels.length ? "A SELECT  B BACK" : "UP/DOWN SCROLL  B BACK"));
  }
}

// ---- line helpers ---------------------------------------------------------

export const blank = (gap = 0): DocLine => ({ spans: [{ t: "" }], gap });

export function para(text: string, cols: number, color: string = C.light, indent = 0, gap = 6): DocLine[] {
  const rows = wrapLines(text, cols - indent);
  return rows.map((t, i) => ({ spans: [{ t, c: color }], indent, gap: i === rows.length - 1 ? gap : 0 }));
}

export function bulleted(text: string, cols: number, bulletColor: string = C.gray, color: string = C.light): DocLine[] {
  const rows = wrapLines(text, cols - 2);
  return rows.map((t, i) => ({
    spans: [{ t, c: color }],
    indent: 2,
    bullet: i === 0 ? bulletColor : undefined,
    gap: i === rows.length - 1 ? 6 : 0,
  }));
}

export function heading(text: string, color: string = C.white, gap = 4): DocLine {
  return { spans: [{ t: text.toUpperCase(), c: color }], gap };
}
