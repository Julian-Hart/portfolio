// BUG BLASTER: a small vertical shooter that runs on the cabinet screen.
// Clear waves of bugs, grab power-ups, and beat the Legacy Code boss every 5th wave.

import { C, Gfx, sprite, whiteOut } from "./gfx";
import { Starfield, blink } from "./fx";
import type { Action, Arcade, Scene } from "./machine";
import { addScore, loadScores, qualifies } from "./store";
import { ScoresScene } from "./scenes";

// ---- sprites ------------------------------------------------------------------

type Sprites = ReturnType<typeof buildSprites>;
let SPR: Sprites | null = null;

function buildSprites() {
  const shipRows = (flame: string) => [
    "......w......",
    ".....wcw.....",
    ".....cbc.....",
    "....ccbcc....",
    "....cbbbc....",
    ".m..ccccc..m.",
    ".m.cccmccc.m.",
    "mmccmmmmmccmm",
    "mcc..mmm..ccm",
    `m....${flame}.${flame}....m`,
    `.....${flame}.${flame}.....`,
  ];
  const shipPal = { w: C.white, c: C.light, b: C.dim, m: C.gray, y: C.white, o: C.light };
  const beetlePal = { p: C.light, r: C.gray, k: C.dark, w: C.white, l: C.dim };
  const mothPal = { c: C.light, w: C.white, p: C.gray };
  const spiderPal = { y: C.white, r: C.black, k: C.dark, l: C.gray };

  const beetle = [
    sprite(
      ["...p...p...", "....p.p....", "..l.ppp.l..", "...rrkrr...", "l.rrkkkrr.l", ".rrwrkrwrr.",
        "l.rrrkrrr.l", ".rrkrkrkrr.", "..rrrkrrr..", "...l...l..."],
      beetlePal,
    ),
    sprite(
      ["...p...p...", "....p.p....", ".l..ppp..l.", "...rrkrr...", ".lrrkkkrrl.", ".rrwrkrwrr.",
        ".lrrrkrrrl.", ".rrkrkrkrr.", "l.rrrkrrr.l", "..........."],
      beetlePal,
    ),
  ];
  const moth = [
    sprite(
      ["c.........c", "cc...p...cc", "ccc.ppp.ccc", "cwcc.p.ccwc", "ccccpppcccc", ".ccc.p.ccc.",
        "..c.ppp.c..", ".....p.....", "....p.p...."],
      mothPal,
    ),
    sprite(
      ["...........", "....p.p....", ".c..ppp..c.", "ccc..p..ccc", "cwccpppccwc", "cccc.p.cccc",
        ".cc.ppp.cc.", ".....p.....", "....p.p...."],
      mothPal,
    ),
  ];
  const spider = [
    sprite(
      ["l...........l", ".l..yyyyy..l.", "..l.yyyyy.l..", "lllyyryryylll", "...yyyyyyy...",
        "lllyykkkyylll", "..l.yyyyy.l..", ".l...yyy...l.", "l.....y.....l", "............."],
      spiderPal,
    ),
    sprite(
      [".............", "l...yyyyy...l", ".l..yyyyy..l.", "lllyyryryylll", "...yyyyyyy...",
        "lllyykkkyylll", ".l..yyyyy..l.", "l....yyy....l", "......y......", "............."],
      spiderPal,
    ),
  ];
  return {
    ship: [sprite(shipRows("y"), shipPal), sprite(shipRows("o"), shipPal)],
    life: sprite(["..c..", ".ccc.", "mcmcm", "m...m"], { c: C.light, m: C.gray }),
    beetle,
    moth,
    spider,
    beetleW: beetle.map(whiteOut),
    mothW: moth.map(whiteOut),
    spiderW: spider.map(whiteOut),
  };
}

// ---- entities -------------------------------------------------------------

type EType = "beetle" | "moth" | "spider" | "boss";

