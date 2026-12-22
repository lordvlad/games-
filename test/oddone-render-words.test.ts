import { expect, test } from "bun:test";
import { compile, describeOption, generate, isEngineError, type Scene } from "../src/oddone-engine";
import { CHAR_W, FRAME, INNER, layoutScene, PAD, WORD_FONT_MAX, wordFont } from "../src/games/oddone/scene-layout";
import { buildEngineDictionary } from "../src/games/oddone/engine-dict";
import { wordDictionary } from "./fixtures/oddone-word-dict";

const dict = wordDictionary();
const c = compile(dict, { skipProbe: true, scope: { tiers: ["T3", "T5"], options: [5], modes: ["W", "WC"] } });
if (!c.ok) throw new Error(c.message);

const word = (...w: string[]): Scene => ({ arrangement: w.length === 1 ? "single" : "row", elements: w.map((x, i) => ({ glyph: `w.${x}`, slot: i })) });

test("a word is set as text: the same frame and padding for every option, the word as it is spelled, centred, the same font size for every short word", () => {
  const short = layoutScene(word("fox"), c.dict, c.ctx.ix, "en").items[0]!;
  const other = layoutScene(word("table"), c.dict, c.ctx.ix, "en").items[0]!;
  expect(short.text).toBe("fox");
  expect(other.text).toBe("table");
  expect(short.emoji).toBeNull();
  expect(short.cx).toBe(FRAME / 2);
  expect(short.cy).toBe(FRAME / 2);
  expect(short.fontSize).toBe(other.fontSize);
  expect(short.fontSize).toBe(WORD_FONT_MAX);
  expect(layoutScene(word("fox"), c.dict, c.ctx.ix, "de").items[0]!.text).toBe("Fuchs");
});

test("long words shrink to fit the width and never leave the padded frame; several words are lines one below the other", () => {
  for (const w of ["cupboard", "miserable", "wrench", "sun", "delighted"]) {
    const it = layoutScene(word(w), c.dict, c.ctx.ix, "en").items[0]!;
    const width = (it.text as string).length * CHAR_W * it.fontSize;
    expect(width).toBeLessThanOrEqual(INNER + 1e-6);
    expect(it.cx - width / 2).toBeGreaterThanOrEqual(PAD - 1e-6);
    expect(it.fontSize).toBeLessThanOrEqual(WORD_FONT_MAX);
  }
  expect(wordFont("Meerschweinchen", INNER, "medium")).toBeLessThan(wordFont("Hund", INNER, "medium"));
  const lines = layoutScene(word("fox", "bear", "wolf"), c.dict, c.ctx.ix, "en").items;
  expect(lines.map((l) => l.text).sort()).toEqual(["bear", "fox", "wolf"]);
  const ys = lines.map((l) => l.cy);
  expect(new Set(lines.map((l) => l.cx)).size).toBe(1);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
  for (const l of lines) {
    expect(l.cy - l.fontSize / 2).toBeGreaterThanOrEqual(PAD - 1e-6);
    expect(l.cy + l.fontSize / 2).toBeLessThanOrEqual(FRAME - PAD + 1e-6);
  }
});

test("words in WC carry their palette colour; W puzzles carry none; the layout does not depend on the order the engine built the words in", () => {
  const coloured = layoutScene({ arrangement: "single", elements: [{ glyph: "w.fox", colour: "blue" }] }, c.dict, c.ctx.ix, "en").items[0]!;
  expect(coloured.colour).toBe(dict.colours?.blue?.hex ?? null);
  expect(coloured.tint).toBe("none");
  expect(layoutScene(word("fox"), c.dict, c.ctx.ix, "en").items[0]!.colour).toBeNull();
  const a = layoutScene(word("fox", "bear"), c.dict, c.ctx.ix, "en");
  const b = layoutScene(word("bear", "fox"), c.dict, c.ctx.ix, "en");
  expect(a).toEqual(b);
});

test("real word puzzles: every option of a puzzle is drawn with one frame, the aria text is the word, the game's German words keep their capitals", () => {
  for (const mode of ["W", "WC"] as const) {
    for (let seed = 1; seed <= 20; seed++) {
      const p = generate(c, { tier: seed % 2 ? "T3" : "T5", options: 5, mode, seed, accept_limited: true });
      if (isEngineError(p)) throw new Error(p.message);
      for (const o of p.options) {
        const layout = layoutScene(o, c.dict, c.ctx.ix, "en");
        expect(layout.items.length).toBe(o.elements.length);
        for (const it of layout.items) {
          expect(it.text).toBeTruthy();
          expect(it.fontSize).toBeGreaterThan(5);
        }
        const aria = describeOption(c, o, "en");
        for (const it of layout.items) expect(aria).toContain(it.text as string);
      }
    }
  }
  const de = buildEngineDictionary("de", "words").dictionary;
  const labels = de.labels.de as Record<string, string>;
  const nouns = Object.entries(de.pictograms ?? {}).filter(([, p]) => p.word?.pos === "n").map(([id]) => labels[id] as string);
  const others = Object.entries(de.pictograms ?? {}).filter(([, p]) => p.word?.pos !== "n").map(([id]) => labels[id] as string);
  expect(nouns.every((w) => w[0] === w[0]?.toUpperCase())).toBe(true);
  expect(others.every((w) => w[0] === w[0]?.toLowerCase())).toBe(true);
});
