/**
 * The boards of Maze friends as graphs: nodes are dot positions, edges join dots a path may step between. The engine in `logic.ts`
 * (solver, generator, pen) only ever sees `Graph`; the flat n x n grid and the cube surface are two instances.
 */

export interface Graph {
  /** Number of nodes. */
  size: number;
  /** Neighbours of every node. */
  nb: number[][];
}

/** Anything the engine takes as a board: a graph, or a plain number `n` for the flat n x n grid. */
export type Shape = number | Graph;

const GRIDS = new Map<number, Graph>();

/** The flat n x n grid, cells numbered row by row (cell = row * n + col), neighbours listed up, left, right, down. */
export function gridGraph(n: number): Graph {
  let g = GRIDS.get(n);
  if (!g) {
    g = {
      size: n * n,
      nb: Array.from({ length: n * n }, (_, c) => {
        const r = Math.floor(c / n);
        const col = c % n;
        const list: number[] = [];
        if (r > 0) list.push(c - n);
        if (col > 0) list.push(c - 1);
        if (col < n - 1) list.push(c + 1);
        if (r < n - 1) list.push(c + n);
        return list;
      }),
    };
    GRIDS.set(n, g);
  }
  return g;
}

export const asGraph = (s: Shape): Graph => (typeof s === "number" ? gridGraph(s) : s);

// ---------------------------------------------------------------- the cube

/**
 * The three faces of a cube that an isometric picture shows: top, left and right, each n x n cells (3 n^2 nodes). Cells are numbered
 * face by face, then row by row inside the face: cell = face * n^2 + row * n + col. Two cells are adjacent when they share an edge,
 * also across the three folds (the hidden faces are not part of the board, so the silhouette cells simply have fewer neighbours).
 *
 * Face coordinates (e1 runs up-left on screen, e2 up-right, both away from the near corner C where all three faces meet):
 * - top:   col along e1, row along e2;
 * - left:  col along e1, row straight down;
 * - right: col along e2, row straight down.
 * Folds: top(col, 0) - left(col, 0)   (the edge C -> e1),
 *        top(0, row) - right(row, 0)  (the edge C -> e2),
 *        left(0, row) - right(0, row) (the vertical edge below C).
 * The three cells that touch C are pairwise adjacent, so the graph has a triangle and is not bipartite.
 */
export const TOP = 0;
export const LEFT = 1;
export const RIGHT = 2;

export interface CubeGraph extends Graph {
  /** Face size (cells per side). */
  n: number;
}

const CUBES = new Map<number, CubeGraph>();

export const cubeCell = (n: number, face: number, row: number, col: number) => face * n * n + row * n + col;

/** Edges: 6 n (n - 1) inside the faces plus 3 n across the folds = 6 n^2 - 3 n. */
export const cubeEdgeCount = (n: number) => 6 * n * n - 3 * n;

export function cubeGraph(n: number): CubeGraph {
  let g = CUBES.get(n);
  if (!g) {
    const size = 3 * n * n;
    const nb: number[][] = Array.from({ length: size }, () => []);
    for (let f = 0; f < 3; f++) {
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const cell = cubeCell(n, f, r, c);
          if (r > 0) nb[cell].push(cell - n);
          if (c > 0) nb[cell].push(cell - 1);
          if (c < n - 1) nb[cell].push(cell + 1);
          if (r < n - 1) nb[cell].push(cell + n);
        }
      }
    }
    const join = (a: number, b: number) => {
      nb[a].push(b);
      nb[b].push(a);
    };
    for (let i = 0; i < n; i++) {
      join(cubeCell(n, TOP, 0, i), cubeCell(n, LEFT, 0, i));
      join(cubeCell(n, TOP, i, 0), cubeCell(n, RIGHT, 0, i));
      join(cubeCell(n, LEFT, i, 0), cubeCell(n, RIGHT, i, 0));
    }
    g = { size, nb, n };
    CUBES.set(n, g);
  }
  return g;
}

export type Pt = readonly [number, number];

