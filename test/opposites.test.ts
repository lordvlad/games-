import { expect, test } from "bun:test";
import type { Lang } from "../src/core/i18n";
import type { Band } from "../src/core/types";
import { BANDS, buildRound, fitBoard, LEVELS, parSeconds, pickDecoys, PROMPTS, START_LEVELS, starsForRound, tiersFor } from "../src/games/opposites/logic";
import { dict, excluded, posOf, shown } from "../src/dict";
import { entries, FIRST_TIER, pairs } from "../src/games/opposites/entries";

const LANGS: Lang[] = ["en", "de"];
const PLAYED_BANDS: Band[] = ["kid", "teen", "adult"];

test("dictionary view: clean letters, no word twice, never its own opposite, enough pairs per language, tier and part of speech", () => {
  for (const lang of LANGS) {
    const d = dict(lang);
    const list = pairs(lang);
    const ids = list.flatMap(p => [p.a, p.b]);
    expect(new Set(ids).size, `${lang} duplicate word`).toBe(ids.length);
    expect(new Set(ids.map(id => shown(d, id))).size, `${lang} two words look the same on screen`).toBe(ids.length);
    expect(list.length, `${lang} every dictionary pair once`).toBe(d.antonym.size / 2);
    for (const p of list) {
      expect(p.a, `${lang} ${d.text[p.a]}`).toBeLessThan(p.b);
      expect(posOf(d, p.a), `${lang} ${d.text[p.a]}`).toBe(posOf(d, p.b));
      expect(["a", "n", "v"], `${lang} ${d.text[p.a]} pos`).toContain(p.pos);
      expect(p.tier, `${lang} ${d.text[p.a]} tier`).toBe(Math.max(FIRST_TIER, d.tier[p.a], d.tier[p.b]));
      for (const id of [p.a, p.b]) {
        const w = shown(d, id);
        expect(w, `${lang} ${w}`).toMatch(/^[A-Za-zÄÖÜäöüß]{2,20}$/);
        // English is lower case; German keeps the capital of its nouns and nothing else
        expect(w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase(), `${lang} ${w} capital`).toBe(lang === "de" && p.pos === "n");
        expect(w.slice(1), `${lang} ${w}`).toBe(w.slice(1).toLowerCase());
      }
    }
    for (let tier = FIRST_TIER; tier <= 4; tier++) {
      expect(list.filter(p => p.tier === tier).length, `${lang} tier ${tier}`).toBeGreaterThanOrEqual(40);
      for (const [pos, min] of [["a", 24], ["n", 12], ["v", 12]] as const) expect(list.filter(p => p.tier === tier && p.pos === pos).length, `${lang} ${pos}${tier}`).toBeGreaterThanOrEqual(min);
    }
  }
});

test("every word is a prompt for its partner, both ways round", () => {
  for (const lang of LANGS) {
    const list = entries(lang);
    expect(list.length).toBe(pairs(lang).length * 2);
    for (const e of list) expect(list.find(x => x.w === e.other)?.other, `${lang} ${e.w}`).toBe(e.w);
  }
});

test("excluded words are symmetric and always include the word, its partner and its kin", () => {
  for (const lang of LANGS) {
    const d = dict(lang);
    for (const e of entries(lang)) {
      const ex = excluded(d, e.id);
      expect(ex.has(e.id) && ex.has(e.otherId), `${lang} ${e.w}`).toBe(true);
      for (const x of ex) expect(excluded(d, x).has(e.id), `${lang} ${e.w} ~ ${d.text[x]}`).toBe(true);
    }
  }
});

test("every round: right-sized, one correct option, prompt pairs distinct, tiers and parts of speech by band and level", () => {
  for (const lang of LANGS)
    for (const band of PLAYED_BANDS)
      for (const cfg of LEVELS)
        for (let n = 0; n < 12; n++) {
          const round = buildRound(cfg, band, lang);
          const tiers = tiersFor(cfg, band);
          const where = `${lang} ${band} L${cfg.level}`;
          expect(round.length, where).toBe(PROMPTS);
          const partner = new Map(entries(lang).map(e => [e.w, e.other]));
          const info = new Map(entries(lang).map(e => [e.w, e]));
          expect(new Set(round.map(q => info.get(q.prompt)!.pair)).size, where).toBe(PROMPTS);
          for (const q of round) {
            expect(q.options.length, where).toBe(cfg.choices);
            expect(new Set(q.options).size, where).toBe(cfg.choices);
            expect(q.options.filter(o => o === q.answer).length, where).toBe(1);
            expect(partner.get(q.prompt), where).toBe(q.answer);
            expect(q.options.includes(q.prompt), where).toBe(false);
            expect(q.tier).toBeGreaterThanOrEqual(BANDS[band].floor); // a teenager never gets "hot / cold"
            expect(q.tier).toBeLessThanOrEqual(tiers.at(-1)!);
            if (cfg.level < 4) expect(q.pos, where).toBe("a");
            if (cfg.level < 6) expect(q.pos, where).not.toBe("v");
          }
          for (const pos of ["a", "n", "v"] as const) expect(round.filter(q => q.pos === pos).length, `${where} ${pos}`).toBe(cfg.mix[pos]);
        }
});

