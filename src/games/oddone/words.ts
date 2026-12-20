import type { Lang } from "../../core/i18n";
import { dict, oddQuestion, shown, type OddOpts } from "../../dict";
import type { SetQuestion } from "./logic";

type Rng = () => number;

/**
 * One word question from the shared dictionary's tag tree (src/dict, `oddQuestion`): n-1 words under one tag and one under another,
 * all of one part of speech (so a German noun never meets adjectives and gives itself away by its capital), and no other tag may
 * single out a second item (this replaces the hand-kept AMBIGUOUS list). `far`: the odd one comes from another group, `close`: from a
 * sibling tag. `abstract` and `tier` restrict the tags and the words (tier window 1-4 = every word, the default).
 * `major` and `minor` are the tag names, as the category ids of the emoji questions are.
 */
export function wordSet(lang: Lang, o: OddOpts, rng: Rng = Math.random): SetQuestion {
  const d = dict(lang);
  const q = oddQuestion(d, o, rng);
  if (!q) throw new Error(`no ${o.rel} word question for ${o.n} items (${lang}, abstract ${o.abstract}, tier ${o.tier})`);
  return { kind: "word", items: q.items.map(id => shown(d, id)), odd: q.odd, major: d.tags[q.major].name, minor: d.tags[q.minor].name };
}
