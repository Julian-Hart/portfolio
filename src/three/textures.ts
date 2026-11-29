// Every texture on the cabinet is painted on a canvas at startup: no image files.

import * as THREE from "three";

const FONT = '"Press Start 2P"';

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function toTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Backlit marquee: dark pixel lettering on a warm-white light box. */
export function marqueeTexture(title: string, subtitle: string) {
  const [c, ctx] = canvas(1024, 320);
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, "#d9d9d9");
  g.addColorStop(0.5, "#f2f2f2");
  g.addColorStop(1, "#cfcfcf");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 320);
  // uneven backlight, like tubes behind the plastic
  const glow = ctx.createRadialGradient(512, 160, 40, 512, 160, 560);
  glow.addColorStop(0, "rgba(255,255,255,0.35)");
  glow.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 320);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#111111";
  ctx.font = `${title.length > 11 ? 64 : 72}px ${FONT}`;
  ctx.fillText(title, 512, 140);
  ctx.fillStyle = "#4a4a4a";
  ctx.font = `22px ${FONT}`;
  ctx.fillText(subtitle, 512, 222);
  // thin rules
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(120, 260, 784, 4);
  ctx.fillRect(120, 56, 784, 4);
  return toTexture(c);
}

export function controlPanelTexture() {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = "#1b1b1b";
  ctx.fillRect(0, 0, 512, 256);
  // fine brushed texture
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.02})`;
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3a3a3a";
  ctx.beginPath();
  ctx.arc(130, 110, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#6f6f6f";
  ctx.fillText("1P", 130, 190);
  ctx.fillText("A", 302, 160);
  ctx.fillText("B", 370, 160);
  ctx.fillText("START", 448, 60);
  ctx.strokeStyle = "#2c2c2c";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);
  return toTexture(c);
}

/** Plain service door on the lower front. */
export function doorTexture() {
  const [c, ctx] = canvas(256, 320);
  ctx.fillStyle = "#1e1e1e";
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = "#3a3a3a";
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 308);
  // lock
  ctx.fillStyle = "#4a4a4a";
  ctx.beginPath();
  ctx.arc(128, 250, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#151515";
  ctx.fillRect(126, 242, 4, 16);
  return toTexture(c);
}
