/** Registry of the built-in rule families and construction of the evaluation context. */
import type { Index } from "../index-dict";
import type { Ctx, FacetDef, RuleFamily } from "../rules";
import type { FamilyId } from "../types";
import { attributeFamily } from "./attribute";
import { categoryFamily, finerCategoryFamily } from "./category";
import { conditionalFamily } from "./conditional";
import { countFamily } from "./count";
import { identityFamily } from "./identity";
import { matchFamily } from "./match";
import { numberFamily } from "./number";
import { relationFamily } from "./relation";
import { symmetryFamily } from "./symmetry";
import { turnFamily } from "./turn";

export const ALL_FAMILIES: readonly RuleFamily[] = [
  identityFamily,
  attributeFamily,
  countFamily,
  categoryFamily,
  finerCategoryFamily,
  relationFamily,
  numberFamily,
  matchFamily,
  symmetryFamily,
  turnFamily,
  conditionalFamily,
];

export function buildCtx(ix: Index): Ctx {
  const facets: FacetDef[] = [];
  for (const f of ALL_FAMILIES) facets.push(...f.facets(ix));
  facets.forEach((f, i) => (f.slot = i));
  return {
    ix,
    families: [...ALL_FAMILIES],
    familyById: new Map<FamilyId, RuleFamily>(ALL_FAMILIES.map((f) => [f.id, f])),
    facets,
    facetById: new Map(facets.map((f) => [f.id, f])),
  };
}
