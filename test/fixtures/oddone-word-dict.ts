/**
 * Word dictionary for the odd-one-out engine tests (modes W and WC): English and German words as text glyphs, with concepts, facts and
 * familiarity. Like the reference dictionary it is a fixture, not game content: self-contained, compact, deliberately well formed.
 *
 * What it is built to show:
 *  - three parts of speech (noun, adjective, verb), groups of tags as concepts (siblings disjoint, except where the world says otherwise),
 *  - the pig case: farm animals are also mammals (and the hen a bird), so `farm` overlaps `mammal` and `bird`, and a fox is a wild mammal
 *    (`wild` is disjoint with `farm` only). A word with two tags is a member of both, and the puzzles that could be read either way must be
 *    refused or repaired,
 *  - a closed relation (found in the sky / in the water) with facts for every noun of the concrete groups, and a few nouns without
 *    any fact (`unknown`) so that hidden fact rivals exist.
 *
 * Familiarity follows the position in a tag's list: the first three words 0.97, then three 0.92, two 0.78, the rest 0.6.
 */
import type { ConceptDef, Dictionary, Fact, PictogramDef, RelationDef } from "../../src/oddone-engine/types";
import { referenceDictionary } from "./oddone-reference-dict";

type Pos = "n" | "a" | "v";

/** tag: [group, pos, [en/de word pairs]] */
const TAGS: Record<string, [string, Pos, string]> = {
  mammal: ["animals", "n", "fox/Fuchs bear/Bär wolf/Wolf lion/Löwe tiger/Tiger deer/Reh monkey/Affe hippo/Nilpferd zebra/Zebra pig/Schwein cow/Kuh sheep/Schaf goat/Ziege horse/Pferd"],
  bird: ["animals", "n", "eagle/Adler owl/Eule swan/Schwan crow/Krähe parrot/Papagei sparrow/Spatz robin/Rotkehlchen penguin/Pinguin hen/Henne"],
  fish: ["animals", "n", "shark/Hai trout/Forelle tuna/Thunfisch eel/Aal carp/Karpfen cod/Kabeljau pike/Hecht herring/Hering"],
  fruit: ["food", "n", "apple/Apfel pear/Birne plum/Pflaume banana/Banane cherry/Kirsche grape/Traube lemon/Zitrone peach/Pfirsich melon/Melone"],
  vegetable: ["food", "n", "carrot/Möhre potato/Kartoffel onion/Zwiebel cabbage/Kohl lettuce/Salat radish/Radieschen leek/Lauch celery/Sellerie pea/Erbse"],
  tool: ["things", "n", "hammer/Hammer saw/Säge drill/Bohrer wrench/Schraubenschlüssel pliers/Zange axe/Axt shovel/Schaufel rake/Harke chisel/Meißel"],
  furniture: ["things", "n", "chair/Stuhl table/Tisch bed/Bett sofa/Sofa shelf/Regal desk/Schreibtisch stool/Hocker bench/Bank cupboard/Schrank"],
  weather: ["nature", "n", "sun/Sonne moon/Mond star/Stern cloud/Wolke rainbow/Regenbogen comet/Komet"],
  glad: ["feelings", "a", "happy/froh glad/glücklich cheerful/fröhlich joyful/freudig proud/stolz pleased/zufrieden thrilled/begeistert delighted/entzückt"],
  sad: ["feelings", "a", "sad/traurig angry/wütend upset/verärgert worried/besorgt lonely/einsam jealous/eifersüchtig scared/ängstlich miserable/elend"],
  big: ["size", "a", "big/groß large/riesig huge/gewaltig giant/mächtig enormous/enorm massive/massig gigantic/gigantisch"],
  small: ["size", "a", "small/klein tiny/winzig little/gering mini/mini miniature/zierlich petite/zart minute/geringfügig"],
  fast: ["speed", "a", "fast/schnell quick/rasch rapid/flink speedy/zügig hasty/eilig brisk/hurtig swift/geschwind"],
  slow: ["speed", "a", "slow/langsam sluggish/träge gradual/allmählich leisurely/gemächlich unhurried/bedächtig tardy/säumig plodding/schleppend"],
  move: ["doing", "v", "run/rennen jump/springen swim/schwimmen climb/klettern crawl/kriechen hop/hüpfen walk/gehen sprint/sprinten"],
  eat: ["doing", "v", "eat/essen drink/trinken chew/kauen bite/beißen sip/nippen gulp/schlucken lick/lecken"],
  speak: ["talking", "v", "say/sagen shout/rufen whisper/flüstern ask/fragen tell/erzählen yell/schreien chat/plaudern mumble/murmeln"],
  look: ["talking", "v", "look/schauen watch/zusehen stare/starren glance/blicken peek/spähen gaze/betrachten observe/beobachten glare/funkeln"],
};

