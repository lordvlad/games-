import type { Source } from "../types";
import { antonyms } from "./de/antonyms";
import { combos } from "./de/combos";
import { kin } from "./de/kin";
import { tags } from "./de/tags";
import { words } from "./de/words";

export const de: Source = { words, antonyms, kin, tags, combos };