export interface CubeGeometry {
  /** Cell centres, screen coordinates in units of one cell edge (the near corner C is the origin, y grows downwards). */
  centres: Pt[];
  /** The four corners of every cell's rhombus. */
  tiles: Pt[][];
  /** Face (0 top, 1 left, 2 right) of every cell. */
  face: number[];
  /** The hexagon outline (silhouette), clockwise from the top vertex. */
  outline: Pt[];
  /** Bounding box of the outline. */
  minX: number;
  minY: number;
  width: number;
  height: number;
}

const COS30 = Math.sqrt(3) / 2;
const E1: Pt = [-COS30, -0.5];
const E2: Pt = [COS30, -0.5];
const DOWN: Pt = [0, 1];

const GEOS = new Map<number, CubeGeometry>();

/** The classic 30 degree isometric drawing: every cell is a rhombus with edges of length 1 (angles 60 and 120 degrees). */
export function cubeGeometry(n: number): CubeGeometry {
  let geo = GEOS.get(n);
  if (!geo) {
    const centres: Pt[] = [];
    const tiles: Pt[][] = [];
    const face: number[] = [];
    // per face: the screen axes of its column and row direction
    const axes: [Pt, Pt][] = [
      [E1, E2],
      [E1, DOWN],
      [E2, DOWN],
    ];
    for (let f = 0; f < 3; f++) {
      const [a, b] = axes[f];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const at = (dc: number, dr: number): Pt => [(c + dc) * a[0] + (r + dr) * b[0], (c + dc) * a[1] + (r + dr) * b[1]];
          centres.push(at(0.5, 0.5));
          tiles.push([at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
          face.push(f);
        }
      }
    }
    const outline: Pt[] = [
      [0, -n],
      [n * E2[0], n * E2[1]],
      [n * E2[0], n * E2[1] + n],
      [0, n],
      [n * E1[0], n * E1[1] + n],
      [n * E1[0], n * E1[1]],
    ];
    geo = { centres, tiles, face, outline, minX: -n * COS30, minY: -n, width: 2 * n * COS30, height: 2 * n };
    GEOS.set(n, geo);
  }
  return geo;
}

// ---------------------------------------------------------------- pointing

/** How far along a step the finger must be before the pen takes it (the flat grid's 0.6 dots). */
export const STEP_FRACTION = 0.6;

/**
 * The neighbour of `tip` the finger at (x, y) points to, or -1 while it is still near the tip. `centres` are the nodes' screen
 * positions. The neighbour whose direction from the tip best matches the finger's movement (largest cosine) wins, and the finger
 * must be `STEP_FRACTION` of that step away along it, so a wobble never skips a node; once a step is taken the finger is only
 * `1 - STEP_FRACTION` along the way back, so it never flaps between two. Works on any graph: at a fold the neighbours lie in other
 * screen directions, at the cube corner the four neighbours are 90 degrees apart, so the choice stays unambiguous.
 */
export function pickNeighbour(g: Graph, centres: readonly Pt[], tip: number, x: number, y: number): number {
  const [cx, cy] = centres[tip];
  const dx = x - cx;
  const dy = y - cy;
  const len = Math.hypot(dx, dy);
  if (len === 0) return -1;
  let best = -1;
  let bestCos = -2;
  let bestStep = 1;
  for (const c of g.nb[tip]) {
    const vx = centres[c][0] - cx;
    const vy = centres[c][1] - cy;
    const step = Math.hypot(vx, vy);
    const cos = (dx * vx + dy * vy) / (len * step);
    if (cos > bestCos) {
      bestCos = cos;
      best = c;
      bestStep = step;
    }
  }
  return best >= 0 && len * bestCos >= STEP_FRACTION * bestStep ? best : -1;
}

/** The node nearest to (x, y) within `radius` of its centre, or -1. */
export function nearestNode(centres: readonly Pt[], x: number, y: number, radius: number): number {
  let best = -1;
  let bd = radius * radius;
  for (let i = 0; i < centres.length; i++) {
    const d = (centres[i][0] - x) ** 2 + (centres[i][1] - y) ** 2;
    if (d <= bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}
