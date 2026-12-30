import { expect, test } from "bun:test";
import type { Lang } from "../src/core/i18n";
import type { Band } from "../src/core/types";
import { dict, joined, LINKS } from "../src/dict";
import { compounds, DROPS, endsChain, HUB_PARTNERS, isHub, joinThree, joinWords, LINK_ELEMENTS, pairsOf, partnerCount, segments, shown, startsChain, TIERS, triplesOf, type Compound } from "../src/games/wordsplit/compounds";
import { BANDS, buildSheet, canLink, cardAt, cardY, completable, fitSheet, formed, isSolved, LEVELS, MAX_LEVEL, parSeconds, poolFor, START_LEVELS, starsForSheet, tiersFor, tryLink, type Link, type Sheet } from "../src/games/wordsplit/logic";

const LANGS: Lang[] = ["en", "de"];
const PLAYED: Band[] = ["kid", "teen", "adult"];

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function* sheets(seeds = 12) {
  for (const lang of LANGS) for (const band of PLAYED) for (const cfg of LEVELS) for (let s = 0; s < seeds; s++) yield { lang, band, cfg, sheet: buildSheet(cfg, band, lang, seeded(s * 131 + cfg.level * 7 + (lang === "de" ? 1 : 0))) };
}

/** Links of the intended solution, in column order. */
function solutionLinks(sheet: Sheet): Link[] {
  return sheet.solution.flatMap(row => row.slice(0, -1).map((from, col) => ({ col, from, to: row[col + 1] })));
}

test("dataset: enough compounds per tier and language, clean spelling, no piece list twice (a finished word twice is a dictionary compile error)", () => {
  for (const lang of LANGS) {
    for (const tier of TIERS) {
      const list = compounds(lang).filter(c => c.tier === tier);
      expect(list.length, `${lang} tier ${tier}`).toBeGreaterThanOrEqual(60);
      expect(pairsOf(lang).filter(c => c.tier === tier).length, `${lang} pairs ${tier}`).toBeGreaterThanOrEqual(45);
      expect(triplesOf(lang).filter(c => c.tier === tier).length, `${lang} chains ${tier}`).toBeGreaterThanOrEqual(12);
    }
    const words = compounds(lang).map(c => c.word);
    expect(new Set(words).size, `${lang} a finished word twice`).toBe(words.length);
    const lists = compounds(lang).map(c => c.parts.join("+"));
    expect(new Set(lists).size, `${lang} a piece list twice`).toBe(lists.length);
    for (const c of compounds(lang)) {
      for (const w of [...c.parts, c.word]) {
        expect(w, `${lang} ${c.word}`).toMatch(/^[a-zäöüß]{2,}$/);
        expect(w.normalize("NFC"), `${lang} ${w} is not NFC`).toBe(w);
      }
      expect(c.parts.length === 2 || c.parts.length === 3, c.word).toBe(true);
      expect(c.infix.length, c.word).toBe(c.parts.length - 1);
      expect(c.parts.includes(c.word), c.word).toBe(false);
      expect(new Set(c.parts).size, `${c.word} repeats a piece`).toBe(c.parts.length);
    }
  }
});

