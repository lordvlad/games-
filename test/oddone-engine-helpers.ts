/** Shared setup of the odd-one-out engine tests: the reference dictionary compiled once per scope. */
import { compile, type Compiled, type Mode, type ValidateOptions } from "../src/oddone-engine";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

const cache = new Map<string, Compiled>();

export interface Scope {
  tiers?: string[];
  options?: number[];
  modes?: Mode[];
  /** Probe size; default 24 (the specification's 200 is used by the soak script). */
  trials?: number;
  skipProbe?: boolean;
}

export function compiled(s: Scope = {}): Compiled {
  const key = JSON.stringify(s);
  const hit = cache.get(key);
  if (hit) return hit;
  const opts: ValidateOptions = { scope: { tiers: s.tiers, options: s.options, modes: s.modes }, probeTrials: s.trials ?? 24, skipProbe: s.skipProbe };
  const c = compile(referenceDictionary(), opts);
  if (!c.ok) throw new Error(`reference dictionary refused: ${c.message}`);
  cache.set(key, c);
  return c;
}

/** Combinations of a compiled dictionary with the given status. */
export function combos(c: Compiled, status: "Ready" | "Limited" | "Blocked") {
  return c.report.combinations.filter((x) => x.status === status);
}

/** Chi-square statistic of observed counts against equal expectation. */
export function chiSquare(observed: readonly number[]): number {
  const total = observed.reduce((a, b) => a + b, 0);
  const e = total / observed.length;
  return observed.reduce((a, o) => a + (o - e) ** 2 / e, 0);
}

/** Upper-tail p-value of the chi-square distribution (Wilson-Hilferty approximation, adequate for p > 0.001). */
export function chiSquareP(stat: number, df: number): number {
  const z = (Math.cbrt(stat / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  // 1 - Phi(z), Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  const phi = z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
  return 1 - phi;
}
