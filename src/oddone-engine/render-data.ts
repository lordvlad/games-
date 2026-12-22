/**
 * Data the host needs for rendering and accessibility, supplied by the engine: a layout suggestion per option count and a
 * neutral description of every option built from the dictionary's labels. The engine draws nothing itself.
 */
import type { Compiled } from "./compiled";
import { colourName, labelOf } from "./index-dict";
import { canonScene, glyphKind } from "./scene";
import type { Scene } from "./types";
import { MAX_OPTIONS, MIN_OPTIONS } from "./types";
import { word } from "./words";

export interface Layout {
  /** Number of options in each row, top to bottom. */
  rows: number[];
  columns: number;
  /** Short rows are centred. */
  centred: true;
}

/** 2 x 2 for 4 options, 3 + 2 for 5, 3 x 2 for 6, 4 + 3 for 7, 4 x 2 for 8. Position never carries meaning. */
export function suggestLayout(n: number): Layout {
  if (!Number.isInteger(n) || n < MIN_OPTIONS || n > MAX_OPTIONS) throw new RangeError(`options must be ${MIN_OPTIONS}-${MAX_OPTIONS}`);
  const rows: Record<number, number[]> = { 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3], 8: [4, 4] };
  const r = rows[n] as number[];
  return { rows: r, columns: Math.max(...r), centred: true };
}

/** Minimum touch target in CSS pixels: 64 for the two youngest tiers, 44 otherwise. */
export function touchTarget(tier: string): number {
  return tier === "T1" || tier === "T2" ? 64 : 44;
}

/** A neutral description of what an option shows (never what is odd), from the dictionary's labels. */
export function describeOption(c: Compiled, scene: Scene, locale?: string): string {
  const ix = c.ctx.ix;
  const loc = locale ?? ix.dict.meta.default_locale;
  const canon = canonScene(ix, scene);
  if (!canon) return "";
  const part = (g: string, colour: string | null, fill: string, size: string, turn: number, mirror: boolean): string => {
    const kind = glyphKind(ix, g);
    const parts: string[] = [];
    if (size !== "medium") parts.push(word(loc, size));
    if (fill !== "solid") parts.push(word(loc, fill));
    if (colour !== null) parts.push(colourName(ix.dict, colour, loc));
    parts.push(kind?.kind === "swatch" ? word(loc, "swatch") : labelOf(ix.dict, g, loc));
    if (turn !== 0) parts.push(`(${word(loc, "degrees", { n: turn })})`);
    if (mirror) parts.push(`(${word(loc, "mirror")})`);
    return parts.join(" ");
  };
  const items = canon.els.map((e) => part(e.glyph, e.colour, e.fill, e.size, e.turn, e.mirror));
  if (canon.arrangement === "single") return items[0] as string;
  // words are lines of text: the description is the words themselves
  if (canon.els.every((e) => e.word)) return items.join(", ");
  if (canon.arrangement === "nested") return `${items.slice(1).join(", ")} ${word(loc, "in")} ${items[0]}`;
  return `${word(loc, canon.arrangement)}: ${items.join(", ")}`;
}