test("the game reads the shared dictionary: compounds are its combos, cards are the plain words, links come from LINKS", () => {
  expect(LINK_ELEMENTS).toEqual(LINKS.filter(x => x && x[0] !== "-"));
  expect(DROPS).toEqual(LINKS.filter(x => x[0] === "-"));
  for (const lang of LANGS) {
    const d = dict(lang);
    const list = compounds(lang);
    expect(list.length).toBe(d.combos.length);
    d.combos.forEach((k, i) => {
      expect(list[i].word).toBe(k.word);
      expect(list[i].tier).toBe(k.tier);
      expect(list[i].parts).toEqual(k.parts.map(id => d.text[id]));
      expect(list[i].infix).toEqual(k.links.map(l => LINKS[l]));
    });
    // the validity rule on the dictionary: a pair of pieces works exactly when the pair, in either order, is a combo
    const ids = [...new Set(pairsOf(lang).flatMap(c => c.parts))].map(w => d.byText.get(w)![0]);
    const rng = seeded(11);
    for (let n = 0; n < 500; n++) {
      const a = ids[Math.floor(rng() * ids.length)];
      const b = ids[Math.floor(rng() * ids.length)];
      const known = joined(d, a, b) !== undefined || joined(d, b, a) !== undefined;
      expect(joinWords(lang, d.text[a], d.text[b]) !== null, `${lang} ${d.text[a]}+${d.text[b]}`).toBe(known);
    }
  }
  // a homograph on a card stands for all its entries: "fly" is the insect in butterfly-like words and in flywheel
  expect(joinWords("en", "dragon", "fly")?.compound.word).toBe("dragonfly");
  expect(joinWords("en", "fly", "wheel")?.compound.word).toBe("flywheel");
  expect(joinWords("en", "fly", "fly")).toBeNull();
});

test("english has no linking elements, german has plenty", () => {
  expect(compounds("en").every(c => c.infix.every(x => x === ""))).toBe(true);
  expect(pairsOf("de").filter(c => c.infix.some(Boolean)).length).toBeGreaterThan(100);
});

test("linking elements: the finished word is left + element + right, the element never sits on a card", () => {
  for (const c of compounds("de")) {
    c.infix.forEach((x, i) => {
      if (!x) return;
      expect(LINK_ELEMENTS.includes(x) || DROPS.includes(x), `${c.word} infix ${x}`).toBe(true);
    });
    // rebuilding the word from its pieces and elements
    let word = "";
    c.parts.forEach((w, i) => {
      const x = c.infix[i] ?? "";
      word += x.startsWith("-") ? w.slice(0, w.length - (x.length - 1)) : w + x;
    });
    expect(word, c.word).toBe(c.word);
    // a dropped ending really is the end of the piece
    c.infix.forEach((x, i) => x.startsWith("-") && expect(c.parts[i].endsWith(x.slice(1)), c.word).toBe(true));
  }
  const find = (w: string) => compounds("de").find(c => c.word === w)!;
  expect(find("arbeitszimmer").parts).toEqual(["arbeit", "zimmer"]);
  expect(find("arbeitszimmer").infix).toEqual(["s"]);
  expect(segments(find("arbeitszimmer")).map(s => [s.text, s.link])).toEqual([["Arbeit", false], ["s", true], ["zimmer", false]]);
  expect(find("sonnenblume").parts).toEqual(["sonne", "blume"]);
  expect(find("schulhof").parts).toEqual(["schule", "hof"]);
  expect(shown(find("schulhof"))).toBe("Schulhof");
  // the pure words join, the cut-off forms are no cards
  expect(joinWords("de", "arbeit", "zimmer")?.compound.word).toBe("arbeitszimmer");
  expect(joinWords("de", "arbeits", "zimmer")).toBeNull();
  expect(joinWords("de", "schul", "hof")).toBeNull();
  expect(joinWords("de", "sonnen", "blume")).toBeNull();
  // ß stays ß
  expect(compounds("de").some(c => c.word.includes("ß"))).toBe(true);
});

test("validator: every compound works with its pieces in the dataset order, and in the other order too", () => {
  for (const lang of LANGS) {
    for (const c of pairsOf(lang)) {
      const [a, b] = c.parts;
      const fwd = joinWords(lang, a, b);
      expect(fwd?.compound, `${lang} ${c.word}`).toBe(c);
      expect(fwd?.reversed).toBe(false);
      const back = joinWords(lang, b, a);
      expect(back, `${lang} ${b}+${a}`).not.toBeNull();
      // the other order finds this word unless the dataset has a compound of its own that way (uhr+turm / turm+uhr)
      expect(back?.reversed === true || back?.compound.parts.join() === [b, a].join()).toBe(true);
      if (back?.reversed) expect(back.compound).toBe(c);
    }
  }
  expect(joinWords("de", "uhr", "turm")?.compound.word).toBe("uhrturm");
  expect(joinWords("de", "turm", "uhr")?.compound.word).toBe("turmuhr");
  expect(joinWords("de", "tür", "haus")?.compound.word).toBe("haustür");
  expect(joinWords("de", "tür", "haus")?.reversed).toBe(true);
  expect(joinWords("en", "light", "sun")?.compound.word).toBe("sunlight");
});

