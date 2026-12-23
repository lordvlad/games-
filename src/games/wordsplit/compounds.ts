import type { Lang } from "../../core/i18n";
import { dict, joined, LINKS, type Dict } from "../../dict";

export const TIERS = [2, 3, 4] as const;

/**
 * Linking elements ("Fugenelemente"): `arbeit/s+zimmer`. They belong to the JOIN, never to a card: the cards show the plain
 * words "Arbeit" and "Zimmer", the finished word is "Arbeitszimmer" with the -s- marked. (`arbeits` is not a card and no word.)
 */
export const LINK_ELEMENTS: string[] = LINKS.filter(x => x && !x.startsWith("-"));
/** Endings that fall away before the next piece: `schule/-e+hof` = Schulhof. */
export const DROPS: string[] = LINKS.filter(x => x.startsWith("-"));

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

/** One language of the shared dictionary, seen as the game needs it: compounds with the words on their cards as text, and the chain lookups. */
interface View {
  d: Dict;
  /** `list[i]` is `d.combos[i]`. */
  list: Compound[];
  /** Packed (first, second) of every chain of three, and (second, third). */
  prefix: Set<number>;
  suffix: Set<number>;
  /** Spelling -> the spellings it makes a word with, in either order (pairs only). */
  partners: Map<string, Set<string>>;
  /** Spelling -> the two-piece compounds it is a piece of. */
  withWord: Map<string, Compound[]>;
}
const views = new Map<Lang, View>();
function view(lang: Lang): View {
  let v = views.get(lang);
  if (!v) {
    const d = dict(lang);
    const list = d.combos.map(c => ({ lang, tier: c.tier, parts: c.parts.map(i => d.text[i]), infix: c.links.map(k => LINKS[k]), word: c.word }));
    const prefix = new Set<number>();
    const suffix = new Set<number>();
    for (const c of d.combos) {
      if (c.parts.length !== 3) continue;
      prefix.add(c.parts[0] * d.size + c.parts[1]);
      suffix.add(c.parts[1] * d.size + c.parts[2]);
    }
    const partners = new Map<string, Set<string>>();
    const withWord = new Map<string, Compound[]>();
    const meet = (a: string, b: string) => (partners.get(a) ?? partners.set(a, new Set()).get(a)!).add(b);
    for (const c of list) {
      if (c.parts.length !== 2) continue;
      meet(c.parts[0], c.parts[1]);
      meet(c.parts[1], c.parts[0]);
      for (const w of c.parts) (withWord.get(w) ?? withWord.set(w, []).get(w)!).push(c);
    }
    v = { d, list, prefix, suffix, partners, withWord };
    views.set(lang, v);
  }
  return v;
}

/** Every compound of a language, pairs and chains of three. */
export const compounds = (lang: Lang): Compound[] => view(lang).list;

export const pairsOf = (lang: Lang) => compounds(lang).filter(c => c.parts.length === 2);
export const triplesOf = (lang: Lang) => compounds(lang).filter(c => c.parts.length === 3);

/** The cards are plain words; a spelling that is a homograph (fly the insect, fly the verb) stands for all its entries. */
const idsOf = ({ d }: View, w: string) => d.byText.get(w) ?? [];

/**
 * The validity lookup: do these two words make a word of the dataset, in either order? The order given wins when both exist.
 * Only the dataset counts: "Haus" + "Tür" works, "Haus" + "Maus" and "Tür" + "Tür" do not.
 */
export function joinWords(lang: Lang, left: string, right: string): Hit | null {
  const v = view(lang);
  const ls = idsOf(v, left);
  const rs = idsOf(v, right);
  for (const [reversed, xs, ys] of [[false, ls, rs], [true, rs, ls]] as const)
    for (const x of xs)
      for (const y of ys) {
        const at = joined(v.d, x, y);
        if (at !== undefined) return { compound: v.list[at], reversed };
      }
  return null;
}

/** From this many partners on, a word is a hub: Haus, Vor, Aus, Hoch... fit so many others that a sheet with one of them looks ambiguous. */
export const HUB_PARTNERS = 6;

const NONE: ReadonlySet<string> = new Set();
/** The words that make a word with this one, in either order (two-piece compounds of the dataset). */
export const partnersOf = (lang: Lang, w: string): ReadonlySet<string> => view(lang).partners.get(w) ?? NONE;

/** The two-piece compounds this word is a piece of. */
export const pairsWith = (lang: Lang, w: string): readonly Compound[] => view(lang).withWord.get(w) ?? [];

/** How many different words make a word with this one, in either order (two-piece compounds of the dataset). */
export const partnerCount = (lang: Lang, w: string) => partnersOf(lang, w).size;

/** A word that fits many others (see `HUB_PARTNERS`). Sheets never offer a second way to use one. */
export const isHub = (lang: Lang, w: string) => partnerCount(lang, w) >= HUB_PARTNERS;

/** The compound of exactly these three pieces in this order, if it exists. */
export function joinThree(lang: Lang, a: string, b: string, c: string): Compound | null {
  const v = view(lang);
  const { size } = v.d;
  for (const x of idsOf(v, a)) for (const y of idsOf(v, b)) for (const z of idsOf(v, c)) {
    const at = v.d.chainIndex.get((x * size + y) * size + z);
    if (at !== undefined) return v.list[at];
  }
  return null;
}
const hasPair = (set: Set<number>, v: View, a: string, b: string) => idsOf(v, a).some(x => idsOf(v, b).some(y => set.has(x * v.d.size + y)));
/** Do the first two pieces of some chain of three read `a`, `b`? */
export const startsChain = (lang: Lang, a: string, b: string) => hasPair(view(lang).prefix, view(lang), a, b);
/** Do the last two pieces of some chain of three read `b`, `c`? */
export const endsChain = (lang: Lang, b: string, c: string) => hasPair(view(lang).suffix, view(lang), b, c);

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
