import { useEffect, useState } from "preact/hooks";
import { levelOf, nextRating, type Stars } from "./adaptive";
import { setLang, type Lang } from "./i18n";
import type { Band, GameStats, Profile, SaveData } from "./types";

const KEY = "games:v1";

function fresh(): SaveData {
  return { v: 1, activeId: null, sound: true, lang: null, profiles: [] };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as SaveData;
    if (d?.v !== 1 || !Array.isArray(d.profiles)) return fresh();
    return { ...fresh(), ...d };
  } catch {
    return fresh();
  }
}

let data = load();
if (data.lang) setLang(data.lang);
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
    const p: Profile = { id: newId(), name: name.trim(), avatar, band, created: Date.now(), stars: 0, games: {} };
    commit({ ...data, profiles: [...data.profiles, p], activeId: p.id });
    return p;
  },

  removeProfile(id: string) {
    const profiles = data.profiles.filter(p => p.id !== id);
    commit({ ...data, profiles, activeId: data.activeId === id ? (profiles[0]?.id ?? null) : data.activeId });
  },

  setActive(id: string) {
    commit({ ...data, activeId: id });
  },

  setLang(lang: Lang) {
    setLang(lang);
    commit({ ...data, lang });
  },

  setSound(on: boolean) {
    commit({ ...data, sound: on });
  },

  /** Stores a finished round for the active profile and returns the level played next. */
  recordResult(gameId: string, played: { level: number; stars: Stars; maxLevel: number; startRating: number }): number {
    const p = store.active();
    if (!p) return played.level;
    const prev: GameStats = p.games[gameId] ?? { rating: played.startRating, best: 1, rounds: 0, stars: 0 };
    const rating = nextRating(prev.rating, played.stars, played.maxLevel);
    const stats: GameStats = {
      rating,
      best: Math.max(prev.best, played.level),
      rounds: prev.rounds + 1,
      stars: prev.stars + played.stars,
    };
    const updated: Profile = { ...p, stars: p.stars + played.stars, games: { ...p.games, [gameId]: stats } };
    commit({ ...data, profiles: data.profiles.map(x => (x.id === p.id ? updated : x)) });
    return levelOf(rating, played.maxLevel);
  },
};

/** Re-renders the component whenever the save data changes. */
export function useStore(): SaveData {
  const [, bump] = useState(0);
  useEffect(() => store.subscribe(() => bump(n => n + 1)), []);
  return data;
}
