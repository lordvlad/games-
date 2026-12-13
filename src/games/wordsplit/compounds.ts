import type { Lang } from "../../core/i18n";
import { de } from "./data-de";
import { en } from "./data-en";

/** Raw tables: tier -> compounds written `a+b` (two pieces) or `a+b+c`; see the header of data-en.ts / data-de.ts. */
export type Raw = Record<2 | 3 | 4, { pairs: string; triples: string }>;

export const TIERS = [2, 3, 4] as const;

/**
 * Linking elements ("Fugenelemente"): `arbeit/s+zimmer`. They belong to the JOIN, never to a card: the cards show the plain
 * words "Arbeit" and "Zimmer", the finished word is "Arbeitszimmer" with the -s- marked. (`arbeits` is not a card and no word.)
 */
export const LINK_ELEMENTS = ["s", "es", "n", "en", "e", "er", "ns", "ens"];
/** Endings that fall away before the next piece: `schule/-e+hof` = Schulhof. */
export const DROPS = ["-e", "-en", "-n"];

export interface Compound {
  lang: Lang;
  tier: number;
  /** The words on the cards, in the order of the compound. */
  parts: string[];
  /** Per gap between pieces: "" (nothing), a linking element ("s") or a drop ("-e"). */
  infix: string[];
  /** The finished word, lower case. */
  word: string;
}

/** A compound used one way round: `reversed` when the player put the second piece on the left. */
export interface Hit {
  compound: Compound;
  reversed: boolean;
}

const RAW: Record<Lang, Raw> = { en, de };

function parse(lang: Lang, tier: number, token: string): Compound {
  const items = token.split("+").map(x => x.split("/"));
  const parts = items.map(x => x[0]);
  const infix = items.slice(0, -1).map(x => x[1] ?? "");
  let word = "";
  items.forEach(([w], i) => {
    const x = infix[i] ?? "";
    word += x.startsWith("-") ? w.slice(0, w.length - (x.length - 1)) : w + x;
  });
  return { lang, tier, parts, infix, word };
}

const cache = new Map<Lang, Compound[]>();

/** Every compound of a language, pairs and chains of three. */
export function compounds(lang: Lang): Compound[] {
  let list = cache.get(lang);
  if (!list) {
    list = TIERS.flatMap(tier => [RAW[lang][tier].pairs, RAW[lang][tier].triples].flatMap(s => s.trim().split(/\s+/).filter(Boolean).map(tok => parse(lang, tier, tok))));
    cache.set(lang, list);
  }
  return list;
}

export const pairsOf = (lang: Lang) => compounds(lang).filter(c => c.parts.length === 2);
export const triplesOf = (lang: Lang) => compounds(lang).filter(c => c.parts.length === 3);

interface Index {
  pair: Map<string, Compound>;
  triple: Map<string, Compound>;
  prefix: Set<string>;
  suffix: Set<string>;
}
const indexes = new Map<Lang, Index>();
function index(lang: Lang): Index {
  let ix = indexes.get(lang);
  if (!ix) {
    ix = { pair: new Map(), triple: new Map(), prefix: new Set(), suffix: new Set() };
    for (const c of compounds(lang)) {
      const [a, b, d] = c.parts;
      if (d === undefined) ix.pair.set(`${a}+${b}`, c);
      else {
        ix.triple.set(`${a}+${b}+${d}`, c);
        ix.prefix.add(`${a}+${b}`);
        ix.suffix.add(`${b}+${d}`);
      }
    }
    indexes.set(lang, ix);
  }
  return ix;
}

/**
 * The validity lookup: do these two words make a word of the dataset, in either order? The order given wins when both exist.
 * Only the dataset counts: "Haus" + "Tür" works, "Haus" + "Maus" and "Tür" + "Tür" do not.
 */
export function joinWords(lang: Lang, left: string, right: string): Hit | null {
  const { pair } = index(lang);
  const fwd = pair.get(`${left}+${right}`);
  if (fwd) return { compound: fwd, reversed: false };
  const back = pair.get(`${right}+${left}`);
  return back ? { compound: back, reversed: true } : null;
}

/** The compound of exactly these three pieces in this order, if it exists. */
export const joinThree = (lang: Lang, a: string, b: string, c: string): Compound | null => index(lang).triple.get(`${a}+${b}+${c}`) ?? null;
/** Do the first two pieces of some chain of three read `a`, `b`? */
export const startsChain = (lang: Lang, a: string, b: string) => index(lang).prefix.has(`${a}+${b}`);
/** Do the last two pieces of some chain of three read `b`, `c`? */
export const endsChain = (lang: Lang, b: string, c: string) => index(lang).suffix.has(`${b}+${c}`);

/** A finished word as shown: German keeps the capital of its nouns (every compound of the list is one). */
export const shown = (c: Compound) => (c.lang === "de" ? c.word[0].toUpperCase() + c.word.slice(1) : c.word);

export interface Segment {
  text: string;
  /** Linking element, set in another colour. */
  link: boolean;
}
/** The finished word in segments, so the linking element can be marked. */
export function segments(c: Compound): Segment[] {
  const out: Segment[] = [];
  c.parts.forEach((w, i) => {
    const x = c.infix[i] ?? "";
    if (x.startsWith("-")) out.push({ text: w.slice(0, w.length - (x.length - 1)), link: false });
    else {
      out.push({ text: w, link: false });
      if (x) out.push({ text: x, link: true });
    }
  });
  if (c.lang === "de") out[0] = { ...out[0], text: out[0].text[0].toUpperCase() + out[0].text.slice(1) };
  return out;
}
