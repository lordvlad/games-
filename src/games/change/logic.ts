import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { PRODUCTS, randInt } from "../money";

export const GAME_ID = "change";
export const QUESTIONS = 5;

export interface ChangeLevel {
  level: number;
  /** Things in the basket. */
  items: number;
  /** Prices are multiples of this many cents. */
  step: number;
  /** The basket costs at most this many cents. */
  maxTotal: number;
  /** Also ask for the total (otherwise it is shown and only the change is asked). */
  askTotal: boolean;
  /** Type the answer on a keypad (otherwise pick one of three). */
  keypad: boolean;
}

export const LEVELS: ChangeLevel[] = [
  { level: 1, items: 1, step: 100, maxTotal: 400, askTotal: false, keypad: false },
  { level: 2, items: 1, step: 100, maxTotal: 1000, askTotal: false, keypad: false },
  { level: 3, items: 2, step: 100, maxTotal: 1000, askTotal: false, keypad: false },
  { level: 4, items: 2, step: 100, maxTotal: 2000, askTotal: false, keypad: true },
  { level: 5, items: 2, step: 100, maxTotal: 2000, askTotal: true, keypad: true },
  { level: 6, items: 2, step: 50, maxTotal: 2000, askTotal: true, keypad: true },
  { level: 7, items: 2, step: 10, maxTotal: 2000, askTotal: true, keypad: true },
  { level: 8, items: 3, step: 10, maxTotal: 4000, askTotal: true, keypad: true },
  { level: 9, items: 4, step: 5, maxTotal: 5000, askTotal: true, keypad: true },
  { level: 10, items: 5, step: 1, maxTotal: 10000, askTotal: true, keypad: true },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 6, adult: 7 };

/** Notes the customer pays with. */
export const BILLS = [500, 1000, 2000, 5000, 10000, 20000];

export interface Question {
  items: { emoji: string; price: number }[];
  total: number;
  paid: number;
  change: number;
  /** Three answers to choose from (empty when the level uses the keypad). */
  options: number[];
}

export function buildQuestion(cfg: ChangeLevel, rng: () => number = Math.random): Question {
  const emojis = shuffle(PRODUCTS, rng).slice(0, cfg.items);
  const top = Math.max(1, Math.floor(cfg.maxTotal / cfg.step / cfg.items));
  const items = emojis.map(emoji => ({ emoji, price: cfg.step * randInt(1, top, rng) }));
  const total = items.reduce((n, i) => n + i.price, 0);
  const above = BILLS.filter(b => b > total);
  const paid = cfg.level >= 3 && above[1] && rng() < 0.35 ? above[1] : above[0];
  const change = paid - total;
  let options: number[] = [];
  if (!cfg.keypad) {
    const near = [-2, -1, 1, 2].map(k => change + k * cfg.step).filter(v => v > 0);
    options = shuffle([change, ...shuffle(near, rng).slice(0, 2)], rng);
  }
  return { items, total, paid, change, options };
}

/**
 * Stars from the answers (a total, a change) that were wrong at least once: `slips` counts an answer once however often it was tried,
 * so one bad question costs one slip. One slip keeps three stars on any level; two cost one star (both with the five answers of the
 * early levels), three or more are real struggle.
 */
export const starsForAnswers = (answers: number, slips: number): Stars => starsFor(1 - (1.2 * slips) / Math.max(1, answers));