test("validator rejects words that make no word of the dataset", () => {
  for (const lang of LANGS) {
    const list = pairsOf(lang);
    for (const c of list) {
      expect(joinWords(lang, c.parts[0], c.parts[0]), c.word).toBeNull();
      expect(joinWords(lang, c.parts[0], "xyzzy")).toBeNull();
    }
    // every pair of pieces that is not a compound in either order is a no
    const pieces = [...new Set(list.flatMap(c => c.parts))];
    const rng = seeded(5);
    let checked = 0;
    while (checked < 400) {
      const a = pieces[Math.floor(rng() * pieces.length)];
      const b = pieces[Math.floor(rng() * pieces.length)];
      const known = list.some(c => (c.parts[0] === a && c.parts[1] === b) || (c.parts[0] === b && c.parts[1] === a));
      expect(joinWords(lang, a, b) !== null, `${lang} ${a}+${b}`).toBe(known);
      checked++;
    }
  }
  expect(joinWords("en", "sun", "moon")).toBeNull();
  expect(joinWords("de", "haus", "mond")).toBeNull();
});

test("chains: the whole chain and its two links are known, in order only", () => {
  for (const lang of LANGS) {
    for (const c of triplesOf(lang)) {
      const [a, b, d] = c.parts;
      expect(joinThree(lang, a, b, d), c.word).toBe(c);
      expect(joinThree(lang, d, b, a), c.word).toBeNull();
      expect(startsChain(lang, a, b)).toBe(true);
      expect(endsChain(lang, b, d)).toBe(true);
    }
  }
  expect(joinThree("en", "door", "bell", "button")?.word).toBe("doorbellbutton");
  expect(joinThree("de", "fuß", "ball", "platz")?.word).toBe("fußballplatz");
  expect(startsChain("en", "bell", "door")).toBe(false);
});

test("level table: 10 levels, bigger sheets, look-alikes and more words that fit nothing as it gets harder", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  const pairLevels = LEVELS.filter(l => l.kind === "pairs");
  expect(pairLevels.length).toBe(8);
  expect(pairLevels[0].n).toBe(3);
  expect(pairLevels.at(-1)!.n).toBe(8);
  for (let i = 1; i < pairLevels.length; i++) {
    for (const k of ["n", "extra", "cross", "swap", "fugen", "reach", "maxPiece"] as const) expect(pairLevels[i][k], `level ${i + 1} ${k}`).toBeGreaterThanOrEqual(pairLevels[i - 1][k]);
  }
  expect(LEVELS.slice(8).every(l => l.kind === "chains")).toBe(true);
  for (const l of LEVELS) expect(l.n + l.extra, `level ${l.level}`).toBeLessThanOrEqual(10);
  expect(LEVELS[0].extra + LEVELS[0].cross + LEVELS[0].swap).toBe(0);
  for (const band of Object.keys(START_LEVELS) as Band[]) expect(START_LEVELS[band]).toBeGreaterThanOrEqual(1);
  expect(START_LEVELS.tiny).toBe(1);
});

test("every level has enough compounds of the band's tiers within the card length, no sheet needs a relaxed pool", () => {
  for (const lang of LANGS) for (const band of PLAYED) for (const cfg of LEVELS) {
    const pool = poolFor(cfg, band, lang, true);
    expect(pool.length, `${lang} ${band} level ${cfg.level}`).toBeGreaterThanOrEqual(cfg.kind === "pairs" ? cfg.n * 4 : 25);
    for (const c of pool) {
      expect(tiersFor(cfg, band)).toContain(c.tier);
      expect(c.parts.length).toBe(cfg.kind === "pairs" ? 2 : 3);
    }
  }
});

