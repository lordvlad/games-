import { starsFor, type Stars } from "../../core/adaptive";
import type { Lang } from "../../core/i18n";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { endsChain, isHub, joinThree, joinWords, pairsOf, pairsWith, partnersOf, startsChain, triplesOf, type Compound } from "./compounds";

export const GAME_ID = "wordsplit";

export interface SheetLevel {
  level: number;
  /** "pairs": two columns, join a left word with a right word. "chains": three columns, join a word of each into a word of three pieces. */
  kind: "pairs" | "chains";
  /** Words that find a partner (pairs, or chains of three). */
  n: number;
  /** Extra words in the last column that fit nothing. */
  extra: number;
  /**
   * At least this many look-alike links: a left word that also makes a word with another right word. Levels 1-5 have none at all. Hubs
   * (words with many partners, see `isHub`) never take part in one, and the intended pairing stays the only complete one.
   */
  cross: number;
  /** Chance that a compound sits the other way round (second piece on the left); the lookup accepts either order. */
  swap: number;
  /** German: at least this many compounds with a linking element or a dropped ending (Arbeit + Zimmer = Arbeitszimmer). */
  fugen: number;
  /** How many tiers above the band's floor the compounds may reach. */
  reach: number;
  /** Longest card word, so the cards stay readable on a phone. */
  maxPiece: number;
}

