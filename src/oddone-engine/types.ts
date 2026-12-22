/**
 * Odd-one-out engine: shared types.
 *
 * The engine is a pure library: no DOM, no UI, no clock, no Math.random. Everything here is JSON-compatible so a
 * dictionary can live in a file and a puzzle can be stored or sent as is.
 */

export const ENGINE_VERSION = "1.0.0";
export const VERIFIER_VERSION = "1.0.0";
export const SCHEMA_VERSION = "1";

// ---- vocabulary ---------------------------------------------------------------------------------------------------------

/** "T1" .. "T8" by default; a host may add tiers through the policy. */
export type TierId = string;

/** Which ingredients a puzzle uses: Pictograms, Colours, Shapes. */
export type Mode = "P" | "C" | "S" | "PC" | "PS" | "CS" | "PCS" | "W" | "WC";
/** The picture modes: the ones `mode: "any"` stands for in a dictionary without words. */
export const MODES: readonly Mode[] = ["P", "C", "S", "PC", "PS", "CS", "PCS"];
/**
 * The word modes (a dictionary has to switch them on with `policy.words`): W words as glyphs (text), WC words in a palette colour.
 * Words are never mixed with pictures or shapes, so PW, WS and the like are not modes.
 */
export const WORD_MODES: readonly Mode[] = ["W", "WC"];
export const ALL_MODES: readonly Mode[] = [...MODES, ...WORD_MODES];
 
/** Most words one option may show (set as lines of text one below the other). */
export const MAX_WORD_UNITS = 4;

export type FamilyId =
  | "identity"
  | "single_attribute"
  | "count"
  | "category"
  | "finer_category"
  | "relation"
  | "number_property"
  | "within_option_match"
  | "symmetry_regions"
  | "turn_mirror"
  | "conditional";
export const FAMILY_IDS: readonly FamilyId[] = [
  "identity",
  "single_attribute",
  "count",
  "category",
  "finer_category",
  "relation",
  "number_property",
  "within_option_match",
  "symmetry_regions",
  "turn_mirror",
  "conditional",
];

export const MIN_OPTIONS = 4;
export const MAX_OPTIONS = 8;
export const MAX_ELEMENTS = 9;
export const OPTION_COUNTS: readonly number[] = [4, 5, 6, 7, 8];

// ---- dictionary ---------------------------------------------------------------------------------------------------------

export interface DictMeta {
  id: string;
  version: string;
  schema_version: string;
  locales: string[];
  default_locale: string;
}

export type ColourFamily = "warm" | "cool" | "neutral";

export interface ColourDef {
  hex: string;
  family: ColourFamily;
  /** Optional inline names per locale; otherwise `labels[locale][id]` is used. */
  name?: Record<string, string>;
}

/** Rotation order and mirror axes: a whole number, or "inf" for a continuous symmetry (a circle). */
export type SymCount = number | "inf";

export interface ShapeDef {
  /** `builtin:<name>` or `poly:x,y x,y ...` (unit square coordinates, counter-clockwise from the bottom-left corner). */
  outline: string;
  sides: number;
  rotation_order: SymCount;
  /** Number of mirror axes. When it is above 0 one of them MUST be the vertical axis through the centre: that axis is the flip axis of "mirror". */
  mirror_axes: SymCount;
}

export interface PictogramDef {
  asset: string;
  /** Most specific concepts; membership of every ancestor follows. */
  concepts: string[];
  /** Palette colours of the artwork; empty when the artwork has no natural colour. */
  natural_colours: string[];
  /** Whether the pictogram may be drawn in a palette colour. */
  recolourable: boolean;
  rotation_order: SymCount;
  mirror_axes: SymCount;
  /** 0..1: how likely a child of the target age knows what it shows. */
  familiarity: number;
  /** Whether it stays legible when shown several times in one option. Default true. */
  repeatable?: boolean;
  /**
   * Marks a WORD glyph (modes W, WC): it is drawn as text (its label in the locale), never as artwork, and used only by the word modes.
   * `pos` is its part of speech: all words of one puzzle share one (a locked facet, so a German noun never gives itself away by its capital,
   * and "the only verb" is never an argument). Give a word `asset` "text", `natural_colours` [], rotation_order and mirror_axes "inf"
   * (text is never turned or mirrored), and `recolourable` true when WC may set it in a palette colour. Concepts, facts and familiarity
   * work exactly as for pictograms; a word may have several concepts (tags).
   */
  word?: { pos: string };
}

export type ConceptLevel = "super" | "basic" | "sub";