interface Enemy {
  type: EType;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  t: number;
  x0: number;
  phase: number;
  amp: number;
  vx: number;
  vy: number;
  state: number;
  timer: number;
  targetY: number;
  flash: number;
  dead: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  enemy: boolean;
  dead: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

type PowerKind = "P" | "S" | "1";
interface Power {
  x: number;
  y: number;
  kind: PowerKind;
  dead: boolean;
}

interface Spawn {
  at: number;
  type: EType;
  x: number;
  /** Shared by a group so its members follow one snaking path. */
  phase?: number;
  amp?: number;
}

const SIZES: Record<EType, [number, number]> = {
  beetle: [22, 20],
  moth: [22, 18],
  spider: [26, 20],
  boss: [72, 46],
};

const POINTS: Record<EType, number> = { beetle: 100, moth: 150, spider: 300, boss: 5000 };
const POWER_COLORS: Record<PowerKind, string> = { P: C.light, S: C.light, "1": C.white };

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---- scene ----------------------------------------------------------------

export class GameScene implements Scene {
  readonly id = "game";
  private stars = new Starfield(80);

  // playfield rectangle (in screen pixels)
  private px = 0;
  private pw = 0;
  private ph = 0;
  private sideHud = false;

  private time = 0;
  private score = 0;
  private hi = 0;
  private lives = 3;
  private nextLifeAt = 20000;
  private wave = 0;
  private power = 1;
  private shield = false;

  private player = { x: 0, y: 0, alive: true, respawn: 0, invuln: 0, cooldown: 0 };
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private powers: Power[] = [];
  private spawns: Spawn[] = [];
  private waveTime = 0;

  private banner = "";
  private banner2 = "";
  private bannerTime = 0;
  private shake = 0;
  private gameOver = 0;
  private paused = false;
  private pauseIndex = 0;

  constructor(private m: Arcade) {
    if (!SPR) SPR = buildSprites();
    this.hi = loadScores()[0]?.score ?? 0;
    this.resize();
    this.player.x = this.pw / 2;
    this.player.y = this.ph - 30;
  }

  enter() {
    this.m.audio.playMusic("game");
  }

  leave() {
    this.m.audio.playMusic(null);
  }

  resize() {
    const { w, h } = this.m;
    this.sideHud = w >= 420;
    this.pw = this.sideHud ? Math.min(272, w - 200) : w;
    this.px = Math.round((w - this.pw) / 2);
    this.ph = h;
    this.player.x = Math.min(this.player.x, this.pw - 12);
    this.player.y = Math.min(this.player.y || this.ph - 30, this.ph - 14);
    if (this.wave === 0) this.startBanner("PLAYER 1", "READY!", 1.6);
  }

  pause() {
    if (!this.gameOver) this.paused = true;
  }

  private startBanner(a: string, b: string, time: number) {
    this.banner = a;
    this.banner2 = b;
    this.bannerTime = time;
  }

  // ---- input ----

  action(a: Action, repeat: boolean) {
    if (repeat) return;
    const m = this.m;
    if (this.gameOver) {
      if (this.gameOver > 1.4 && (a === "a" || a === "start" || a === "b")) this.finish();
      return;
    }
    if (this.paused) {
      if (a === "up" || a === "down") {
        this.pauseIndex = 1 - this.pauseIndex;
        m.sfx("move");
      } else if (a === "a" || a === "start") {
        m.sfx("select");
        if (this.pauseIndex === 0) this.paused = false;
        else m.pop();
      } else if (a === "b") {
        m.sfx("back");
        this.paused = false;
      }
      return;
    }
    if (a === "b" || a === "start") {
      this.paused = true;
      this.pauseIndex = 0;
      m.sfx("back");
    }
  }

  pointer(x: number, y: number, kind: "move" | "down") {
    if (!this.paused || kind !== "down") return;
    const i = this.pauseItemAt(x, y);
    if (i === 0) this.paused = false;
    else if (i === 1) this.m.pop();
  }

  private pauseItemAt(x: number, y: number) {
    const cx = this.px + this.pw / 2;
    if (Math.abs(x - cx) > 60) return -1;
    const top = this.ph / 2;
    if (y >= top - 4 && y < top + 10) return 0;
    if (y >= top + 14 && y < top + 28) return 1;
    return -1;
  }

  hot(x: number, y: number) {
    return this.paused && this.pauseItemAt(x, y) >= 0;
  }

  // ---- simulation ----

