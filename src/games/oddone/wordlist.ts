import type { Lang } from "../../core/i18n";
import type { Cat } from "./emoji";

/**
 * Word categories for "Odd one out", English and German. Same rules as the emoji table: a word belongs to ONE category per
 * language, and polysemous words that could pass for a member of a second category are left out (tomato, orange, kiwi, bat, seal,
 * crane, plane, kite, violet, bank, Schloss, Kiefer, Drachen ...; `AMBIGUOUS` lists them and the tests keep them out).
 *
 * `group`: siblings (same group) are close, other groups are far apart. `abstract` categories carry the harder levels.
 * `lower` (German only): the words are written with a small first letter (adjectives, verbs), all others are nouns. A noun
 * between three adjectives would give itself away by its capital, so the generator never mixes the two in German.
 */
export interface WordCat {
  id: string;
  group: string;
  abstract: boolean;
  lower?: boolean;
  en: string[];
  de: string[];
}

const w = (id: string, group: string, abstract: boolean, en: string, de: string, lower = false): WordCat => ({
  id,
  group,
  abstract,
  ...(lower ? { lower } : {}),
  en: en.split(" "),
  de: de.split(" "),
});

export const WORD_CATS: WordCat[] = [
  // ---- concrete ----
  w("fruit", "food", false, "apple pear plum banana cherry grape lemon peach melon mango strawberry", "Apfel Birne Pflaume Banane Kirsche Traube Zitrone Pfirsich Melone Mango Erdbeere"),
  w("vegetable", "food", false, "carrot potato onion cabbage spinach lettuce radish leek celery broccoli", "Karotte Kartoffel Zwiebel Kohl Spinat Salat Radieschen Lauch Sellerie Brokkoli"),
  w("drink", "food", false, "water juice milk tea coffee lemonade cocoa soda", "Wasser Saft Milch Tee Kaffee Limonade Kakao Cola"),
  w("mammal", "animals", false, "fox bear lion tiger elephant wolf deer giraffe zebra monkey squirrel hippo", "Fuchs Bär Löwe Tiger Elefant Wolf Hirsch Giraffe Zebra Affe Eichhörnchen Nilpferd"),
  w("farm", "animals", false, "cow pig sheep goat horse donkey", "Kuh Schwein Schaf Ziege Pferd Esel"),
  w("bird", "animals", false, "eagle owl swan sparrow parrot crow penguin robin", "Adler Eule Schwan Spatz Papagei Krähe Pinguin Storch"),
  w("fish", "animals", false, "shark trout tuna eel carp herring cod pike", "Hai Forelle Thunfisch Aal Karpfen Hering Kabeljau Hecht"),
  w("insect", "animals", false, "ant bee fly wasp beetle mosquito butterfly ladybug grasshopper cricket", "Ameise Biene Fliege Wespe Käfer Mücke Schmetterling Marienkäfer Heuschrecke Grille"),
  w("landvehicle", "transport", false, "car bus train bicycle truck tram taxi motorbike tractor scooter", "Auto Bus Zug Fahrrad Lastwagen Straßenbahn Taxi Motorrad Traktor Roller"),
  w("aircraft", "transport", false, "airplane helicopter rocket glider jet drone airship", "Flugzeug Hubschrauber Rakete Segelflieger Jet Drohne Zeppelin"),
  w("boat", "transport", false, "ship boat canoe ferry yacht raft submarine tugboat", "Schiff Boot Kanu Fähre Jacht Floß Dampfer Kutter"),
  w("clothes", "clothes", false, "shirt trousers dress skirt jacket sock shoe hat scarf glove coat sweater", "Hemd Hose Kleid Rock Jacke Socke Schuh Hut Schal Handschuh Mantel Pullover"),
  w("furniture", "things", false, "chair table bed sofa shelf desk wardrobe stool bench cupboard", "Stuhl Tisch Bett Sofa Regal Schreibtisch Schrank Hocker Kommode Sessel"),
  w("kitchenware", "things", false, "fork spoon kettle plate cup pot pan bowl whisk ladle", "Gabel Löffel Sieb Teller Tasse Topf Pfanne Schüssel Schneebesen Kelle"),
  w("tool", "things", false, "hammer saw drill screwdriver wrench pliers axe shovel rake chisel", "Hammer Säge Bohrer Zange Axt Schaufel Rechen Spaten Feile Beil"),
  w("toy", "things", false, "ball doll puzzle teddy blocks robot rattle marbles", "Ball Puppe Puzzle Teddy Bauklötze Roboter Rassel Kreisel"),
  w("school", "things", false, "pencil pen chalk eraser book notebook crayon sharpener glue backpack", "Bleistift Stift Kreide Radiergummi Buch Heft Tafel Spitzer Kleber Ranzen"),
  w("instrument", "things", false, "guitar piano violin flute harp cello accordion xylophone organ saxophone", "Gitarre Klavier Geige Flöte Harfe Cello Orgel Xylophon Akkordeon Saxofon"),
  w("body", "people", false, "arm leg nose ear knee elbow hand finger shoulder neck eye mouth", "Arm Bein Nase Ohr Knie Ellbogen Hand Finger Schulter Hals Auge Mund"),
  w("job", "people", false, "teacher doctor baker pilot farmer nurse painter judge plumber singer", "Lehrer Arzt Bäcker Pilot Bauer Maler Richter Klempner Sänger Koch"),
  w("family", "people", false, "mother father sister brother uncle aunt cousin grandma grandpa daughter", "Mutter Vater Schwester Bruder Onkel Tante Cousin Oma Opa Tochter"),
  w("building", "places", false, "house school church castle bridge tower hospital library station barn", "Haus Schule Kirche Burg Brücke Turm Krankenhaus Bibliothek Bahnhof Scheune"),
  w("flower", "plants", false, "tulip daisy daffodil sunflower lily poppy orchid crocus pansy dandelion", "Rose Tulpe Gänseblümchen Narzisse Sonnenblume Lilie Mohn Orchidee Krokus Veilchen"),
  w("tree", "plants", false, "oak pine birch maple beech willow spruce palm elm cedar", "Eiche Tanne Birke Ahorn Buche Weide Fichte Palme Ulme Zeder"),
  // ---- abstract ----
  w("colour", "colours", true, "red blue green yellow purple pink brown grey black white", "rot blau grün gelb lila rosa braun grau schwarz weiß", true),
  w("feelgood", "feelings", true, "happy glad cheerful joyful delighted proud thrilled pleased", "froh fröhlich glücklich stolz begeistert zufrieden erfreut vergnügt", true),
  w("feelbad", "feelings", true, "sad angry upset worried lonely jealous scared miserable", "traurig wütend ängstlich einsam eifersüchtig besorgt verärgert bedrückt", true),
  w("move", "verbs", true, "run jump swim climb crawl hop walk sprint dive march", "rennen springen schwimmen klettern kriechen hüpfen laufen schleichen wandern rutschen", true),
  w("speak", "verbs", true, "say shout whisper ask answer mumble tell yell chat announce", "sagen rufen flüstern fragen antworten murmeln erzählen schreien brüllen plaudern", true),
  w("look", "verbs", true, "look watch stare glance peek gaze observe glare spot", "schauen starren blicken spähen beobachten gucken betrachten mustern", true),
  w("eat", "verbs", true, "eat drink chew bite sip gulp lick munch nibble", "essen trinken kauen schlucken beißen schlürfen lecken nippen", true),
  w("big", "size", true, "big large huge giant enormous massive gigantic", "groß riesig gewaltig enorm mächtig gigantisch kolossal", true),
  w("tiny", "size", true, "tiny small little mini miniature", "winzig klein zierlich mini klitzeklein", true),
  w("fast", "speed", true, "fast quick rapid speedy hasty brisk", "schnell rasch flink zügig flott blitzschnell", true),
  w("slow", "speed", true, "slow sluggish leisurely gradual unhurried", "langsam gemächlich träge schleppend behäbig", true),
  w("material", "stuff", true, "wood metal glass plastic stone paper leather rubber iron clay", "Holz Metall Glas Plastik Stein Papier Leder Gummi Eisen Ton"),
  w("shape", "shapes", true, "circle square triangle rectangle oval cube sphere cone cylinder pyramid", "Kreis Quadrat Dreieck Rechteck Oval Würfel Kugel Kegel Zylinder Pyramide"),
  w("weather", "weather", true, "rain snow storm fog hail thunder wind drizzle frost sunshine", "Regen Schnee Sturm Nebel Hagel Donner Wind Nieselregen Frost Sonnenschein"),
  w("timeunit", "units", true, "second minute hour day week month year decade", "Sekunde Minute Stunde Tag Woche Monat Jahr Jahrzehnt"),
  w("lengthunit", "units", true, "meter mile inch yard kilometer centimeter millimeter", "Meter Meile Zoll Yard Kilometer Zentimeter Millimeter"),
  w("weightunit", "units", true, "gram ton pound ounce milligram kilogram", "Gramm Tonne Pfund Unze Milligramm Kilogramm"),
];

/** Words that belong to two categories in everyday use; never put one into a table. */
export const AMBIGUOUS: Record<Lang, string[]> = {
  en: ["tomato", "avocado", "cucumber", "pepper", "olive", "pumpkin", "orange", "kiwi", "bat", "seal", "crane", "plane", "kite", "violet", "bank", "bark", "swift", "rose", "mouse", "swallow", "salmon", "duck", "goose", "hen", "trumpet", "drum"],
  de: ["tomate", "avocado", "gurke", "paprika", "olive", "kürbis", "orange", "kiwi", "fledermaus", "bank", "schloss", "kiefer", "drachen", "heiter", "maus", "lachs", "ente", "gans", "huhn", "trompete", "trommel"],
};

/** The category table for one language, in the shape the question builder works with. */
export function wordCats(lang: Lang): (Cat & { abstract: boolean; lower: boolean })[] {
  return WORD_CATS.map(c => ({ id: c.id, group: c.group, abstract: c.abstract, lower: lang === "de" && !!c.lower, items: c[lang] }));
}