/** Group -> root: concrete groups under `thing`, the others under `idea`. */
const GROUP_ROOT: Record<string, "thing" | "idea"> = { animals: "thing", food: "thing", things: "thing", nature: "thing", feelings: "idea", size: "idea", speed: "idea", doing: "idea", talking: "idea" };

/** Farm animals: the second tag of these words (all the other animals are `wild`). */
const FARM = ["pig", "cow", "sheep", "goat", "horse", "hen"];

/** Nouns with no fact at all: for them every fact is unknown. */
export const UNKNOWN_FACTS = ["comet", "pike", "chisel"];

const SKY = ["eagle", "owl", "swan", "crow", "parrot", "sparrow", "robin", "sun", "moon", "star", "cloud", "rainbow"];
const WATER = ["shark", "trout", "tuna", "eel", "carp", "cod", "herring", "swan", "penguin"];

const LABELS_EN: Record<string, string> = {
  "k.word": "words", "k.thing": "things", "k.idea": "ideas", "k.place": "places",
  "k.animals": "animals", "k.food": "food", "k.things": "everyday objects", "k.nature": "sky and weather", "k.feelings": "feelings", "k.size": "words about size", "k.speed": "words about speed", "k.doing": "verbs of doing", "k.talking": "verbs of speaking and looking",
  "k.mammal": "mammals", "k.bird": "birds", "k.fish": "fish", "k.farm": "farm animals", "k.fruit": "fruit", "k.vegetable": "vegetables", "k.tool": "tools", "k.furniture": "furniture", "k.weather": "weather",
  "k.glad": "good feelings", "k.sad": "bad feelings", "k.big": "words meaning big", "k.small": "words meaning small", "k.fast": "words meaning fast", "k.slow": "words meaning slow",
  "k.move": "verbs of moving", "k.eat": "verbs of eating", "k.speak": "verbs of speaking", "k.look": "verbs of looking",
  found_in: "found", "k.found_in": "places", "k.found_in.sky": "in the sky", "k.found_in.water": "in the water", "k.wild": "wild animals",
};
const LABELS_DE: Record<string, string> = {
  "k.word": "Wörter", "k.thing": "Dinge", "k.idea": "Ideen", "k.place": "Orte",
  "k.animals": "Tiere", "k.food": "Essen", "k.things": "Gegenstände", "k.nature": "Himmel und Wetter", "k.feelings": "Gefühle", "k.size": "Wörter für die Größe", "k.speed": "Wörter für das Tempo", "k.doing": "Verben des Tuns", "k.talking": "Verben des Sprechens und Schauens",
  "k.mammal": "Säugetiere", "k.bird": "Vögel", "k.fish": "Fische", "k.farm": "Bauernhoftiere", "k.fruit": "Obst", "k.vegetable": "Gemüse", "k.tool": "Werkzeuge", "k.furniture": "Möbel", "k.weather": "Wetter",
  "k.glad": "schöne Gefühle", "k.sad": "unangenehme Gefühle", "k.big": "Wörter für „groß“", "k.small": "Wörter für „klein“", "k.fast": "Wörter für „schnell“", "k.slow": "Wörter für „langsam“",
  "k.move": "Verben der Bewegung", "k.eat": "Verben des Essens", "k.speak": "Verben des Sprechens", "k.look": "Verben des Schauens",
  found_in: "zu finden", "k.found_in": "Orte", "k.found_in.sky": "am Himmel", "k.found_in.water": "im Wasser", "k.wild": "Wildtiere",
};

export interface WordRow {
  id: string;
  en: string;
  de: string;
  pos: Pos;
  tag: string;
  index: number;
}

/** Every word of the fixture, in the order of the tables. The glyph id is `w.<english>`. */
export function wordRows(): WordRow[] {
  const rows: WordRow[] = [];
  for (const [tag, [, pos, list]] of Object.entries(TAGS)) {
    list.split(" ").forEach((pair, index) => {
      const [en, de] = pair.split("/") as [string, string];
      rows.push({ id: `w.${en}`, en, de, pos, tag, index });
    });
  }
  return rows;
}

const FAMILIARITY = [0.97, 0.97, 0.97, 0.92, 0.92, 0.92, 0.78, 0.78, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6];

