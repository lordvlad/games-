/** The diversity measures of the dictionary validation, as pure functions. */

/** C(n, k) as a float (exact up to 2^53). */
export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Category puzzles of a concept with m members and o known outsiders: C(m, n - 1) x o, ignoring option order. */
export function categoryCapacity(m: number, o: number, n: number): number {
  return binom(m, n - 1) * o;
}

/** Identity puzzles of g glyphs: ordered pairs (shared glyph, odd glyph). */
export function identityCapacity(g: number): number {
  return g * (g - 1);
}

/** Effective number of concepts: 1 / sum of p squared, p being each concept's share of the items. */
export function effectiveNumber(sizes: readonly number[]): number {
  const total = sizes.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  let s = 0;
  for (const x of sizes) s += (x / total) ** 2;
  return 1 / s;
}

/** Normalised mutual information I(X;Y) / sqrt(H(X) H(Y)); 0 when either variable is constant. */
export function nmi(xs: readonly string[], ys: readonly string[]): number {
  const n = xs.length;
  if (n === 0 || n !== ys.length) return 0;
  const cx = new Map<string, number>();
  const cy = new Map<string, number>();
  const cxy = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const x = xs[i] as string;
    const y = ys[i] as string;
    cx.set(x, (cx.get(x) ?? 0) + 1);
    cy.set(y, (cy.get(y) ?? 0) + 1);
    const k = `${x}\u0000${y}`;
    cxy.set(k, (cxy.get(k) ?? 0) + 1);
  }
  const entropy = (m: Map<string, number>): number => {
    let h = 0;
    for (const c of m.values()) h -= (c / n) * Math.log(c / n);
    return h;
  };
  const hx = entropy(cx);
  const hy = entropy(cy);
  if (hx === 0 || hy === 0) return 0;
  let mi = 0;
  for (const [k, c] of cxy) {
    const [x, y] = k.split("\u0000") as [string, string];
    mi += (c / n) * Math.log((c * n) / ((cx.get(x) as number) * (cy.get(y) as number)));
  }
  return Math.max(0, mi) / Math.sqrt(hx * hy);
}

/** The safe splits of n options: partitions with two or more groups and not exactly one single-member group. */
export function splitCounts(n: number): { possible: number; unsafe: number[][]; safe: number } {
  const parts: number[][] = [];
  const rec = (rest: number, max: number, acc: number[]): void => {
    if (rest === 0) {
      parts.push(acc);
      return;
    }
    for (let x = Math.min(rest, max); x >= 1; x--) rec(rest - x, x, [...acc, x]);
  };
  rec(n, n, []);
  const unsafe = parts.filter((p) => p.filter((x) => x === 1).length === 1);
  return { possible: parts.length, unsafe, safe: parts.length - unsafe.length };
}
