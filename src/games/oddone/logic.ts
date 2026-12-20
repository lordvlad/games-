import { starsFor, type Stars } from "../../core/adaptive";
import type { Lang } from "../../core/i18n";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { EMOJI_CATS, type Cat } from "./emoji";
import { buildPattern, type PatternQuestion, type Variant } from "./patterns";
import { wordSet } from "./words";

export const GAME_ID = "oddone";
export const QUESTIONS = 8;

/** How the odd one differs: from a far-away category (`far`) or from a sibling category of the same group (`close`). */
export type Relation = "far" | "close";

type Mix =
  | { kind: "emoji"; rel: Relation; easy?: boolean; weight: number }
  | { kind: "word"; rel: Relation; abstract?: boolean; /** Inclusive tier window of the words (dictionary tiers 1-4); every word when left out. */ tier?: [number, number]; weight: number }
  | { kind: "pattern"; variants: Variant[]; weight: number };

export interface OddLevel {
  level: number;
  /** Items per question; one of them is the odd one. */
  n: number;
  mix: Mix[];
  /** Seconds an excellent player needs per question, by kind (before the age band's pace). */
  par: { emoji: number; word: number; pattern: number };
}

const SOLID = ["solid"] as const;
const IQ_FILLS = ["corner", "skewCorner", "slice", "halfWedge", "band", "diag", "inner", "innerTurn"] as const;
const CHIRAL_FILLS = ["skewCorner", "halfWedge", "diag"] as const;
const ALL_SHAPES = ["circle", "square", "triangle", "hexagon", "pentagon", "star"] as const;

/**
 * Rules for the figure questions. Plain differences (colour, size, shape of a flat figure) belong to levels 1-2 only; from level 5 on
 * the figures carry fill regions and their orientation (see patterns.ts).
 */
const P1: Variant[] = [{ group: "any", spin: false, shapes: ["circle", "square", "triangle"], fills: [...SOLID], breaks: ["color", "size"], noise: [] }];
const P2: Variant[] = [{ group: "any", spin: false, shapes: ["circle", "square", "triangle", "hexagon"], fills: [...SOLID], breaks: ["color", "size", "shape"], noise: [] }];
const FIGURES = ["triangle", "square", "pentagon"] as const;
const P5: Variant[] = [{ group: "none", spin: false, shapes: ["triangle", "square"], fills: ["corner", "band", "inner", "slice"], breaks: ["fill"], noise: ["color"] }];
const P6: Variant[] = [{ group: "none", spin: false, shapes: ["triangle", "square"], fills: [...IQ_FILLS], breaks: ["fill", "pose"], noise: ["color", "size"] }];
const P7: Variant[] = [{ group: "none", spin: false, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["fill", "pose"], noise: ["color", "line", "size"] }];
const P8: Variant[] = [
  { group: "none", spin: false, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["fill", "pose"], noise: ["color", "line", "size"] },
  { group: "none", spin: false, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["marks"], noise: ["color", "line", "size"] },
];
/** Level 9 is where turned figures start; a mirror image is judged on one clearly one-handed fill, on squares and triangles only, in quarter turns. */
const P9: Variant[] = [
  { group: "rot", spin: true, rotStep: 90, shapes: ["triangle", "square"], fills: ["skewCorner"], breaks: ["mirror"], noise: ["color", "line"] },
  { group: "rot", spin: true, rotStep: 90, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["fill"], noise: ["color", "line"] },
];
/** Level 10: more tiles and figures turned in every direction, but every difference is a gross one (no mirror images, no hexagons, no near-identical fills). */
const P10: Variant[] = [
  { group: "rot", spin: true, rotStep: 45, shapes: ["triangle", "square"], fills: [...IQ_FILLS], breaks: ["fill"], noise: ["color", "line"] },
  { group: "any", spin: true, rotStep: 90, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["fill"], noise: ["color", "line"] },
  { group: "any", spin: true, rotStep: 90, shapes: [...FIGURES], fills: [...IQ_FILLS], breaks: ["marks"], noise: ["color", "line"] },
];

/**
 * 1-2   3 items: pictures (three of a kind, one from a far-away category; level 1 only uses what a 3-year-old names) mixed with plain
 *       figures that differ in colour, size (and shape from level 2)
 * 3-4   4 pictures, subtler categories (mammals with a bird, land vehicles with a plane)
 * 5-6   words of tiers 2-3 (concrete categories; the baby words are left to levels 1-4) and pictures mixed, figures with a filled region (which one differs, how it is turned)
 * 7-8   abstract word groups (colours, feelings, verbs), figures with more fills, marks and colour noise
 * 9-10  5-6 items, abstract relations (three positive feelings and a negative one), mirrored/turned figures hidden among noise
 */