export interface ConceptDef {
  level: ConceptLevel;
  parents: string[];
  /** Concepts that cannot share a member with this one (and, by inheritance, neither can their descendants). */
  disjoint?: string[];
}

export type World = "open" | "closed";

export interface RelationDef {
  /** Concept the subject must belong to. */
  subject: string;
  /** Concept the object must belong to (or be). */
  object: string;
  /** Open (default): an absent fact is unknown. Closed: an absent fact is false. */
  world?: World;
}

export type TruthValue = true | false | "contested";
/** [subject pictogram, relation, object concept, truth value] */
export type Fact = [string, string, string, TruthValue];

export interface TemplateDef {
  /** Unit-square boxes [x, y, w, h], one per slot. Treated as an unordered arrangement. */
  slots: [number, number, number, number][];
}

export interface TierDef {
  label: string;
  age: string;
  /** Options range used when a request names none. */
  options: [number, number];
  /** Families introduced at this tier (a tier may use every family introduced earlier). */
  new_families: FamilyId[];
  noise: [number, number];
  elements: [number, number];
  margin: number;
  band: [number, number];
  /** Pictograms below this familiarity are not used (0 = no limit). */
  min_familiarity: number;
  /**
   * Window of familiarity for WORDS at this tier, inclusive (default [min_familiarity, 1]): the old game's "words of tiers 2 to 3" is
   * a window of familiarity here. Words have no noise facets to speak of, so a word mode ignores the tier's noise minimum.
   */
  word_familiarity?: [number, number];
  /**
   * Difficulty band of WORD puzzles at this tier (default: `band`). A words puzzle has little to vary besides its content (no size, turn or
   * fill, colour only in WC), so by the difficulty formula it scores lower than a picture puzzle of the same effort; a dictionary that
   * offers words at a tier lowers the band to what words can reach.
   */
  word_band?: [number, number];
}

export interface Thresholds {
  capacity: number;
  concept_size_min_offset: number; // n - 1 works; this is the recommended offset above n - 1 (default 3, i.e. n + 2)
  concept_spread: number;
  balance: number;
  independence: number;
  completeness: number;
  reuse: number;
  probe_trials: number;
  probe_success: number;
  probe_distinct: number;
  colour_distance: number;
  colour_distance_cvd: number;
  identity_glyphs: number;
}

export interface FamilyPolicy {
  enabled?: boolean;
  /** Absolute cost for every rule of the family. */
  cost?: number;
  /** Multiplier applied to the cost (after `cost`). */
  scale?: number;
}

export interface BannedRule {
  family?: FamilyId;
  facet?: string;
  value?: string | number | boolean;
}

export interface WordsPolicy {
  /** First tier that may use words. Default "T3". */
  from_tier?: TierId;
}

export interface Policy {
  tiers?: Record<TierId, Partial<TierDef>>;
  thresholds?: Partial<Thresholds>;
  families?: Partial<Record<FamilyId, FamilyPolicy>>;
  /** Glyph ids (pictograms or shapes) or colour ids that must never appear together in one puzzle. */
  excluded_pairs?: [string, string][];
  banned_rules?: BannedRule[];
  /** Switches the word modes on: `true`, or the first tier that may use words (default T3: the youngest cannot read). */
  words?: true | WordsPolicy;
}

export interface Dictionary {
  meta: DictMeta;
  colours?: Record<string, ColourDef>;
  shapes?: Record<string, ShapeDef>;
  pictograms?: Record<string, PictogramDef>;
  concepts?: Record<string, ConceptDef>;
  relations?: Record<string, RelationDef>;
  facts?: Fact[];
  templates?: Record<string, TemplateDef>;
  labels: Record<string, Record<string, string>>;
  policy?: Policy;
}

// ---- scenes -------------------------------------------------------------------------------------------------------------

export type Fill = "solid" | "outline" | "striped";
export type Size = "small" | "medium" | "large";
export type BuiltinArrangement = "single" | "row" | "scatter" | "ring" | "grid" | "nested" | "overlap" | "linked" | "split";
/** A built-in arrangement, or the id of a dictionary template. */
export type Arrangement = string;
export const BUILTIN_ARRANGEMENTS: readonly BuiltinArrangement[] = ["single", "row", "scatter", "ring", "grid", "nested", "overlap", "linked", "split"];

/** Reserved glyph id of a plain colour swatch. */
export const SWATCH = "swatch";

