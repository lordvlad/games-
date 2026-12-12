import type { Stars } from "./adaptive";
import type { Profile } from "./types";

/**
 * Per-profile activity, bucketed by calendar week (local time, Monday start) and game.
 * A bucket is a handful of counters, so a profile costs about 150 bytes per game per active week: years of history stay
 * well under 100 KB in localStorage, and every update is O(1). Everything a stats screen needs (time per week, rounds,
 * accuracy, level trend, streaks, personal bests) can be derived from these counters, so no per-round log is kept.
 */
export interface WeekStats {
  /** Finished rounds. */
  rounds: number;
  /** Rounds left unfinished (restarted or abandoned) after at least a few seconds. */
  abandoned: number;
  stars: number;
  points: number;
  /** Active time in ms (screen visible, round on screen), finished and unfinished rounds together. */
  ms: number;
  /** Attempts: card pairs flipped, taps, strokes, depending on the game. */
  tries: number;
  /** Of those, the ones that were wrong. */
  mistakes: number;
  /** Sum of the levels played in finished rounds; divide by `rounds` for the average. */
  levelSum: number;
  maxLevel: number;
  /** Bit d (0 = Monday) is set when something was played on that weekday. */
  days: number;
}

export type Weeks = Record<string, Record<string, WeekStats>>;

/** What a game reports about a finished round. */
export interface RoundDetail {
  /** Attempts made; default 1. */
  tries?: number;
  /** Wrong attempts among them; default 0. */
  mistakes?: number;
  /** Result time in ms including penalties, for games that are about speed. Feeds personal bests. */
  resultMs?: number;
}

export const emptyWeek = (): WeekStats => ({ rounds: 0, abandoned: 0, stars: 0, points: 0, ms: 0, tries: 0, mistakes: 0, levelSum: 0, maxLevel: 0, days: 0 });

/** Rounds that ran shorter than this do not count as abandoned (an accidental tap on restart). */
export const MIN_ABANDON_MS = 3000;
/** Weeks kept per profile. */
export const KEEP_WEEKS = 104;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date of the Monday of `d`'s week, as "YYYY-MM-DD": sortable, and stable across time zones changes of the user's own clock. */
export function weekKey(d: Date): string {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

/** 0 = Monday .. 6 = Sunday. */
export const dayIndex = (d: Date) => (d.getDay() + 6) % 7;

/** Points for a finished round: higher levels and more stars are worth more. */
export const pointsFor = (level: number, stars: Stars) => stars * level * 10;

export function addRound(w: WeekStats | undefined, r: { level: number; stars: Stars; ms: number } & RoundDetail, day: number): WeekStats {
  const s = w ?? emptyWeek();
  return {
    ...s,
    rounds: s.rounds + 1,
    stars: s.stars + r.stars,
    points: s.points + pointsFor(r.level, r.stars),
    ms: s.ms + Math.round(r.ms),
    tries: s.tries + (r.tries ?? 1),
    mistakes: s.mistakes + (r.mistakes ?? 0),
    levelSum: s.levelSum + r.level,
    maxLevel: Math.max(s.maxLevel, r.level),
    days: s.days | (1 << day),
  };
}

export function addAbandoned(w: WeekStats | undefined, ms: number, day: number): WeekStats {
  const s = w ?? emptyWeek();
  return { ...s, abandoned: s.abandoned + (ms >= MIN_ABANDON_MS ? 1 : 0), ms: s.ms + Math.round(ms), days: s.days | (1 << day) };
}

/** Drops the oldest weeks beyond `keep`. */
export function prune(weeks: Weeks, keep = KEEP_WEEKS): Weeks {
  const keys = Object.keys(weeks).sort();
  if (keys.length <= keep) return weeks;
  const out: Weeks = {};
  for (const k of keys.slice(-keep)) out[k] = weeks[k];
  return out;
}

/** Sums all games of one week (or one game, when `gameId` is given). */
export function weekTotals(p: Pick<Profile, "weeks">, key: string, gameId?: string): WeekStats {
  const games = p.weeks[key] ?? {};
  return Object.entries(games)
    .filter(([id]) => !gameId || id === gameId)
    .reduce<WeekStats>(
      (t, [, w]) => ({
        rounds: t.rounds + w.rounds,
        abandoned: t.abandoned + w.abandoned,
        stars: t.stars + w.stars,
        points: t.points + w.points,
        ms: t.ms + w.ms,
        tries: t.tries + w.tries,
        mistakes: t.mistakes + w.mistakes,
        levelSum: t.levelSum + w.levelSum,
        maxLevel: Math.max(t.maxLevel, w.maxLevel),
        days: t.days | w.days,
      }),
      emptyWeek(),
    );
}

export interface WeekRow {
  /** Monday of the week, "YYYY-MM-DD". */
  key: string;
  total: WeekStats;
  games: [string, WeekStats][];
}

/** The newest `n` weeks with activity, newest first: totals and the per-game split, ready for a stats screen. */
export function weekRows(p: Pick<Profile, "weeks">, n = 12): WeekRow[] {
  return Object.keys(p.weeks)
    .sort()
    .reverse()
    .slice(0, n)
    .map(key => ({ key, total: weekTotals(p, key), games: Object.entries(p.weeks[key]).sort((a, b) => b[1].ms - a[1].ms) }));
}

/** Share of attempts that were right, 0..1 (1 when nothing was attempted). */
export const accuracy = (w: Pick<WeekStats, "tries" | "mistakes">) => (w.tries ? Math.max(0, 1 - w.mistakes / w.tries) : 1);

export const daysPlayed = (w: Pick<WeekStats, "days">) => [0, 1, 2, 3, 4, 5, 6].filter(d => w.days & (1 << d)).length;
