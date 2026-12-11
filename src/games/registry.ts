import type { ComponentType } from "preact";
import type { StartLevels } from "../core/adaptive";
import type { Key } from "../core/i18n";
import type { Profile } from "../core/types";
import { Line } from "./line/Line";
import * as line from "./line/logic";
import { Memory } from "./memory/Memory";
import * as memory from "./memory/logic";
import { Pairs } from "./pairs/Pairs";
import * as pairs from "./pairs/logic";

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
    id: memory.GAME_ID,
    name: "memory",
    hint: "memoryHint",
    icon: "🃏",
    tint: "#dfe7ff",
    maxLevel: memory.MAX_LEVEL,
    start: memory.START_LEVELS,
    Component: Memory,
  },
  {
    id: pairs.GAME_ID,
    name: "pairs",
    hint: "pairsHint",
    icon: "⚡",
    tint: "#ffe8d9",
    maxLevel: pairs.MAX_LEVEL,
    start: pairs.START_LEVELS,
    Component: Pairs,
  },
  {
    id: line.GAME_ID,
    name: "line",
    hint: "lineHint",
    icon: "✏️",
    tint: "#dff2e6",
    maxLevel: line.MAX_LEVEL,
    start: line.START_LEVELS,
    Component: Line,
  },
];

export const gameById = (id: string) => GAMES.find(g => g.id === id);