export const LEVELS: OddLevel[] = [
  { level: 1, n: 3, mix: [{ kind: "emoji", rel: "far", easy: true, weight: 1 }, { kind: "pattern", variants: P1, weight: 1 }], par: { emoji: 3, word: 0, pattern: 3 } },
  { level: 2, n: 3, mix: [{ kind: "emoji", rel: "far", weight: 1 }, { kind: "pattern", variants: P2, weight: 1 }], par: { emoji: 3, word: 0, pattern: 3.5 } },
  { level: 3, n: 4, mix: [{ kind: "emoji", rel: "close", weight: 2 }, { kind: "emoji", rel: "far", weight: 2 }], par: { emoji: 3.5, word: 0, pattern: 0 } },
  { level: 4, n: 4, mix: [{ kind: "emoji", rel: "close", weight: 1 }], par: { emoji: 4, word: 0, pattern: 0 } },
  { level: 5, n: 4, mix: [{ kind: "word", rel: "far", tier: [2, 3], weight: 3 }, { kind: "emoji", rel: "close", weight: 2 }, { kind: "pattern", variants: P5, weight: 3 }], par: { emoji: 4, word: 4.5, pattern: 5 } },
  { level: 6, n: 4, mix: [{ kind: "word", rel: "far", tier: [2, 3], weight: 2 }, { kind: "word", rel: "close", tier: [2, 3], weight: 2 }, { kind: "emoji", rel: "close", weight: 1 }, { kind: "pattern", variants: P6, weight: 3 }], par: { emoji: 4, word: 4.5, pattern: 5 } },
  { level: 7, n: 4, mix: [{ kind: "word", rel: "far", abstract: true, tier: [2, 3], weight: 3 }, { kind: "emoji", rel: "close", weight: 1 }, { kind: "pattern", variants: P7, weight: 4 }], par: { emoji: 4, word: 5, pattern: 8 } },
  { level: 8, n: 5, mix: [{ kind: "word", rel: "far", abstract: true, tier: [2, 3], weight: 2 }, { kind: "word", rel: "close", tier: [2, 3], weight: 2 }, { kind: "pattern", variants: P8, weight: 4 }], par: { emoji: 5, word: 6, pattern: 9 } },
  { level: 9, n: 5, mix: [{ kind: "word", rel: "close", tier: [2, 3], weight: 2 }, { kind: "word", rel: "close", tier: [3, 4], weight: 1 }, { kind: "emoji", rel: "close", weight: 1 }, { kind: "pattern", variants: P9, weight: 4 }], par: { emoji: 5, word: 6.5, pattern: 10 } },
  { level: 10, n: 6, mix: [{ kind: "word", rel: "close", tier: [2, 3], weight: 2 }, { kind: "word", rel: "close", tier: [3, 4], weight: 2 }, { kind: "pattern", variants: P10, weight: 4 }], par: { emoji: 6, word: 7.5, pattern: 9 } },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

// ---- questions --------------------------------------------------------------------------------------------------------------

export interface SetQuestion {
  kind: "emoji" | "word";
  items: string[];
  odd: number;
  /** Category of the majority and of the odd one. */
  major: string;
  minor: string;
}
export type Question = SetQuestion | ({ kind: "pattern" } & PatternQuestion);

type Rng = () => number;
const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

/**
 * n - 1 pictures of one category and one of another. `far`: another group; `close`: a sibling in the same group.
 * (Word questions come from the dictionary's tag tree, see words.ts.)
 */
export function buildEmojiSet(cats: readonly Cat[], rel: Relation, n: number, rng: Rng = Math.random): SetQuestion {
  for (const major of shuffle(cats.filter(c => c.items.length >= n), rng)) {
    const minors = cats.filter(c => c.id !== major.id && (rel === "far" ? c.group !== major.group : c.group === major.group));
    if (!minors.length) continue;
    const minor = pick(minors, rng);
    const items = shuffle(major.items, rng).slice(0, n - 1);
    const odd = Math.floor(rng() * n);
    items.splice(odd, 0, pick(minor.items, rng));
    return { kind: "emoji", items, odd, major: major.id, minor: minor.id };
  }
  throw new Error(`no ${rel} emoji categories for ${n} items`);
}

function buildOne(mix: Mix, n: number, lang: Lang, rng: Rng): Question {
  switch (mix.kind) {
    case "emoji": return buildEmojiSet(mix.easy ? EMOJI_CATS.filter(c => c.easy) : EMOJI_CATS, mix.rel, n, rng);
    // far: concrete or abstract tags as the level says; close: any sibling tag
    case "word": return wordSet(lang, { n, rel: mix.rel, abstract: mix.rel === "far" ? !!mix.abstract : undefined, tier: mix.tier }, rng);
    case "pattern": return { kind: "pattern", ...buildPattern(pick(mix.variants, rng), n, rng) };
  }
}

/** The mix of a level spread over `QUESTIONS` slots by weight (largest remainder), in random order. */
export function kindSchedule(cfg: OddLevel, rng: Rng = Math.random): Mix[] {
  const total = cfg.mix.reduce((s, m) => s + m.weight, 0);
  const shares = cfg.mix.map(m => (m.weight / total) * QUESTIONS);
  const counts = shares.map(Math.floor);
  const order = shares.map((s, i) => [s - Math.floor(s), i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0; counts.reduce((a, b) => a + b, 0) < QUESTIONS; i++) counts[order[i][1]]++;
  return shuffle(cfg.mix.flatMap((m, i) => Array<Mix>(counts[i]).fill(m)), rng);
}

/** A round's questions. Within a round the same category pair and the same picture/word are avoided where the tables allow. */
export function buildRound(cfg: OddLevel, lang: Lang, rng: Rng = Math.random): Question[] {
  const seenPairs = new Set<string>();
  const seenItems = new Set<string>();
  return kindSchedule(cfg, rng).map(mix => {
    let q = buildOne(mix, cfg.n, lang, rng);
    for (let i = 0; i < 12 && q.kind !== "pattern" && (seenPairs.has(`${q.major}>${q.minor}`) || q.items.some(x => seenItems.has(x))); i++) q = buildOne(mix, cfg.n, lang, rng);
    if (q.kind !== "pattern") {
      seenPairs.add(`${q.major}>${q.minor}`);
      q.items.forEach(x => seenItems.add(x));
    }
    return q;
  });
}

// ---- stars ------------------------------------------------------------------------------------------------------------------

const bandPace: Record<Band, number> = { tiny: 2.2, kid: 1.5, teen: 1.15, adult: 1 };

/** Seconds for an excellent round. */
export function parSeconds(cfg: OddLevel, questions: readonly Question[], band: Band): number {
  return questions.reduce((s, q) => s + cfg.par[q.kind], 0) * bandPace[band];
}

/** First-try accuracy carries the score; pace only shaves off up to 45 % of it (a very slow round loses its third star). */
export function roundScore(firstTry: number, total: number, seconds: number, par: number): number {
  const speed = Math.min(1, par / Math.max(seconds, 0.1));
  return (firstTry / total) * (0.55 + 0.45 * speed);
}

export const starsForRound = (firstTry: number, total: number, seconds: number, par: number): Stars => starsFor(roundScore(firstTry, total, seconds, par));

// ---- layout -----------------------------------------------------------------------------------------------------------------

export interface Layout {
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  gap: number;
  ox: number;
  oy: number;
}

/** The grid of `n` tiles (aspect = width / height) with the largest tiles that fit in w * h; a short last row is centred by `tilePos`. */
export function layoutGrid(w: number, h: number, n: number, aspect = 1, maxW = 240): Layout {
  const gap = Math.max(8, Math.min(w, h) * 0.035);
  let best: Layout = { cols: 1, rows: n, cw: 0, ch: 0, gap, ox: 0, oy: 0 };
  // among equally big grids: no ragged last row first, then the grid whose shape follows the window's
  const rank = (l: Layout) => (l.cols * l.rows - n) * 10 + Math.abs(Math.log(l.cols / l.rows / (w / h)));
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = Math.min(maxW, (w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows) * aspect);
    const cand: Layout = { cols, rows, cw, ch: cw / aspect, gap, ox: 0, oy: 0 };
    // largest tiles win; among equals the grid whose shape follows the window's
    if (cw > best.cw + 0.5 || (cw > best.cw - 0.5 && rank(cand) < rank(best))) best = cand;
  }
  best.cw = Math.max(0, Math.floor(best.cw));
  best.ch = Math.floor(best.cw / aspect);
  best.ox = (w - (best.cols * best.cw + (best.cols - 1) * gap)) / 2;
  best.oy = (h - (best.rows * best.ch + (best.rows - 1) * gap)) / 2;
  return best;
}

/** Top-left of tile `i` of `n`; a short last row is centred. */
export function tilePos(l: Layout, i: number, n: number): { x: number; y: number } {
  const row = Math.floor(i / l.cols);
  const inRow = row === l.rows - 1 ? n - row * l.cols : l.cols;
  return { x: l.ox + ((l.cols - inRow) * (l.cw + l.gap)) / 2 + (i % l.cols) * (l.cw + l.gap), y: l.oy + row * (l.ch + l.gap) };
}
