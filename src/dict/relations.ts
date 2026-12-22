import { relations as source } from "./data/relations";
import type { Lang } from "../core/i18n";

export type Truth = true | false | "contested";

export interface RelationObject {
  id: string;
  label: Record<Lang, string>;
  /** Picture id -> stated truth value; a picture that is not listed is, in this closed relation, not found there. */
  facts: Map<string, Truth>;
}

export interface PictureRelation {
  id: string;
  label: Record<Lang, string>;
  objects: RelationObject[];
}

let parsed: PictureRelation[] | null = null;

const labels = (text: string, n: number): Record<Lang, string> => {
  const [en, de] = text.split("|").map(s => s.trim());
  if (!en || !de) throw new Error(`relations line ${n}: labels are "english | german"`);
  return { en, de };
};

/** The picture relations of `data/relations.ts`, parsed once. Throws on a malformed line. */
export function pictureRelations(): PictureRelation[] {
  if (parsed) return parsed;
  const out: PictureRelation[] = [];
  source.split("\n").forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#")) return;
    if (raw.startsWith("relation ")) {
      const m = /^relation (\w+) (.+)$/.exec(l);
      if (!m) throw new Error(`relations line ${i + 1}: "${l}"`);
      out.push({ id: m[1], label: labels(m[2], i + 1), objects: [] });
    } else if (raw.startsWith("    ")) {
      const o = out.at(-1)?.objects.at(-1);
      if (!o) throw new Error(`relations line ${i + 1}: facts before an object`);
      for (const tok of l.split(/\s+/)) {
        const truth: Truth = tok.startsWith("?") ? "contested" : !tok.startsWith("!");
        const id = tok.replace(/^[?!]/, "");
        if (o.facts.has(id)) throw new Error(`relations line ${i + 1}: "${id}" twice under ${o.id}`);
        o.facts.set(id, truth);
      }
    } else if (raw.startsWith("  ")) {
      const rel = out.at(-1);
      const m = /^(\w+) \| (.+)$/.exec(l);
      if (!rel || !m) throw new Error(`relations line ${i + 1}: "${l}"`);
      rel.objects.push({ id: m[1], label: labels(m[2], i + 1), facts: new Map() });
    } else throw new Error(`relations line ${i + 1}: "${l}"`);
  });
  return (parsed = out);
}
