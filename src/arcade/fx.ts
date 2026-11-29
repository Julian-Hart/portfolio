// Shared backgrounds and chrome for the arcade screens.

import { C, Gfx } from "./gfx";

interface Star {
  x: number;
  y: number;
  z: number;
}

const STAR_COLORS = [C.dark, C.dim, C.gray, C.light];

export class Starfield {
  private stars: Star[] = [];
  constructor(count = 90) {
    for (let i = 0; i < count; i++) this.stars.push({ x: Math.random(), y: Math.random(), z: Math.random() });
  }
  update(dt: number, speed = 1) {
    for (const s of this.stars) {
      s.y += dt * speed * (0.02 + s.z * 0.12);
      if (s.y > 1) {
        s.y -= 1;
        s.x = Math.random();
      }
    }
  }
  render(g: Gfx, x0 = 0, w = g.w) {
    for (const s of this.stars) {
      const col = STAR_COLORS[Math.floor(s.z * STAR_COLORS.length)];
      const size = s.z > 0.9 ? 2 : 1;
      g.rect(x0 + s.x * w, s.y * g.h, size, size, col);
    }
  }
}

export const HEADER_H = 30;
export const FOOTER_H = 14;

/** Page title bar. */
export function drawHeader(g: Gfx, title: string, right?: string) {
  const big = g.textWidth(title, 2) + 24 < g.w - (right ? g.textWidth(right) + 10 : 0);
  if (big) g.text(title, 12, 8, C.white, { scale: 2 });
  else g.text(title, 12, 11, C.white);
  if (right) g.text(right, g.w - 10, 12, C.gray, { align: "right" });
  g.rect(12, HEADER_H - 3, g.w - 24, 1, C.dim);
}

export function drawFooter(g: Gfx, hint: string) {
  const y = g.h - FOOTER_H;
  g.rect(12, y, g.w - 24, 1, C.dark);
  const fits = g.textWidth(hint) <= g.w - 8;
  g.text(fits ? hint : hint.split("  ")[0], g.w / 2, y + 4, C.dim, { align: "center" });
}

export function blink(t: number, rate = 2) {
  return Math.floor(t * rate) % 2 === 0;
}