test("tier floors: a band never sees tiers below its floor or above its ceiling, reach grows with the level", () => {
  for (const lang of LANGS) for (const band of PLAYED) for (const cfg of LEVELS) {
    const { floor, ceil } = BANDS[band];
    const tiers = tiersFor(cfg, band);
    expect(Math.min(...tiers)).toBe(floor);
    expect(Math.max(...tiers)).toBeLessThanOrEqual(ceil);
  }
  for (const { cfg, band, sheet } of sheets(6)) {
    for (const c of sheet.compounds) {
      expect(c.tier, `${band} level ${cfg.level} ${c.word}`).toBeGreaterThanOrEqual(BANDS[band].floor);
      expect(c.tier).toBeLessThanOrEqual(BANDS[band].ceil);
    }
  }
  // kids get tier 2 and 3 words, never 4; teens never tier 2
  for (const { band, sheet } of sheets(6)) for (const c of sheet.compounds) expect(band === "kid" ? c.tier <= 3 : c.tier >= 3).toBe(true);
  expect(tiersFor(LEVELS[0], "kid")).toEqual([2]);
  expect(tiersFor(LEVELS[9], "kid")).toEqual([2, 3]);
  expect(tiersFor(LEVELS[0], "teen")).toEqual([3]);
  expect(tiersFor(LEVELS[9], "adult")).toEqual([3, 4]);
});

test("every sheet has the right size, distinct words, a solution that the validator accepts step by step", () => {
  for (const { lang, band, cfg, sheet } of sheets()) {
    const tag = `${lang} ${band} level ${cfg.level}`;
    const columns = cfg.kind === "pairs" ? 2 : 3;
    expect(sheet.cols.length, tag).toBe(columns);
    expect(sheet.compounds.length, tag).toBe(cfg.n);
    expect(sheet.solution.length, tag).toBe(cfg.n);
    sheet.cols.forEach((col, c) => expect(col.length, `${tag} col ${c}`).toBe(c === columns - 1 ? cfg.n + cfg.extra : cfg.n));
    const all = sheet.cols.flat();
    expect(new Set(all).size, `${tag} duplicate card`).toBe(all.length);
    for (const w of all) expect(w.length, `${tag} ${w}`).toBeLessThanOrEqual(cfg.maxPiece);
    sheet.solution.forEach((row, k) => {
      const words = row.map((r, c) => sheet.cols[c][r]);
      const parts = sheet.compounds[k].parts;
      expect(cfg.kind === "chains" ? words : [...words].sort(), tag).toEqual(cfg.kind === "chains" ? parts : [...parts].sort());
      // without swaps the first piece sits left
      if (cfg.swap === 0) expect(words, tag).toEqual(parts);
    });

    let links: Link[] = [];
    expect(completable(sheet, links), tag).toBe(true);
    for (const l of solutionLinks(sheet).sort((a, b) => a.col - b.col)) {
      const v = tryLink(sheet, links, { col: l.col, i: l.from }, { col: l.col + 1, i: l.to });
      expect(v.ok, `${tag} ${sheet.cols[l.col][l.from]}+${sheet.cols[l.col + 1][l.to]}`).toBe(true);
      links = [...links, l];
      expect(completable(sheet, links), tag).toBe(true);
    }
    expect(isSolved(sheet, links), tag).toBe(true);
    // the shown word is the dataset's for the order the player gave (feuer+holz and holz+feuer are both words)
    const parts = (cs: Compound[]) => cs.map(c => [...c.parts].sort().join("+")).sort();
    expect(parts(formed(sheet, links).map(f => f.compound)), tag).toEqual(parts(sheet.compounds));
  }
});

