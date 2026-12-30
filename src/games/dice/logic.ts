import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";

export const GAME_ID = "dice";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

export type Rng = () => number;
export type Face = 1 | 2 | 3 | 4 | 5 | 6;
/** A place round the die: up, down, and the four compass sides of the grid (north is the top of the map, east its right edge). */
export type Side = "U" | "D" | "N" | "S" | "E" | "W";
export type Dir = "N" | "E" | "S" | "W";
/** Which pip face lies on each side of the die right now. */
export type Orient = Record<Side, Face>;

export const SIDES: Side[] = ["U", "D", "N", "S", "E", "W"];
export const FACES: Face[] = [1, 2, 3, 4, 5, 6];
export const OPPOSITE: Record<Side, Side> = { U: "D", D: "U", N: "S", S: "N", E: "W", W: "E" };
export const STEP: Record<Dir, { dc: number; dr: number }> = { N: { dc: 0, dr: -1 }, E: { dc: 1, dr: 0 }, S: { dc: 0, dr: 1 }, W: { dc: -1, dr: 0 } };
export const DIR_LIST: Dir[] = ["N", "E", "S", "W"];

/**
 * The one die of this game. Opposite faces add up to 7 and 1, 2, 3 run counterclockwise round the corner where they meet
 * (a "right-handed" die, the usual Western one; its mirror image is never used). Here 1 is up, 2 faces south and 3 faces east: seen
 * from the south-east above, where the game draws it, top, front-left and front-right read 1, 2, 3 counterclockwise.
 */
export const REFERENCE: Orient = { U: 1, S: 2, E: 3, W: 4, N: 5, D: 6 };

/** Tipping the die over towards a side: the face at the first place of the cycle goes to the next, and so on round. */
const FLOW: Record<Dir, [Side, Side, Side, Side]> = {
  E: ["U", "E", "D", "W"],
  S: ["U", "S", "D", "N"],
  W: ["U", "W", "D", "E"],
  N: ["U", "N", "D", "S"],
};

/** The die after one 90 degree tip in a grid direction (rolled over its edge, not slid). */
export function roll(o: Orient, dir: Dir): Orient {
  const out = { ...o };
  const cyc = FLOW[dir];
  for (let k = 0; k < 4; k++) out[cyc[(k + 1) % 4]] = o[cyc[k]];
  return out;
}

export const key = (o: Orient) => SIDES.map(s => o[s]).join("");
export const sideOf = (o: Orient, face: Face): Side => SIDES.find(s => o[s] === face)!;

/** All 24 ways to lay the die down, reached by rolling the reference die about. */
export const ALL_ORIENTS: Orient[] = (() => {
  const seen = new Map<string, Orient>([[key(REFERENCE), REFERENCE]]);
  const todo = [REFERENCE];
  while (todo.length) {
    const o = todo.pop()!;
    for (const d of DIR_LIST) {
      const r = roll(o, d);
      if (!seen.has(key(r))) {
        seen.set(key(r), r);
        todo.push(r);
      }
    }
  }
  return [...seen.values()];
})();

/** Direction vectors in screen axes (x east, y south, z up), as CSS 3D uses them. */
export const VEC: Record<Side, [number, number, number]> = { U: [0, 0, 1], D: [0, 0, -1], N: [0, -1, 0], S: [0, 1, 0], E: [1, 0, 0], W: [-1, 0, 0] };

/**
 * CSS `matrix3d` values (column major) that turn the die's own frame (1 up, 2 south, 3 east, as REFERENCE) into the orientation `o`.
 * Column 0 is where face 3 points, column 1 where face 2 points, column 2 where face 1 points.
 */
export function matrixOf(o: Orient): number[] {
  const x = VEC[sideOf(o, 3)], y = VEC[sideOf(o, 2)], z = VEC[sideOf(o, 1)];
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1];
}

// ---- levels ----

export interface Level {
  level: number;
  /** Side of the square grid. */
  n: number;
  minSteps: number;
  maxSteps: number;
  /** Fewest changes of direction in the path. */
  minTurns: number;
  /** Fewest cells entered a second time (the path crosses itself). */
  minRevisits: number;
  /** Places that may be asked about. */
  asks: Side[];
  /** Levels 1-4 start with the smallest visible number on top (8 of the 24 positions); later any of them. */
  classic: boolean;
  /** The answer is one of the numbers shown at the start, so nothing needs working out from the opposite-sum rule (level 1). */
  seen: boolean;
  /** Only two faces are shown at the start (level 10); the third is worked out, and the puzzle never depends on which way round it is. */
  twoFaces: boolean;
}

const TOP: Side[] = ["U"];
const SOME: Side[] = ["U", "D", "S"];
const ANY: Side[] = ["U", "D", "N", "S", "E", "W"];
const lv = (level: number, n: number, minSteps: number, maxSteps: number, minTurns: number, minRevisits: number, asks: Side[], extra: Partial<Level> = {}): Level => ({
  level, n, minSteps, maxSteps, minTurns, minRevisits, asks, classic: level <= 4, seen: false, twoFaces: false, ...extra,
});

export const LEVELS: Level[] = [
  lv(1, 3, 1, 1, 0, 0, TOP, { seen: true }),
  lv(2, 3, 2, 2, 0, 0, TOP),
  lv(3, 3, 3, 4, 1, 0, TOP),
  lv(4, 4, 4, 5, 2, 0, TOP),
  lv(5, 4, 6, 7, 3, 0, TOP),
  lv(6, 5, 7, 9, 3, 0, SOME),
  lv(7, 5, 10, 12, 4, 1, ANY),
  lv(8, 5, 12, 14, 5, 2, ANY),
  lv(9, 5, 15, 19, 6, 3, ANY),
  lv(10, 6, 20, 25, 7, 4, ANY, { twoFaces: true }),
];

