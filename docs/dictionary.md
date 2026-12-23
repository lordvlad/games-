# Shared dictionary for the word games

Status: implemented in `src/dict/`; Word search, Opposites and Word pieces read from it, and Odd one out builds its engine dictionary from it (words with a picture, the tag tree, tiers; see "Pictures" below). The old private data files are gone.

## Why

Before the migration, four games each kept their own word data in their own shape:

| Game | Data today | Shape |
|---|---|---|
| Word search | `words/vocab.ts` | words by part of speech and tier, emoji for tier 1 |
| Opposites | `opposites/pairs.ts` | `a/b` pairs by part of speech and tier, plus "related" lines |
| Odd one out | `oddone/wordlist.ts` (+ `oddone/emoji.ts`) | categories with word lists, a group per category, an `AMBIGUOUS` blacklist; emoji categories without names |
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
  query.ts        word filters, antonym/kin exclusion, tag members, combo lookups
  pictures.ts     picturesOf(dict): the emoji table resolved against a language's words; tagLabel
  relations.ts    pictureRelations(): the small table of facts about pictures
  index.ts        dict(lang), cached
  data/
    tagtree.ts            the tag tree, shared by both languages
    tag-labels.ts         how a tag reads on screen ("farm animals" / "Bauernhoftiere"), per language
    pictures.ts           emoji pictures with names, colour, handedness, one category each (shared by both languages)
    relations.ts          facts about pictures ("found in the sky"), keyed by the English picture ids (shared)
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

**Completeness of `combos.ts` matters for hubs.** Word pieces accepts a link exactly when the pair is in `pairIndex` (either order), so a real compound that is missing makes a correct link a mistake. Words with six or more partners (`isHub` in `wordsplit/compounds.ts`: particles such as `vor`, `aus`, `out`, `over`, and Haus, Wasser, Work, Light...) are therefore audited (all particles and prefixes plus about a hundred of the most productive words of each language) against every other piece used anywhere in the file: for each audited word and each piece, if the joined word is a genuine, common word of the language it must be listed (words missing from `words.ts` are skipped, never invented). The generator never gives a hub a second way on a sheet, but it can only avoid the ways it knows. Adding a compound can turn a word into a hub; a test makes sure every level still builds from the words that are left.

## Tags, pictures and the engine dictionary

A word may carry several tags (tomato: fruit and vegetable), tags nest in the tree (`ball < g-things`), and every picture of `data/pictures.ts` names exactly one category, a tag. Odd one out no longer builds its questions from the tags itself: since the cutover it builds an **engine dictionary** per language (`src/games/oddone/engine-dict.ts`) for the odd-one-out engine (`src/oddone-engine`), which proves that every puzzle has one answer. What comes from where:

| Engine dictionary | From the word dictionary | New data |
|---|---|---|
| pictograms | the nouns of `data/pictures.ts` (emoji, English and German name, dominant colour, handedness); a name that is a noun of the dictionary borrows its spelling (`shown`), its tier (familiarity 0.97 / 0.92 / 0.78 / 0.6 for tiers 1-4, 0.85 for a name that is no word) and its tags | the table itself: about 200 pictures, 7 KB; most names (about 60-65 %) are dictionary words already |
| concepts | the tag tree: groups (`g-animals`) are the super concepts, tags under a group basic, tags under a tag sub; siblings are disjoint; concept membership = the picture's category plus the tags `tags.ts` gives its word (they must nest, else the picture is dropped and a test fails) | eight tags (reptile, sweet, meal, ball, space, greenery, gadget, fixture) and `data/tag-labels.ts` (how a tag reads on screen, per language) |
| facts | none derivable | `data/relations.ts`: one relation ("found in the sky / water / on the road / in the garden / on the farm"), about 80 facts in 30 lines, shared by both languages |
| colours, shapes | the first game's palette hues and shape list (`src/games/oddone/palette.ts`); symmetry of a shape is measured by the engine, not typed | 12 colours (all pairs pass CIEDE2000 >= 20 and >= 10 under colour blindness) and 25 shapes |

The unambiguity rule of the word-only game (an item that a tag singles out is a second answer) lives on in the engine, which applies it to every facet, concept and relation and also to unknown facts, for pictures and for words alike. The `AMBIGUOUS` list, `oddQuestion` and `singledOut` are gone.

`bun scripts/oddone-dict-report.ts` runs the engine's full validation with the probe (200 trial puzzles per combination) and prints the Ready / Limited / Blocked matrix; `--write` stores what the levels use in `src/games/oddone/readiness.ts`, which the game reads at runtime (it compiles without the probe and requests exactly the rule families that survived it). A test fails when a data change makes that table stale.

### The words themselves (modes W and WC)