test("levels without look-alikes: every link that is not the intended one is refused, in either order", () => {
  for (const { lang, band, cfg, sheet } of sheets()) {
    if (cfg.cross > 0) continue;
    const tag = `${lang} ${band} level ${cfg.level}`;
    const mine = new Set(solutionLinks(sheet).map(l => `${l.col}:${l.from}:${l.to}`));
    for (let col = 0; col < sheet.cols.length - 1; col++) {
      sheet.cols[col].forEach((x, i) => sheet.cols[col + 1].forEach((y, j) => {
        const v = tryLink(sheet, [], { col, i }, { col: col + 1, i: j });
        const w = tryLink(sheet, [], { col: col + 1, i: j }, { col, i });
        expect(v.ok, `${tag} ${x}+${y}`).toBe(mine.has(`${col}:${i}:${j}`));
        expect(w.ok, `${tag} ${y}+${x} reversed call`).toBe(v.ok);
      }));
    }
    expect(sheet.cross, tag).toBe(0);
  }
});

/** The ways to give every left word a right word of its own, counted from the dataset alone (stops at two). */
function matchings(sheet: Sheet): number {
  const [left, right] = sheet.cols;
  const taken = new Set<number>();
  let found = 0;
  const place = (i: number) => {
    if (i === left.length) {
      found++;
      return;
    }
    right.forEach((w, j) => {
      if (found > 1 || taken.has(j) || !joinWords(sheet.lang, left[i], w)) return;
      taken.add(j);
      place(i + 1);
      taken.delete(j);
    });
  };
  place(0);
  return found;
}

test("hubs: the particles and the words with many partners are found by their partner count", () => {
  const particles = { de: ["ab", "an", "aus", "durch", "ein", "gegen", "hin", "hinter", "hoch", "mit", "nach", "über", "um", "unter", "vor", "zu"], en: ["out", "up", "over", "under", "back", "in", "down", "off", "on", "with", "by"] };
  for (const lang of LANGS) {
    for (const w of particles[lang]) expect(isHub(lang, w), `${lang} ${w} has ${partnerCount(lang, w)} partners`).toBe(true);
    for (const w of lang === "de" ? ["haus", "buch", "platz", "wasser"] : ["light", "book", "work", "house"]) expect(isHub(lang, w), `${lang} ${w}`).toBe(true);
    // the count is the number of different words that make a word with it, in either order
    for (const c of pairsOf(lang)) {
      expect(partnerCount(lang, c.parts[0]), c.word).toBeGreaterThanOrEqual(1);
      expect(isHub(lang, c.parts[0])).toBe(partnerCount(lang, c.parts[0]) >= HUB_PARTNERS);
    }
    expect(isHub(lang, "xyzzy")).toBe(false);
  }
});

test("the intended pairing is the only complete one on every pair sheet, look-alike levels included", () => {
  for (const { lang, band, cfg, sheet } of sheets(40)) {
    if (cfg.kind !== "pairs") continue;
    expect(matchings(sheet), `${lang} ${band} level ${cfg.level}: ${sheet.cols.map(c => c.join(" ")).join(" | ")}`).toBe(1);
  }
});

