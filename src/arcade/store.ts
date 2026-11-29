// Settings and high scores, kept in the visitor's own browser.

export interface Settings {
  sfx: boolean;
  music: boolean;
  crt: boolean;
  muted: boolean;
}

export interface Score {
  name: string;
  score: number;
}

const SETTINGS_KEY = "jh-arcade-settings";
const SCORES_KEY = "jh-arcade-scores";

const DEFAULT_SETTINGS: Settings = { sfx: true, music: true, crt: true, muted: false };

const DEFAULT_SCORES: Score[] = [
  { name: "JLH", score: 25000 },
  { name: "UAV", score: 20000 },
  { name: "QKD", score: 16000 },
  { name: "AWS", score: 12000 },
  { name: "CPU", score: 9000 },
  { name: "GPU", score: 7000 },
  { name: "RAM", score: 5000 },
  { name: "SQL", score: 3000 },
  { name: "BUG", score: 2000 },
  { name: "DOS", score: 1000 },
];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage disabled: settings just won't persist */
  }
}

export function loadSettings(): Settings {
  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { ...DEFAULT_SETTINGS, crt: !reduced, ...read<Partial<Settings>>(SETTINGS_KEY, {}) };
}

export function saveSettings(s: Settings) {
  write(SETTINGS_KEY, s);
}

export function loadScores(): Score[] {
  const scores = read<Score[]>(SCORES_KEY, DEFAULT_SCORES);
  if (!Array.isArray(scores) || scores.length === 0) return DEFAULT_SCORES.slice();
  return scores
    .filter((s) => s && typeof s.name === "string" && typeof s.score === "number")
    .slice(0, 10);
}

export function qualifies(score: number): boolean {
  const scores = loadScores();
  return score > 0 && (scores.length < 10 || score > scores[scores.length - 1].score);
}

/** Inserts a score and returns its rank (0-based), or -1 if it didn't place. */
export function addScore(name: string, score: number): number {
  const scores = loadScores();
  scores.push({ name: name.slice(0, 3).toUpperCase(), score });
  scores.sort((a, b) => b.score - a.score);
  const top = scores.slice(0, 10);
  write(SCORES_KEY, top);
  return top.findIndex((s) => s.name === name && s.score === score);
}
