import { pictures as source } from "./data/pictures";
import { tagLabels } from "./data/tag-labels";
import { shown } from "./query";
import { POS, type Dict } from "./types";

/** One picture of `data/pictures.ts` for a language: the emoji, its names, its category and the dictionary word it belongs to, if any. */
export interface Picture {
  /** Language-neutral identity: the English name (`hot_dog`). */
  id: string;
  emoji: string;
  /** Spelling as shown: the dictionary's `shown` form when the name is a noun of the dictionary, else the table's name (German capitalised). */
  label: string;
  /** Tag id of the category written in the table. */
  category: number;
  /** Palette ids of the artwork, empty for none. */
  colours: string[];
  /** Looks to one side: a mirror image is visibly different. */
  side: boolean;
  /** The noun of the dictionary with this spelling, or -1. */
  word: number;
}

interface Row {
  id: string;
  emoji: string;
  category: string;
  names: { en: string; de: string };
  colours: string[];
  side: boolean;
}

let rows: Row[] | null = null;

/** The table, parsed once (language neutral). Throws on a malformed line. */
function table(): Row[] {
  if (rows) return rows;
  const out: Row[] = [];
  const seen = new Set<string>();
  let category = "";
  source.split("\n").forEach((raw, n) => {
    const l = raw.trim();
    if (!l || l.startsWith("#")) return;
    if (!/\s/.test(l)) {
      category = l;
      return;
    }
    const [emoji, en, de, colours, ...flags] = l.split(/\s+/);
    if (!category || !emoji || !en || !de || !colours) throw new Error(`pictures line ${n + 1}: "${l}"`);
    for (const f of flags) if (f !== "side") throw new Error(`pictures line ${n + 1}: unknown flag "${f}"`);
    if (seen.has(emoji) || seen.has(en)) throw new Error(`pictures line ${n + 1}: "${emoji} ${en}" twice`);
    seen.add(emoji);
    seen.add(en);
    out.push({ id: en, emoji, category, names: { en: en.replace(/_/g, " "), de: de.replace(/_/g, " ") }, colours: colours === "-" ? [] : colours.split("+"), side: flags.includes("side") });
  });
  return (rows = out);
}

/** Every picture of the table for a language, with its dictionary word when the name is a noun of the dictionary. */
export function picturesOf(d: Dict): Picture[] {
  return table().map(r => {
    const category = d.tagByName.get(r.category);
    if (category === undefined) throw new Error(`pictures: unknown category "${r.category}" (${r.id})`);
    const name = r.names[d.lang];
    const word = (d.byText.get(name) ?? []).find(id => POS[d.pos[id]] === "n") ?? -1;
    const label = word >= 0 ? shown(d, word) : d.lang === "de" ? name[0].toUpperCase() + name.slice(1) : name;
    return { id: r.id, emoji: r.emoji, label, category, colours: r.colours, side: r.side, word };
  });
}

const labelCache: Record<string, Map<string, string>> = {};

/** The on-screen name of a tag (or of a group `g-...`) in the language of `d`; the tag's own name when none is written. */
export function tagLabel(d: Dict, tag: number): string {
  const m = (labelCache[d.lang] ??= new Map(tagLabels[d.lang].split("\n").filter(l => l.includes(":")).map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()] as const)));
  return m.get(d.tags[tag].name) ?? d.tags[tag].name;
}