test("a hub never takes part in a look-alike link, at any level: on a sheet it has exactly one partner", () => {
  let hubsSeen = 0;
  for (const { lang, band, cfg, sheet } of sheets(40)) {
    const tag = `${lang} ${band} level ${cfg.level}`;
    if (cfg.kind === "pairs") {
      const [left, right] = sheet.cols;
      const mine = new Set(solutionLinks(sheet).map(l => `${l.from}:${l.to}`));
      left.forEach((x, i) => right.forEach((y, j) => {
        if (!joinWords(lang, x, y) || mine.has(`${i}:${j}`)) return;
        expect(isHub(lang, x) || isHub(lang, y), `${tag}: look-alike ${x}+${y} uses a hub`).toBe(false);
      }));
      // a hub on the sheet: the one intended partner and nothing else (a hub that is an extra word has none)
      left.forEach(x => {
        if (!isHub(lang, x)) return;
        hubsSeen++;
        expect(right.filter(y => joinWords(lang, x, y)).length, `${tag}: ${x}`).toBe(1);
      });
      right.forEach((y, j) => {
        if (!isHub(lang, y)) return;
        hubsSeen++;
        expect(left.filter(x => joinWords(lang, x, y)).length, `${tag}: ${y}`).toBe(sheet.solution.some(r => r[1] === j) ? 1 : 0);
      });
    } else {
      // chains: no link of two neighbouring columns makes a word of the dataset, as a chain or as a pair, except the intended ones
      for (let col = 0; col < 2; col++) {
        const mine = new Set(sheet.solution.map(r => `${r[col]}:${r[col + 1]}`));
        sheet.cols[col].forEach((x, i) => sheet.cols[col + 1].forEach((y, j) => {
          if (mine.has(`${i}:${j}`)) return;
          expect(joinWords(lang, x, y), `${tag}: ${x}+${y}`).toBeNull();
          expect(col === 0 ? startsChain(lang, x, y) : endsChain(lang, x, y), `${tag}: ${x}+${y} as a chain`).toBe(false);
        }));
      }
    }
  }
  expect(hubsSeen).toBeGreaterThan(500);
});

test("a sheet can be built at every level, band and language, however often (no hub restriction leaves a level without sheets)", () => {
  for (const lang of LANGS) for (const band of Object.keys(BANDS) as Band[]) for (const cfg of LEVELS) {
    let withLookAlikes = 0;
    for (let s = 0; s < 60; s++) {
      const sheet = buildSheet(cfg, band, lang, seeded(5000 + s * 17 + cfg.level));
      expect(sheet.compounds.length, `${lang} ${band} level ${cfg.level}`).toBe(cfg.n);
      if (sheet.cross > 0) withLookAlikes++;
    }
    // look-alike levels keep their look-alikes (made of words that are no hubs); the youngest band does not play the game
    if (cfg.cross > 0 && band !== "tiny") expect(withLookAlikes, `${lang} ${band} level ${cfg.level}`).toBeGreaterThanOrEqual(54);
  }
});

test("words that fit nothing really fit nothing", () => {
  for (const { lang, cfg, sheet } of sheets()) {
    if (cfg.extra === 0) continue;
    const last = sheet.cols.length - 1;
    const solved = new Set(sheet.solution.map(r => r[last]));
    sheet.cols[last].forEach((w, j) => {
      if (solved.has(j)) return;
      for (let i = 0; i < sheet.cols[last - 1].length; i++) {
        const prev = sheet.cols[last - 1][i];
        expect(sheet.kind === "pairs" ? joinWords(lang, prev, w) : endsChain(lang, prev, w), `${lang} level ${cfg.level} ${prev}+${w}`).toBeFalsy();
      }
    });
  }
});

test("look-alike levels: other valid links exist, the sheet can still be finished from any valid first link that keeps it solvable", () => {
  for (const lang of LANGS) for (const band of PLAYED) for (const cfg of LEVELS.filter(l => l.cross > 0)) {
    let enough = 0;
    const N = 20;
    for (let s = 0; s < N; s++) {
      const sheet = buildSheet(cfg, band, lang, seeded(900 + s));
      if (sheet.cross >= cfg.cross) enough++;
      expect(completable(sheet, []), `${lang} ${band} level ${cfg.level}`).toBe(true);
      // the number reported is the number of valid links that are not part of the solution
      let extra = 0;
      const mine = new Set(solutionLinks(sheet).map(l => `${l.from}:${l.to}`));
      sheet.cols[0].forEach((_, i) => sheet.cols[1].forEach((_, j) => tryLink(sheet, [], { col: 0, i }, { col: 1, i: j }).ok && !mine.has(`${i}:${j}`) && extra++));
      expect(extra).toBe(sheet.cross);
    }
    expect(enough, `${lang} ${band} level ${cfg.level} sheets with look-alikes`).toBeGreaterThanOrEqual(N * 0.85);
  }
});

