/**
 * Colour maths for the odd-one-out engine: hex parsing, sRGB -> CIELAB (D65), CIEDE2000 and colour-vision-deficiency
 * (CVD) simulation. Pure and deterministic; no DOM, no randomness.
 *
 * The engine uses these to guarantee that two colours which a puzzle needs to tell apart are far enough apart both for
 * normal vision and for the three dichromat types.
 */

export interface Lab {
  L: number;
  a: number;
  b: number;
}

/** sRGB, each channel 0..255. */
export type Rgb = readonly [number, number, number];

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** True for `#RGB` or `#RRGGBB` (case-insensitive). */
export function isHexColour(s: string): boolean {
  return typeof s === "string" && HEX_RE.test(s);
}

/** Parses `#RGB` / `#RRGGBB` into 0..255 channels; throws on anything else. */
export function hexToRgb(hex: string): Rgb {
  if (!isHexColour(hex)) throw new Error(`invalid hex colour: ${String(hex)}`);
  const h = hex.slice(1);
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

// ---- sRGB <-> linear ----------------------------------------------------------------------------------------------------

/** sRGB channel 0..255 -> linear light 0..1. */
function toLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** Linear light -> sRGB channel 0..255 (clamped to the gamut, not rounded). */
function fromLinear(v: number): number {
  const x = v <= 0 ? 0 : v >= 1 ? 1 : v;
  const s = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return s * 255;
}

// ---- CIELAB -------------------------------------------------------------------------------------------------------------

const WHITE_X = 0.95047;
const WHITE_Y = 1.0;
const WHITE_Z = 1.08883;
const EPS = 216 / 24389;
const KAPPA = 24389 / 27;

function labF(t: number): number {
  return t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116;
}

/** sRGB -> linear -> XYZ (D65) -> CIELAB with the D65 reference white. */
export function rgbToLab(rgb: Rgb): Lab {
  const r = toLinear(rgb[0]);
  const g = toLinear(rgb[1]);
  const b = toLinear(rgb[2]);
  const x = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
  const fx = labF(x / WHITE_X);
  const fy = labF(y / WHITE_Y);
  const fz = labF(z / WHITE_Z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

// ---- CIEDE2000 ----------------------------------------------------------------------------------------------------------

const RAD = Math.PI / 180;
const POW25_7 = Math.pow(25, 7);

/** Hue angle in degrees in [0, 360); 0 for the achromatic point. */
function hueDeg(b: number, a: number): number {
  if (a === 0 && b === 0) return 0;
  const h = Math.atan2(b, a) / RAD;
  return h < 0 ? h + 360 : h;
}

/** CIEDE2000 colour difference (Sharma, Wu, Dalal 2005) with kL = kC = kH = 1. */
export function ciede2000(x: Lab, y: Lab): number {
  const c1 = Math.hypot(x.a, x.b);
  const c2 = Math.hypot(y.a, y.b);
  const cBar = (c1 + c2) / 2;
  const cBar7 = Math.pow(cBar, 7);
  const g = 0.5 * (1 - Math.sqrt(cBar7 / (cBar7 + POW25_7)));
  const a1p = (1 + g) * x.a;
  const a2p = (1 + g) * y.a;
  const c1p = Math.hypot(a1p, x.b);
  const c2p = Math.hypot(a2p, y.b);
  const h1p = hueDeg(x.b, a1p);
  const h2p = hueDeg(y.b, a2p);

  const dLp = y.L - x.L;
  const dCp = c2p - c1p;
  let dhp = 0;
  if (c1p * c2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((dhp / 2) * RAD);

  const lBarP = (x.L + y.L) / 2;
  const cBarP = (c1p + c2p) / 2;
  let hBarP: number;
  if (c1p * c2p === 0) {
    hBarP = h1p + h2p;
  } else if (Math.abs(h1p - h2p) <= 180) {
    hBarP = (h1p + h2p) / 2;
  } else if (h1p + h2p < 360) {
    hBarP = (h1p + h2p + 360) / 2;
  } else {
    hBarP = (h1p + h2p - 360) / 2;
  }

  const t =
    1 -
    0.17 * Math.cos((hBarP - 30) * RAD) +
    0.24 * Math.cos(2 * hBarP * RAD) +
    0.32 * Math.cos((3 * hBarP + 6) * RAD) -
    0.2 * Math.cos((4 * hBarP - 63) * RAD);
  const dTheta = 30 * Math.exp(-(((hBarP - 275) / 25) ** 2));
  const cBarP7 = Math.pow(cBarP, 7);
  const rC = 2 * Math.sqrt(cBarP7 / (cBarP7 + POW25_7));
  const lm50 = (lBarP - 50) * (lBarP - 50);
  const sL = 1 + (0.015 * lm50) / Math.sqrt(20 + lm50);
  const sC = 1 + 0.045 * cBarP;
  const sH = 1 + 0.015 * cBarP * t;
  const rT = -Math.sin(2 * dTheta * RAD) * rC;

  const l = dLp / sL;
  const c = dCp / sC;
  const h = dHp / sH;
  return Math.sqrt(l * l + c * c + h * h + rT * c * h);
}

// ---- colour-vision deficiency -------------------------------------------------------------------------------------------

export type CvdKind = "protan" | "deutan" | "tritan";
export const CVD_KINDS: readonly CvdKind[] = ["protan", "deutan", "tritan"];

/** Machado, Oliveira, Fernandes (2009), severity 1.0, row-major 3x3 acting on linear RGB. */
const CVD_MATRIX: Record<CvdKind, readonly number[]> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** Simulates how a dichromat of the given kind sees `rgb`: matrix in linear RGB, clamped, gamma-encoded back. */
export function simulateCvd(rgb: Rgb, kind: CvdKind): Rgb {
  const m = CVD_MATRIX[kind];
  const r = toLinear(rgb[0]);
  const g = toLinear(rgb[1]);
  const b = toLinear(rgb[2]);
  return [
    fromLinear(m[0] * r + m[1] * g + m[2] * b),
    fromLinear(m[3] * r + m[4] * g + m[5] * b),
    fromLinear(m[6] * r + m[7] * g + m[8] * b),
  ];
}

// ---- pair metrics -------------------------------------------------------------------------------------------------------

/** CIEDE2000 between two hex colours, normal vision. */
export function colourDistance(hexA: string, hexB: string): number {
  return ciede2000(rgbToLab(hexToRgb(hexA)), rgbToLab(hexToRgb(hexB)));
}

/** The smallest CIEDE2000 between the two colours as seen under any of the three dichromat simulations. */
export function cvdDistance(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  let best = Infinity;
  for (const kind of CVD_KINDS) {
    const d = ciede2000(rgbToLab(simulateCvd(a, kind)), rgbToLab(simulateCvd(b, kind)));
    if (d < best) best = d;
  }
  return best;
}

/** True when the pair is distinguishable for normal vision (>= minNormal) and for every CVD kind (>= minCvd). */
export function colourPairOk(hexA: string, hexB: string, minNormal = 20, minCvd = 10): boolean {
  return colourDistance(hexA, hexB) >= minNormal && cvdDistance(hexA, hexB) >= minCvd;
}
