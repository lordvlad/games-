import type { Lang } from "./i18n";
import type { ThemeSetting } from "./theme";
import type { Weeks } from "./stats";

/** Age bands pick the starting difficulty, pacing and (for the youngest) how forgiving a game is. */
export type Band = "tiny" | "kid" | "teen" | "adult";
export const BANDS: Band[] = ["tiny", "kid", "teen", "adult"];

export interface GameStats {
  /** Skill estimate: floor(rating) is the level played next; the fraction is progress towards the next level. */
  rating: number;
  /** Recent struggle at this level (see `nextRating`); absent in saves from before it existed. */
  lows?: number;
  /** Highest level ever played. */
  best: number;
  rounds: number;
  stars: number;
  /** Fastest result per level in ms, for games that are about speed. */
  bests: Record<number, number>;
}

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  band: Band;
  created: number;
  stars: number;
  games: Record<string, GameStats>;
  /** Activity per calendar week (Monday key) and game; see core/stats.ts. */
  weeks: Weeks;
  /** Language of the word-search words, once the player may choose it; otherwise the UI language is used. */
  wordLang?: Lang;
}

export interface SaveData {
  v: 1;
  activeId: string | null;
  sound: boolean;
  /** Chosen UI language; null follows the browser. */
  lang: "en" | "de" | null;
  /** Colour scheme: follow the device or force light/dark. App-wide, not per player. Missing in older saves (= "system"). */
  theme: ThemeSetting;
  profiles: Profile[];
}
