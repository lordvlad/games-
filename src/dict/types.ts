import type { Lang } from "../core/i18n";

/**
 * The shared dictionary of all word games, one `Dict` per language, compiled at first use from readable text sources
 * (src/dict/data). Ids are plain array indexes: they are an in-memory detail, never saved to a profile (save the word).
 */
export type Pos = "n" | "a" | "v" | "o";
/** n noun, a adjective (also adverbs and prepositions), v verb, o particles and other bits that only occur inside compounds. */
export const POS: readonly Pos[] = ["n", "a", "v", "o"];

/** Linking elements between the parts of a compound ("Arbeit|s|zimmer") and endings that drop ("Schule|-e|hof" = Schulhof). */
export const LINKS = ["", "s", "es", "n", "en", "e", "er", "ns", "ens", "-e", "-en", "-n"] as const;

export interface Dict {
  lang: Lang;
  /** Number of entries; ids are 0..size-1. */
  size: number;

  // ---- the words: parallel arrays indexed by id ----
  /** Canonical lower-case spelling. German nouns are capitalised only for display (see `shown`). */
  text: string[];
  pos: Uint8Array;
  /**
   * Age tier of the word itself: 1 = ages 3-5 (short, picturable), 2 = 6-9, 3 = 10-15, 4 = 16+. Games turn their own levels
   * into a window of tiers; the dictionary knows nothing about game levels.
   */
  tier: Uint8Array;
  /** Picture for first-tier nouns. */
  pic: Map<number, string>;
  /** Spelling -> ids (more than one only for homographs with different parts of speech). */
  byText: Map<string, number[]>;

  // ---- antonyms: its own relation ----
  /** Symmetric, one clean opposite per word (the answer of the Opposites game). */
  antonym: Map<number, number>;
  /** Clusters of related meaning (near-synonyms, second-best opposites, same field): never offered together as right and wrong. */
  kin: number[][];
  kinOf: Map<number, number[]>;

  // ---- tags: its own relation, for Odd one out ----
  tags: Tag[];
  tagByName: Map<string, number>;
  /** Direct tags of a word (the tree adds the ancestors). */
  tagsOf: Map<number, number[]>;
  /** Direct members of a tag. */
  members: Map<number, number[]>;

  // ---- combinations: its own relation, for Word pieces ----
  combos: Combo[];
  /** Two-part compounds: key `left * size + right` -> index into `combos`. */
  pairIndex: Map<number, number>;
  /** Three-part chains: key `(a * size + b) * size + c`. */
  chainIndex: Map<number, number>;
  /** The finished word -> index into `combos`. */
  comboByWord: Map<string, number>;
}

export interface Tag {
  name: string;
  /** Parent tag id or -1. Tags sharing a parent are "close" (mammal, bird), others "far" (animal, food). */
  parent: number;
  /** Earliest tier at which questions on this tag make sense. */
  tier: number;
  /** Not something you can point at (feelings, units, directions of movement). */
  abstract: boolean;
}

export interface Combo {
  /** Word ids of the parts, in order. */
  parts: number[];
  /** Per gap: index into LINKS. */
  links: number[];
  /** Difficulty of recognising the compound; not derivable from its parts. */
  tier: number;
  /** The finished word, lower case. */
  word: string;
}

/** Plain-text sources of one language; see src/dict/data/README (format) in docs/dictionary.md. */
export interface Source {
  words: string;
  antonyms: string;
  kin: string;
  tags: string;
  combos: string;
}