test("a word that makes sense but strands another is caught: Snow + Ball leaves Basket without partner", () => {
  const sheet: Sheet = { lang: "en", kind: "pairs", cols: [["snow", "basket"], ["man", "ball"]], solution: [[0, 0], [1, 1]], compounds: [], cross: 1 };
  expect(tryLink(sheet, [], { col: 0, i: 0 }, { col: 1, i: 1 }).ok).toBe(true);
  expect(completable(sheet, [{ col: 0, from: 0, to: 1 }])).toBe(false);
  expect(completable(sheet, [{ col: 0, from: 0, to: 0 }])).toBe(true);
  // basket + man is no word
  const v = tryLink(sheet, [], { col: 0, i: 1 }, { col: 1, i: 0 });
  expect(v).toEqual({ ok: false, reason: "word" });
  // the validator also takes the other way round
  expect(tryLink(sheet, [], { col: 1, i: 1 }, { col: 0, i: 0 }).ok).toBe(true);
});

test("busy and far links are not words and not mistakes", () => {
  const sheet = buildSheet(LEVELS[0], "kid", "en", seeded(3));
  const l = solutionLinks(sheet)[0];
  const busyFrom = tryLink(sheet, [l], { col: 0, i: l.from }, { col: 1, i: (l.to + 1) % 3 });
  expect(busyFrom).toEqual({ ok: false, reason: "busy" });
  const chain = buildSheet(LEVELS[8], "kid", "en", seeded(3));
  expect(tryLink(chain, [], { col: 0, i: 0 }, { col: 2, i: 0 })).toEqual({ ok: false, reason: "far" });
});

test("chains: the second link must close the chain the first one started", () => {
  const chain = buildSheet(LEVELS[8], "kid", "en", seeded(11));
  const [row0, row1] = chain.solution;
  // first link of chain 0 made; the middle word may then only go on to its own third word
  const first: Link = { col: 0, from: row0[0], to: row0[1] };
  expect(tryLink(chain, [first], { col: 1, i: row0[1] }, { col: 2, i: row0[2] }).ok).toBe(true);
  expect(tryLink(chain, [first], { col: 1, i: row0[1] }, { col: 2, i: row1[2] }).ok).toBe(false);
  // and a first word cannot take a middle word that belongs to another chain
  expect(tryLink(chain, [], { col: 0, i: row0[0] }, { col: 1, i: row1[1] }).ok).toBe(false);
});

test("German sheets bring linking elements from level 4, and every compound counts however its pieces sit", () => {
  for (const band of PLAYED) for (const cfg of LEVELS.filter(l => l.kind === "pairs")) {
    for (let s = 0; s < 15; s++) {
      const sheet = buildSheet(cfg, band, "de", seeded(40 + s));
      const linking = sheet.compounds.filter(c => c.infix.some(Boolean)).length;
      expect(linking, `${band} level ${cfg.level}`).toBeGreaterThanOrEqual(cfg.fugen);
    }
  }
  const sheet = buildSheet(LEVELS[7], "kid", "de", seeded(8));
  // swapped compounds: the second piece sits left, the validator accepts it
  const swapped = sheet.compounds.filter((c, k) => sheet.cols[0][sheet.solution[k][0]] === c.parts[1]);
  for (let s = 0; s < 20 && !swapped.length; s++) {
    const more = buildSheet(LEVELS[7], "kid", "de", seeded(60 + s));
    swapped.push(...more.compounds.filter((c, k) => more.cols[0][more.solution[k][0]] === c.parts[1]));
  }
  expect(swapped.length).toBeGreaterThan(0);
});

