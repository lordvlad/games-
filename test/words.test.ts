import { expect, test } from "bun:test";
import type { Band } from "../src/core/types";
import { BANDS, buildPuzzle, canPickLang, DIRS, LEVELS, matchCells, parSeconds, snapLine, starsForTime } from "../src/games/words/logic";
import { dict } from "../src/dict";
import { candidates, lexicon } from "../src/games/words/lexicon";

const LANGS = ["en", "de"] as const;
const BAND_LIST: Band[] = ["tiny", "kid", "teen", "adult"];

test("vocabulary (dictionary view): usable letters, no repeated word per part of speech, enough words per language, part of speech and tier, pictures on first-tier nouns", () => {
  for (const lang of LANGS) {
    const words = lexicon(lang);
    expect(new Set(words.map(w => `${w.w}.${w.pos}`)).size).toBe(words.length);
    for (const w of words) expect(w.w.toUpperCase(), `${lang} ${w.w}`).toMatch(/^[A-ZÄÖÜ]{2,16}$/);
    for (const pos of ["n", "a", "v"] as const)
      for (let tier = 1; tier <= 4; tier++) {
        expect(words.filter(w => w.pos === pos && w.tier === tier).length, `${lang} ${pos}${tier}`).toBeGreaterThanOrEqual(15);
        // the words a puzzle can take at this tier and a typical length window of a band are plentiful too
        expect(candidates(lang, pos, [tier, tier], [4, 10]).length, `${lang} ${pos}${tier} len 4-10`).toBeGreaterThanOrEqual(10);
      }
    expect(words.filter(w => w.pos === "n" && w.tier === 1).every(w => w.emoji)).toBe(true);
    expect(words.filter(w => w.emoji).every(w => w.pos === "n" && w.tier === 1)).toBe(true);
    // the view is the dictionary: same text, part of speech and tier, nothing else invented
    const d = dict(lang);
    for (const w of words.slice(0, 200)) expect(d.byText.get(w.w)!.some(id => d.tier[id] === w.tier), `${lang} ${w.w}`).toBe(true);
  }
});

test("every puzzle has its words at the recorded cells, in allowed directions, from the band's vocabulary, with parts of speech by level", () => {
  for (const lang of LANGS)
    for (const band of BAND_LIST)
      for (const cfg of LEVELS) {
        const p = buildPuzzle(cfg, band, lang);
        const b = BANDS[band];
        expect(p.size).toBe(Math.max(cfg.size, b.minSize));
        expect(p.words.length, `${lang} ${band} L${cfg.level}`).toBe(cfg.words);
        for (const { word, cells } of p.words) {
          expect(cells.map(([c, r]) => p.grid[r][c]).join("")).toBe(word.w.toUpperCase());
          const [dx, dy] = [cells[1][0] - cells[0][0], cells[1][1] - cells[0][1]];
          expect(DIRS.slice(0, cfg.dirs).some(([x, y]) => x === dx && y === dy)).toBe(true);
          expect(word.tier).toBeGreaterThanOrEqual(b.floor); // a teenager never gets "cat"
          expect(word.tier).toBeLessThanOrEqual(cfg.level <= 4 ? b.floor : b.ceil);
          expect(word.w.length).toBeGreaterThanOrEqual(b.minLen);
          if (cfg.level < 5) expect(word.pos).toBe("n");
          if (cfg.level < 7) expect(word.pos).not.toBe("v");
        }
        expect(p.grid.flat().every(l => /^[A-ZÄÖÜ]$/.test(l))).toBe(true);
        if (cfg.level >= 7) expect(p.words.some(w => w.word.pos === "v") && p.words.some(w => w.word.pos === "a")).toBe(true);
      }
});

test("dragging snaps to a straight line and matches a word either way round, once", () => {
  expect(snapLine([2, 2], [6, 3], 10).map(c => c.join())).toEqual(["2,2", "3,2", "4,2", "5,2", "6,2"]); // nearly flat: across
  expect(snapLine([2, 2], [5, 6], 10).length).toBe(5); // diagonal-ish keeps going diagonally
  expect(snapLine([8, 8], [20, 8], 10).at(-1)).toEqual([9, 8]); // clamped to the grid
  const p = buildPuzzle(LEVELS[3], "kid", "en");
  const { word, cells } = p.words[0];
  const found = new Set<string>();
  expect(matchCells(p, cells, found)?.w).toBe(word.w);
  expect(matchCells(p, [...cells].reverse(), found)?.w).toBe(word.w);
  found.add(word.w);
  expect(matchCells(p, cells, found)).toBeNull();
  expect(matchCells(p, cells.slice(0, 1), new Set())).toBeNull();
});

test("language choice opens for teens and adults, or from level 6; par and stars scale", () => {
  expect([canPickLang("tiny", 1), canPickLang("kid", 5), canPickLang("kid", 6), canPickLang("teen", 1), canPickLang("adult", 1)]).toEqual([false, false, true, true, true]);
  expect(parSeconds(LEVELS[9], "adult")).toBeGreaterThan(parSeconds(LEVELS[0], "adult") * 5);
  const par = parSeconds(LEVELS[4], "kid");
  expect([starsForTime(LEVELS[4], "kid", par), starsForTime(LEVELS[4], "kid", par * 1.8), starsForTime(LEVELS[4], "kid", par * 4)]).toEqual([3, 2, 1]);
});

test("words interlock, and no word ever loses all its own letters to others", () => {
  let crossed = 0;
  let big = 0;
  for (let i = 0; i < 600; i++) {
    const level = i % 10;
    const p = buildPuzzle(LEVELS[level], "adult", i % 2 ? "en" : "de");
    const uses = new Map<string, number>();
    for (const { cells } of p.words) cells.forEach(([c, r]) => uses.set(`${c},${r}`, (uses.get(`${c},${r}`) ?? 0) + 1));
    if (level >= 4) {
      big++;
      if ([...uses.values()].some(n => n > 1)) crossed++;
    }
    for (const { cells } of p.words) expect(cells.some(([c, r]) => uses.get(`${c},${r}`) === 1)).toBe(true);
  }
  expect(crossed).toBeGreaterThan(big * 0.9);
});