Odd one out also plays the words themselves, as text cards: `buildEngineDictionary(lang, "words")` (a third dictionary next to `pictures` and `figures`; modes W, WC) makes **every word that carries a tag** (366 English, 364 German; particles `o` excluded) a *word glyph*, the engine's pictogram with `word: { pos }`:

| Engine dictionary (words) | From the word dictionary |
|---|---|
| glyph `w.<text>.<pos>` | the word; its label is `shown` (German nouns capitalised, everything else lower case); `pos` n / a / v is the part of speech that all words of one puzzle share |
| concepts | the tags of the word (most specific kept); the groups of the tree (concrete and abstract alike) hang under one root `k.word`, siblings are disjoint; a word in two tags that do not nest cannot be in two disjoint concepts and is left out and reported (`conflicts`, empty today). The tags are the old `far` (another group) and `close` (a sibling tag) questions; their on-screen names, including the abstract groups (feelings, verbs of moving, words meaning big, units of time ...), are `data/tag-labels.ts` |
| familiarity | the tier: 0.97 / 0.92 / 0.78 / 0.6. Per game tier a *window*: T3 tiers 1-2, T4 to T6 tiers 2-3, T7 tiers 2-4 (T8 tiers 3-4, too few words per concept, not used); T1 and T2 never use words |
| colours | the palette colours with contrast 3:1 on the white tile |
| facts | none: the facts about pictures cover 96 of 366 words, and an unknown fact makes every other rule hold a possible rival (the engine supports facts for words; the relation family is switched off in this dictionary) |

Words with several tags are legal in the engine and the verifier finds second answers through any of them. Counts per concept and part of speech (the size of a concept inside the tier's window) are measured by the validation (`DIV_CONCEPT_SIZE`, `DIV_CONCEPT_SPREAD` give them per part of speech); small tags (6 to 12 words) are the reason T8 words are Limited and why levels with words use five to eight options at most.

## Prototype results

- Built by a one-off migration script (not kept) from the four existing datasets; the parity tests keep the two in step until the switch-over.
- 1,189 words EN / 1,218 DE; 200 / 208 antonym pairs; 45 / 50 kin clusters; 58 tags (41 with words); 362 / 411 compounds. Source text is 51 KB for both languages (the four old datasets: about 45 KB plus duplicated words).
- The "24-30 tier clashes" between Word search and Opposites are not conflicts: Word search has a tier 1 (ages 3-5) and Opposites starts at 2. With `max(2, antonymTier)` all 200 + 208 pairs get exactly the tier they have today.
- Odd-one-out words now have tiers, which the playtest asked for (levels 5-8 used only common words, so they felt flat).
- `test/dict.test.ts`: parity with each game's data, compile errors, homographs, member and filter queries (the tag-question tests went with the word-only Odd one out; `test/oddone-engine-dict.test.ts` covers the pictures and the engine dictionary).

## Migration (done)

Each game got a thin adapter over the dictionary (`words/lexicon.ts`, `opposites/entries.ts`, `wordsplit/compounds.ts`) and lost its data file (Odd one out has since moved on to the engine dictionary, see above). Findings:

- **Word search's pool grew** from about 290 to about 1,185 words per language, because it now sees every word of the dictionary inside its tier window (quotas, windows, lengths and levels are unchanged). Compound parts and odd-one-out words carry tiers that were never vetted for word-search difficulty, so spot-check new puzzles.
- **Odd one out** first kept all questions to one part of speech and used tier windows for its word questions; the engine cutover replaced those questions by pictures (the words are the pictures' names).
- **Fixes in the data found on the way:** the adjective "arm" lost its kin cluster, German "weg" and "essen" were missing as nouns (compounds Fußweg, Mittagessen), "kranke" is now `krank/en+haus`, and "gäste" is marked as a bound form.
- **Tier review of the unmeasured words** (539 English / 565 German words that only came from odd-one-out categories and compound parts, so their tiers were guesses): an English and a German reviewer proposed corrections (228 and 273 changes: very common words filed too high, specialised ones too low, verbs filed as nouns, bound forms and function words marked `o`). Applied; measured words (from the old word-search and opposites data) were not touched, so Opposites keeps exactly its pair tiers. New tier-1 nouns got a safe emoji or went back to tier 2, because the youngest band shows a picture beside every tier-1 noun. The word-search pool is now about 105 / 520 / 330 / 190 words per tier (English, tiers 1-4).
- Still open for a later pass: Opposites' band windows could become shared per-band windows in the dictionary.

## Open questions

- Finer difficulty than four tiers? The tier is one byte; a 1-10 scale needs no format change, only a re-tagging.
- Do we want translations (`Map<enId, deId>`)? Useful for a "what is it in German?" game; not needed by anything today.
- German adjective forms and noun plurals are not in the dictionary; if a game ever needs them, add a `forms.ts` relation.
- `o` entries (particles such as ab, ein, zu) exist only so compounds can refer to them; no game picks them.
