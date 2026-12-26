import type { ComponentType } from "preact";
import type { StartLevels } from "../core/adaptive";
import type { Key } from "../core/i18n";
import { BANDS, type Band, type Profile } from "../core/types";
import { Ladder } from "./ladder/Ladder";
import * as ladder from "./ladder/logic";
import { Words } from "./words/Words";
import * as words from "./words/logic";
import { Change } from "./change/Change";
import * as change from "./change/logic";
import { Shopping } from "./shopping/Shopping";
import * as shopping from "./shopping/logic";
import { Line } from "./line/Line";
import * as line from "./line/logic";
import { Memory } from "./memory/Memory";
import * as memory from "./memory/logic";
import { Pairs } from "./pairs/Pairs";
import * as pairs from "./pairs/logic";
import { Maze } from "./maze/Maze";
import * as maze from "./maze/logic";
import { Opposites } from "./opposites/Opposites";
import * as opposites from "./opposites/logic";
import { OddOne } from "./oddone/OddOne";
import * as oddone from "./oddone/levels";
import { Binero } from "./binero/Binero";
import * as binero from "./binero/logic";
import { Pyramid } from "./pyramid/Pyramid";
import * as pyramid from "./pyramid/logic";
import { Sudoku } from "./sudoku/Sudoku";
import * as sudoku from "./sudoku/logic";
import { Wordsplit } from "./wordsplit/Wordsplit";
import * as wordsplit from "./wordsplit/logic";
import { Dice } from "./dice/Dice";
import * as dice from "./dice/logic";
import { NumPath } from "./numpath/NumPath";
import * as numpath from "./numpath/logic";
import { Friends } from "./friends/Friends";
import * as friends from "./friends/logic";
import { Traffic } from "./traffic/Traffic";
import * as traffic from "./traffic/logic";
import { Codebreaker } from "./codebreaker/Codebreaker";
import * as codebreaker from "./codebreaker/logic";

