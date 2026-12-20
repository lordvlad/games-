import { expect, test } from "bun:test";
import { compile } from "../src/dict/compile";
import { closeTags, dict, membersDeep, oddQuestion, shown, singledOut, tagClosure, unambiguous, words } from "../src/dict";

const LANGS = ["en", "de"] as const;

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

test("a word with several tags is allowed; a question is only valid when no tag can single out a second item", () => {
  const src = {
    words: "n1\nlion tiger pig cow parrot owl\n",
    antonyms: "",
    kin: "",
    tags: "mammal: lion tiger pig cow\nfarm: pig cow\nbird: parrot owl",
    combos: "",
  };
  const d = compile("en", src, { text: "g-animals\nmammal < g-animals\nfarm < g-animals\nbird < g-animals" });
  const [lion, tiger, pig, cow, parrot, owl] = ["lion", "tiger", "pig", "cow", "parrot", "owl"].map(w => d.byText.get(w)![0]);
  // pig is a mammal and a farm animal: lion, tiger, pig + parrot: "farm" singles out the pig, "mammal" singles out the parrot -> two answers
  expect([...singledOut(d, [lion, tiger, pig, parrot])].sort()).toEqual([2, 3]);
  expect(unambiguous(d, [lion, tiger, pig, parrot], 3)).toBe(false);
  // with two farm animals the farm tag no longer singles anyone out: the question is fine
  expect(unambiguous(d, [lion, pig, cow, parrot], 3)).toBe(true);
  expect(unambiguous(d, [lion, tiger, owl, parrot], 0)).toBe(false); // two birds and two mammals: no single odd one
});

test("compounds spelled with a homograph suffix still form the right word", () => {
  const d = compile("en", { words: "n2\nbutter fly\nv2\nfly\n", antonyms: "", kin: "", tags: "", combos: "t2\nbutter+fly.n" }, { text: "" });
  expect(d.comboByWord.has("butterfly")).toBe(true);
});

test("oddQuestion: n-1 of one tag and one of another, one part of speech, no tag singles out a second item, both languages", () => {
  const rng = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); })();
  for (const lang of LANGS) {
    const d = dict(lang);
    for (const rel of ["far", "close"] as const)
      for (const abstract of [false, true])
        for (const n of [3, 4, 6]) {
          let made = 0;
          for (let i = 0; i < 300; i++) {
            const q = oddQuestion(d, { n, rel, abstract }, rng);
            if (!q) continue;
            made++;
            expect(q.items.length).toBe(n);
            expect(new Set(q.items.map(x => d.text[x])).size).toBe(n);
            expect(new Set(q.items.map(x => d.pos[x])).size).toBe(1);
            expect(unambiguous(d, q.items, q.odd)).toBe(true);
            expect(tagClosure(d, q.items[q.odd]).has(q.major)).toBe(false);
            q.items.forEach((x, k) => k !== q.odd && expect(tagClosure(d, x).has(q.major)).toBe(true));
            expect(d.tags[q.major].abstract).toBe(abstract);
            expect(closeTags(d, q.major, q.minor)).toBe(rel === "close");
          }
          expect(made, `${lang} ${rel} ${abstract} ${n}`).toBeGreaterThan(200);
        }
  }
});

test("membersDeep and word filters: the word-search alphabet and tier windows", () => {
  const d = dict("de");
  const animals = membersDeep(d, d.tagByName.get("g-animals")!);
  expect(animals.length).toBeGreaterThan(40);
  const f = words(d, { pos: ["n", "a", "v"], tier: [2, 3], len: [3, 10], letters: /^[a-zäöü]+$/ });
  expect(f.every(i => d.tier[i] >= 2 && d.tier[i] <= 3 && /^[a-zäöü]{3,10}$/.test(d.text[i]))).toBe(true);
  expect(words(d, { letters: /^[a-zäöü]+$/ }).length).toBeLessThan(d.size); // words with ß or other letters are excluded by the caller's alphabet
});