export interface Element {
  /** Pictogram id, shape id, or "swatch". */
  glyph: string;
  /** Palette colour id; absent: the pictogram's own artwork (shapes and swatches default to the neutral ink). */
  colour?: string;
  fill?: Fill;
  size?: Size;
  /** Degrees clockwise, a multiple of 45. */
  turn?: number;
  mirror?: boolean;
  slot?: number;
}

export interface SplitSpec {
  /** Cut id from `cutsFor(outline)`. */
  cut: string;
  /** Index of the shaded region. */
  shaded: number;
}

export interface Scene {
  arrangement: Arrangement;
  elements: Element[];
  /** overlap: pairs of element indices that overlap; linked: pairs joined by a line. */
  pairs?: [number, number][];
  /** split: elements[0] is the shape that is cut; one region is shaded. */
  split?: SplitSpec;
}

// ---- request / puzzle -----------------------------------------------------------------------------------------------------

export type WeakRivals = "margin" | "forbid";

export interface Request {
  tier: TierId;
  /** A whole number 4-8 or an inclusive range such as [5, 7]; default: the tier's range. */
  options?: number | [number, number];
  mode?: Mode | "any";
  families?: { allow?: FamilyId[]; exclude?: FamilyId[] };
  seed: number;
  /** Fingerprints of puzzles already shown. */
  exclude?: string[];
  weak_rivals?: WeakRivals;
  accept_limited?: boolean;
  locale?: string;
  /** Avoid colour as a rule and as noise (colour held constant). */
  colour_free?: boolean;
}

export interface RuleJson {
  family: FamilyId;
  [key: string]: unknown;
}

export interface Certificate {
  unique: true;
  rules_tested: number;
  answer_cost: number;
  closest_rival: { index: number; cost: number } | null;
  winning_rule: RuleJson;
  verifier: string;
}

export interface Puzzle {
  id: string;
  tier: TierId;
  mode: Mode;
  option_count: number;
  options: Scene[];
  answer_index: number;
  rule: RuleJson;
  explanation: string;
  difficulty: number;
  certificate: Certificate;
  fingerprint: string;
  provenance: { dictionary: string; engine: string; seed: number };
}

// ---- errors -------------------------------------------------------------------------------------------------------------

export type ErrorCode =
  | "DICTIONARY_INVALID"
  | "COMBINATION_BLOCKED"
  | "COMBINATION_LIMITED"
  | "REQUEST_INVALID"
  | "GENERATION_EXHAUSTED"
  | "POOL_EXHAUSTED";

export interface EngineError {
  error: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export function isEngineError(x: unknown): x is EngineError {
  if (typeof x !== "object" || x === null || !("error" in x)) return false;
  return typeof x.error === "string";
}

// ---- validation report --------------------------------------------------------------------------------------------------

export type Severity = "blocking" | "limiting" | "note";
export type Status = "Ready" | "Limited" | "Blocked";

export interface Affects {
  tiers: TierId[];
  options: number[];
  modes: Mode[];
}

export interface Finding {
  code: string;
  severity: Severity;
  path: string;
  affects: Affects;
  measured: unknown;
  required: unknown;
  fix: string;
}

export interface ProbeResult {
  trials: number;
  succeeded: number;
  distinct: number;
  /** Largest share of the probe's puzzles containing any one item. */
  max_reuse: number;
  /** Most frequent rejection reason over the failed and repaired trials. */
  top_rejection?: string;
}

export interface Combination {
  tier: TierId;
  options: number;
  mode: Mode;
  status: Status;
  /** Indices into `report.findings`. */
  findings: number[];
  /** Families that can be used for this combination. */
  families: FamilyId[];
  capacity: number;
  probe?: ProbeResult;
}

export interface CheckOutcome {
  name: string;
  ran: boolean;
  passed: boolean;
}

export interface ValidationReport {
  dictionary: string;
  engine: string;
  /** False when one of checks 1-3 failed: nothing can be generated. */
  valid: boolean;
  checks: CheckOutcome[];
  findings: Finding[];
  combinations: Combination[];
  summary: { ready: number; limited: number; blocked: number };
}

export interface ValidateScope {
  tiers?: TierId[];
  options?: number[];
  modes?: Mode[];
}

export interface ValidateOptions {
  scope?: ValidateScope;
  /** Resolves an asset reference; default: a non-empty string without spaces. */
  assetExists?: (asset: string) => boolean;
  /** Override the probe size (default: the dictionary's thresholds). */
  probeTrials?: number;
  /** Skip the probe (check 8). The result is then never better than Limited. */
  skipProbe?: boolean;
}
