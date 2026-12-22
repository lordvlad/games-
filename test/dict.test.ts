import { expect, test } from "bun:test";
import { compile } from "../src/dict/compile";
import { dict, membersDeep, shown, words } from "../src/dict";

// ---- the dictionary's own rules ----

test("compile reports every bad reference at once, never creates words from typos, and keeps one opposite per word", () => {
  const src = { words: "n1\ncat dog\na2\nhot cold\n", antonyms: "hot/cold cat/dgo hot/cat", kin: "", tags: "pets: cat dgo", combos: "t2\ncat+dog catt+dog" };
  expect(() => compile("en", src, { text: "pets" })).toThrow(/unknown word "dgo"[\s\S]*unknown word "catt"/);
  expect(() => compile("en", { ...src, antonyms: "hot/cold hot/cold" }, { text: "pets" })).toThrow(/one opposite/);
  expect(() => compile("en", { ...src, antonyms: "hot/cat" }, { text: "pets" })).toThrow(/different parts of speech/);
});

test("homographs are told apart by part of speech, and German nouns are shown capitalised only", () => {
  const d = compile("de", { words: "n2\narm\na2\narm reich\n", antonyms: "arm.a/reich", kin: "", tags: "", combos: "" }, { text: "" });
  expect(() => compile("de", { words: "n2\narm\na2\narm reich\n", antonyms: "arm/reich", kin: "", tags: "", combos: "" }, { text: "" })).toThrow(/homograph/);
  expect(d.byText.get("arm")!.length).toBe(2);
  expect(shown(d, d.byText.get("arm")![0])).toBe("Arm"); // the noun comes first in the source
  expect(shown(d, d.byText.get("reich")![0])).toBe("reich");
});

test("compounds spelled with a homograph suffix still form the right word", () => {
  const d = compile("en", { words: "n2\nbutter fly\nv2\nfly\n", antonyms: "", kin: "", tags: "", combos: "t2\nbutter+fly.n" }, { text: "" });
  expect(d.comboByWord.has("butterfly")).toBe(true);
});

test("membersDeep and word filters: the word-search alphabet and tier windows", () => {
  const d = dict("de");
  const animals = membersDeep(d, d.tagByName.get("g-animals")!);
  expect(animals.length).toBeGreaterThan(40);
  const f = words(d, { pos: ["n", "a", "v"], tier: [2, 3], len: [3, 10], letters: /^[a-zäöü]+$/ });
  expect(f.every(i => d.tier[i] >= 2 && d.tier[i] <= 3 && /^[a-zäöü]{3,10}$/.test(d.text[i]))).toBe(true);
  expect(words(d, { letters: /^[a-zäöü]+$/ }).length).toBeLessThan(d.size); // words with ß or other letters are excluded by the caller's alphabet
});
