import type { Source } from "../types";
import { antonyms } from "./en/antonyms";
import { combos } from "./en/combos";
import { kin } from "./en/kin";
import { tags } from "./en/tags";
import { words } from "./en/words";

export const en: Source = { words, antonyms, kin, tags, combos };