  update(dt: number) {
    this.stars.update(dt, this.paused ? 0 : 3);
    if (this.paused) return;
    this.time += dt;
    if (this.bannerTime > 0) this.bannerTime -= dt;
    this.shake = Math.max(0, this.shake - dt * 20);

    if (this.gameOver) {
      this.gameOver += dt;
      if (this.gameOver > 4) this.finish();
      this.updateParticles(dt);
      return;
    }

    // waves
    if (this.wave === 0 && this.bannerTime <= 0) this.nextWave();
    if (this.wave > 0) {
      this.waveTime += dt;
      while (this.spawns.length && this.spawns[0].at <= this.waveTime) this.spawn(this.spawns.shift()!);
      if (!this.spawns.length && !this.enemies.length && this.bannerTime <= 0) this.nextWave();
    }

    this.updatePlayer(dt);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.updateBullets(dt);
    this.updatePowers(dt);
    this.collide();
    this.updateParticles(dt);

    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.powers = this.powers.filter((p) => !p.dead);
  }

  private nextWave() {
    this.wave++;
    this.waveTime = 0;
    const n = this.wave;
    this.spawns = [];
    if (n % 5 === 0) {
      this.spawns.push({ at: 2.2, type: "boss", x: this.pw / 2 });
      this.startBanner("WARNING!", "LEGACY CODE APPROACHING", 2.2);
      this.m.sfx("error");
    } else {
      this.startBanner(`WAVE ${n}`, n === 1 ? "SQUASH THE BUGS" : "", 1.4);
      this.m.sfx("wave");
      let t = 1.6;
      const groups = Math.min(8, 3 + Math.floor(n / 2));
      for (let g = 0; g < groups; g++) {
        const r = Math.random();
        const type: EType = n >= 3 && r < 0.22 ? "spider" : n >= 2 && r < 0.55 ? "moth" : "beetle";
        if (type === "beetle") {
          const amp = rand(30, Math.min(70, this.pw * 0.3));
          const x = rand(amp + 14, this.pw - amp - 14);
          const phase = rand(0, Math.PI * 2);
          const count = 5 + (n > 6 ? 1 : 0);
          for (let i = 0; i < count; i++) this.spawns.push({ at: t + i * 0.32, type, x, phase, amp });
          t += count * 0.32;
        } else if (type === "moth") {
          const count = 2 + Math.min(2, Math.floor(n / 3));
          for (let i = 0; i < count; i++) {
            this.spawns.push({ at: t + i * 0.35, type, x: (i % 2 ? 0.75 : 0.25) * this.pw + rand(-20, 20) });
          }
          t += count * 0.35;
        } else {
          const count = n > 6 ? 2 : 1;
          for (let i = 0; i < count; i++) this.spawns.push({ at: t + i * 0.5, type, x: rand(0.2, 0.8) * this.pw });
          t += count * 0.5;
        }
        t += Math.max(0.5, 1.3 - n * 0.06);
      }
    }
  }

  private spawn(s: Spawn) {
    const [w, h] = SIZES[s.type];
    const n = this.wave;
    const bossCount = Math.floor(n / 5);
    const hp = s.type === "boss" ? 50 + bossCount * 25 : s.type === "spider" ? 3 + Math.floor(n / 6) : 1;
    this.enemies.push({
      type: s.type,
      x: s.x,
      y: -h,
      w,
      h,
      hp,
      maxHp: hp,
      t: 0,
      x0: s.x,
      phase: s.phase ?? rand(0, Math.PI * 2),
      amp: s.amp ?? rand(24, 52),
      vx: Math.random() < 0.5 ? -1 : 1,
      vy: 0,
      state: 0,
      timer: rand(0.4, 1.2),
      targetY: s.type === "spider" ? rand(24, 80) : rand(40, Math.min(120, this.ph * 0.35)),
      flash: 0,
      dead: false,
    });
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    const held = this.m.held;
    if (!p.alive) {
      p.respawn -= dt;
      if (p.respawn <= 0 && this.lives > 0) {
        p.alive = true;
        p.invuln = 2.2;
        p.x = this.pw / 2;
        p.y = this.ph - 30;
      }
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt);
    const speed = 130;
    let dx = 0;
    let dy = 0;
    if (held.has("left")) dx -= 1;
    if (held.has("right")) dx += 1;
    if (held.has("up")) dy -= 1;
    if (held.has("down")) dy += 1;
    if (dx && dy) {
      dx *= 0.7071;
      dy *= 0.7071;
    }
    p.x = Math.max(12, Math.min(this.pw - 12, p.x + dx * speed * dt));
    p.y = Math.max(this.ph * 0.45, Math.min(this.ph - 14, p.y + dy * speed * dt));

    p.cooldown -= dt;
    if (held.has("a") && p.cooldown <= 0) {
      p.cooldown = this.power >= 3 ? 0.12 : 0.15;
      const shots: [number, number][] =
        this.power === 1 ? [[0, 0]] : this.power === 2 ? [[-6, 0], [6, 0]] : [[0, 0], [-8, -50], [8, 50]];
      for (const [ox, vx] of shots) {
        this.bullets.push({ x: p.x + ox, y: p.y - 12, vx, vy: -340, enemy: false, dead: false });
      }
      this.m.sfx("shoot");
    }
  }

