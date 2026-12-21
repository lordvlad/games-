# Shared dictionary for the word games

Status: implemented in `src/dict/`; Word search, Opposites, Word pieces and the word questions of Odd one out read from it. The old private data files are gone.

## Why

Before the migration, four games each kept their own word data in their own shape:

| Game | Data today | Shape |
|---|---|---|
| Word search | `words/vocab.ts` | words by part of speech and tier, emoji for tier 1 |
| Opposites | `opposites/pairs.ts` | `a/b` pairs by part of speech and tier, plus "related" lines |
| Odd one out | `oddone/wordlist.ts` | categories with word lists, a group per category, an `AMBIGUOUS` blacklist |
| Word pieces | `wordsplit/data-*.ts` | `a+b` compounds by tier |

Measured on the current data: about 1,190 distinct words per language in total (the games hold about 1,450 entries between them), 18 % of the words are used by two or more games, 24-30 words per language carry different tiers in different games, and a word's facts (tier, part of speech, opposite) are repeated wherever it appears. Fixing a spelling or a tier means finding every copy.

## Decisions

1. **One dictionary per language, not shared concepts.** English and German differ in which words exist, their tiers, their compounds and their ambiguities (kiwi, Schloss, Fugen-s). Shared "concept ids" would force 1:1 translations that do not exist. A translation link (`Map<enId, deId>`) can be added later without changing anything here.
2. **Ids are array indexes, and they exist only in memory.** The text sources refer to words by spelling and are compiled to indexed structures on first use (12 ms English, 6 ms German). You never write a number by hand, inserting a word never breaks a file, and a typo is a compile error instead of a silent new word. Never store an id in a profile; store the word.
3. **Words are born in one file only.** Every other file refers to them (`hot/cold`, `arbeit/s+zimmer`); an unknown reference fails the compile and lists every problem at once. Homographs get a suffix: `arm.a`, `arm.n`.
4. **Each relation has its own file, and its own structure.** Antonyms, related words, tags and combinations answer different questions, change at different rates and are edited by different people (a linguist for combinations, a teacher for tiers).
5. **A word has one tier: the age at which it is known.** Games turn their levels into a *window* of tiers per age band (Word search: floor/ceiling per band; Opposites: kid window 2-3). Game levels never enter the dictionary, so retuning a game touches no data. Pair and compound difficulty is derived or stored with the relation: a pair is as hard as its harder word (`antonymTier`), a compound has its own tier because it is not derivable from its parts.
6. **Measured tiers beat guesses.** Tier = earliest tier any game measured. Odd-one-out had none, so its words get the tag's default tier only when no other game knows the word.

## Files

```
src/dict/
  types.ts        Dict, Tag, Combo; POS, LINKS
  compile.ts      text -> Dict, validation
  query.ts        word filters, antonym/kin exclusion, tags + unambiguity rule, oddQuestion, combo lookups
  index.ts        dict(lang), cached
  data/
    tagtree.ts            the tag tree, shared by both languages
    en.ts de.ts           assemble the five sources of a language
    en/ de/
      words.ts            the only place words are created: pos + tier headers, then tokens
      antonyms.ts         hot/cold
      kin.ts              clusters of related meaning
      tags.ts             tag: members
      combos.ts           compounds with their linking elements
```

### Formats

```
words.ts       n1                      # part of speech (n noun, a adjective/adverb/preposition, v verb, o particles) + tier 1-4
                 cat:🐱 dog:🐶         # word or word:emoji
               a3
                 arm.a reich           # (arm.n is the noun)

antonyms.ts    gefangenschaft/freiheit hot/cold      # symmetric; one partner per word; same part of speech

kin.ts         heiß kalt kälte hitze sommer winter   # never a right and a wrong answer together

tagtree.ts     g-animals @2                          # root = group; children under one root are "close"
               mammal < g-animals @2
               feelgood < g-feelings @3 abstract
tags.ts        mammal: fox bear lion                 # a word may be in several tags

combos.ts      t3                                    # compound tier
                 meinung/s+freiheit haus+tür schule/-e+hof door+bell+button
```

The sketch from the discussion, in this form:

```
words.ts     n4   gefangenschaft freiheit meinung
antonyms.ts  gefangenschaft/freiheit
combos.ts    t3   meinung/s+freiheit          # Meinungsfreiheit
```

### What the compiled `Dict` holds (see `types.ts`)

```ts
text: string[]          pos: Uint8Array         tier: Uint8Array        pic: Map<id, emoji>
antonym: Map<id, id>                            // symmetric, one partner
kin: id[][]             kinOf: Map<id, groupId[]>
tags: {name, parent, tier, abstract}[]          tagsOf: Map<id, tagId[]>        members: Map<tagId, id[]>
combos: {parts, links, tier, word}[]            pairIndex: Map<left*size+right, comboIdx>
chainIndex: Map<(a*size+b)*size+c, comboIdx>    comboByWord: Map<string, comboIdx>
```

