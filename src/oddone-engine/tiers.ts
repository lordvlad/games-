/**
 * Tiers, thresholds and family prices are configuration: defaults here, overridable (and extensible) through `policy`.
 */
import type { Dictionary, FamilyId, FamilyPolicy, Thresholds, TierDef, TierId } from "./types";

export const DEFAULT_TIERS: Record<TierId, TierDef> = {
  T1: { label: "Preschool", age: "3-4", options: [4, 4], new_families: ["identity"], noise: [0, 0], elements: [1, 1], margin: 3, band: [0, 10], min_familiarity: 0.9 },
  T2: { label: "Kindergarten", age: "5-6", options: [4, 5], new_families: ["single_attribute", "count", "category"], noise: [0, 1], elements: [1, 5], margin: 3, band: [8, 18], min_familiarity: 0.9 },
  T3: { label: "Early primary", age: "6-8", options: [4, 5], new_families: ["finer_category"], noise: [1, 1], elements: [1, 5], margin: 3, band: [15, 28], min_familiarity: 0 },
  T4: { label: "Primary", age: "8-10", options: [5, 6], new_families: ["relation"], noise: [1, 2], elements: [1, 5], margin: 3, band: [25, 38], min_familiarity: 0 },
  T5: { label: "Lower secondary", age: "11-13", options: [5, 6], new_families: ["number_property", "within_option_match"], noise: [2, 2], elements: [1, 6], margin: 3, band: [34, 48], min_familiarity: 0 },
  T6: { label: "Upper secondary", age: "14-17", options: [6, 6], new_families: ["symmetry_regions", "turn_mirror"], noise: [2, 3], elements: [2, 8], margin: 2, band: [44, 58], min_familiarity: 0 },
  T7: { label: "Adult", age: "18+", options: [5, 7], new_families: [], noise: [2, 4], elements: [2, 9], margin: 2, band: [54, 70], min_familiarity: 0 },
  T8: { label: "Adult expert", age: "18+", options: [6, 8], new_families: ["conditional"], noise: [3, 5], elements: [3, 9], margin: 1, band: [66, 100], min_familiarity: 0 },
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  capacity: 200,
  concept_size_min_offset: 3,
  concept_spread: 4,
  balance: 0.6,
  independence: 0.3,
  completeness: 0.95,
  reuse: 0.25,
  probe_trials: 200,
  probe_success: 190,
  probe_distinct: 180,
  colour_distance: 20,
  colour_distance_cvd: 10,
  identity_glyphs: 15,
};

/** A tier with its position in the tier order (rank 1 = easiest). */
export interface TierCfg extends TierDef {
  id: TierId;
  rank: number;
  /** Families usable at this tier: those introduced here or earlier. */
  families: FamilyId[];
}

function tierOrder(a: string, b: string): number {
  const na = Number(a.replace(/\D/g, ""));
  const nb = Number(b.replace(/\D/g, ""));
  if (na !== nb) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The effective tiers: defaults with the dictionary's overrides, and any added tiers, in difficulty order. */
export function effectiveTiers(dict: Dictionary): TierCfg[] {
  const merged: Record<TierId, TierDef> = {};
  for (const [id, def] of Object.entries(DEFAULT_TIERS)) merged[id] = { ...def };
  for (const [id, over] of Object.entries(dict.policy?.tiers ?? {})) {
    const base = merged[id] ?? { label: id, age: "", options: [4, 8], new_families: [], noise: [0, 5], elements: [1, 9], margin: 3, band: [0, 100], min_familiarity: 0 };
    merged[id] = { ...base, ...over };
  }
  const ids = Object.keys(merged).sort(tierOrder);
  const out: TierCfg[] = [];
  const seen = new Set<FamilyId>();
  ids.forEach((id, i) => {
    const def = merged[id] as TierDef;
    for (const f of def.new_families) seen.add(f);
    out.push({ ...def, id, rank: i + 1, families: [...seen] });
  });
  return out;
}

/** The familiarity window of words at a tier: inclusive [low, high]. */
export function wordWindow(tier: TierDef): [number, number] {
  return tier.word_familiarity ?? [tier.min_familiarity, 1];
}

/**
 * The tier as a mode sees it. Picture, colour and shape modes see the tier as configured. A word mode sees the word window as the
 * minimum familiarity, the word band as the band, and a noise minimum of 0: words have no size, turn or fill to vary, so the only noise
 * a word puzzle can have is the colour of WC, which the tier's minimum (up to 2 at T5) could not always ask for.
 */
export function tierFor(tier: TierCfg, mode: string): TierCfg {
  if (!mode.includes("W")) return tier;
  return { ...tier, min_familiarity: wordWindow(tier)[0], band: tier.word_band ?? tier.band, noise: [0, tier.noise[1]] };
}

export function effectiveThresholds(dict: Dictionary): Thresholds {
  return { ...DEFAULT_THRESHOLDS, ...(dict.policy?.thresholds ?? {}) };
}

export function familyPolicy(dict: Dictionary, family: FamilyId): FamilyPolicy {
  return dict.policy?.families?.[family] ?? {};
}

/** Applies a family's reprice settings to a base cost. */
export function priced(dict: Dictionary, family: FamilyId, base: number): number {
  const p = familyPolicy(dict, family);
  const abs = p.cost ?? base;
  return abs * (p.scale ?? 1);
}