  private enemyShoot(e: Enemy, aimed: boolean, speed: number, angleOffset = 0) {
    let vx = 0;
    let vy = speed;
    if (aimed && this.player.alive) {
      const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x) + angleOffset;
      vx = Math.cos(ang) * speed;
      vy = Math.sin(ang) * speed;
    } else if (angleOffset) {
      vx = Math.sin(angleOffset) * speed;
      vy = Math.cos(angleOffset) * speed;
    }
    this.bullets.push({ x: e.x, y: e.y + e.h / 2, vx, vy, enemy: true, dead: false });
  }

  private updateEnemy(e: Enemy, dt: number) {
    const n = this.wave;
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    const bulletSpeed = 80 + n * 4;
    switch (e.type) {
      case "beetle": {
        e.y += (32 + n * 2.5) * dt;
        e.x = e.x0 + Math.sin(e.t * 1.8 + e.phase) * e.amp;
        e.x = Math.max(12, Math.min(this.pw - 12, e.x));
        if (n >= 4 && Math.random() < dt * Math.min(0.3, 0.06 * (n - 3))) this.enemyShoot(e, false, bulletSpeed);
        break;
      }
      case "moth": {
        if (e.state === 0) {
          e.y += (e.targetY - e.y) * Math.min(1, dt * 2.2);
          if (Math.abs(e.targetY - e.y) < 2) e.state = 1;
        } else if (e.state === 1) {
          e.timer -= dt;
          e.x += Math.sin(e.t * 6) * 10 * dt;
          if (e.timer <= 0) {
            e.state = 2;
            e.vx = Math.max(-70, Math.min(70, (this.player.x - e.x) * 0.8));
            e.vy = 60;
          }
        } else {
          e.vy = Math.min(240 + n * 6, e.vy + 260 * dt);
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
        break;
      }
      case "spider": {
        if (e.state === 0) {
          e.y += (e.targetY - e.y) * Math.min(1, dt * 2);
          if (Math.abs(e.targetY - e.y) < 2) {
            e.state = 1;
            e.timer = rand(0.6, 1.4);
          }
        } else {
          e.x += e.vx * (32 + n * 2) * dt;
          if (e.x < 14 || e.x > this.pw - 14) e.vx *= -1;
          e.x = Math.max(14, Math.min(this.pw - 14, e.x));
          e.timer -= dt;
          if (e.timer <= 0) {
            e.timer = Math.max(0.7, 2.2 - n * 0.08);
            this.enemyShoot(e, true, bulletSpeed);
            if (n >= 7) this.enemyShoot(e, true, bulletSpeed, 0.25);
          }
          if (e.t > 13) e.y += 40 * dt; // gives up and leaves
        }
        break;
      }
      case "boss": {
        if (e.state === 0) {
          e.y += (52 - e.y) * Math.min(1, dt * 1.2);
          if (Math.abs(52 - e.y) < 1) {
            e.state = 1;
            e.timer = 1.2;
          }
        } else {
          e.x = this.pw / 2 + Math.sin(e.t * 0.7) * (this.pw / 2 - 44);
          e.timer -= dt;
          if (e.timer <= 0) {
            const rage = e.hp < e.maxHp * 0.4;
            const pattern = e.state % 3;
            if (pattern === 0) {
              const count = rage ? 9 : 7;
              for (let i = 0; i < count; i++) this.enemyShoot(e, false, 90, (i - (count - 1) / 2) * 0.22);
            } else if (pattern === 1) {
              for (let i = -1; i <= 1; i++) this.enemyShoot(e, true, 120, i * 0.12);
            } else {
              this.spawn({ at: 0, type: "beetle", x: e.x - 30 });
              this.spawn({ at: 0, type: "beetle", x: e.x + 30 });
              this.enemies[this.enemies.length - 1].y = this.enemies[this.enemies.length - 2].y = e.y;
            }
            e.state++;
            e.timer = rage ? 0.9 : 1.4;
          }
        }
        break;
      }
    }
    if (e.y > this.ph + 20 || e.x < -30 || e.x > this.pw + 30) e.dead = true;
  }

  private updateBullets(dt: number) {
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -8 || b.y > this.ph + 8 || b.x < -8 || b.x > this.pw + 8) b.dead = true;
    }
  }

  private updatePowers(dt: number) {
    for (const p of this.powers) {
      p.y += 38 * dt;
      if (p.y > this.ph + 8) p.dead = true;
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) {
      p.y -= 18 * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
  }

  private burst(x: number, y: number, colors: string[], count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.3, speed);
      const life = rand(0.3, 0.75);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  private addScore(points: number, x: number, y: number, color: string = C.white) {
    this.score += points;
    this.popups.push({ x, y, text: String(points), life: 0.8, color });
    if (this.score >= this.nextLifeAt) {
      this.nextLifeAt += 20000;
      this.lives = Math.min(6, this.lives + 1);
      this.m.sfx("power");
      this.popups.push({ x: this.player.x, y: this.player.y - 12, text: "1UP!", life: 1.2, color: C.white });
    }
  }

  private collide() {
    const p = this.player;
    // player bullets vs enemies
    for (const b of this.bullets) {
      if (b.enemy || b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || e.y < -2) continue;
        if (Math.abs(b.x - e.x) < e.w / 2 + 1 && Math.abs(b.y - e.y) < e.h / 2 + 3) {
          b.dead = true;
          e.hp--;
          e.flash = 0.06;
          if (e.hp <= 0) this.kill(e);
          else this.m.sfx("hit");
          break;
        }
      }
    }
    if (!p.alive) return;
    // power-ups
    for (const pw of this.powers) {
      if (Math.abs(pw.x - p.x) < 15 && Math.abs(pw.y - p.y) < 15) {
        pw.dead = true;
        this.m.sfx("power");
        if (pw.kind === "P") {
          this.power = Math.min(3, this.power + 1);
          this.popups.push({ x: p.x, y: p.y - 12, text: this.power === 3 ? "MAX!" : "POWER UP", life: 1, color: C.light });
        } else if (pw.kind === "S") {
          this.shield = true;
          this.popups.push({ x: p.x, y: p.y - 12, text: "SHIELD", life: 1, color: C.light });
        } else {
          this.lives = Math.min(6, this.lives + 1);
          this.popups.push({ x: p.x, y: p.y - 12, text: "1UP!", life: 1, color: C.white });
        }
      }
    }
    if (p.invuln > 0) return;
    // enemy bullets / bodies vs player (small hitbox)
    for (const b of this.bullets) {
      if (!b.enemy || b.dead) continue;
      if (Math.abs(b.x - p.x) < 6 && Math.abs(b.y - (p.y + 2)) < 6) {
        b.dead = true;
        this.hurt();
        return;
      }
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.abs(e.x - p.x) < e.w / 2 + 4 && Math.abs(e.y - p.y) < e.h / 2 + 4) {
        if (e.type !== "boss") this.kill(e, false);
        this.hurt();
        return;
      }
    }
  }

  private kill(e: Enemy, award = true) {
    e.dead = true;
    const colors =
      e.type === "beetle" ? [C.gray, C.light, C.white] : e.type === "moth" ? [C.light, C.gray, C.white] : [C.white, C.light, C.white];
    if (e.type === "boss") {
      this.burst(e.x, e.y, [C.gray, C.gray, C.white, C.white, C.light], 90, 160);
      this.shake = 8;
      this.m.sfx("bigExplode");
      this.bullets = this.bullets.filter((b) => !b.enemy);
      this.powers.push({ x: e.x, y: e.y, kind: "1", dead: false });
      this.powers.push({ x: e.x - 16, y: e.y, kind: "P", dead: false });
      this.startBanner("LEGACY CODE", "REFACTORED!", 2);
    } else {
      this.burst(e.x, e.y, colors, 14, 90);
      this.shake = Math.max(this.shake, 1.5);
      this.m.sfx("explode");
      const r = Math.random();
      const pChance = e.type === "spider" ? 0.25 : 0.06;
      if (award) {
        if (r < pChance && this.power < 3) this.powers.push({ x: e.x, y: e.y, kind: "P", dead: false });
        else if (r < pChance + 0.03) this.powers.push({ x: e.x, y: e.y, kind: "S", dead: false });
        else if (r < pChance + 0.037) this.powers.push({ x: e.x, y: e.y, kind: "1", dead: false });
      }
    }
    if (!award) return;
    let pts = POINTS[e.type] + (e.type === "boss" ? this.wave * 200 : 0);
    if (e.type === "moth" && e.state === 2) pts = 250;
    this.addScore(pts, e.x, e.y, e.type === "boss" ? C.white : C.white);
  }

  private hurt() {
    const p = this.player;
    if (this.shield) {
      this.shield = false;
      p.invuln = 1.2;
      this.m.sfx("hit");
      this.burst(p.x, p.y, [C.light, C.white], 16, 70);
      return;
    }
    this.burst(p.x, p.y, [C.light, C.gray, C.white, C.white], 40, 120);
    this.shake = 6;
    this.m.sfx("hurt");
    p.alive = false;
    p.respawn = 1.2;
    this.lives--;
    this.power = Math.max(1, this.power - 1);
    if (this.lives <= 0) {
      this.gameOver = 0.001;
      this.m.audio.playMusic(null);
      this.m.sfx("gameover");
    }
  }

  private finish() {
    const m = this.m;
    if (qualifies(this.score)) m.replace(new NameEntryScene(m, this.score));
    else m.replace(new ScoresScene(m));
  }

  // ---- rendering ----

  render(g: Gfx) {
    const S = SPR!;
    const m = this.m;
    g.clear(C.bg);

    const ctx = g.ctx;
    ctx.save();
    const sx = this.shake ? rand(-this.shake, this.shake) : 0;
    const sy = this.shake ? rand(-this.shake, this.shake) : 0;
    ctx.translate(Math.round(this.px + sx), Math.round(sy));
    ctx.beginPath();
    ctx.rect(0, 0, this.pw, this.ph);
    ctx.clip();
    g.rect(0, 0, this.pw, this.ph, C.bg);
    this.stars.render(g, 0, this.pw);

    const frame = Math.floor(this.time * 6) % 2;

    for (const pw of this.powers) {
      const col = POWER_COLORS[pw.kind];
      g.rect(pw.x - 8, pw.y - 8, 17, 17, blink(this.time, 6) ? col : C.white);
      g.rect(pw.x - 6, pw.y - 6, 13, 13, C.bg);
      g.text(pw.kind, pw.x - 4, pw.y - 4, col);
    }

    for (const e of this.enemies) {
      if (e.type === "boss") {
        this.drawBoss(g, e);
        continue;
      }
      const set = e.flash > 0 ? S[`${e.type}W` as "beetleW" | "mothW" | "spiderW"] : S[e.type];
      const img = set[frame];
      g.image(img, e.x - img.width, e.y - img.height, 2);
    }

    for (const b of this.bullets) {
      if (b.enemy) {
        g.rect(b.x - 3, b.y - 3, 6, 6, blink(this.time, 10) ? C.gray : C.light);
        g.rect(b.x - 1, b.y - 1, 2, 2, C.white);
      } else {
        g.rect(b.x - 2, b.y - 6, 4, 12, C.light);
        g.rect(b.x - 1, b.y - 6, 2, 4, C.white);
      }
    }

    const p = this.player;
    if (p.alive && (p.invuln <= 0 || blink(this.time, 12))) {
      const img = S.ship[frame];
      g.image(img, p.x - img.width, p.y - img.height, 2);
      if (this.shield) {
        g.alpha(0.5 + 0.3 * Math.sin(this.time * 10));
        g.frame(p.x - 17, p.y - 15, 35, 31, C.light, 2);
        g.alpha(1);
      }
    }

    for (const pt of this.particles) {
      g.alpha(Math.max(0, pt.life / pt.max));
      g.rect(pt.x - 1, pt.y - 1, 3, 3, pt.color);
    }
    g.alpha(1);
    for (const pop of this.popups) g.text(pop.text, pop.x, pop.y, pop.color, { align: "center" });

    // banners
    const cx = this.pw / 2;
    if (this.bannerTime > 0 && !this.gameOver) {
      g.text(this.banner, cx, this.ph * 0.4, C.white, {
        align: "center",
        scale: 2,
        shadow: C.dark,
      });
      if (this.banner2) g.text(this.banner2, cx, this.ph * 0.4 + 22, C.light, { align: "center" });
    }
    const boss = this.enemies.find((e) => e.type === "boss");
    if (boss) {
      const bw = this.pw - 40;
      g.rect(20, this.sideHud ? 6 : 16, bw, 5, C.dark);
      g.rect(20, this.sideHud ? 6 : 16, (bw * boss.hp) / boss.maxHp, 5, C.gray);
    }
    if (this.gameOver) {
      g.text("GAME OVER", cx, this.ph * 0.4, C.gray, { align: "center", scale: 2, shadow: C.dark });
      g.text(`SCORE ${this.score}`, cx, this.ph * 0.4 + 24, C.white, { align: "center" });
      if (this.gameOver > 1.4 && blink(m.t, 2)) g.text("PRESS A", cx, this.ph * 0.4 + 40, C.gray, { align: "center" });
    }
    if (this.paused) {
      g.alpha(0.75);
      g.rect(0, 0, this.pw, this.ph, C.bg);
      g.alpha(1);
      const top = this.ph / 2;
      g.text("PAUSED", cx, top - 30, C.white, { align: "center", scale: 2 });
      ["RESUME", "QUIT GAME"].forEach((label, i) => {
        const sel = i === this.pauseIndex;
        g.text((sel ? "> " : "  ") + label, cx - 40, top + i * 18, sel ? C.light : C.gray);
      });
    }
    ctx.restore();

    this.drawHud(g);
  }

  private drawBoss(g: Gfx, e: Enemy) {
    const x = Math.round(e.x - e.w / 2);
    const y = Math.round(e.y - e.h / 2);
    const flash = e.flash > 0;
    const body = flash ? C.white : C.panel;
    g.rect(x, y, e.w, e.h, body);
    g.frame(x, y, e.w, e.h, flash ? C.white : C.gray, 3);
    // circuit traces
    if (!flash) {
      for (let i = 0; i < 4; i++) g.rect(x + 8 + i * 16, y + 4, 2, 8, C.dark);
    }
    // cannons
    g.rect(x - 8, y + e.h * 0.5, 10, e.h * 0.42, C.gray);
    g.rect(x + e.w - 2, y + e.h * 0.5, 10, e.h * 0.42, C.gray);
    g.rect(x - 6, y + e.h * 0.92, 6, 4, C.gray);
    g.rect(x + e.w, y + e.h * 0.92, 6, 4, C.gray);
    // eye that tracks the player
    const ex = x + e.w / 2;
    const ey = y + Math.round(e.h * 0.4);
    g.rect(ex - 12, ey - 8, 24, 16, C.bg);
    const look = Math.max(-7, Math.min(7, (this.player.x - e.x) / 12));
    g.rect(ex - 4 + look, ey - 4, 8, 8, blink(this.time, e.hp < e.maxHp * 0.4 ? 8 : 2) ? C.gray : C.light);
    if (!flash) g.text("LEGACY", x + (e.w - 48) / 2, y + e.h - 11, C.light);
  }

  private drawHud(g: Gfx) {
    const S = SPR!;
    const hi = Math.max(this.hi, this.score);
    if (this.sideHud) {
      const lx = 10;
      const rx = this.px + this.pw + 10;
      g.rect(this.px - 2, 0, 2, g.h, C.gray);
      g.rect(this.px + this.pw, 0, 2, g.h, C.gray);
      g.text("BUG", lx, 12, C.gray, { scale: 2 });
      g.text("BLASTER", lx, 30, C.light);
      g.text("SCORE", lx, 64, C.gray);
      g.text(String(this.score).padStart(7, "0"), lx, 76, C.white);
      g.text("HI-SCORE", lx, 100, C.gray);
      g.text(String(hi).padStart(7, "0"), lx, 112, C.white);
      g.text("B: PAUSE", lx, g.h - 20, C.dim);

      g.text("WAVE", rx, 16, C.gray);
      g.text(String(this.wave).padStart(2, "0"), rx, 28, C.white, { scale: 2 });
      g.text("LIVES", rx, 64, C.gray);
      for (let i = 0; i < this.lives; i++) g.image(S.life, rx + (i % 3) * 14, 78 + Math.floor(i / 3) * 10, 2);
      g.text("POWER", rx, 112, C.gray);
      for (let i = 0; i < 3; i++) g.rect(rx + i * 14, 126, 10, 6, i < this.power ? C.light : C.dark);
      if (this.shield) g.text("SHIELD", rx, 146, C.light);
    } else {
      g.alpha(0.85);
      g.rect(0, 0, g.w, 12, C.bg);
      g.alpha(1);
      g.text(String(this.score).padStart(6, "0"), 4, 2, C.white);
      g.text(`HI ${hi}`, g.w / 2, 2, C.white, { align: "center" });
      for (let i = 0; i < this.lives; i++) g.image(S.life, g.w - 8 - i * 8, 3);
      for (let i = 0; i < 3; i++) g.rect(4 + i * 7, g.h - 6, 5, 3, i < this.power ? C.light : C.dark);
      if (this.wave) g.text(`W${this.wave}`, g.w - 4, g.h - 10, C.dim, { align: "right" });
    }
  }
}

