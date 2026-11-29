// Low-level pixel drawing for the arcade screen.
// Text uses "Press Start 2P", but each glyph is pre-rendered once into a
// thresholded atlas so every letter lands on hard pixel edges (no blur).

// Monochrome palette, darkest to brightest.
export const C = {
  black: "#000000",
  bg: "#0a0a0a",
  bg2: "#141414",
  panel: "#222222",
  dark: "#333333",
  dim: "#585858",
  gray: "#8a8a8a",
  light: "#c2c2c2",
  white: "#f0f0f0",
} as const;

export const GLYPH = 8;
const FIRST = 32;
const LAST = 126;
const FONT = '"Press Start 2P"';

let baseAtlas: HTMLCanvasElement | null = null;
const tinted = new Map<string, HTMLCanvasElement>();

/** Call after the web font finishes loading so the atlas uses real glyphs. */
export function resetGlyphCache() {
  baseAtlas = null;
  tinted.clear();
}

function buildBaseAtlas(): HTMLCanvasElement {
  const count = LAST - FIRST + 1;
  const cnv = document.createElement("canvas");
  cnv.width = count * GLYPH;
  cnv.height = GLYPH;
  const ctx = cnv.getContext("2d")!;
  ctx.font = `${GLYPH}px ${FONT}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#fff";
  for (let i = 0; i < count; i++) {
    ctx.fillText(String.fromCharCode(FIRST + i), i * GLYPH, 0);
  }
  // Snap anti-aliased edges to fully on / fully off.
  const img = ctx.getImageData(0, 0, cnv.width, cnv.height);
  const d = img.data;
  for (let p = 3; p < d.length; p += 4) {
    const on = d[p] > 100;
    d[p - 3] = d[p - 2] = d[p - 1] = 255;
    d[p] = on ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  return cnv;
}

function atlasFor(color: string): HTMLCanvasElement {
  let a = tinted.get(color);
  if (a) return a;
  if (!baseAtlas) baseAtlas = buildBaseAtlas();
  a = document.createElement("canvas");
  a.width = baseAtlas.width;
  a.height = baseAtlas.height;
  const ctx = a.getContext("2d")!;
  ctx.drawImage(baseAtlas, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, a.width, a.height);
  tinted.set(color, a);
  return a;
}

export type Align = "left" | "center" | "right";

export interface TextOpts {
  scale?: number;
  align?: Align;
  shadow?: string;
}

export class Gfx {
  readonly ctx: CanvasRenderingContext2D;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly w: number,
    readonly h: number,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
  }

  clear(color: string = C.bg) {
    this.ctx.globalAlpha = 1;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  frame(x: number, y: number, w: number, h: number, color: string, t = 1) {
    this.rect(x, y, w, t, color);
    this.rect(x, y + h - t, w, t, color);
    this.rect(x, y, t, h, color);
    this.rect(x + w - t, y, t, h, color);
  }

  alpha(a: number) {
    this.ctx.globalAlpha = a;
  }

  textWidth(s: string, scale = 1) {
    return s.length * GLYPH * scale;
  }

  text(s: string, x: number, y: number, color: string = C.white, opts: TextOpts = {}) {
    const scale = opts.scale ?? 1;
    const width = this.textWidth(s, scale);
    let px = Math.round(x);
    if (opts.align === "center") px = Math.round(x - width / 2);
    else if (opts.align === "right") px = Math.round(x - width);
    const py = Math.round(y);
    if (opts.shadow) this.drawGlyphs(s, px + scale, py + scale, opts.shadow, scale);
    this.drawGlyphs(s, px, py, color, scale);
    return width;
  }

  private drawGlyphs(s: string, x: number, y: number, color: string, scale: number) {
    const atlas = atlasFor(color);
    const size = GLYPH * scale;
    for (let i = 0; i < s.length; i++) {
      let code = s.charCodeAt(i);
      if (code === 32) continue;
      if (code < FIRST || code > LAST) code = 63; // "?"
      const sx = (code - FIRST) * GLYPH;
      this.ctx.drawImage(atlas, sx, 0, GLYPH, GLYPH, x + i * size, y, size, size);
    }
  }

  image(img: CanvasImageSource, x: number, y: number, scale = 1) {
    const w = (img as HTMLCanvasElement).width * scale;
    const h = (img as HTMLCanvasElement).height * scale;
    this.ctx.drawImage(img, Math.round(x), Math.round(y), w, h);
  }
}

/** Word-wrap to a fixed number of monospace columns. */
export function wrap(text: string, cols: number): string[] {
  const out: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  for (let word of words) {
    while (word.length > cols) {
      if (line) {
        out.push(line);
        line = "";
      }
      out.push(word.slice(0, cols));
      word = word.slice(cols);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= cols) line += " " + word;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

export function truncate(s: string, cols: number) {
  return s.length <= cols ? s : s.slice(0, Math.max(0, cols - 2)) + "..";
}

/** Build a sprite canvas from rows of palette characters ("." = clear). */
export function sprite(rows: string[], palette: Record<string, string>): HTMLCanvasElement {
  const cnv = document.createElement("canvas");
  cnv.width = rows[0].length;
  cnv.height = rows.length;
  const ctx = cnv.getContext("2d")!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x]];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  return cnv;
}

/** A solid-white copy of a sprite, used for hit flashes. */
export function whiteOut(src: HTMLCanvasElement): HTMLCanvasElement {
  const cnv = document.createElement("canvas");
  cnv.width = src.width;
  cnv.height = src.height;
  const ctx = cnv.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cnv.width, cnv.height);
  return cnv;
}
