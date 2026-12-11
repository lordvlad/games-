import { arcPts, circles, complete, curve, flower, lines, make, nested, ngonPts, polar, poly, polyInCircle, sierpinski, starInCircle, starPoly } from "./build";
import type { Pt, Shape } from "./graph";

/**
 * The library. Every figure is a connected graph with 0 or 2 odd vertices, so it can be drawn in one stroke without
 * retracing a line (the test suite checks this for all of them). Crossings that are not vertices are allowed.
 * Inspired by classic one-stroke ("unicursal") puzzles: the envelope, the pentagram, K5, the Venn rings.
 */

const p = (x: number, y: number): Pt => [x, y];
const petal = (cx: number, cy: number, deg: number, reach: number, spread = 28): number[] => {
  const c1 = polar(cx, cy, reach, deg - spread);
  const c2 = polar(cx, cy, reach, deg + spread);
  return [c1[0], c1[1], c2[0], c2[1]];
};

// --- simple lines and curves -------------------------------------------------------------------------------------
const simple: Shape[] = [
  make("line", [p(10, 50), p(90, 50)], [[0, 1]]),
  make("vee", [p(15, 20), p(50, 85), p(85, 20)], [[0, 1], [1, 2]]),
  make("zigzag", [p(10, 70), p(30, 30), p(50, 70), p(70, 30), p(90, 70)], [[0, 1], [1, 2], [2, 3], [3, 4]]),
  make("rainbow", [p(10, 70), p(90, 70)], [[0, 1, 50, -20]]),
  make("wave", [p(5, 50), p(50, 50), p(95, 50)], [[0, 1, 27, 10], [1, 2, 72, 90]]),
  make("snake", [p(5, 50), p(35, 50), p(65, 50), p(95, 50)], [[0, 1, 20, 5], [1, 2, 50, 95], [2, 3, 80, 5]]),
  make("ribbon", [p(10, 80), p(90, 20)], [[0, 1, 120, 90, -20, 10]]),
  make("spiral", [p(50, 50), p(50, 90)], [
    {
      a: 0,
      b: 1,
      pts: Array.from({ length: 120 }, (_, i) => {
        const t = (i / 119) * 2.4 * 2 * Math.PI;
        return polar(50, 50, 3 + (t / (2.4 * 2 * Math.PI)) * 37, t * (180 / Math.PI));
      }),
    },
  ]),
];

// --- polygons and round things -----------------------------------------------------------------------------------
const rounds: Shape[] = [
  poly("triangle", ngonPts(3), { up: true }),
  poly("square", ngonPts(4, 40, -45)),
  poly("diamond", ngonPts(4)),
  poly("pentagon", ngonPts(5), { up: true }),
  poly("hexagon", ngonPts(6, 40, 0)),
  poly("octagon", ngonPts(8, 40, -22.5)),
  make("circle", [p(10, 50), p(90, 50)], [
    { a: 0, b: 1, pts: arcPts(50, 50, 40, 180, 360) },
    { a: 1, b: 0, pts: arcPts(50, 50, 40, 0, 180) },
  ]),
  make("heart", [p(50, 92), p(50, 28)], [[0, 1, 5, 62, 0, 0], [0, 1, 95, 62, 100, 0]], { up: true }),
  make("drop", [p(50, 6), p(50, 92)], [[0, 1, 50, 38, 0, 52], [0, 1, 50, 38, 100, 52]], { up: true }),
  make("moon", [p(62, 8), p(62, 92)], [[0, 1, -22, 50], [0, 1, 38, 50]], { up: true }),
  make("leaf", [p(50, 82), p(50, 8), p(50, 98)], [[0, 1, -5, 48], [0, 1, 105, 48], [0, 2]], { up: true }),
  make("lens", [p(8, 50), p(92, 50)], [[0, 1, 50, -25], [0, 1, 50, 125]]),
  make(
    "cloud",
    [p(22, 74), p(78, 74), p(82, 46), p(55, 30), p(24, 44)],
    [[0, 1], [1, 2, 102, 62], [2, 3, 90, 18], [3, 4, 38, 8], [4, 0, -6, 58]],
    { up: true },
  ),
];