/** A fresh copy of the dictionary on every call. `words` false leaves `policy.words` out (the switch is off). */
export function wordDictionary(opts: { words?: boolean } = {}): Dictionary {
  // roots: concrete things, ideas, and the objects of the relation; all three are disjoint
  const concepts: Record<string, ConceptDef> = {
    "k.thing": { level: "super", parents: [], disjoint: ["k.idea", "k.found_in"] },
    "k.idea": { level: "super", parents: [], disjoint: ["k.thing", "k.found_in"] },
    "k.found_in": { level: "basic", parents: [], disjoint: ["k.thing", "k.idea"] },
    "k.found_in.sky": { level: "sub", parents: ["k.found_in"], disjoint: ["k.found_in.water"] },
    "k.found_in.water": { level: "sub", parents: ["k.found_in"], disjoint: ["k.found_in.sky"] },
  };
  for (const g of new Set(Object.values(TAGS).map(([group]) => group))) concepts[`k.${g}`] = { level: "super", parents: [`k.${GROUP_ROOT[g]}`] };
  for (const [tag, [g]] of Object.entries(TAGS)) concepts[`k.${tag}`] = { level: "basic", parents: [`k.${g}`] };
  concepts["k.farm"] = { level: "basic", parents: ["k.animals"], disjoint: ["k.wild", "k.fish"] };
  concepts["k.wild"] = { level: "basic", parents: ["k.animals"], disjoint: ["k.farm"] };
  // siblings are disjoint, except the farm and the wild animals: farm animals are mammals, the hen is a bird, a fox is a wild mammal
  const kids = new Map<string, string[]>();
  for (const [id, c] of Object.entries(concepts)) if (id !== "k.farm" && id !== "k.wild" && !id.startsWith("k.found_in")) kids.set(c.parents[0] ?? "", [...(kids.get(c.parents[0] ?? "") ?? []), id]);
  for (const list of kids.values()) if (list.length > 1) for (const id of list) (concepts[id] as ConceptDef).disjoint = [...((concepts[id] as ConceptDef).disjoint ?? []), ...list.filter((o) => o !== id)];
  (concepts["k.fish"] as ConceptDef).disjoint = [...((concepts["k.fish"] as ConceptDef).disjoint ?? []), "k.farm"];

  const pictograms: Record<string, PictogramDef> = {};
  const labelsEn: Record<string, string> = { ...LABELS_EN };
  const labelsDe: Record<string, string> = { ...LABELS_DE };
  const rows = wordRows();
  for (const r of rows) {
    const own = [`k.${r.tag}`];
    const also = ["mammal", "bird", "fish"].includes(r.tag) ? (FARM.includes(r.en) ? "farm" : "wild") : undefined;
    if (also && !own.includes(`k.${also}`)) own.push(`k.${also}`);
    pictograms[r.id] = {
      asset: "text",
      concepts: own,
      natural_colours: [],
      recolourable: true,
      rotation_order: "inf",
      mirror_axes: "inf",
      familiarity: FAMILIARITY[r.index] as number,
      word: { pos: r.pos },
    };
    labelsEn[r.id] = r.en;
    labelsDe[r.id] = r.pos === "n" ? r.de : r.de;
  }

  // open world: a fact that is not stated is unknown (the nouns of UNKNOWN_FACTS have none at all)
  const relations: Record<string, RelationDef> = { found_in: { subject: "k.thing", object: "k.found_in", world: "open" } };
  const facts: Fact[] = [];
  const concrete = rows.filter((r) => GROUP_ROOT[TAGS[r.tag]?.[0] as string] === "thing" && !UNKNOWN_FACTS.includes(r.en));
  for (const r of concrete) {
    facts.push([r.id, "found_in", "k.found_in.sky", SKY.includes(r.en)]);
    facts.push([r.id, "found_in", "k.found_in.water", WATER.includes(r.en)]);
  }

  const colours = referenceDictionary().colours as NonNullable<Dictionary["colours"]>;
  for (const [id, c] of Object.entries(colours)) {
    labelsEn[id] = c.name?.en ?? id;
    labelsDe[id] = c.name?.de ?? id;
  }
  const dict: Dictionary = {
    meta: { id: "word-fixture", version: "1.0.0", schema_version: "1", locales: ["en", "de"], default_locale: "en" },
    colours,
    pictograms,
    concepts,
    relations,
    facts,
    labels: { en: labelsEn, de: labelsDe },
    policy: {
      // words reach lower difficulty than pictures: the fixture's bands are what words can reach
      tiers: Object.fromEntries(["T3", "T4", "T5", "T6", "T7", "T8"].map((t) => [t, { word_band: [8, 45], word_familiarity: t === "T3" ? [0.9, 1] : [0.55, 1] }])),
    },
  };
  if (opts.words !== false) (dict.policy as NonNullable<Dictionary["policy"]>).words = true;
  return JSON.parse(JSON.stringify(dict)) as Dictionary;
}