/** A game in the library. Add one entry here to get a tile on the home screen and per-profile adaptive difficulty. */
export interface GameDef {
  id: string;
  name: Key;
  hint: Key;
  /** Tile artwork: any emoji. */
  icon: string;
  /** Soft tile colour, and its calmer counterpart in dark mode. */
  tint: string;
  tintDark: string;
  /** Youngest age band that sees the game (reading-heavy games are gated). */
  minBand?: Band;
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
    tintDark: "#3f465a",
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
    tintDark: "#5a4a3f",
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
    tintDark: "#3f5a49",
    maxLevel: line.MAX_LEVEL,
    start: line.START_LEVELS,
    Component: Line,
  },
  {
    id: ladder.GAME_ID,
    name: "ladder",
    hint: "ladderHint",
    icon: "🔢",
    tint: "#f3e6fb",
    tintDark: "#503f5a",
    maxLevel: ladder.MAX_LEVEL,
    start: ladder.START_LEVELS,
    Component: Ladder,
  },
  {
    id: words.GAME_ID,
    name: "wordsearch",
    hint: "wordsearchHint",
    icon: "🔤",
    tint: "#fff3d6",
    tintDark: "#5a523f",
    maxLevel: words.MAX_LEVEL,
    start: words.START_LEVELS,
    Component: Words,
  },
  {
    id: change.GAME_ID,
    name: "change",
    hint: "changeHint",
    icon: "💶",
    tint: "#e0f3e8",
    tintDark: "#3f5a4a",
    maxLevel: change.MAX_LEVEL,
    start: change.START_LEVELS,
    Component: Change,
  },
  {
    id: shopping.GAME_ID,
    name: "shopping",
    hint: "shoppingHint",
    icon: "🛒",
    tint: "#ffe9e3",
    tintDark: "#5a453f",
    maxLevel: shopping.MAX_LEVEL,
    start: shopping.START_LEVELS,
    Component: Shopping,
  },
  {
    id: maze.GAME_ID,
    name: "maze",
    hint: "mazeHint",
    icon: "🧭",
    tint: "#e3f0e1",
    tintDark: "#435a3f",
    maxLevel: maze.MAX_LEVEL,
    start: maze.START_LEVELS,
    Component: Maze,
  },
  {
    id: opposites.GAME_ID,
    name: "opposites",
    hint: "oppositesHint",
    icon: "↔️",
    tint: "#ece4fb",
    tintDark: "#493f5a",
    minBand: "kid",
    maxLevel: opposites.MAX_LEVEL,
    start: opposites.START_LEVELS,
    Component: Opposites,
  },
  {
    id: oddone.GAME_ID,
    name: "oddone",
    hint: "oddoneHint",
    icon: "🔍",
    tint: "#fde9d5",
    tintDark: "#5a4d3f",
    maxLevel: oddone.MAX_LEVEL,
    start: oddone.START_LEVELS,
    Component: OddOne,
  },
  {
    id: binero.GAME_ID,
    name: "binero",
    hint: "bineroHint",
    icon: "⚫",
    tint: "#e6e9f3",
    tintDark: "#3f455a",
    maxLevel: binero.MAX_LEVEL,
    start: binero.START_LEVELS,
    Component: Binero,
  },
  {
    id: pyramid.GAME_ID,
    name: "pyramid",
    hint: "pyramidHint",
    icon: "🔺",
    tint: "#fde7ef",
    tintDark: "#5a3f49",
    maxLevel: pyramid.MAX_LEVEL,
    start: pyramid.START_LEVELS,
    Component: Pyramid,
  },
  {
    id: sudoku.GAME_ID,
    name: "sudoku",
    hint: "sudokuHint",
    icon: "🧩",
    tint: "#e8f0dc",
    tintDark: "#4f5a3f",
    maxLevel: sudoku.MAX_LEVEL,
    start: sudoku.START_LEVELS,
    Component: Sudoku,
  },
  {
    id: wordsplit.GAME_ID,
    name: "wordsplit",
    hint: "wordsplitHint",
    icon: "✂️",
    tint: "#e6f3fb",
    tintDark: "#3f505a",
    minBand: "kid",
    maxLevel: wordsplit.MAX_LEVEL,
    start: wordsplit.START_LEVELS,
    Component: Wordsplit,
  },
  {
    id: dice.GAME_ID,
    name: "dice",
    hint: "diceHint",
    icon: "🎲",
    tint: "#fdebd3",
    tintDark: "#5a4e3f",
    maxLevel: dice.MAX_LEVEL,
    start: dice.START_LEVELS,
    Component: Dice,
  },
  {
    id: numpath.GAME_ID,
    name: "numpath",
    hint: "numpathHint",
    icon: "🔗",
    tint: "#e1f1f5",
    tintDark: "#3f545a",
    maxLevel: numpath.MAX_LEVEL,
    start: numpath.START_LEVELS,
    Component: NumPath,
  },
  {
    id: friends.GAME_ID,
    name: "friends",
    hint: "friendsHint",
    icon: "🐾",
    tint: "#e6f4e1",
    tintDark: "#465a3f",
    maxLevel: friends.MAX_LEVEL,
    start: friends.START_LEVELS,
    Component: Friends,
  },
  {
    id: traffic.GAME_ID,
    name: "traffic",
    hint: "trafficHint",
    icon: "🚗",
    tint: "#e2eefb",
    tintDark: "#3f4c5a",
    maxLevel: traffic.MAX_LEVEL,
    start: traffic.START_LEVELS,
    Component: Traffic,
  },
  {
    id: codebreaker.GAME_ID,
    name: "codebreaker",
    hint: "codebreakerHint",
    icon: "🔐",
    tint: "#efe6fa",
    tintDark: "#4a3f5a",
    maxLevel: codebreaker.MAX_LEVEL,
    start: codebreaker.START_LEVELS,
    Component: Codebreaker,
  },
];

/** Games shown to a profile of this age band. */
export const gamesFor = (band: Band) => GAMES.filter(g => !g.minBand || BANDS.indexOf(band) >= BANDS.indexOf(g.minBand));

export const gameById = (id: string) => GAMES.find(g => g.id === id);