// --- things -------------------------------------------------------------------------------------------------------
const fishBody = (extra: number[][] = []): Parameters<typeof make>[2] => [[0, 1, 40, 10], [0, 1, 40, 90], [1, 2], [2, 3], [3, 1], ...extra];
const things: Shape[] = [
  make("fish", [p(10, 50), p(68, 50), p(92, 28), p(92, 72)], fishBody(), { dots: [{ x: 26, y: 44, r: 3 }] }),
  make("fish-fin", [p(10, 50), p(68, 50), p(92, 28), p(92, 72), p(34, 29), p(52, 29), p(44, 10)], [
    [0, 4, 18, 32],
    [4, 5, 43, 26],
    [5, 1, 62, 32],
    [0, 1, 40, 90],
    [1, 2],
    [2, 3],
    [3, 1],
    [4, 6],
    [6, 5],
  ], { dots: [{ x: 24, y: 47, r: 3 }] }),
  make("envelope", [p(20, 85), p(80, 85), p(80, 45), p(20, 45), p(50, 12)], [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3], [2, 4], [3, 4]], { up: true }),
  make("kite", [p(50, 6), p(14, 40), p(86, 40), p(50, 94)], [[0, 1], [1, 3], [3, 2], [2, 0], [0, 3]], { up: true }),
  make("bowtie", [p(12, 22), p(88, 22), p(12, 78), p(88, 78)], [[0, 1], [1, 2], [2, 3], [3, 0]]),
  make("hourglass", [p(15, 12), p(85, 12), p(15, 88), p(85, 88), p(50, 50)], [[0, 1], [1, 4], [4, 2], [2, 3], [3, 4], [4, 0]]),
  make("infinity", [p(50, 50)], [[0, 0, 112, -5, 112, 105], [0, 0, -12, -5, -12, 105]]),
  make("ice-cream", [p(24, 52), p(76, 52), p(50, 96)], [[0, 1], [0, 2], [2, 1], [0, 1, 50, -22]], { up: true }),
  make("sailboat", [p(8, 70), p(46, 70), p(76, 70), p(94, 70), p(78, 90), p(26, 90), p(46, 14)], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 2]], { up: true }),
  poly("tree", [p(50, 5), p(76, 36), p(63, 36), p(86, 66), p(65, 66), p(65, 92), p(35, 92), p(35, 66), p(14, 66), p(37, 36), p(24, 36)], { up: true }),
  poly("arrow", [p(8, 38), p(54, 38), p(54, 14), p(94, 50), p(54, 86), p(54, 62), p(8, 62)]),
  poly("plus", [p(36, 8), p(64, 8), p(64, 36), p(92, 36), p(92, 64), p(64, 64), p(64, 92), p(36, 92), p(36, 64), p(8, 64), p(8, 36), p(36, 36)]),
  poly("crown", [p(10, 88), p(10, 30), p(30, 56), p(50, 14), p(70, 56), p(90, 30), p(90, 88)], { up: true }),
  poly("bolt", [p(62, 4), p(24, 56), p(46, 56), p(34, 96), p(78, 40), p(54, 40), p(76, 4)]),
  poly("castle", [p(8, 92), p(8, 28), p(22, 28), p(22, 42), p(34, 42), p(34, 28), p(66, 28), p(66, 42), p(78, 42), p(78, 28), p(92, 28), p(92, 92), p(60, 92), p(60, 66), p(40, 66), p(40, 92)], { up: true }),
  poly("house", [p(50, 6), p(92, 42), p(80, 42), p(80, 92), p(58, 92), p(58, 62), p(42, 62), p(42, 92), p(20, 92), p(20, 42), p(8, 42)], { up: true }),
  poly("cat", [p(14, 8), p(38, 28), p(62, 28), p(86, 8), p(92, 58), p(76, 90), p(24, 90), p(8, 58)], { up: true, dots: [{ x: 36, y: 52, r: 3.5 }, { x: 64, y: 52, r: 3.5 }] }),
  poly("rocket", [p(50, 4), p(66, 28), p(66, 66), p(88, 90), p(62, 84), p(50, 96), p(38, 84), p(12, 90), p(34, 66), p(34, 28)], { up: true, dots: [{ x: 50, y: 40, r: 6 }] }),
  poly("flag", [p(14, 6), p(86, 6), p(70, 28), p(86, 50), p(26, 50), p(26, 96), p(14, 96)], { up: true }),
  make(
    "butterfly",
    [p(50, 50), p(50, 20), p(50, 88)],
    [
      [0, 0, ...petal(50, 50, -38, 62)],
      [0, 0, ...petal(50, 50, -142, 62)],
      [0, 0, ...petal(50, 50, 38, 46)],
      [0, 0, ...petal(50, 50, 142, 46)],
      [0, 1],
      [0, 2],
    ],
    { up: true },
  ),
  make(
    "pinwheel",
    [p(50, 50), ...[0, 90, 180, 270].flatMap(a => [polar(50, 50, 44, a - 90), polar(50, 50, 30, a - 40)])],
    [0, 1, 2, 3].flatMap(i => [[0, 1 + 2 * i], [1 + 2 * i, 2 + 2 * i], [2 + 2 * i, 0]]),
  ),
  make(
    "windmill",
    [p(50, 50), ...[0, 60, 120, 180, 240, 300].flatMap(a => [polar(50, 50, 44, a - 90), polar(50, 50, 28, a - 45)])],
    [0, 1, 2, 3, 4, 5].flatMap(i => [[0, 1 + 2 * i], [1 + 2 * i, 2 + 2 * i], [2 + 2 * i, 0]]),
  ),
  make(
    "umbrella",
    [p(8, 50), p(92, 50), p(71, 50), p(50, 50), p(29, 50), p(50, 92), p(66, 92)],
    [
      [0, 1, 50, -30],
      [1, 2, 87, 62],
      [2, 3, 60, 62],
      [3, 4, 40, 62],
      [4, 0, 14, 62],
      [3, 5],
      [5, 6, 58, 106],
    ],
    { up: true },
  ),
  make("bird", [p(8, 40), p(50, 62), p(92, 40), p(50, 82)], [[0, 1, 25, 30], [1, 2, 75, 30], [2, 3, 78, 76], [3, 0, 22, 76]], { up: true }),
  make("lollipop", [p(50, 68), p(50, 96)], [
    { a: 0, b: 0, pts: arcPts(50, 38, 30, 90, 450) },
    [0, 1],
  ], { up: true }),
];

