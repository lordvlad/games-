import type { ComponentType } from "preact";
import type { StartLevels } from "../core/adaptive";
import type { Key } from "../core/i18n";
import type { Profile } from "../core/types";
import { Memory } from "./memory/Memory";
import { GAME_ID, MAX_LEVEL, START_LEVELS } from "./memory/logic";

/** A game in the library. Add one entry here to get a tile on the home screen and per-profile adaptive difficulty. */
export interface GameDef {
  id: string;
  name: Key;
  hint: Key;
  /** Tile artwork: any emoji. */
  icon: string;
  /** Soft tile colour. */
  tint: string;
  maxLevel: number;
  start: StartLevels;
  Component: ComponentType<{ profile: Profile }>;
}

export const GAMES: GameDef[] = [
  {
    id: GAME_ID,
    name: "memory",
    hint: "memoryHint",
    icon: "🃏",
    tint: "#dfe7ff",
    maxLevel: MAX_LEVEL,
    start: START_LEVELS,
    Component: Memory,
  },
];

export const gameById = (id: string) => GAMES.find(g => g.id === id);