export const LEVELS: SheetLevel[] = [
  { level: 1, kind: "pairs", n: 3, extra: 0, cross: 0, swap: 0, fugen: 0, reach: 0, maxPiece: 7 },
  { level: 2, kind: "pairs", n: 4, extra: 0, cross: 0, swap: 0, fugen: 0, reach: 0, maxPiece: 8 },
  { level: 3, kind: "pairs", n: 5, extra: 0, cross: 0, swap: 0, fugen: 0, reach: 0, maxPiece: 9 },
  { level: 4, kind: "pairs", n: 5, extra: 1, cross: 0, swap: 0, fugen: 1, reach: 1, maxPiece: 10 },
  { level: 5, kind: "pairs", n: 6, extra: 2, cross: 0, swap: 0, fugen: 2, reach: 1, maxPiece: 11 },
  { level: 6, kind: "pairs", n: 6, extra: 2, cross: 1, swap: 0, fugen: 2, reach: 1, maxPiece: 11 },
  { level: 7, kind: "pairs", n: 7, extra: 2, cross: 2, swap: 0.3, fugen: 2, reach: 2, maxPiece: 12 },
  { level: 8, kind: "pairs", n: 8, extra: 2, cross: 3, swap: 0.5, fugen: 3, reach: 2, maxPiece: 12 },
  { level: 9, kind: "chains", n: 4, extra: 0, cross: 0, swap: 0, fugen: 0, reach: 1, maxPiece: 8 },
  { level: 10, kind: "chains", n: 5, extra: 2, cross: 0, swap: 0, fugen: 0, reach: 2, maxPiece: 9 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 1, teen: 3, adult: 4 };

/**
 * Compound tiers per age band, as in the word search and the opposites game: the words always come from the band's own tiers
 * (a teenager never gets "sunflower"); the ceiling is where a level's reach stops. Tiny is only here for the type: the game starts at 6.
 */
export const BANDS: Record<Band, { floor: number; ceil: number }> = {
  tiny: { floor: 2, ceil: 2 },
  kid: { floor: 2, ceil: 3 },
  teen: { floor: 3, ceil: 4 },
  adult: { floor: 3, ceil: 4 },
};

/** Tiers a sheet may draw from at this level, lowest first. */
export function tiersFor(cfg: SheetLevel, band: Band): number[] {
  const { floor, ceil } = BANDS[band];
  const top = Math.min(ceil, floor + cfg.reach);
  return Array.from({ length: top - floor + 1 }, (_, i) => floor + i);
}

/** The compounds a level may use: its kind, the band's tiers and the card length (dropped when that leaves too few for a varied sheet). */
export function poolFor(cfg: SheetLevel, band: Band, lang: Lang, strictLength = false): Compound[] {
  const tiers = tiersFor(cfg, band);
  const key = `${lang}|${cfg.kind}|${tiers}|${cfg.maxPiece}|${cfg.n}|${strictLength}`;
  const known = pools.get(key);
  if (known) return known;
  const all = (cfg.kind === "pairs" ? pairsOf(lang) : triplesOf(lang)).filter(c => tiers.includes(c.tier));
  const short = all.filter(c => c.parts.every(w => w.length <= cfg.maxPiece));
  const pool = strictLength || short.length >= cfg.n * 4 ? short : all;
  pools.set(key, pool);
  return pool;
}
const pools = new Map<string, Compound[]>();

/** A card: column and row. */
export interface Ref {
  col: number;
  i: number;
}
/** A line from card `from` of column `col` to card `to` of the next column. */
export interface Link {
  col: number;
  from: number;
  to: number;
}

export interface Sheet {
  lang: Lang;
  kind: "pairs" | "chains";
  /** Columns of words, each shuffled on its own; the last may hold words that fit nothing. */
  cols: string[][];
  /** The intended solution: per compound, the row of its pieces in every column. */
  solution: number[][];
  compounds: Compound[];
  /** Look-alike links beyond the solution (pairs). */
  cross: number;
}

/** A compound on a pair sheet and the side each of its pieces sits on. */
interface Pick {
  c: Compound;
  left: string;
  right: string;
}

/** The links between two picks that are not their own: left of one with right of the other, when they make a word (either order). */
const lookAlikes = (lang: Lang, a: Pick, b: Pick) =>
  ([[a.left, b.right], [b.left, a.right]] as const).filter(([x, y]) => joinWords(lang, x, y) !== null);

/**
 * May two picks share a sheet? Without look-alike levels there is no link between them at all. On look-alike levels there may be,
 * but never one that uses a hub: Haus, Vor, Aus, Hoch fit so many words that a second way with them always looks right.
 */
const compatible = (cfg: SheetLevel, lang: Lang, a: Pick, b: Pick) => lookAlikes(lang, a, b).every(([x, y]) => cfg.cross > 0 && !isHub(lang, x) && !isHub(lang, y));

/** In how many ways can every left word get a right word of its own? Counts up to two, which is all the generator needs to know. */
function perfectMatchings(n: number, size: number, fits: (i: number, j: number) => boolean): number {
  const taken: boolean[] = new Array(size).fill(false);
  let found = 0;
  const place = (i: number) => {
    if (i === n) {
      found++;
      return;
    }
    for (let j = 0; j < size && found < 2; j++) {
      if (taken[j] || !fits(i, j)) continue;
      taken[j] = true;
      place(i + 1);
      taken[j] = false;
    }
  };
  place(0);
  return found;
}

function buildPairs(cfg: SheetLevel, band: Band, lang: Lang, rng: () => number, strict: boolean): Sheet | null {
  const pool = poolFor(cfg, band, lang);
  const linking = lang === "de" ? pool.filter(c => c.infix.some(Boolean)) : [];
  const used = new Set<string>();
  const picks: Pick[] = [];
  /** A compound on its sides. */
  const place = (c: Compound, turn: boolean): Pick => ({ c, left: c.parts[turn ? 1 : 0], right: c.parts[turn ? 0 : 1] });
  /** The ways a compound may sit, the likelier one (by the level's chance of turned compounds) first. */
  const sides = (c: Compound) => (cfg.swap === 0 ? [place(c, false)] : rng() < cfg.swap ? [place(c, true), place(c, false)] : [place(c, false), place(c, true)]);
  const fits = (p: Pick) => p.c.parts.every(w => !used.has(w)) && picks.every(q => compatible(cfg, lang, q, p));
  /** Look-alike links the pick would add to the sheet. */
  const adds = (p: Pick) => picks.reduce((n, q) => n + lookAlikes(lang, q, p).length, 0);
  const quiet = (p: Pick) => cfg.cross === 0 || adds(p) === 0;
  let crossSoFar = 0;
  const take = (p: Pick) => {
    crossSoFar += adds(p);
    p.c.parts.forEach(w => used.add(w));
    picks.push(p);
  };

  const wantLinking = lang === "de" ? cfg.fugen : 0;
  const linkingPicks = () => picks.filter(p => p.c.infix.some(Boolean)).length;
  if (cfg.cross > 0) {
    // the look-alikes first: a chain of picks, each with a link to an earlier one (made of words that are no hubs), preferably
    // made of the compounds with a linking element
    const inPool = new Set(pool);
    const bridges = (p: Pick) => [p.left, p.right].filter(x => !isHub(lang, x)).flatMap(x => [...partnersOf(lang, x)].filter(y => !isHub(lang, y)).flatMap(y => pairsWith(lang, y).filter(c => inPool.has(c))));
    const near = (p: Pick) => fits(p) && adds(p) > 0 && crossSoFar + adds(p) <= cfg.cross + 4;
    const grow = () => {
      const options = shuffle(picks.flatMap(bridges), rng);
      const find = (ok: (c: Compound) => boolean) => {
        for (const c of options) if (ok(c)) for (const p of sides(c)) if (near(p)) return p;
      };
      return (linkingPicks() < wantLinking ? find(c => c.infix.some(Boolean)) : undefined) ?? find(() => true);
    };
    // (those with a linking element first; the sheet gets its linking elements from the other picks if none of them can lead a chain)
    for (const start of [...shuffle(linking, rng), ...shuffle(pool, rng)].slice(0, 400)) {
      take(sides(start)[0]);
      for (let next = grow(); next && crossSoFar < cfg.cross && picks.length < cfg.n; next = grow()) take(next);
      if (crossSoFar >= cfg.cross) break;
      picks.length = 0;
      used.clear();
      crossSoFar = 0;
    }
  }
  // the rest brings no further look-alikes: the sheet has the ones it was built for
  const rest = (from: Compound[], done: () => boolean) => {
    for (const c of shuffle(from, rng)) {
      if (done()) break;
      const p = sides(c).find(x => fits(x) && quiet(x));
      if (p) take(p);
    }
  };
  rest(linking, () => picks.length >= cfg.n || linkingPicks() >= wantLinking);
  rest(pool, () => picks.length >= cfg.n);
  if (picks.length < cfg.n) return null;

  const left = picks.map(p => p.left);
  const right = picks.map(p => p.right);

  // every valid link of the sheet: the intended ones on the diagonal, the look-alikes next to them (never with a hub, see `compatible`)
  const valid = left.map(x => right.map(y => joinWords(lang, x, y) !== null));
  let cross = 0;
  for (let i = 0; i < left.length; i++) for (let j = 0; j < right.length; j++) if (i !== j && valid[i][j]) cross++;
  if (cfg.cross === 0 ? cross > 0 : strict && (cross < cfg.cross || cross > cfg.cross + 4)) return null;
  // the intended pairing is the only complete one
  if (cross > 0 && perfectMatchings(left.length, right.length, (i, j) => valid[i][j]) !== 1) return null;

  // extra words: no word of the left column makes a word with them
  const extras: string[] = [];
  for (const c of shuffle(pool, rng)) {
    for (const w of shuffle(c.parts, rng)) {
      if (extras.length >= cfg.extra) break;
      if (used.has(w) || extras.includes(w)) continue;
      if (left.some(x => joinWords(lang, x, w))) continue;
      extras.push(w);
    }
    if (extras.length >= cfg.extra) break;
  }
  if (extras.length < cfg.extra) return null;

  const cols = [shuffle(left, rng), shuffle([...right, ...extras], rng)];
  const solution = picks.map((_, k) => [cols[0].indexOf(left[k]), cols[1].indexOf(right[k])]);
  return { lang, kind: "pairs", cols, solution, compounds: picks.map(p => p.c), cross };
}

/** Do two chains have words in neighbouring columns that make a word of two pieces? A player could try that link. */
const chainsMeet = (lang: Lang, a: Compound, b: Compound) =>
  a.parts.some((x, k) => b.parts.some((y, m) => Math.abs(k - m) === 1 && joinWords(lang, x, y) !== null));

function buildChains(cfg: SheetLevel, band: Band, lang: Lang, rng: () => number): Sheet | null {
  const pool = poolFor(cfg, band, lang);
  const used = new Set<string>();
  const picks: Compound[] = [];
  for (const c of shuffle(pool, rng)) {
    if (picks.length >= cfg.n) break;
    if (c.parts.some(w => used.has(w))) continue;
    const [a, b, d] = c.parts;
    // no look-alike links between chains: every link of the sheet belongs to exactly one chain, and no two words of
    // neighbouring columns make a word of two pieces either (a hub like Haus would tempt a second way)
    const clash = picks.some(p => startsChain(lang, a, p.parts[1]) || startsChain(lang, p.parts[0], b) || endsChain(lang, b, p.parts[2]) || endsChain(lang, p.parts[1], d) || chainsMeet(lang, c, p));
    if (clash) continue;
    c.parts.forEach(w => used.add(w));
    picks.push(c);
  }
  if (picks.length < cfg.n) return null;

  const extras: string[] = [];
  for (const c of shuffle(pool, rng)) {
    for (const w of shuffle(c.parts, rng)) {
      if (extras.length >= cfg.extra) break;
      if (used.has(w) || extras.includes(w)) continue;
      if (picks.some(p => endsChain(lang, p.parts[1], w) || joinWords(lang, p.parts[1], w))) continue;
      extras.push(w);
    }
    if (extras.length >= cfg.extra) break;
  }
  if (extras.length < cfg.extra) return null;

  const cols = [shuffle(picks.map(p => p.parts[0]), rng), shuffle(picks.map(p => p.parts[1]), rng), shuffle([...picks.map(p => p.parts[2]), ...extras], rng)];
  const solution = picks.map(p => p.parts.map((w, c) => cols[c].indexOf(w)));
  return { lang, kind: "chains", cols, solution, compounds: picks, cross: 0 };
}

/** One sheet for a level. Strict attempts first (look-alike links wanted at the level); the loosest sheet if the data cannot give one. */
export function buildSheet(cfg: SheetLevel, band: Band, lang: Lang, rng: () => number = Math.random): Sheet {
  for (let attempt = 0; attempt < 600; attempt++) {
    const strict = attempt < 300;
    const sheet = cfg.kind === "pairs" ? buildPairs(cfg, band, lang, rng, strict) : buildChains(cfg, band, lang, rng);
    if (sheet) return sheet;
  }
  throw new Error(`wordsplit: no sheet for level ${cfg.level}, ${band}, ${lang}`);
}

/* ---- playing a sheet ---- */

export type LinkVerdict = { ok: true; link: Link } | { ok: false; reason: "far" | "busy" | "word" };

const linkedFwd = (links: Link[], r: Ref) => links.find(l => l.col === r.col && l.from === r.i);
const linkedBack = (links: Link[], r: Ref) => links.find(l => l.col + 1 === r.col && l.to === r.i);

/** Can the card still take a link, towards the next column or the one before? A tap on a card that cannot loosens its links. */
export const canLink = (links: Link[], r: Ref, columns: number) => (r.col < columns - 1 && !linkedFwd(links, r)) || (r.col > 0 && !linkedBack(links, r));

/**
 * May these two cards be joined? `a` and `b` may come in either order but must sit in neighbouring columns.
 * Pairs: the two words make a word of the dataset (either order). Chains: the link belongs to some chain of three, and
 * if the middle word is already tied to a neighbour the whole chain must exist.
 */
export function tryLink(sheet: Sheet, links: Link[], a: Ref, b: Ref): LinkVerdict {
  if (a.col > b.col) [a, b] = [b, a];
  if (b.col !== a.col + 1) return { ok: false, reason: "far" };
  if (linkedFwd(links, a) || linkedBack(links, b)) return { ok: false, reason: "busy" };
  const w = (r: Ref) => sheet.cols[r.col][r.i];
  const link: Link = { col: a.col, from: a.i, to: b.i };
  if (sheet.kind === "pairs") return joinWords(sheet.lang, w(a), w(b)) ? { ok: true, link } : { ok: false, reason: "word" };
  if (a.col === 0) {
    const next = linkedFwd(links, b);
    const ok = next ? joinThree(sheet.lang, w(a), w(b), sheet.cols[2][next.to]) !== null : startsChain(sheet.lang, w(a), w(b));
    return ok ? { ok: true, link } : { ok: false, reason: "word" };
  }
  const prev = linkedBack(links, a);
  const ok = prev ? joinThree(sheet.lang, sheet.cols[0][prev.from], w(a), w(b)) !== null : endsChain(sheet.lang, w(a), w(b));
  return ok ? { ok: true, link } : { ok: false, reason: "word" };
}

/** Every link made, and (chains) every chain closed. */
export function isSolved(sheet: Sheet, links: Link[]): boolean {
  const n = sheet.solution.length;
  return sheet.cols.slice(0, -1).every((_, col) => links.filter(l => l.col === col).length === n);
}

/** The words formed so far: a link of a pair sheet, a closed chain of a chain sheet. The link is the first one of the word (what the caller coloured). */
export function formed<L extends Link>(sheet: Sheet, links: L[]): { compound: Compound; link: L }[] {
  const out: { compound: Compound; link: L }[] = [];
  for (const l of links.filter(x => x.col === 0)) {
    if (sheet.kind === "pairs") {
      const hit = joinWords(sheet.lang, sheet.cols[0][l.from], sheet.cols[1][l.to]);
      if (hit) out.push({ compound: hit.compound, link: l });
    } else {
      const next = links.find(x => x.col === 1 && x.from === l.to);
      const c = next && joinThree(sheet.lang, sheet.cols[0][l.from], sheet.cols[1][l.to], sheet.cols[2][next.to]);
      if (c) out.push({ compound: c, link: l });
    }
  }
  return out;
}

/** Can the sheet still be finished, keeping every link made so far? False when a valid but unlucky link left a word without partner. */
export function completable(sheet: Sheet, links: Link[]): boolean {
  const n = sheet.solution.length;
  const { lang, cols } = sheet;
  if (sheet.kind === "pairs") {
    const taken = new Set(links.map(l => l.to));
    const owner = new Map<number, number>();
    const free = Array.from({ length: n }, (_, i) => i).filter(i => !links.some(l => l.from === i));
    const fits = (i: number, j: number) => !taken.has(j) && joinWords(lang, cols[0][i], cols[1][j]) !== null;
    const augment = (i: number, seen: Set<number>): boolean => {
      for (let j = 0; j < cols[1].length; j++) {
        if (!fits(i, j) || seen.has(j)) continue;
        seen.add(j);
        const o = owner.get(j);
        if (o === undefined || augment(o, seen)) {
          owner.set(j, i);
          return true;
        }
      }
      return false;
    };
    return free.every(i => augment(i, new Set()));
  }
  const usedB = new Set<number>();
  const usedC = new Set<number>();
  const search = (i: number): boolean => {
    if (i === n) return true;
    const fwd = links.find(l => l.col === 0 && l.from === i);
    for (let j = 0; j < n; j++) {
      if (usedB.has(j) || (fwd && fwd.to !== j)) continue;
      if (!fwd && links.some(l => l.col === 0 && l.to === j)) continue;
      const next = links.find(l => l.col === 1 && l.from === j);
      for (let k = 0; k < cols[2].length; k++) {
        if (usedC.has(k) || (next && next.to !== k)) continue;
        if (!next && links.some(l => l.col === 1 && l.to === k)) continue;
        if (!joinThree(lang, cols[0][i], cols[1][j], cols[2][k])) continue;
        usedB.add(j);
        usedC.add(k);
        if (search(i + 1)) return true;
        usedB.delete(j);
        usedC.delete(k);
      }
    }
    return false;
  };
  return search(0);
}

/* ---- stars ---- */

const bandPace: Record<Band, number> = { tiny: 2, kid: 1.6, teen: 1.2, adult: 1 };

/**
 * Seconds an excellent player needs: a look at the sheet, then about 2.4 s per link in a pair sheet (6 s per chain: two links and the
 * thinking in between), a little more for extra words and for every look-alike link to weigh up. A competent player takes about 1.5 times this.
 */
export const parSeconds = (cfg: SheetLevel, band: Band) => (3 + cfg.n * (cfg.kind === "pairs" ? 2.4 : 6) + cfg.extra * 0.6 + cfg.cross) * bandPace[band];

/**
 * Stars from mistakes (wrong links, and links that left a word stranded; one slip is small, and weighs less on big sheets) and speed
 * against par: at par or better the pace costs nothing, at 3 times par it takes a third (a clean but slow sheet never drops below two stars). One slip at a normal pace keeps three stars.
 */
export function starsForSheet(cfg: SheetLevel, band: Band, mistakes: number, seconds: number): Stars {
  const accuracy = Math.max(0.05, 1 - 0.12 * Math.sqrt(3 / cfg.n) * mistakes);
  const speed = 0.55 + 0.45 * Math.min(1, parSeconds(cfg, band) / Math.max(0.1, seconds));
  return starsFor(accuracy * speed);
}

/* ---- layout ---- */

export interface SheetFit {
  cols: number;
  /** card size, px */
  cw: number;
  ch: number;
  /** left edge of every column */
  xs: number[];
  /** height of the sheet: taller than the board when there are too many rows to tap comfortably (it scrolls) */
  height: number;
  fontSize: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Row pitch below which the sheet scrolls instead of squeezing the cards (px). */
export const MIN_PITCH = 40;

/** Cards of the board: columns spread over the width with a gap for the lines, rows spread over the height. */
export function fitSheet(w: number, h: number, counts: number[], longest: number): SheetFit {
  const cols = counts.length;
  const rows = Math.max(...counts);
  const height = Math.max(h, rows * MIN_PITCH);
  const gap = cols === 2 ? clamp(w * 0.2, 56, 170) : clamp(w * 0.12, 30, 110);
  const cw = Math.min(cols === 2 ? 230 : 170, (w - 16 - gap * (cols - 1)) / cols);
  const x0 = (w - (cw * cols + gap * (cols - 1))) / 2;
  const pitch = height / rows;
  const ch = clamp(pitch - 8, 32, 66);
  const fontSize = clamp(Math.min(ch * 0.42, (cw - 16) / (Math.max(longest, 3) * 0.74)), 10, 22);
  return { cols, cw, ch, xs: Array.from({ length: cols }, (_, c) => x0 + c * (cw + gap)), height, fontSize };
}

/** Vertical centre of a card; the cards of a column share the sheet's height evenly. */
export const cardY = (fit: SheetFit, count: number, i: number) => ((i + 0.5) * fit.height) / count;

/** The card under a point (a little forgiving: the whole row slot and a margin beside the card), or null. */
export function cardAt(fit: SheetFit, counts: number[], x: number, y: number): Ref | null {
  for (let col = 0; col < fit.cols; col++) {
    if (x < fit.xs[col] - 8 || x > fit.xs[col] + fit.cw + 8) continue;
    const i = Math.floor((y / fit.height) * counts[col]);
    return i >= 0 && i < counts[col] ? { col, i } : null;
  }
  return null;
}
