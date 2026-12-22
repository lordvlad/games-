import { expect, test } from "bun:test";
import {
  ciede2000, colourDistance, colourPairOk, CVD_KINDS, cvdDistance, hexToRgb, isHexColour, rgbToLab, simulateCvd, type Lab,
} from "../src/oddone-engine/colour";

/** The 34 test pairs of Sharma, Wu, Dalal (2005): [L1,a1,b1, L2,a2,b2, expected dE00]. */
const SHARMA: readonly (readonly number[])[] = [
  [50.0, 2.6772, -79.7751, 50.0, 0.0, -82.7485, 2.0425],
  [50.0, 3.1571, -77.2803, 50.0, 0.0, -82.7485, 2.8615],
  [50.0, 2.8361, -74.02, 50.0, 0.0, -82.7485, 3.4412],
  [50.0, -1.3802, -84.2814, 50.0, 0.0, -82.7485, 1.0],
  [50.0, -1.1848, -84.8006, 50.0, 0.0, -82.7485, 1.0],
  [50.0, -0.9009, -85.5211, 50.0, 0.0, -82.7485, 1.0],
  [50.0, 0.0, 0.0, 50.0, -1.0, 2.0, 2.3669],
  [50.0, -1.0, 2.0, 50.0, 0.0, 0.0, 2.3669],
  [50.0, 2.49, -0.001, 50.0, -2.49, 0.0009, 7.1792],
  [50.0, 2.49, -0.001, 50.0, -2.49, 0.001, 7.1792],
  [50.0, 2.49, -0.001, 50.0, -2.49, 0.0011, 7.2195],
  [50.0, 2.49, -0.001, 50.0, -2.49, 0.0012, 7.2195],
  [50.0, -0.001, 2.49, 50.0, 0.0009, -2.49, 4.8045],
  [50.0, -0.001, 2.49, 50.0, 0.001, -2.49, 4.8045],
  [50.0, -0.001, 2.49, 50.0, 0.0011, -2.49, 4.7461],
  [50.0, 2.5, 0.0, 50.0, 0.0, -2.5, 4.3065],
  [50.0, 2.5, 0.0, 73.0, 25.0, -18.0, 27.1492],
  [50.0, 2.5, 0.0, 61.0, -5.0, 29.0, 22.8977],
  [50.0, 2.5, 0.0, 56.0, -27.0, -3.0, 31.903],
  [50.0, 2.5, 0.0, 58.0, 24.0, 15.0, 19.4535],
  [50.0, 2.5, 0.0, 50.0, 3.1736, 0.5854, 1.0],
  [50.0, 2.5, 0.0, 50.0, 3.2972, 0.0, 1.0],
  [50.0, 2.5, 0.0, 50.0, 1.8634, 0.5757, 1.0],
  [50.0, 2.5, 0.0, 50.0, 3.2592, 0.335, 1.0],
  [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
  [63.0109, -31.0961, -5.8663, 62.8187, -29.7946, -4.0864, 1.263],
  [61.2901, 3.7196, -5.3901, 61.4292, 2.248, -4.962, 1.8731],
  [35.0831, -44.1164, 3.7933, 35.0232, -40.0716, 1.5901, 1.8645],
  [22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
  [36.4612, 47.858, 18.3852, 36.2715, 50.5065, 21.2231, 1.4146],
  [90.8027, -2.0831, 1.441, 91.1528, -1.6435, 0.0447, 1.4441],
  [90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381],
  [6.7747, -0.2908, -2.4247, 5.8714, -0.0985, -2.2286, 0.6377],
  [2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
];

const lab = (L: number, a: number, b: number): Lab => ({ L, a, b });

test("CIEDE2000 matches all 34 Sharma/Wu/Dalal reference pairs (both argument orders)", () => {
  expect(SHARMA.length).toBe(34);
  for (const [i, row] of SHARMA.entries()) {
    const p = lab(row[0], row[1], row[2]);
    const q = lab(row[3], row[4], row[5]);
    expect(Math.abs(ciede2000(p, q) - row[6]), `pair ${i + 1} forward`).toBeLessThan(1e-4);
    expect(Math.abs(ciede2000(q, p) - row[6]), `pair ${i + 1} reverse`).toBeLessThan(1e-4);
  }
});

test("hue-angle wraparound pairs (7-15 straddle the 0/360 degree boundary) are exact", () => {
  for (const i of [6, 7, 8, 9, 10, 11, 12, 13, 14]) {
    const row = SHARMA[i];
    expect(ciede2000(lab(row[0], row[1], row[2]), lab(row[3], row[4], row[5]))).toBeCloseTo(row[6], 4);
  }
});

test("hex parsing and validation", () => {
  expect(isHexColour("#fff")).toBe(true);
  expect(isHexColour("#FfA0b1")).toBe(true);
  for (const bad of ["fff", "#ffff", "#ggg", "#12345", "#1234567", "", "#"]) expect(isHexColour(bad)).toBe(false);
  expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
  expect(hexToRgb("#1a2B3c")).toEqual([0x1a, 0x2b, 0x3c]);
  expect(hexToRgb("#0f8")).toEqual([0, 255, 136]);
  expect(() => hexToRgb("red")).toThrow();
});

test("rgbToLab anchors: white, black", () => {
  const w = rgbToLab([255, 255, 255]);
  expect(w.L).toBeCloseTo(100, 2);
  expect(Math.abs(w.a)).toBeLessThan(0.01);
  expect(Math.abs(w.b)).toBeLessThan(0.01);
  expect(rgbToLab([0, 0, 0]).L).toBeCloseTo(0, 6);
  const red = rgbToLab([255, 0, 0]);
  expect(red.L).toBeCloseTo(53.24, 1);
  expect(red.a).toBeCloseTo(80.09, 0);
});

test("identical colours are at distance 0, distance is symmetric", () => {
  expect(colourDistance("#3366cc", "#3366cc")).toBe(0);
  expect(cvdDistance("#3366cc", "#3366CC")).toBe(0);
  const pairs: [string, string][] = [["#ff0000", "#00ff00"], ["#123456", "#abcdef"], ["#fa0", "#05a"], ["#808080", "#ffffff"]];
  for (const [a, b] of pairs) {
    expect(colourDistance(a, b)).toBeCloseTo(colourDistance(b, a), 9);
    expect(cvdDistance(a, b)).toBeCloseTo(cvdDistance(b, a), 9);
  }
});

test("black vs white is about 100", () => {
  expect(colourDistance("#000000", "#ffffff")).toBeGreaterThan(99);
  expect(colourDistance("#000", "#fff")).toBeLessThan(101);
});

test("red vs green collapses under protan/deutan simulation", () => {
  const normal = colourDistance("#ff0000", "#00ff00");
  const red = hexToRgb("#ff0000");
  const green = hexToRgb("#00ff00");
  for (const kind of ["protan", "deutan"] as const) {
    const d = ciede2000(rgbToLab(simulateCvd(red, kind)), rgbToLab(simulateCvd(green, kind)));
    expect(d).toBeLessThan(normal / 2);
  }
  expect(cvdDistance("#ff0000", "#00ff00")).toBeLessThan(normal / 2);
  expect(cvdDistance("#d62728", "#2ca02c")).toBeLessThan(colourDistance("#d62728", "#2ca02c") / 5);
});

test("greys stay grey under every simulation", () => {
  for (const v of [0, 40, 128, 200, 255]) {
    for (const kind of CVD_KINDS) {
      const out = simulateCvd([v, v, v], kind);
      for (const c of out) expect(Math.abs(c - v)).toBeLessThan(0.5);
    }
  }
});

test("simulation output stays in 0..255", () => {
  for (const hex of ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff"]) {
    for (const kind of CVD_KINDS) {
      for (const c of simulateCvd(hexToRgb(hex), kind)) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(255);
      }
    }
  }
});

test("colourPairOk applies both thresholds and honours overrides", () => {
  expect(colourPairOk("#000000", "#ffffff")).toBe(true);
  expect(colourPairOk("#ff0000", "#00ff00")).toBe(true);
  expect(colourPairOk("#d62728", "#2ca02c")).toBe(false);
  expect(colourPairOk("#d62728", "#2ca02c", 20, 0)).toBe(true);
  expect(colourPairOk("#336699", "#336699", 0, 0)).toBe(true);
  expect(colourPairOk("#336699", "#346699")).toBe(false);
});
