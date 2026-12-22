/**
 * Pure board layout of the option tiles of "Odd one out": square tiles of one size, short rows centred, the row structure the
 * engine suggests (`suggestLayout`) or, in portrait, its transpose, whichever gives the larger tile.
 */
import { suggestLayout } from "../../oddone-engine";

export interface Board {
  /** Tiles per row, top to bottom. */
  rows: number[];
  /** Side of every (square) tile. */
  tile: number;
  gap: number;
  /** Top-left corner of each tile in the w x h box, in option order (row-major). */
  positions: { x: number; y: number }[];
  /** The tile is at least `minTouch` wide. */
  ok: boolean;
}

/** The columns of a row structure read as rows: [3, 2] (3 + 2) becomes [2, 2, 1]. */
function transpose(rows: number[]): number[] {
  const cols = Math.max(...rows);
  return Array.from({ length: cols }, (_, c) => rows.filter((r) => r > c).length);
}

function tileFor(rows: number[], w: number, h: number, gap: number, maxTile: number): number {
  const cols = Math.max(...rows);
  return Math.max(0, Math.floor(Math.min((w - (cols - 1) * gap) / cols, (h - (rows.length - 1) * gap) / rows.length, maxTile)));
}

/**
 * Lays `n` (4-8) square option tiles out in a `w` x `h` box. Gap = max(8, 3.5% of the short side). Candidates: the engine's
 * suggested rows (landscape) and their transpose (portrait); the larger tile wins, a tie goes to the portrait structure when
 * the box is taller than wide.
 */
export function boardLayout(w: number, h: number, n: number, minTouch: number, maxTile = 260): Board {
  const gap = Math.max(8, Math.min(w, h) * 0.035);
  const landscape = suggestLayout(n).rows;
  const portrait = transpose(landscape);
  const tl = tileFor(landscape, w, h, gap, maxTile);
  const tp = tileFor(portrait, w, h, gap, maxTile);
  const usePortrait = tp > tl || (tp === tl && h > w);
  const rows = usePortrait ? portrait : landscape;
  const tile = usePortrait ? tp : tl;
  const blockH = rows.length * tile + (rows.length - 1) * gap;
  const y0 = (h - blockH) / 2;
  const positions: { x: number; y: number }[] = [];
  rows.forEach((count, r) => {
    const x0 = (w - (count * tile + (count - 1) * gap)) / 2;
    for (let c = 0; c < count; c++) positions.push({ x: x0 + c * (tile + gap), y: y0 + r * (tile + gap) });
  });
  return { rows, tile, gap, positions, ok: tile >= minTouch };
}