// ---- initials entry ------------------------------------------------------------

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export class NameEntryScene implements Scene {
  readonly id = "name-entry";
  private letters = [0, 0, 0];
  private pos = 0;

  constructor(
    private m: Arcade,
    private score: number,
  ) {}

  enter() {
    this.m.sfx("power");
  }

  update() {}

  private confirm() {
    const name = this.letters.map((i) => LETTERS[i]).join("");
    const rank = addScore(name, this.score);
    this.m.sfx("start");
    this.m.replace(new ScoresScene(this.m, rank));
  }

  action(a: Action) {
    const m = this.m;
    if (a === "up" || a === "down") {
      const d = a === "up" ? 1 : -1;
      this.letters[this.pos] = (this.letters[this.pos] + d + LETTERS.length) % LETTERS.length;
      m.sfx("move");
    } else if (a === "left") {
      this.pos = Math.max(0, this.pos - 1);
      m.sfx("move");
    } else if (a === "right") {
      this.pos = Math.min(2, this.pos + 1);
      m.sfx("move");
    } else if (a === "a" || a === "start") {
      if (this.pos < 2) {
        this.pos++;
        m.sfx("select");
      } else this.confirm();
    } else if (a === "b") {
      if (this.pos > 0) this.pos--;
      m.sfx("back");
    }
  }

  typed(ch: string) {
    const i = LETTERS.indexOf(ch.toUpperCase());
    if (i < 0) return;
    this.letters[this.pos] = i;
    this.m.sfx("move");
    if (this.pos < 2) this.pos++;
  }

  render(g: Gfx) {
    const m = this.m;
    g.clear(C.bg);
    g.text("NEW HIGH SCORE!", g.w / 2, g.h * 0.16, blink(m.t, 4) ? C.white : C.light, {
      align: "center",
      scale: g.w >= 300 ? 2 : 1,
      shadow: C.dark,
    });
    g.text(String(this.score), g.w / 2, g.h * 0.16 + 26, C.white, { align: "center", scale: 2 });
    g.text("ENTER YOUR INITIALS", g.w / 2, g.h * 0.42, C.light, { align: "center" });
    const size = 32;
    const x0 = g.w / 2 - (size * 3 + 16) / 2;
    const y = g.h * 0.42 + 22;
    this.letters.forEach((li, i) => {
      const x = x0 + i * (size + 8);
      const active = i === this.pos;
      g.text(LETTERS[li], x + 4, y, active ? C.white : C.dim, { scale: 3 });
      if (!active || blink(m.t, 3)) g.rect(x + 2, y + 28, size - 4, 3, active ? C.light : C.dim);
      if (active) {
        g.text("^", x + 12, y - 12, C.dim);
        g.text("v", x + 12, y + 36, C.dim);
      }
    });
    g.text(g.w >= 360 ? "UP/DOWN LETTER  A NEXT  B BACK" : "UP/DN LETTER  A OK", g.w / 2, g.h - 20, C.gray, { align: "center" });
  }
}
