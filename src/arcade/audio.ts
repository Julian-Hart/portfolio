// Every sound is synthesized live with Web Audio: no audio files to download.
// The music runs through a low-pass filter and a dark echo so it sits low and
// distant, like a cave level in an old game.

export type SfxName =
  | "move" | "select" | "back" | "shoot" | "hit" | "explode" | "bigExplode"
  | "power" | "hurt" | "gameover" | "start" | "error" | "tick" | "wave";

export type TrackName = "menu" | "game";

type Note = [step: number, midi: number, len: number];
type Wave = OscillatorType | "pulse25" | "pulse12";

interface Song {
  bpm: number;
  /** Chord tones per bar, low register. */
  chords: number[][];
  /** Bass root per bar. */
  bass: number[];
  /** "hold": one long note per half bar. "pulse": eighth notes. */
  bassMode: "hold" | "pulse";
  /** Steps between arpeggio notes (16 steps per bar). */
  arpEvery: number;
  arpWave: Wave;
  arpVol: number;
  lead: Note[][];
  leadWave: Wave;
  leadVol: number;
  kick: number[];
  snare: number[];
  hat: number[];
  /** Occasional echoing water drips. */
  drips: boolean;
  /** Low-pass cutoff on the whole track (Hz). */
  tone: number;
  /** Echo delay time (s). */
  echo: number;
}

