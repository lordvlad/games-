import type { Lang } from "../core/i18n";
import { LINKS, POS, type Combo, type Dict, type Source, type Tag } from "./types";

/**
 * Text sources -> indexed `Dict`. Every file is small and does one job; words are BORN only in words.ts, and every other file refers
 * to them by spelling (`hot/cold`, `arbeit/s+zimmer`). A reference that matches no word is an error, so a typo cannot quietly
 * create a new word. Homographs with different parts of speech are told apart by a suffix: `light.a`, `light.n`.
 *
 * words.ts    `n2` `a3` ... a part-of-speech+tier header, then `word` or `word:emoji` tokens up to the next header
 * antonyms.ts `hot/cold` tokens; both directions are filled in; a word has one partner
 * kin.ts      one cluster of related words per line
 * tags.ts     `mammal: fox bear lion` lines (the tag tree itself is shared by all languages, see compileTree)
 * combos.ts   `t2` `t3` `t4` tier headers, then `haus+tür`, `arbeit/s+zimmer`, `schule/-e+hof`, `door+bell+button` tokens
 */
export interface TagTree {
  /** `colour < colours @2 abstract` lines: `name`, optional `< parent`, optional `@tier`, optional `abstract`. */
  text: string;
}

const POS_CODE: Record<string, number> = Object.fromEntries(POS.map((p, i) => [p, i]));