test("wrong options are unrelated to the prompt and the answer, one per pair, and fit the level's decoy rule", () => {
  for (const lang of LANGS)
    for (const e of entries(lang)) {
      const band: Band = e.tier === 2 ? "kid" : "teen";
      const info = new Map(entries(lang).map(x => [x.w, x]));
      for (const cfg of LEVELS) {
        const decoys = pickDecoys(cfg, band, lang, e);
        const where = `${lang} ${e.w} L${cfg.level}`;
        expect(decoys.length, where).toBe(cfg.choices - 1);
        expect(new Set(decoys).size, where).toBe(decoys.length);
        expect(new Set(decoys.map(d => info.get(d)!.pair)).size, `${where} pairs`).toBe(decoys.length);
        for (const d of decoys) {
          const x = info.get(d)!;
          expect(excluded(dict(lang), e.id).has(x.id), `${where}: ${d} related to the prompt`).toBe(false);
          expect(excluded(dict(lang), e.otherId).has(x.id), `${where}: ${d} related to the answer`).toBe(false);
          expect(excluded(dict(lang), x.id).has(e.id) || excluded(dict(lang), x.id).has(e.otherId), where).toBe(false);
          expect(x.tier, where).toBeGreaterThanOrEqual(BANDS[band].floor);
          expect(x.tier, where).toBeLessThanOrEqual(tiersFor(cfg, band).at(-1)!);
          if (cfg.decoys !== "any") expect(x.pos, where).toBe(e.pos);
          if (cfg.decoys === "alike") expect(x.tier, where).toBe(e.tier);
        }
      }
    }
});

test("look-alike wrong options are about as long as the answer", () => {
  const cfg = LEVELS[9];
  let close = 0;
  let total = 0;
  for (const e of entries("en").filter(x => x.pos === "a" && x.tier === 3)) {
    for (const d of pickDecoys(cfg, "teen", "en", e)) {
      total++;
      if (Math.abs(d.length - e.other.length) <= 3) close++;
    }
  }
  expect(close / total).toBeGreaterThan(0.85);
});

test("difficulty rises with the level: more options, higher tiers, more parts of speech, tighter pace per option", () => {
  for (let i = 1; i < LEVELS.length; i++) {
    const [a, b] = [LEVELS[i - 1], LEVELS[i]];
    expect(b.choices).toBeGreaterThanOrEqual(a.choices);
    expect(b.reach).toBeGreaterThanOrEqual(a.reach);
    expect(b.perChoice).toBeLessThan(a.perChoice);
    expect(b.mix.a).toBeLessThanOrEqual(a.mix.a);
    expect(b.mix.v).toBeGreaterThanOrEqual(a.mix.v);
  }
  expect([LEVELS[0].choices, LEVELS[9].choices]).toEqual([2, 7]);
  expect(LEVELS.every(c => c.mix.a + c.mix.n + c.mix.v === PROMPTS)).toBe(true);
  expect(LEVELS[0].mix.a).toBe(PROMPTS);
  expect(LEVELS.findIndex(c => c.mix.n > 0) + 1).toBe(4);
  expect(LEVELS.findIndex(c => c.mix.v > 0) + 1).toBe(6);
  // the tier range grows with the level but never below the band's floor or above its ceiling
  for (const band of PLAYED_BANDS) {
    expect(tiersFor(LEVELS[0], band)).toEqual([BANDS[band].floor]);
    expect(tiersFor(LEVELS[9], band).at(-1)).toBe(BANDS[band].ceil);
  }
  expect(Object.values(START_LEVELS).every(l => l >= 1 && l <= LEVELS.length)).toBe(true);
});

test("stars: accuracy on the first try weighs most, speed a little; one slip never costs the third star at a normal pace", () => {
  for (const band of PLAYED_BANDS)
    for (const cfg of LEVELS) {
      const par = parSeconds(cfg, band);
      expect(starsForRound(cfg, band, PROMPTS, par)).toBe(3);
      expect(starsForRound(cfg, band, PROMPTS, par * 2.5)).toBe(3);
      expect(starsForRound(cfg, band, PROMPTS - 1, par)).toBe(3);
      expect(starsForRound(cfg, band, PROMPTS - 1, par * 1.5)).toBe(3);
      expect(starsForRound(cfg, band, PROMPTS - 2, par)).toBe(3);
      expect(starsForRound(cfg, band, PROMPTS - 2, par * 2)).toBe(2);
      expect(starsForRound(cfg, band, PROMPTS - 3, par * 1.5)).toBe(2);
      expect(starsForRound(cfg, band, PROMPTS, par * 6)).toBe(2);
      expect(starsForRound(cfg, band, 3, par)).toBe(1);
      expect(starsForRound(cfg, band, PROMPTS - 4, par * 3)).toBe(1);
    }
  expect(parSeconds(LEVELS[9], "adult")).toBeGreaterThan(parSeconds(LEVELS[0], "adult"));
  expect(parSeconds(LEVELS[3], "kid")).toBeGreaterThan(parSeconds(LEVELS[3], "adult"));
});

test("board fits: rows and card stay inside the window from a small phone to a desktop, upright or sideways", () => {
  const boards: [number, number][] = [[320, 330], [358, 430], [800, 125], [740, 240], [1200, 560]];
  for (const [w, h] of boards)
    for (let choices = 2; choices <= 6; choices++) {
      const fit = fitBoard(w, h, choices, 15, 15);
      const rows = Math.ceil(choices / fit.cols);
      const options = rows * fit.rowHeight + (rows - 1) * 12;
      const used = fit.wide ? options : options + fit.promptSize * 1.85 + 30 + 20;
      expect(used, `${w}x${h} ${choices}`).toBeLessThanOrEqual(h + 1);
      expect(fit.cols * rows).toBeGreaterThanOrEqual(choices);
      expect(fit.optionSize).toBeGreaterThanOrEqual(12);
    }
  expect(fitBoard(800, 125, 6, 8, 8).wide).toBe(true);
  expect(fitBoard(358, 430, 6, 8, 8).wide).toBe(false);
  expect(fitBoard(358, 430, 3, 8, 8).cols).toBe(1); // upright phone stacks three options
});