export const levelCfg = (level: number): Level => LEVELS[Math.min(MAX_LEVEL, Math.max(1, Math.floor(level))) - 1];

// ---- puzzles ----

export interface Cell {
  c: number;
  r: number;
}

export interface Puzzle {
  level: number;
  n: number;
  /** Start cell first, end cell last: one more than there are steps. */
  cells: Cell[];
  dirs: Dir[];
  /** How the die lies in the start cell. */
  start: Orient;
  /** The visible face (U, S or E) that is covered at the start; only on level 10. */
  hidden: Side | null;
  /** The place on the die that is asked about after the last step. */
  ask: Side;
  /** The pip count there. */
  answer: Face;
}

/** The die after each step, start first. */
export function orientsOf(p: Pick<Puzzle, "start" | "dirs">): Orient[] {
  const out = [p.start];
  for (const d of p.dirs) out.push(roll(out[out.length - 1], d));
  return out;
}

export const turnsOf = (dirs: Dir[]) => dirs.reduce((n, d, i) => n + (i > 0 && d !== dirs[i - 1] ? 1 : 0), 0);
export const revisitsOf = (cells: Cell[]) => cells.length - new Set(cells.map(x => x.r * 100 + x.c)).size;

const pick = <T>(xs: readonly T[], rng: Rng): T => xs[Math.floor(rng() * xs.length)];

/** The die with its two opposite faces on the hidden side swapped: the mirror image, which a player who cannot see that face could not tell from the real one. */
export function mirrorOf(o: Orient, side: Side): Orient {
  const m = { ...o };
  m[side] = o[OPPOSITE[side]];
  m[OPPOSITE[side]] = o[side];
  return m;
}

/** A random walk over grid lines that never uses a line twice (so arrows never overlap) and ends elsewhere; cells may be crossed again. */
function walk(n: number, steps: number, rng: Rng): { cells: Cell[]; dirs: Dir[] } | null {
  let cur = { c: Math.floor(rng() * n), r: Math.floor(rng() * n) };
  const cells = [cur];
  const dirs: Dir[] = [];
  const used = new Set<string>();
  const edge = (a: Cell, b: Cell) => (a.r * n + a.c < b.r * n + b.c ? `${a.r * n + a.c}-${b.r * n + b.c}` : `${b.r * n + b.c}-${a.r * n + a.c}`);
  for (let i = 0; i < steps; i++) {
    const opts = DIR_LIST.flatMap(d => {
      const next = { c: cur.c + STEP[d].dc, r: cur.r + STEP[d].dr };
      return next.c >= 0 && next.c < n && next.r >= 0 && next.r < n && !used.has(edge(cur, next)) ? [{ d, next }] : [];
    });
    if (!opts.length) return null;
    const o = pick(opts, rng);
    used.add(edge(cur, o.next));
    dirs.push(o.d);
    cells.push(o.next);
    cur = o.next;
  }
  return { cells, dirs };
}

/** A fresh puzzle for the level. Everything is random: the path, the start position of the die, the question. */
export function generate(level: number, rng: Rng = Math.random): Puzzle {
  const cfg = levelCfg(level);
  const pool = cfg.classic ? ALL_ORIENTS.filter(o => o.U < o.S && o.U < o.E) : ALL_ORIENTS;
  for (let attempt = 0; attempt < 20000; attempt++) {
    const steps = cfg.minSteps + Math.floor(rng() * (cfg.maxSteps - cfg.minSteps + 1));
    const w = walk(cfg.n, steps, rng);
    if (!w) continue;
    const last = w.cells[steps], first = w.cells[0];
    if (last.c === first.c && last.r === first.r) continue;
    if (turnsOf(w.dirs) < cfg.minTurns || revisitsOf(w.cells) < cfg.minRevisits) continue;
    const start = pick(pool, rng);
    const ask = pick(cfg.asks, rng);
    const end = orientsOf({ start, dirs: w.dirs }).pop()!;
    const answer = end[ask];
    if (cfg.seen && ![start.U, start.S, start.E].includes(answer)) continue;
    let hidden: Side | null = null;
    if (cfg.twoFaces) {
      hidden = pick<Side>(["U", "S", "E"], rng);
      if (orientsOf({ start: mirrorOf(start, hidden), dirs: w.dirs }).pop()![ask] !== answer) continue;
    }
    return { level: cfg.level, n: cfg.n, cells: w.cells, dirs: w.dirs, start, hidden, ask, answer };
  }
  throw new Error(`no dice puzzle for level ${level}`);
}

// ---- scoring ----

const PACE: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.25, adult: 1 };

/** Seconds for a quick solve: a look at the board, about two seconds per roll, a little more to picture a face you cannot see. */
export function parSeconds(steps: number, band: Band, ask: Side): number {
  return (4 + 2 * steps + (ask === "U" ? 0 : 2)) * PACE[band];
}

/** One slip still earns 3 stars (six answers to pick from), two wrong picks 2; from three on the answer is being guessed. */
export const starsForMistakes = (mistakes: number): Stars => (mistakes <= 1 ? 3 : mistakes === 2 ? 2 : 1);

/** Time at par or better costs nothing; three par times beyond par leaves nothing. */
export function timeScore(par: number, seconds: number): number {
  return Math.min(1, Math.max(0, 1 - (seconds - par) / (3 * par)));
}

/** Mistakes and time, whichever is worse; watching the die roll ("show me") caps the round at 1 star. */
export function starsForRound(mistakes: number, seconds: number, par: number, peeked: boolean): Stars {
  if (peeked) return 1;
  return Math.min(starsForMistakes(mistakes), starsFor(timeScore(par, seconds))) as Stars;
}