// --- stars and polygon webs ---------------------------------------------------------------------------------------
const webs: Shape[] = [
  starPoly("star5", 5, 2),
  starPoly("star7", 7, 2),
  starPoly("star7b", 7, 3),
  starPoly("star8", 8, 3),
  starPoly("star9", 9, 2),
  starPoly("star9b", 9, 4),
  starPoly("star10", 10, 3),
  starPoly("star11", 11, 4),
  complete("k5", 5),
  complete("k7", 7),
  starInCircle("pentagram-circle", 5, 2),
  starInCircle("heptagram-circle", 7, 2),
  starInCircle("heptagram-circle3", 7, 3),
  polyInCircle("triangle-circle", 3),
  polyInCircle("square-circle", 4),
  polyInCircle("pentagon-circle", 5),
  polyInCircle("hexagon-circle", 6),
  lines("pentagram-lines", ngonPts(5).map((q, i, a) => [q, a[(i + 2) % 5]] as [Pt, Pt]), true),
  lines("hexagram", ngonPts(6).map((q, i, a) => [q, a[(i + 2) % 6]] as [Pt, Pt])),
  nested("nested-square", 4, 3),
  nested("nested-triangle", 3, 3, true),
  nested("nested-pentagon", 5, 2, true),
  sierpinski("sierpinski-1", 1),
  sierpinski("sierpinski-2", 2),
  sierpinski("sierpinski-3", 3),
  ...[3, 4, 5, 6, 7, 8].map(n => flower(`flower-${n}`, n)),
];

// --- circles ------------------------------------------------------------------------------------------------------
const rings: Shape[] = [
  circles("venn-2", [[35, 50, 25], [65, 50, 25]]),
  circles("venn-3", [[40, 40, 26], [60, 40, 26], [50, 58, 26]], true),
  circles("chain-3", [[22, 50, 22], [48, 50, 22], [74, 50, 22]]),
  circles("chain-4", [[16, 50, 22], [42, 50, 22], [68, 50, 22], [94, 50, 22]]),
  circles("ring-4", [[40, 40, 16], [68, 40, 16], [68, 68, 16], [40, 68, 16]]),
  circles("flower-of-life", [[50, 50, 20], ...Array.from({ length: 6 }, (_, i) => polar(50, 50, 20, 60 * i)).map(q => [q[0], q[1], 20] as [number, number, number])]),
];

// --- self-crossing closed curves ----------------------------------------------------------------------------------
const knots: Shape[] = [
  curve("trefoil", t => p(Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t))),
  curve("lemniscate", t => p(Math.sin(t), Math.sin(2 * t) / 2)),
  curve("lissajous-3-2", t => p(Math.sin(3 * t), Math.sin(2 * t))),
  curve("epitrochoid", t => p(5 * Math.cos(t) + 2 * Math.cos(5 * t), 5 * Math.sin(t) + 2 * Math.sin(5 * t))),
  curve("hypotrochoid", t => p(2 * Math.cos(t) + 5 * Math.cos((2 * t) / 3), 2 * Math.sin(t) - 5 * Math.sin((2 * t) / 3)), 3),
];

export const SHAPES: Shape[] = [...simple, ...rounds, ...things, ...webs, ...rings, ...knots];
