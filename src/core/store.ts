import { useEffect, useState } from "preact/hooks";
import { levelOf, nextRating, type Stars } from "./adaptive";
import { setLang, type Lang } from "./i18n";
import { addAbandoned, addRound, dayIndex, prune, weekKey, type RoundDetail } from "./stats";
import { applyTheme, DEFAULT_THEME, parseTheme, type ThemeSetting } from "./theme";
import type { Band, GameStats, Profile, SaveData } from "./types";

const KEY = "games:v1";

function fresh(): SaveData {
  return { v: 1, activeId: null, sound: true, lang: null, theme: DEFAULT_THEME, profiles: [] };
}

/** Profiles saved before time keeping existed gain empty stats. */
function migrate(p: Profile): Profile {
  const games = Object.fromEntries(Object.entries(p.games ?? {}).map(([id, g]) => [id, { ...g, bests: g.bests ?? {} }]));
  return { ...p, games, weeks: p.weeks ?? {} };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as SaveData;
    if (d?.v !== 1 || !Array.isArray(d.profiles)) return fresh();
    return { ...fresh(), ...d, theme: parseTheme(d.theme), profiles: d.profiles.map(migrate) };
  } catch {
    return fresh();
  }
}

let data = load();
if (data.lang) setLang(data.lang);
applyTheme(data.theme);
const listeners = new Set<() => void>();

function commit(next: SaveData) {
  data = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private mode / quota: keep playing from memory.
  }
  listeners.forEach(l => l());
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const store = {
  get: () => data,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },

  active(): Profile | null {
    return data.profiles.find(p => p.id === data.activeId) ?? null;
  },

  addProfile(name: string, avatar: string, band: Band): Profile {
    const p: Profile = { id: newId(), name: name.trim(), avatar, band, created: Date.now(), stars: 0, games: {}, weeks: {} };
    commit({ ...data, profiles: [...data.profiles, p], activeId: p.id });
    return p;
  },

  removeProfile(id: string) {
    const profiles = data.profiles.filter(p => p.id !== id);
    commit({ ...data, profiles, activeId: data.activeId === id ? (profiles[0]?.id ?? null) : data.activeId });
  },

  renameProfile(id: string, name: string) {
    const clean = name.trim();
    if (clean) commit({ ...data, profiles: data.profiles.map(p => (p.id === id ? { ...p, name: clean } : p)) });
  },

  /** Clears levels, stars and all stats; name, avatar, age group and word language stay. */
  resetProfile(id: string) {
    commit({ ...data, profiles: data.profiles.map(p => (p.id === id ? { ...p, stars: 0, games: {}, weeks: {} } : p)) });
  },

  setActive(id: string) {
    commit({ ...data, activeId: id });
  },

  setLang(lang: Lang) {
    setLang(lang);
    commit({ ...data, lang });
  },

  /** Language of the word-search words for the active profile. */
  setWordLang(lang: Lang) {
    const p = store.active();
    if (p) commit({ ...data, profiles: data.profiles.map(x => (x.id === p.id ? { ...x, wordLang: lang } : x)) });
  },

  setTheme(theme: ThemeSetting) {
    applyTheme(theme);
    commit({ ...data, theme });
  },

  setSound(on: boolean) {
    commit({ ...data, sound: on });
  },

  /** Stores a finished round for the active profile and returns the level played next. `ms` is the active time spent on the round. */
  recordResult(
    gameId: string,
    played: { level: number; stars: Stars; maxLevel: number; startRating: number; ms: number; detail?: RoundDetail },
    at = new Date(),
  ): number {
    const p = store.active();
    if (!p) return played.level;
    const prev: GameStats = p.games[gameId] ?? { rating: played.startRating, best: 1, rounds: 0, stars: 0, bests: {} };
    const { rating, lows } = nextRating({ rating: prev.rating, lows: prev.lows ?? 0 }, played.stars, played.maxLevel);
    const result = played.detail?.resultMs;
    const stats: GameStats = {
      rating,
      lows,
      best: Math.max(prev.best, played.level),
      rounds: prev.rounds + 1,
      stars: prev.stars + played.stars,
      bests: result === undefined || result >= (prev.bests[played.level] ?? Infinity) ? prev.bests : { ...prev.bests, [played.level]: Math.round(result) },
    };
    const key = weekKey(at);
    const week = addRound(p.weeks[key]?.[gameId], { ...played, ...played.detail }, dayIndex(at));
    const weeks = prune({ ...p.weeks, [key]: { ...p.weeks[key], [gameId]: week } });
    const updated: Profile = { ...p, stars: p.stars + played.stars, games: { ...p.games, [gameId]: stats }, weeks };
    commit({ ...data, profiles: data.profiles.map(x => (x.id === p.id ? updated : x)) });
    return levelOf(rating, played.maxLevel);
  },

  /** Time spent on a round that was left unfinished (restart, back button). */
  recordAbandoned(gameId: string, ms: number, at = new Date()) {
    const p = store.active();
    if (!p || ms <= 0) return;
    const key = weekKey(at);
    const weeks = prune({ ...p.weeks, [key]: { ...p.weeks[key], [gameId]: addAbandoned(p.weeks[key]?.[gameId], ms, dayIndex(at)) } });
    commit({ ...data, profiles: data.profiles.map(x => (x.id === p.id ? { ...p, weeks } : x)) });
  },
};

/** Re-renders the component whenever the save data changes. */
export function useStore(): SaveData {
  const [, bump] = useState(0);
  useEffect(() => store.subscribe(() => bump(n => n + 1)), []);
  return data;
}
