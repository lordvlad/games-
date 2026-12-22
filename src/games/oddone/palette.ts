/**
 * Colours and shapes of Odd one out for the engine dictionary (see engine-dict.ts).
 *
 * The first game palette had five colours (blue #4a6fd0, orange #e8873a, purple #8d5fc4, teal #2fa39b, pink #d6568f) and its shape
 * set was circle, star, triangle, square, pentagon, hexagon. Both are kept as the core of the new tables: the hues and the shape
 * list are the same, but the engine asks that every pair of colours differs by CIEDE2000 >= 20 and by >= 10 under simulated red,
 * green and blue colour blindness, and the old five do not (blue/purple 15.9 and 2.6, teal/pink 7.3 under colour blindness), so
 * the twelve values below were searched around those hues until all 66 pairs pass (test/oddone-engine-dict.test.ts checks it).
 * The extra colours are the ones the artwork needs: the natural colours of the pictures (see data/pictures.ts).
 */
import type { ColourFamily } from "../../oddone-engine";

export interface ColourRow {
  id: string;
  hex: string;
  family: ColourFamily;
  en: string;
  de: string;
}

export const COLOURS: ColourRow[] = [
  { id: "red", hex: "#e7262a", family: "warm", en: "red", de: "rot" },
  { id: "orange", hex: "#f98e06", family: "warm", en: "orange", de: "orange" },
  { id: "yellow", hex: "#ffe81a", family: "warm", en: "yellow", de: "gelb" },
  { id: "pink", hex: "#f9afd9", family: "warm", en: "pink", de: "rosa" },
  { id: "brown", hex: "#633119", family: "warm", en: "brown", de: "braun" },
  { id: "green", hex: "#6bd284", family: "cool", en: "green", de: "grün" },
  { id: "teal", hex: "#297a68", family: "cool", en: "teal", de: "türkis" },
  { id: "blue", hex: "#123aa5", family: "cool", en: "blue", de: "blau" },
  { id: "purple", hex: "#b843d0", family: "cool", en: "purple", de: "lila" },
  { id: "grey", hex: "#8d8e94", family: "neutral", en: "grey", de: "grau" },
  { id: "black", hex: "#15161e", family: "neutral", en: "black", de: "schwarz" },
  { id: "white", hex: "#fbfaf3", family: "neutral", en: "white", de: "weiß" },
];

export interface ShapeRow {
  id: string;
  /** An engine built-in outline name, or a `poly:` outline; sides and symmetry are measured from it. */
  outline: string;
  en: string;
  de: string;
}

export const SHAPES: ShapeRow[] = [
  { id: "circle", outline: "circle", en: "circle", de: "Kreis" },
  { id: "triangle", outline: "triangle", en: "triangle", de: "Dreieck" },
  { id: "square", outline: "square", en: "square", de: "Quadrat" },
  { id: "pentagon", outline: "pentagon", en: "pentagon", de: "Fünfeck" },
  { id: "hexagon", outline: "hexagon", en: "hexagon", de: "Sechseck" },
  { id: "star", outline: "star5", en: "five-pointed star", de: "Fünfzackstern" },
  { id: "rectangle", outline: "rectangle", en: "rectangle", de: "Rechteck" },
  { id: "arrow", outline: "arrow", en: "arrow", de: "Pfeil" },
  { id: "lshape", outline: "lshape", en: "L shape", de: "L-Form" },
  { id: "zshape", outline: "zshape", en: "Z shape", de: "Z-Form" },
  { id: "skew", outline: "skew", en: "parallelogram", de: "Parallelogramm" },
  { id: "trapezoid", outline: "trapezoid", en: "trapezoid", de: "Trapez" },
  { id: "star4", outline: "star4", en: "four-pointed star", de: "Vierzackstern" },
  { id: "star6", outline: "star6", en: "six-pointed star", de: "Sechszackstern" },
  { id: "octagon", outline: "octagon", en: "octagon", de: "Achteck" },
  { id: "tee", outline: "poly:0.35,0 0.65,0 0.65,0.68 1,0.68 1,1 0,1 0,0.68 0.35,0.68", en: "T shape", de: "T-Form" },
  { id: "hourglass", outline: "poly:0,0 1,0 0.62,0.5 1,1 0,1 0.38,0.5", en: "hourglass", de: "Sanduhr" },
  { id: "cross", outline: "cross", en: "cross", de: "Kreuz" },
  { id: "house", outline: "house", en: "house shape", de: "Hausform" },
  { id: "flag", outline: "poly:0,0 0.25,0 0.25,0.45 1,0.72 0.25,1 0,1", en: "flag", de: "Fahne" },
  { id: "ramp", outline: "poly:0,0 1,0 0.25,1", en: "ramp", de: "Rampe" },
  { id: "boot", outline: "poly:0,0 0.7,0 1,0.3 1,0.5 0.35,0.5 0.35,1 0,1", en: "boot", de: "Stiefelform" },
  { id: "key", outline: "poly:0,0 0.6,0 0.6,0.25 1,0.25 1,0.55 0.6,0.55 0.6,1 0,1", en: "key shape", de: "Schlüsselform" },
  { id: "quad", outline: "poly:0,0.2 0.8,0 1,0.6 0.3,1", en: "irregular quadrilateral", de: "Viereck" },
  { id: "stairs", outline: "poly:0,0 1,0 1,0.3 0.7,0.3 0.7,0.75 0.3,0.75 0.3,1 0,1", en: "stairs", de: "Treppe" },
];
