import type { Lang } from "../../core/i18n";
import { dict, posOf, words, type Pos as DictPos } from "../../dict";

/** Parts of speech the word search uses (the dictionary's particles never appear in a puzzle). */
export type Pos = Exclude<DictPos, "o">;
const POS_LIST: Pos[] = ["n", "a", "v"];

export interface Word {
  w: string;
  pos: Pos;
  tier: number;
  /** Picture for tier-1 nouns. */
  emoji?: string;
}

/** Letters a puzzle can show: a-z plus ä ö ü (no ß, so every word survives upper-casing). German nouns are lower case here and shown in capitals. */
const LETTERS = /^[a-zäöü]+$/;

/** Candidates of one part of speech inside a tier window and a length window, read from the shared dictionary. */
export function candidates(lang: Lang, pos: Pos, tier: [number, number], len: [number, number]): Word[] {
  const d = dict(lang);
  return words(d, { pos: [pos], tier, len, letters: LETTERS }).map(id => {
    const emoji = d.pic.get(id);
    return { w: d.text[id], pos: posOf(d, id) as Pos, tier: d.tier[id], ...(emoji ? { emoji } : {}) };
  });
}

/** Every word the word search can use, over all tiers (for tests and counting). */
export const lexicon = (lang: Lang): Word[] => POS_LIST.flatMap(pos => candidates(lang, pos, [1, 4], [1, 99]));

/** Letters used to fill the empty cells, weighted roughly like the language so the filler does not stand out. */
export const FILLER: Record<Lang, string> = {
  en: "EEEEEEEEEEEETTTTTTTTTAAAAAAAAOOOOOOOIIIIIIINNNNNNSSSSSSHHHHHHRRRRRRDDDDLLLLCCCUUUMMWWFFGGYYPPBVKJXQZ",
  de: "EEEEEEEEEEEEEEENNNNNNNNNIIIIIIIRRRRRRSSSSSSTTTTTAAAAAHHHHHDDDDUUUULLLLCCCGGGMMMOOOBBWWFFKKZZPPVÄÖÜ",
};