`antonym` is the compressed `Map<number, number>` of the sketch. A word has exactly one *answer* opposite (the Opposites game needs one right answer); near-opposites and synonyms go to `kin`, which keeps them out of distractor sets. `pairIndex` packs the pair into one number, so "do these two cards form a word?" is a single lookup. Combinations are stored as sequences, **not** as edges of a pair graph: none of the 71 English triple compounds could be rebuilt from the pair list (door+bell+button needs doorbell and bell+button, which are not both listed).

## Tags and the unambiguity rule

Odd-one-out used a blacklist of ambiguous words (tomato, kiwi, bat) and forced every word into exactly one category. The dictionary allows several tags per word and **derives** ambiguity from the data. `singledOut(items)` returns the shown items that any tag singles out: the one item carrying a tag nobody else has, or the one item missing a tag all others have (tags include their ancestors). A question is valid exactly when that set is the one intended odd item.

Example: lion, tiger, pig, parrot with pig tagged mammal and farm. "mammal" singles out the parrot, "farm" singles out the pig, so the question has two answers and is rejected. Lion, pig, cow, parrot is fine, because "farm" holds two animals. This is the class of flaw the playtest found by hand (pig among wild animals), and it is now checked for every generated question, so the `AMBIGUOUS` list can go.

`oddQuestion(dict, {n, rel, abstract, tier})` builds a question from the tags: n-1 words under one tag, one under another (`close` = sibling tag, `far` = another group), all of one part of speech (this replaces the German `lower` flag: a noun between adjectives gave itself away by its capital), validated with the rule above. Emoji categories are a separate table today; they can adopt the same tag tree later.

## Prototype results

- Built by a one-off migration script (not kept) from the four existing datasets; the parity tests keep the two in step until the switch-over.
- 1,189 words EN / 1,218 DE; 200 / 208 antonym pairs; 45 / 50 kin clusters; 58 tags (41 with words); 362 / 411 compounds. Source text is 51 KB for both languages (the four old datasets: about 45 KB plus duplicated words).
- The "24-30 tier clashes" between Word search and Opposites are not conflicts: Word search has a tier 1 (ages 3-5) and Opposites starts at 2. With `max(2, antonymTier)` all 200 + 208 pairs get exactly the tier they have today.
- Odd-one-out words now have tiers, which the playtest asked for (levels 5-8 used only common words, so they felt flat).
- `test/dict.test.ts` (11 tests): parity with each game's data, compile errors, homographs, the unambiguity rule, `oddQuestion` over 300 samples per setting in both languages.

## Migration (done)

Each game got a thin adapter over the dictionary (`words/lexicon.ts`, `opposites/entries.ts`, `wordsplit/compounds.ts`, `oddone/words.ts`) and lost its data file. Findings:

- **Word search's pool grew** from about 290 to about 1,185 words per language, because it now sees every word of the dictionary inside its tier window (quotas, windows, lengths and levels are unchanged). Compound parts and odd-one-out words carry tiers that were never vetted for word-search difficulty, so spot-check new puzzles.
- **Odd one out** now keeps all questions to one part of speech (it used to mix, say, colours with verbs), the verb group was split in two so verbs can be the odd one in a "far" question, and levels 5-10 use tier windows (2-3, plus a hard 3-4 slot at levels 9-10) so words get harder with the level.
- **Fixes in the data found on the way:** the adjective "arm" lost its kin cluster, German "weg" and "essen" were missing as nouns (compounds Fußweg, Mittagessen), "kranke" is now `krank/en+haus`, and "gäste" is marked as a bound form.
- **Tier review of the unmeasured words** (539 English / 565 German words that only came from odd-one-out categories and compound parts, so their tiers were guesses): an English and a German reviewer proposed corrections (228 and 273 changes: very common words filed too high, specialised ones too low, verbs filed as nouns, bound forms and function words marked `o`). Applied; measured words (from the old word-search and opposites data) were not touched, so Opposites keeps exactly its pair tiers. New tier-1 nouns got a safe emoji or went back to tier 2, because the youngest band shows a picture beside every tier-1 noun. The word-search pool is now about 105 / 520 / 330 / 190 words per tier (English, tiers 1-4).
- Still open for a later pass: Opposites' band windows could become shared per-band windows in the dictionary.

## Open questions

- Finer difficulty than four tiers? The tier is one byte; a 1-10 scale needs no format change, only a re-tagging.
- Do we want translations (`Map<enId, deId>`)? Useful for a "what is it in German?" game; not needed by anything today.
- German adjective forms and noun plurals are not in the dictionary; if a game ever needs them, add a `forms.ts` relation.
- `o` entries (particles such as ab, ein, zu) exist only so compounds can refer to them; no game picks them.