test("stars: flawless at par is 3; mistakes and slowness take them away; par rises with the level and falls with age", () => {
  for (const band of PLAYED) for (const cfg of LEVELS) {
    const par = parSeconds(cfg, band);
    expect(starsForSheet(cfg, band, 0, par), `${band} ${cfg.level}`).toBe(3);
    expect(starsForSheet(cfg, band, 0, par * 2)).toBe(3);
    expect(starsForSheet(cfg, band, 0, par * 6)).toBe(2);
    expect(starsForSheet(cfg, band, 0, par * 15)).toBe(2); // clean but slow: never one star
    expect(starsForSheet(cfg, band, 1, par * 1.8)).toBe(3); // one slip at a normal pace
    expect(starsForSheet(cfg, band, 3, par * 1.5)).toBeLessThanOrEqual(2); // a few slips
    expect(starsForSheet(cfg, band, 10, par)).toBe(1);
    for (let m = 1; m < 8; m++) expect(starsForSheet(cfg, band, m, par * 1.5)).toBeLessThanOrEqual(starsForSheet(cfg, band, m - 1, par * 1.5));
  }
  for (const band of PLAYED) for (let i = 1; i < LEVELS.length; i++) expect(parSeconds(LEVELS[i], band)).toBeGreaterThanOrEqual(parSeconds(LEVELS[i - 1], band));
  for (const cfg of LEVELS) expect(parSeconds(cfg, "kid")).toBeGreaterThan(parSeconds(cfg, "teen"));
  expect(parSeconds(LEVELS[0], "teen")).toBeGreaterThan(parSeconds(LEVELS[0], "adult"));
});

test("layout: cards fit the board, leave a gap for the lines, do not overlap, and a touch at a card's centre finds it", () => {
  const boards: [number, number][] = [[358, 500], [358, 380], [700, 220], [900, 600], [320, 420]];
  for (const [w, h] of boards) for (const counts of [[3, 3], [8, 10], [3, 3, 3], [4, 4, 6]]) {
    const fit = fitSheet(w, h, counts, 12);
    for (let c = 0; c < counts.length; c++) {
      expect(fit.xs[c]).toBeGreaterThanOrEqual(-0.5);
      expect(fit.xs[c] + fit.cw).toBeLessThanOrEqual(w + 0.5);
      if (c) expect(fit.xs[c] - (fit.xs[c - 1] + fit.cw), `${w}x${h} gap`).toBeGreaterThanOrEqual(counts.length === 2 ? 40 : 18);
      for (let i = 0; i < counts[c]; i++) {
        const y = cardY(fit, counts[c], i);
        expect(y - fit.ch / 2).toBeGreaterThanOrEqual(0);
        expect(y + fit.ch / 2).toBeLessThanOrEqual(fit.height + 0.5);
        if (i) expect(y - cardY(fit, counts[c], i - 1)).toBeGreaterThan(fit.ch);
        expect(cardAt(fit, counts, fit.xs[c] + fit.cw / 2, y)).toEqual({ col: c, i });
      }
    }
    // rows of 40 px at least: the sheet scrolls rather than squeezing
    expect(fit.height / Math.max(...counts)).toBeGreaterThanOrEqual(40 - 0.01);
    expect(cardAt(fit, counts, fit.xs[0] + fit.cw + 2 + (fit.xs[1] - fit.xs[0] - fit.cw) / 2, 10)).toBeNull();
  }
});

test("a tap loosens a card only when it cannot take another link", () => {
  const pairs = buildSheet(LEVELS[0], "kid", "en", seeded(2));
  const l = solutionLinks(pairs)[0];
  expect(canLink([l], { col: 0, i: l.from }, 2)).toBe(false);
  expect(canLink([l], { col: 1, i: l.to }, 2)).toBe(false);
  expect(canLink([l], { col: 0, i: (l.from + 1) % 3 }, 2)).toBe(true);
  const chain = buildSheet(LEVELS[8], "kid", "en", seeded(2));
  const [first, second] = solutionLinks(chain).filter(x => x.from === chain.solution[0][x.col]);
  // the middle word with one link can still take the other, with both it is full
  expect(canLink([first], { col: 1, i: first.to }, 3)).toBe(true);
  expect(canLink([first, second], { col: 1, i: first.to }, 3)).toBe(false);
  expect(canLink([first, second], { col: 0, i: first.from }, 3)).toBe(false);
  expect(canLink([first, second], { col: 2, i: second.to }, 3)).toBe(false);
});