/** Lines without comments and blank lines, with their numbers for error messages. */
function lines(text: string): [number, string][] {
  return text
    .split("\n")
    .map((l, i) => [i + 1, l.replace(/#.*/, "").trim()] as [number, string])
    .filter(([, l]) => l);
}
const tokens = (l: string) => l.split(/\s+/).filter(Boolean);

class Problems {
  list: string[] = [];
  add(file: string, line: number, msg: string) {
    this.list.push(`${file}:${line}: ${msg}`);
  }
  throwIfAny(lang: Lang) {
    if (!this.list.length) return;
    const shown = this.list.slice(0, 25).join("\n  ");
    throw new Error(`dictionary ${lang}: ${this.list.length} problem(s)\n  ${shown}${this.list.length > 25 ? "\n  ..." : ""}`);
  }
}

export function compile(lang: Lang, src: Source, tree: TagTree): Dict {
  const bad = new Problems();

  // ---- words ----
  const text: string[] = [];
  const posList: number[] = [];
  const tierList: number[] = [];
  const pic = new Map<number, string>();
  const byText = new Map<string, number[]>();
  let curPos = -1;
  let curTier = 0;
  for (const [n, l] of lines(src.words)) {
    const h = /^([nava-z])([1-4])$/.exec(l);
    if (h && h[1] in POS_CODE) {
      curPos = POS_CODE[h[1]];
      curTier = Number(h[2]);
      continue;
    }
    if (curPos < 0) {
      bad.add("words", n, `word before any header like "n2": ${l}`);
      continue;
    }
    for (const tok of tokens(l)) {
      const [w, emoji] = tok.split(":");
      const spelled = byText.get(w) ?? [];
      if (spelled.some(id => posList[id] === curPos)) {
        bad.add("words", n, `"${w}" is listed twice as the same part of speech`);
        continue;
      }
      const id = text.length;
      text.push(w);
      posList.push(curPos);
      tierList.push(curTier);
      if (emoji) pic.set(id, emoji);
      byText.set(w, [...spelled, id]);
    }
  }
  const size = text.length;

  const ref = (file: string, line: number, token: string): number => {
    const [w, p] = token.split(".");
    const ids = byText.get(w);
    if (!ids) {
      bad.add(file, line, `unknown word "${token}"`);
      return -1;
    }
    const pick = p ? ids.filter(id => posList[id] === POS_CODE[p]) : ids;
    if (pick.length === 1) return pick[0];
    bad.add(file, line, pick.length ? `"${w}" is a homograph, write ${ids.map(id => `${w}.${POS[posList[id]]}`).join(" or ")}` : `"${token}": no such part of speech`);
    return -1;
  };

  // ---- antonyms ----
  const antonym = new Map<number, number>();
  for (const [n, l] of lines(src.antonyms))
    for (const tok of tokens(l)) {
      const [x, y] = tok.split("/");
      if (y === undefined) {
        bad.add("antonyms", n, `"${tok}" needs a slash: a/b`);
        continue;
      }
      const a = ref("antonyms", n, x);
      const b = ref("antonyms", n, y);
      if (a < 0 || b < 0) continue;
      if (a === b) bad.add("antonyms", n, `"${x}" is its own opposite`);
      else if (posList[a] !== posList[b]) bad.add("antonyms", n, `${tok}: different parts of speech`);
      else if (antonym.has(a) || antonym.has(b)) bad.add("antonyms", n, `${tok}: a word has one opposite; put near-opposites into kin.ts`);
      else {
        antonym.set(a, b);
        antonym.set(b, a);
      }
    }

  // ---- kin ----
  const kin: number[][] = [];
  const kinOf = new Map<number, number[]>();
  for (const [n, l] of lines(src.kin)) {
    const ids = [...new Set(tokens(l).map(t => ref("kin", n, t)).filter(id => id >= 0))];
    if (ids.length < 2) continue;
    const g = kin.push(ids) - 1;
    for (const id of ids) kinOf.set(id, [...(kinOf.get(id) ?? []), g]);
  }

  // ---- tags ----
  const tags: Tag[] = [];
  const tagByName = new Map<string, number>();
  const treeLines = lines(tree.text);
  for (const [n, l] of treeLines) {
    const m = /^([\w-]+)(?:\s*<\s*([\w-]+))?((?:\s+(?:@[1-4]|abstract))*)$/.exec(l);
    if (!m) {
      bad.add("tagtree", n, `cannot read "${l}"`);
      continue;
    }
    if (tagByName.has(m[1])) bad.add("tagtree", n, `tag "${m[1]}" twice`);
    tagByName.set(m[1], tags.length);
    tags.push({ name: m[1], parent: -1, tier: Number(/@([1-4])/.exec(m[3])?.[1] ?? 2), abstract: /abstract/.test(m[3]) });
  }
  for (const [n, l] of treeLines) {
    const m = /^([\w-]+)\s*<\s*([\w-]+)/.exec(l);
    if (!m) continue;
    const p = tagByName.get(m[2]);
    if (p === undefined) bad.add("tagtree", n, `unknown parent "${m[2]}"`);
    else tags[tagByName.get(m[1])!].parent = p;
  }
  tags.forEach((t, i) => {
    for (let at = t.parent, hops = 0; at >= 0; at = tags[at].parent) if (at === i || ++hops > 8) return void bad.add("tagtree", 0, `parent loop at "${t.name}"`);
  });
  const tagsOf = new Map<number, number[]>();
  const members = new Map<number, number[]>();
  for (const [n, l] of lines(src.tags)) {
    const c = l.indexOf(":");
    const name = l.slice(0, c).trim();
    const tag = tagByName.get(name);
    if (c < 0 || tag === undefined) {
      bad.add("tags", n, `unknown tag "${name}"`);
      continue;
    }
    for (const tok of tokens(l.slice(c + 1))) {
      const id = ref("tags", n, tok);
      if (id < 0) continue;
      if ((tagsOf.get(id) ?? []).includes(tag)) bad.add("tags", n, `"${tok}" is in "${name}" twice`);
      tagsOf.set(id, [...(tagsOf.get(id) ?? []), tag]);
      members.set(tag, [...(members.get(tag) ?? []), id]);
    }
  }

  // ---- combos ----
  const combos: Combo[] = [];
  const pairIndex = new Map<number, number>();
  const chainIndex = new Map<number, number>();
  const comboByWord = new Map<string, number>();
  let ctier = 0;
  for (const [n, l] of lines(src.combos)) {
    const h = /^t([1-4])$/.exec(l);
    if (h) {
      ctier = Number(h[1]);
      continue;
    }
    if (!ctier) {
      bad.add("combos", n, `compound before any header like "t2"`);
      continue;
    }
    for (const tok of tokens(l)) {
      const items = tok.split("+").map(x => x.split("/"));
      if (items.length < 2 || items.length > 3) {
        bad.add("combos", n, `"${tok}": two or three parts`);
        continue;
      }
      const parts = items.map(([w]) => ref("combos", n, w));
      const links = items.slice(0, -1).map(([, x]) => (LINKS as readonly string[]).indexOf(x ?? ""));
      if (parts.some(p => p < 0)) continue;
      if (links.some(k => k < 0)) {
        bad.add("combos", n, `"${tok}": unknown linking element`);
        continue;
      }
      let word = "";
      items.forEach(([ref], i) => {
        const w = ref.split(".")[0]; // `fly.n` spells "fly"
        const x = LINKS[links[i]] ?? "";
        word += x.startsWith("-") ? w.slice(0, w.length - (x.length - 1)) : w + x;
      });
      if (comboByWord.has(word)) {
        bad.add("combos", n, `"${word}" is formed twice`);
        continue;
      }
      const idx = combos.push({ parts, links, tier: ctier, word }) - 1;
      comboByWord.set(word, idx);
      if (parts.length === 2) pairIndex.set(parts[0] * size + parts[1], idx);
      else chainIndex.set((parts[0] * size + parts[1]) * size + parts[2], idx);
    }
  }

  bad.throwIfAny(lang);
  return {
    lang,
    size,
    text,
    pos: Uint8Array.from(posList),
    tier: Uint8Array.from(tierList),
    pic,
    byText,
    antonym,
    kin,
    kinOf,
    tags,
    tagByName,
    tagsOf,
    members,
    combos,
    pairIndex,
    chainIndex,
    comboByWord,
  };
}
