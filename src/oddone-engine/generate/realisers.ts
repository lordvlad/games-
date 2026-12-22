/** Generator side of the rule families: one realiser per family. */
import type { FamilyId } from "../types";
import { attributeRealiser } from "./realise/attribute";
import { categoryRealiser, finerCategoryRealiser } from "./realise/category";
import { conditionalRealiser } from "./realise/conditional";
import { countRealiser } from "./realise/count";
import { identityRealiser } from "./realise/identity";
import { matchRealiser } from "./realise/match";
import { numberRealiser } from "./realise/number";
import { relationRealiser } from "./realise/relation";
import { symmetryRealiser } from "./realise/symmetry";
import { turnRealiser } from "./realise/turn";
import type { Realiser } from "./types";

export const REALISERS: Record<FamilyId, Realiser> = {
  identity: identityRealiser,
  single_attribute: attributeRealiser,
  count: countRealiser,
  category: categoryRealiser,
  finer_category: finerCategoryRealiser,
  relation: relationRealiser,
  number_property: numberRealiser,
  within_option_match: matchRealiser,
  symmetry_regions: symmetryRealiser,
  turn_mirror: turnRealiser,
  conditional: conditionalRealiser,
};
