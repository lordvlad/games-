import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { crossings, degrees, dist, makeEdge, oddVertices, orient, pointAt, project, type Oriented, type Pt, type Shape } from "./graph";
import { SHAPES } from "./shapes";

export const GAME_ID = "line";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

/** Rough effort to draw a figure in one stroke: more lines, more junctions to choose at, more crossings, an awkward start. */
export function effort(s: Shape): number {
  return s.edges.length + 2 * degrees(s).filter(d => d >= 4).length + 0.8 * crossings(s) + (oddVertices(s).length ? 3 : 0);
}

/** The library sorted by effort and cut into MAX_LEVEL equal bands. */
export const LEVEL_SHAPES: Shape[][] = (() => {
  const ranked = SHAPES.map(s => [s, effort(s)] as const).sort((a, b) => a[1] - b[1]);
  const bands: Shape[][] = Array.from({ length: MAX_LEVEL }, () => []);
  ranked.forEach(([s], i) => bands[Math.floor((i * MAX_LEVEL) / ranked.length)].push(s));
  return bands;
})();

export interface Presentation {
  /** Pulse the vertex a one-stroke path has to start at. */
  startHint: boolean;
  /** Draw the vertices as dots; higher levels show bare lines only. */
  dots: boolean;
}
export const presentation = (level: number): Presentation => ({ startHint: level <= 3, dots: level <= 6 });

/** Mirrored always, turned by a quarter turn unless the figure has a clear "up". Keeps a small library fresh. */
export function variant(shape: Shape, rng: () => number = Math.random): Shape {
  const flip = rng() < 0.5;
  const turns = shape.up ? 0 : Math.floor(rng() * 4);
  const f = ([x, y]: Pt): Pt => {
    let px = flip ? 100 - x : x;
    let py = y;
    for (let i = 0; i < turns; i++) [px, py] = [100 - py, px];
    return [px, py];
  };
  return {
    ...shape,
    verts: shape.verts.map(f),
    edges: shape.edges.map(e => makeEdge(e.a, e.b, e.pts.map(f))),
    dots: shape.dots.map(d => ({ ...d, x: f([d.x, d.y])[0], y: f([d.x, d.y])[1] })),
  };
}

export function pickShape(level: number, avoid?: string, rng: () => number = Math.random): Shape {
  const pool = LEVEL_SHAPES[Math.max(1, Math.min(MAX_LEVEL, level)) - 1];
  const options = pool.length > 1 ? pool.filter(s => s.id !== avoid) : pool;
  return variant(options[Math.floor(rng() * options.length)], rng);
}

/** First try 3 stars, second 2, then 1. Watching the solution caps the round at 1. */
export const starsForAttempts = (attempts: number, peeked: boolean): Stars => (peeked ? 1 : starsFor(1 / Math.max(1, attempts)));

/** Distances in figure units (the figure is drawn in a 100x100 box). */
const GRAB = 13;
const LEAVE = 5;
const PICK = 13;
const FREEZE = 20;

export type TraceStatus = "idle" | "drawing" | "solved" | "failed";

/**
 * The stroke. Pointer positions go in; the tracer snaps them to the figure: you grab a vertex, drag along one of its lines,
 * and a line counts once its far end is reached. Used lines never count twice; lifting ends the attempt (or, when
 * `forgiving`, parks the pen at the last vertex so little fingers can carry on).
 */
export class Tracer {
  used = new Set<number>();
  trail: { edge: number; rev: boolean }[] = [];
  cur: number | null = null;
  lock: { o: Oriented; s: number } | null = null;
  status: TraceStatus = "idle";
  private pressed = false;

  constructor(
    readonly shape: Shape,
    readonly forgiving = false,
  ) {}

  reset() {
    this.used.clear();
    this.trail = [];
    this.cur = null;
    this.lock = null;
    this.status = "idle";
    this.pressed = false;
  }

  /** Where the pen tip is. */
  head(): Pt | null {
    if (this.lock) return pointAt(this.lock.o, this.lock.s);
    return this.cur === null ? null : this.shape.verts[this.cur];
  }

  down(p: Pt): boolean {
    if (this.status === "solved" || this.status === "failed") return false;
    if (this.cur !== null) {
      if (dist(p, this.shape.verts[this.cur]) > GRAB) return false;
    } else {
      let best = -1;
      let bd = GRAB;
      this.shape.verts.forEach((v, i) => {
        const d = dist(p, v);
        if (d <= bd) {
          bd = d;
          best = i;
        }
      });
      if (best < 0) return false;
      this.cur = best;
    }
    this.pressed = true;
    this.status = "drawing";
    return true;
  }

  move(p: Pt) {
    if (!this.pressed || this.status !== "drawing" || this.cur === null) return;
    if (!this.lock) {
      if (dist(p, this.shape.verts[this.cur]) <= LEAVE) return;
      this.pick(p);
      if (!this.lock) return;
    }
    let lock = this.lock!;
    let { o } = lock;
    const w = 24 + 0.15 * o.len;
    let hit = project(o, p, Math.max(0, lock.s - w), Math.min(o.len, lock.s + w), lock.s);
    if (lock.s < Math.max(25, o.len * 0.5)) {
      // Lines that leave a vertex together are hard to tell apart at first: while still near it, switch to a sibling the finger follows better.
      const keep = this.lock;
      this.pick(p, keep.o.edge, keep.o.rev, keep.s > 12);
      if (this.lock && this.lock !== keep) {
        const alt = project(this.lock.o, p, 0, Math.min(this.lock.o.len, 60), this.lock.s);
        if (alt.d + 1.5 < hit.d) {
          lock = this.lock;
          o = lock.o;
          hit = alt;
        } else this.lock = keep;
      } else this.lock = keep;
    }
    if (hit.d > FREEZE) return;
    lock.s = hit.s;
    if (lock.s <= 1 && dist(p, this.shape.verts[o.from]) <= LEAVE) {
      this.lock = null;
      return;
    }
    if (lock.s >= o.len - 1.2) this.commit(o);
  }

  /** Chooses which unused line leaves the current vertex, by which one the pointer is following. */
  private pick(p: Pt, skipEdge = -1, skipRev = false, skipWholeEdge = true) {
    let best: { o: Oriented; s: number } | null = null;
    let bd = PICK;
    this.shape.edges.forEach((e, i) => {
      if (this.used.has(i)) return;
      for (const rev of [false, true]) {
        if ((rev ? e.b : e.a) !== this.cur) continue;
        if (i === skipEdge && (skipWholeEdge || rev === skipRev)) continue;
        const o = orient(this.shape, i, rev);
        const hit = project(o, p, 0, Math.min(o.len * 0.5, 45), 0);
        if (hit.d < bd) {
          bd = hit.d;
          best = { o, s: hit.s };
        }
      }
    });
    this.lock = best;
  }

  private commit(o: Oriented) {
    this.used.add(o.edge);
    this.trail.push({ edge: o.edge, rev: o.rev });
    this.cur = o.to;
    this.lock = null;
    if (this.used.size === this.shape.edges.length) {
      this.status = "solved";
      this.pressed = false;
    } else if (!this.shape.edges.some((e, i) => !this.used.has(i) && (e.a === this.cur || e.b === this.cur))) {
      this.status = "failed"; // dead end: lines are left but none touches this vertex
      this.pressed = false;
    }
  }

  up() {
    if (!this.pressed) return;
    this.pressed = false;
    if (this.status !== "drawing") return;
    this.lock = null;
    if (this.used.size === 0) {
      this.cur = null;
      this.status = "idle";
    } else if (this.forgiving) this.status = "idle";
    else this.status = "failed";
  }
}
