/**
 * Generator-side types. A puzzle is built from a PLAN (tier, option count, mode, random stream), a DRAFT (the planted rule and
 * one SPEC per option) and a set of NOISE facets spread over the options with safe splits.
 */
import type { Index } from "../index-dict";
import type { Rng } from "../prng";
import type { Ctx, Rule } from "../rules";
import type { TierCfg } from "../tiers";
import type { FamilyId, Fill, Mode, Size, SplitSpec } from "../types";
import type { GlyphKind } from "../scene";

export type NoiseId = "colour" | "size" | "fill" | "turn" | "mirror" | "frame_shape" | "frame_colour" | "frame_fill" | "count";
export const NOISE_IDS: readonly NoiseId[] = ["colour", "size", "fill", "turn", "mirror", "frame_shape", "frame_colour", "frame_fill", "count"];

export interface FrameSpec {
  glyph: string;
  colour: string | null;
  fill: Fill;
  size: Size;
  turn: number;
  mirror: boolean;
}

/** One option before it becomes a scene. Content attributes are uniform over the units unless `unitColours` says otherwise. */
export interface Spec {
  glyphs: string[];
  unitColours: (string | null)[] | null;
  colour: string | null;
  size: Size;
  fill: Fill;
  turn: number;
  mirror: boolean;
  frame: FrameSpec | null;
  split: SplitSpec | null;
  /** Noise overrides, applied on top of the attributes above. */
  noise: Partial<Record<NoiseId, string>>;
}

export class History {
  private counts = new Map<string, number>();

  note(kind: string, key: string): void {
    const k = `${kind}:${key}`;
    this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
  }

  /** Weight against recent use: 1 for fresh things, shrinking with each use. */
  weight(kind: string, key: string): number {
    return 1 / (1 + 2 * (this.counts.get(`${kind}:${key}`) ?? 0));
  }

  /** Fades all counts so that "recent" stays recent. */
  decay(): void {
    for (const [k, v] of this.counts) {
      const d = v * 0.9;
      if (d < 0.05) this.counts.delete(k);
      else this.counts.set(k, d);
    }
  }
}

export interface Plan {
  ctx: Ctx;
  ix: Index;
  tier: TierCfg;
  mode: Mode;
  n: number;
  odd: number;
  hasP: boolean;
  hasC: boolean;
  hasS: boolean;
  /** Word modes: the content units are words (glyphs of the dictionary with `word`), all of the part of speech `pos`. The tier is `tierFor` the word mode. */
  hasW: boolean;
  pos: string | null;
  /** Pictogram content inside a shape frame (modes with both P and S). */
  framed: boolean;
  colourFree: boolean;
  unitKind: GlyphKind;
  rng: Rng;
  history: History;
  /** Elements per option wanted by families that let the count vary freely. */
  elements: number;
  /** Seed choosing the multi-unit arrangement. */
  styleSeed: number;
  /** Pricey rules: carriers are chosen from one kind of thing so that no cheap knowledge facet can offer a rival. */
  neutral: boolean;
  /** Distances (0..1, odd value to shared value) that can still land in the tier's band; realisers prefer odd values inside. */
  dRange: [number, number];
  /** Constant colour of swatches and (with colours in the mode) of shapes whose colour is not varied. */
  baseColour: string | null;
}

export interface Draft {
  family: FamilyId;
  rule: Rule;
  specs: Spec[];
  /** Noise facets the rule uses itself; "all" for identity (options must stay exactly equal). */
  locked: Set<NoiseId> | "all";
  /** Re-draw the carriers (glyphs) of the options, keeping the rule. Returns false when nothing else is available. */
  redraw(index: number | null): boolean;
}

export interface Realiser {
  family: FamilyId;
  /** Whether the family can build puzzles in this mode at all (before any dictionary data is consulted). */
  supports(mode: Mode, ix: Index): boolean;
  /** Chooses a concrete rule and builds the options, or null when the dictionary offers nothing for this plan. */
  pick(plan: Plan): Draft | null;
}
