/**
 * A visit to a game is a short session of rounds followed by a summary, then the player picks something else (or plays again).
 * Games whose single round already holds several questions get fewer rounds; the default is 6 single-puzzle rounds.
 */
const ROUNDS: Record<string, number> = {
  memory: 4,
  maze: 4,
  words: 3,
  shopping: 2,
  change: 1,
  opposites: 1,
  oddone: 1,
  sudoku: 3,
  binero: 4,
  traffic: 4,
  codebreaker: 4,
  numpath: 4,
};
export const DEFAULT_ROUNDS = 6;
export const roundsFor = (gameId: string, override?: number) => override ?? ROUNDS[gameId] ?? DEFAULT_ROUNDS;

export interface RoundLog {
  level: number;
  /** Level offered next. */
  next: number;
  stars: 1 | 2 | 3;
  ms: number;
  tries: number;
  mistakes: number;
}

export interface SessionSummary {
  rounds: number;
  stars: number;
  maxStars: number;
  ms: number;
  /** Share of attempts that were right, 0..1. */
  accuracy: number;
  from: number;
  to: number;
}

export function summarize(log: RoundLog[]): SessionSummary {
  const tries = log.reduce((n, r) => n + r.tries, 0);
  const mistakes = log.reduce((n, r) => n + r.mistakes, 0);
  return {
    rounds: log.length,
    stars: log.reduce((n, r) => n + r.stars, 0),
    maxStars: log.length * 3,
    ms: log.reduce((n, r) => n + r.ms, 0),
    accuracy: tries ? Math.max(0, 1 - mistakes / tries) : 1,
    from: log[0]?.level ?? 1,
    to: log[log.length - 1]?.next ?? 1,
  };
}

export function fmtDuration(ms: number): string {
  const min = ms / 60000;
  if (min < 1) return `${Math.round(ms / 1000)} s`;
  return min < 10 ? `${min.toFixed(1)} min` : `${Math.round(min)} min`;
}
