import type { Key } from "../core/i18n";

/** Home-screen groups, in display order. A game not listed in CATEGORY_OF lands in "logic". */
export type Category = "memory" | "logic" | "words" | "numbers";
export const CATEGORIES: { id: Category; title: Key }[] = [
  { id: "memory", title: "catMemory" },
  { id: "logic", title: "catLogic" },
  { id: "words", title: "catWords" },
  { id: "numbers", title: "catNumbers" },
];

export const CATEGORY_OF: Record<string, Category> = {
  memory: "memory",
  pairs: "memory",
  ladder: "memory",
  line: "logic",
  maze: "logic",
  oddone: "logic",
  sudoku: "logic",
  dice: "logic",
  binero: "logic",
  friends: "logic",
  traffic: "logic",
  codebreaker: "logic",
  words: "words",
  opposites: "words",
  wordsplit: "words",
  change: "numbers",
  shopping: "numbers",
  pyramid: "numbers",
  numpath: "numbers",
};

export const categoryOf = (gameId: string): Category => CATEGORY_OF[gameId] ?? "logic";