const SONGS: Record<TrackName, Song> = {
  // Slow, deep and spacious: Dm, Bb, Gm, A, two bars each.
  menu: {
    bpm: 64,
    chords: [
      [50, 53, 57], [50, 53, 57], [46, 50, 53], [46, 50, 53],
      [43, 46, 50], [43, 46, 50], [45, 49, 52], [45, 49, 52],
    ],
    bass: [38, 38, 34, 34, 43, 43, 45, 45],
    bassMode: "hold",
    arpEvery: 2,
    arpWave: "triangle",
    arpVol: 0.07,
    lead: [
      [[0, 69, 6], [8, 65, 4], [12, 64, 4]],
      [[0, 62, 14]],
      [[0, 65, 6], [8, 62, 4], [12, 65, 4]],
      [[0, 67, 14]],
      [[0, 70, 6], [8, 69, 4], [12, 67, 4]],
      [[0, 62, 8], [8, 67, 8]],
      [[0, 64, 6], [8, 73, 8]],
      [[0, 69, 16]],
    ],
    leadWave: "pulse25",
    leadVol: 0.045,
    kick: [],
    snare: [],
    hat: [],
    drips: true,
    tone: 1500,
    echo: 0.56,
  },
  // Same mood with a pulse under it for the game: Am, F, G, Em.
  game: {
    bpm: 92,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]],
    bass: [45, 41, 43, 40],
    bassMode: "pulse",
    arpEvery: 1,
    arpWave: "pulse12",
    arpVol: 0.03,
    lead: [
      [[0, 76, 4], [4, 72, 2], [6, 74, 2], [8, 76, 6], [14, 69, 2]],
      [[0, 72, 4], [4, 69, 4], [8, 72, 2], [10, 74, 2], [12, 72, 4]],
      [[0, 71, 4], [4, 67, 2], [6, 69, 2], [8, 71, 6], [14, 74, 2]],
      [[0, 76, 8], [8, 74, 4], [12, 71, 4]],
    ],
    leadWave: "pulse25",
    leadVol: 0.05,
    kick: [0, 8],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    drips: false,
    tone: 2400,
    echo: 0.33,
  },
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private musicTone!: BiquadFilterNode;
  private echo!: DelayNode;
  private pulse25!: PeriodicWave;
  private pulse12!: PeriodicWave;
  private noiseBuf!: AudioBuffer;

  private sfxOn = true;
  private musicOn = true;
  private muted = false;

  private track: TrackName | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;

  /** Must run inside a user gesture (click / key press) the first time. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(this.master);

      // music: bus -> low-pass -> master, plus a filtered feedback echo
      this.musicBus = ctx.createGain();
      this.musicTone = ctx.createBiquadFilter();
      this.musicTone.type = "lowpass";
      this.musicTone.Q.value = 0.5;
      this.musicBus.connect(this.musicTone).connect(this.master);
      this.echo = ctx.createDelay(1.5);
      const feedback = ctx.createGain();
      feedback.gain.value = 0.42;
      const echoTone = ctx.createBiquadFilter();
      echoTone.type = "lowpass";
      echoTone.frequency.value = 1100;
      const wet = ctx.createGain();
      wet.gain.value = 0.45;
      this.musicTone.connect(this.echo);
      this.echo.connect(echoTone).connect(feedback).connect(this.echo);
      echoTone.connect(wet).connect(this.master);

      this.pulse25 = this.makePulse(0.25);
      this.pulse12 = this.makePulse(0.125);
      const len = ctx.sampleRate;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.applyLevels();
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else void this.ctx.resume();
      });
      // a track may have been requested before audio was unlocked
      const pending = this.track;
      this.track = null;
      if (pending) this.playMusic(pending);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get ready() {
    return this.ctx !== null;
  }

  configure(opts: { sfx: boolean; music: boolean; muted: boolean }) {
    this.sfxOn = opts.sfx;
    this.musicOn = opts.music;
    this.muted = opts.muted;
    this.applyLevels();
  }

  private applyLevels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? 0.45 : 0, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.4 : 0, t, 0.05);
  }

  private makePulse(duty: number): PeriodicWave {
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return this.ctx!.createPeriodicWave(real, imag);
  }

  private osc(
    bus: AudioNode,
    type: Wave,
    freq: number,
    start: number,
    dur: number,
    vol: number,
    slideTo?: number,
    attack = 0.005,
  ) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    if (type === "pulse25") o.setPeriodicWave(this.pulse25);
    else if (type === "pulse12") o.setPeriodicWave(this.pulse12);
    else o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(bus);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  private noise(bus: AudioNode, start: number, dur: number, vol: number, freq = 4000, sweepTo?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(freq, start);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.02);
  }

  play(name: SfxName) {
    if (!this.ctx || !this.sfxOn || this.muted) return;
    const b = this.sfxBus;
    const t = this.ctx.currentTime + 0.001;
    switch (name) {
      case "move":
        this.osc(b, "triangle", 440, t, 0.05, 0.25);
        break;
      case "select":
        this.osc(b, "square", 330, t, 0.1, 0.14, 660);
        break;
      case "back":
        this.osc(b, "square", 330, t, 0.1, 0.12, 165);
        break;
      case "shoot":
        this.osc(b, "pulse25", 900, t, 0.07, 0.08, 220);
        break;
      case "hit":
        this.noise(b, t, 0.05, 0.22, 3000);
        this.osc(b, "square", 160, t, 0.05, 0.08, 90);
        break;
      case "explode":
        this.noise(b, t, 0.4, 0.45, 1800, 90);
        break;
      case "bigExplode":
        this.noise(b, t, 1.2, 0.6, 1500, 50);
        this.osc(b, "sine", 90, t, 1.0, 0.5, 25);
        break;
      case "power":
        [60, 64, 67, 72].forEach((m, i) => this.osc(b, "triangle", midiHz(m), t + i * 0.06, 0.14, 0.35));
        break;
      case "hurt":
        this.osc(b, "sawtooth", 220, t, 0.5, 0.22, 40);
        this.noise(b, t, 0.45, 0.35, 1200, 80);
        break;
      case "gameover":
        [62, 58, 55, 50].forEach((m, i) => this.osc(b, "triangle", midiHz(m), t + i * 0.32, 0.5, 0.35));
        break;
      case "start":
        [50, 57, 62, 69].forEach((m, i) => this.osc(b, "triangle", midiHz(m), t + i * 0.08, 0.35, 0.3));
        break;
      case "wave":
        [57, 64, 69].forEach((m, i) => this.osc(b, "triangle", midiHz(m), t + i * 0.12, 0.3, 0.3));
        break;
      case "error":
        this.osc(b, "square", 110, t, 0.1, 0.18);
        this.osc(b, "square", 110, t + 0.13, 0.1, 0.18);
        break;
      case "tick":
        this.osc(b, "square", 1200, t, 0.015, 0.04);
        break;
    }
  }

  playMusic(track: TrackName | null) {
    if (track === this.track) return;
    this.track = track;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!track || !this.ctx) return;
    const song = SONGS[track];
    const t = this.ctx.currentTime;
    this.musicTone.frequency.setTargetAtTime(song.tone, t, 0.1);
    this.echo.delayTime.setTargetAtTime(song.echo, t, 0.1);
    this.step = 0;
    this.nextTime = t + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.track) return;
    const song = SONGS[this.track];
    const stepDur = 60 / song.bpm / 4;
    // Skip ahead after a suspend instead of firing a burst of stale notes.
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this.playStep(song, this.step, this.nextTime, stepDur);
      this.step = (this.step + 1) % (song.chords.length * 16);
      this.nextTime += stepDur;
    }
  }

  private playStep(song: Song, step: number, t: number, sd: number) {
    const bus = this.musicBus;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = song.chords[bar];

    // Arpeggio: climbs the chord over two octaves and back down
    if (s % song.arpEvery === 0) {
      const seq = [0, 1, 2, 3, 4, 3, 2, 1];
      const i = seq[(s / song.arpEvery) % seq.length];
      const note = chord[i % 3] + Math.floor(i / 3) * 12 + 12;
      this.osc(bus, song.arpWave, midiHz(note), t, sd * song.arpEvery * 1.6, song.arpVol, undefined, 0.01);
    }

    // Bass
    if (song.bassMode === "hold") {
      if (s === 0 || s === 8) this.osc(bus, "triangle", midiHz(song.bass[bar]), t, sd * 8.5, 0.42, undefined, 0.04);
    } else if (s % 2 === 0) {
      this.osc(bus, "triangle", midiHz(song.bass[bar] + (s % 4 === 2 ? 12 : 0)), t, sd * 1.8, 0.36);
    }

    // Lead (slow attack so it swells in)
    for (const [st, m, len] of song.lead[bar]) {
      if (st === s) this.osc(bus, song.leadWave, midiHz(m), t, sd * len * 0.95, song.leadVol, undefined, Math.min(0.12, sd * 0.6));
    }

    // Drums
    if (song.kick.includes(s)) this.osc(bus, "sine", 110, t, 0.22, 0.55, 35);
    if (song.snare.includes(s)) this.noise(bus, t, 0.14, 0.16, 2200, 600);
    if (song.hat.includes(s)) this.noise(bus, t, 0.03, 0.035, 6000);

    // Water drips in the dark
    if (song.drips && s % 2 === 1 && Math.random() < 0.045) {
      const f = 650 + Math.random() * 500; // stays under the track's low-pass
      this.osc(bus, "sine", f, t, 0.09, 0.08, f * 0.55);
    }
  }
}
