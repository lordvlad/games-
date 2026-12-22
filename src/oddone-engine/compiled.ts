/** The compiled dictionary: the dictionary, its precomputed index and facet tables, its validation report and a content hash. */
import type { Ctx } from "./rules";
import type { Combination, Dictionary, Mode, ValidationReport } from "./types";

export interface Compiled {
  ok: true;
  dict: Dictionary;
  /** "<id>@<version>" */
  id: string;
  /** sha256 of the canonical JSON of the dictionary. */
  hash: string;
  ctx: Ctx;
  report: ValidationReport;
  combos: Map<string, Combination>;
}

export interface Refusal {
  ok: false;
  error: "DICTIONARY_INVALID";
  message: string;
  report: ValidationReport;
}

export function comboKey(tier: string, options: number, mode: Mode): string {
  return `${tier}|${options}|${mode}`;
}
