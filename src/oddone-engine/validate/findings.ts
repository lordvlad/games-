/** Collects validation findings and the combinations each one affects. */
import type { Affects, Combination, Finding, Mode, Severity, Status, TierId } from "../types";

export interface Combo {
  tier: TierId;
  options: number;
  mode: Mode;
}

export function comboId(c: Combo): string {
  return `${c.tier}|${c.options}|${c.mode}`;
}

export interface FindingInput {
  code: string;
  severity: Severity;
  path: string;
  measured: unknown;
  required: unknown;
  fix: string;
}

interface Acc extends FindingInput {
  combos: Map<string, Combo>;
}

const isCounts = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x) && Object.keys(x).length > 0 && Object.keys(x).every((k) => /^\d+$/.test(k));

/** Requirements stated per option count ({"7": 6}) are merged when findings of several option counts are merged. */
function mergeRequired(a: unknown, b: unknown): unknown {
  return isCounts(a) && isCounts(b) ? Object.fromEntries(Object.entries({ ...a, ...b }).sort((x, y) => Number(x[0]) - Number(y[0]))) : a;
}

export class Findings {
  private items = new Map<string, Acc>();

  constructor(readonly scope: readonly Combo[]) {}

  /** Adds a finding for the given combinations ("all" = everything in scope). Equal code, path and severity are merged. */
  add(input: FindingInput, combos: readonly Combo[] | "all"): void {
    const list = combos === "all" ? this.scope : combos;
    if (list.length === 0) return;
    const key = `${input.code}|${input.path}|${input.severity}`;
    let acc = this.items.get(key);
    if (!acc) {
      acc = { ...input, combos: new Map() };
      this.items.set(key, acc);
    } else acc.required = mergeRequired(acc.required, input.required);
    for (const c of list) acc.combos.set(comboId(c), c);
  }

  has(code: string): boolean {
    for (const a of this.items.values()) if (a.code === code) return true;
    return false;
  }

  /** The findings in a stable order, each with its `affects` summary. */
  finish(): { findings: Finding[]; ofCombo: Map<string, number[]> } {
    const order: Record<Severity, number> = { blocking: 0, limiting: 1, note: 2 };
    const accs = [...this.items.values()].sort((a, b) => order[a.severity] - order[b.severity] || (a.code < b.code ? -1 : a.code > b.code ? 1 : a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const ofCombo = new Map<string, number[]>();
    const findings = accs.map((a, i): Finding => {
      const tiers = new Set<string>();
      const options = new Set<number>();
      const modes = new Set<Mode>();
      for (const [id, c] of a.combos) {
        tiers.add(c.tier);
        options.add(c.options);
        modes.add(c.mode);
        const list = ofCombo.get(id);
        if (list) list.push(i);
        else ofCombo.set(id, [i]);
      }
      const affects: Affects = { tiers: [...tiers].sort(), options: [...options].sort((x, y) => x - y), modes: [...modes].sort() };
      return { code: a.code, severity: a.severity, path: a.path, affects, measured: a.measured, required: a.required, fix: a.fix };
    });
    return { findings, ofCombo };
  }
}

/** Status from the findings that touch a combination. */
export function statusOf(findings: readonly Finding[], indices: readonly number[]): Status {
  let limited = false;
  for (const i of indices) {
    const sev = (findings[i] as Finding).severity;
    if (sev === "blocking") return "Blocked";
    if (sev === "limiting") limited = true;
  }
  return limited ? "Limited" : "Ready";
}

export function buildCombination(c: Combo, findings: readonly Finding[], indices: readonly number[], families: Combination["families"], capacity: number, probe?: Combination["probe"]): Combination {
  const out: Combination = { tier: c.tier, options: c.options, mode: c.mode, status: statusOf(findings, indices), findings: [...indices], families, capacity };
  if (probe) out.probe = probe;
  return out;
}
