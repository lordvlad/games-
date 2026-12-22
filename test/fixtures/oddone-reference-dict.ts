/**
 * Reference content dictionary for the odd-one-out engine tests.
 *
 * It is NOT the real game dictionary: it is a self-contained, deliberately well-formed dictionary
 * that is large and balanced enough for the engine to report most puzzle combinations as Ready.
 * Everything is authored as compact tables and expanded into the `Dictionary` object form by
 * `build()`; `referenceDictionary()` returns a fresh deep copy on every call.
 *
 * Layout: colours, shapes, concept tree, pictograms (one row each), relations + facts, labels.
 */

import type {
  ColourDef,
  ColourFamily,
  ConceptDef,
  ConceptLevel,
  Dictionary,
  Fact,
  PictogramDef,
  RelationDef,
  ShapeDef,
  SymCount,
} from "../../src/oddone-engine/types";

// ---- colours ------------------------------------------------------------------------------------------------------------

type ColourRow = [id: string, hex: string, family: ColourFamily, en: string, de: string];

/** Twelve hues tuned so that every pair is >= 20 CIEDE2000 and >= 10 under protan/deutan/tritan simulation. */
const COLOUR_ROWS: ColourRow[] = [
  ["red", "#D93526", "warm", "red", "Rot"],
  ["orange", "#FF9500", "warm", "orange", "Orange"],
  ["yellow", "#FFE566", "warm", "yellow", "Gelb"],
  ["pink", "#FFB2E5", "warm", "pink", "Rosa"],
  ["brown", "#603520", "warm", "brown", "Braun"],
  ["green", "#66CC88", "cool", "green", "Grün"],
  ["teal", "#149CB8", "cool", "teal", "Türkis"],
  ["blue", "#172982", "cool", "blue", "Blau"],
  ["purple", "#9939AC", "cool", "purple", "Lila"],
  ["grey", "#737373", "neutral", "grey", "Grau"],
  ["black", "#000000", "neutral", "black", "Schwarz"],
  ["white", "#FFFFFF", "neutral", "white", "Weiß"],
];

/** Which colour pairs fail the thresholds (checked with colour.ts `colourPairOk`, see the .check.ts script). */
export const REFERENCE_PALETTE_NOTES =
  "12 colours (5 warm, 4 cool, 3 neutral), 66 pairs. Every pair passes CIEDE2000 >= 20 and >= 10 under protan, deutan and tritan " +
  "simulation (no failing pairs); the palette was tuned for a comfortable margin, so a different CVD matrix should still pass.";

// ---- shapes -------------------------------------------------------------------------------------------------------------

type ShapeRow = [id: string, sides: number, rotation: SymCount, mirror: SymCount, en: string, de: string];

/** Outline is always `builtin:<id>`; sides / symmetry match the real geometry of the built-in outline. */
const SHAPE_ROWS: ShapeRow[] = [
  ["circle", 0, "inf", "inf", "circle", "Kreis"],
  ["triangle", 3, 3, 3, "triangle", "Dreieck"],
  ["square", 4, 4, 4, "square", "Quadrat"],
  ["pentagon", 5, 5, 5, "pentagon", "Fünfeck"],
  ["hexagon", 6, 6, 6, "hexagon", "Sechseck"],
  ["star5", 10, 5, 5, "star", "Stern"],
  ["rectangle", 4, 2, 2, "rectangle", "Rechteck"],
  ["arrow", 7, 1, 1, "arrow", "Pfeil"],
  ["lshape", 6, 1, 0, "L shape", "L-Form"],
  ["skew", 4, 2, 0, "parallelogram", "Parallelogramm"],
  ["zshape", 8, 2, 0, "Z shape", "Z-Form"],
  ["trapezoid", 4, 1, 1, "trapezoid", "Trapez"],
  ["diamond", 4, 4, 4, "diamond", "Raute"],
];

// ---- concepts -----------------------------------------------------------------------------------------------------------

type ConceptRow = [id: string, level: ConceptLevel, parent: string, en: string, de: string];

/**
 * `thing` is the root of everything a pictogram can be; `property` is a second root holding the objects of facts
 * (it is `basic` and its facets `sub` so that no member-less `super` concept exists). Siblings are all declared disjoint
 * by `build()`, and the two roots are disjoint, so membership of any pictogram in any concept is decided.
 */
const CONCEPT_ROWS: ConceptRow[] = [
  ["thing", "super", "", "thing", "Ding"],
  // animals
  ["animal", "super", "thing", "animal", "Tier"],
  ["mammal", "basic", "animal", "mammal", "Säugetier"],
  ["pet", "sub", "mammal", "pet", "Haustier"],
  ["farm_animal", "sub", "mammal", "farm animal", "Nutztier"],
  ["wild_animal", "sub", "mammal", "wild animal", "Wildtier"],
  ["bird", "basic", "animal", "bird", "Vogel"],
  ["fish", "basic", "animal", "fish", "Fisch"],
  ["bug", "basic", "animal", "bug", "Krabbeltier"],
  // food
  ["food", "super", "thing", "food", "Lebensmittel"],
  ["fruit", "basic", "food", "fruit", "Obst"],
  ["citrus", "sub", "fruit", "citrus fruit", "Zitrusfrucht"],
  ["berry", "sub", "fruit", "berry", "Beere"],
  ["orchard_fruit", "sub", "fruit", "orchard fruit", "Baumobst"],
  ["tropical_fruit", "sub", "fruit", "tropical fruit", "Tropenfrucht"],
  ["vegetable", "basic", "food", "vegetable", "Gemüse"],
  ["baked_good", "basic", "food", "baked good", "Backware"],
  // vehicles
  ["vehicle", "super", "thing", "vehicle", "Fahrzeug"],
  ["land_vehicle", "basic", "vehicle", "land vehicle", "Landfahrzeug"],
  ["air_vehicle", "basic", "vehicle", "air vehicle", "Luftfahrzeug"],
  ["water_vehicle", "basic", "vehicle", "water vehicle", "Wasserfahrzeug"],
  // furniture
  ["furniture", "super", "thing", "furniture", "Möbel"],
  ["seat", "basic", "furniture", "seat", "Sitzmöbel"],
  ["storage", "basic", "furniture", "storage furniture", "Stauraummöbel"],
  ["table_like", "basic", "furniture", "table", "Tischmöbel"],
  // tools
  ["tool", "super", "thing", "tool", "Werkzeug"],
  ["kitchen_tool", "basic", "tool", "kitchen tool", "Küchengerät"],
  ["garden_tool", "basic", "tool", "garden tool", "Gartengerät"],
  ["workshop_tool", "basic", "tool", "workshop tool", "Handwerkzeug"],
  // clothing
  ["clothing", "super", "thing", "clothing", "Kleidung"],
  ["garment", "basic", "clothing", "garment", "Kleidungsstück"],
  ["footwear", "basic", "clothing", "footwear", "Schuhwerk"],
  // instruments
  ["instrument", "super", "thing", "instrument", "Instrument"],
  ["string_instrument", "basic", "instrument", "string instrument", "Saiteninstrument"],
  ["wind_instrument", "basic", "instrument", "wind instrument", "Blasinstrument"],
  ["percussion", "basic", "instrument", "percussion instrument", "Schlaginstrument"],
  // plants
  ["plant", "super", "thing", "plant", "Pflanze"],
  ["flower", "basic", "plant", "flower", "Blume"],
  ["tree", "basic", "plant", "tree", "Baum"],
  // property facets: objects of facts, no pictogram members
  ["property", "basic", "", "property", "Eigenschaft"],
  ["habitat", "sub", "property", "habitat", "Lebensraum"],
  ["water", "sub", "habitat", "water", "Wasser"],
  ["land", "sub", "habitat", "land", "Land"],
  ["air", "sub", "habitat", "air", "Luft"],
  ["ability", "sub", "property", "ability", "Fähigkeit"],
  ["flying", "sub", "ability", "flying", "Fliegen"],
  ["swimming", "sub", "ability", "swimming", "Schwimmen"],
  ["rolling", "sub", "ability", "rolling", "Rollen"],
  ["cutting", "sub", "ability", "cutting", "Schneiden"],
  ["making_music", "sub", "ability", "making music", "Musizieren"],
  ["preparation", "sub", "property", "preparation", "Zubereitung"],
  ["raw", "sub", "preparation", "raw", "Rohkost"],
  ["cooked", "sub", "preparation", "cooked", "Gekochtes"],
  ["baked", "sub", "preparation", "baked", "Gebackenes"],
  ["place", "sub", "property", "place", "Ort"],
  ["kitchen", "sub", "place", "kitchen", "Küche"],
  ["garden", "sub", "place", "garden", "Garten"],
  ["street", "sub", "place", "street", "Straße"],
  ["bedroom", "sub", "place", "bedroom", "Schlafzimmer"],
  ["farm", "sub", "place", "farm", "Bauernhof"],
  ["zoo", "sub", "place", "zoo", "Zoo"],
  ["material", "sub", "property", "material", "Material"],
  ["wood", "sub", "material", "wood", "Holz"],
  ["metal", "sub", "material", "metal", "Metall"],
  ["plastic", "sub", "material", "plastic", "Kunststoff"],
];

// ---- pictograms ---------------------------------------------------------------------------------------------------------

/**
 * One row per pictogram: [id, German label, most specific concept, natural colours (space separated, "" = none), flags, English label].
 * The English label defaults to the id with spaces. Flags (space separated):
 *   fix      not recolourable (the natural colour is the point)      side   one-sided drawing (rotation 1, mirror 0)
 *   big      not repeatable (large / detailed artwork)               rot:N  rotation order N and N mirror axes (N may be "inf")
 *   f:0.85   familiarity (default 0.95)
 */
type PictoRow = [id: string, de: string, concept: string, colours: string, flags: string, en?: string];

const PICTO_ROWS: PictoRow[] = [
  // mammals: pets
  ["dog", "Hund", "pet", "", ""],
  ["cat", "Katze", "pet", "", ""],
  ["rabbit", "Kaninchen", "pet", "", ""],
  ["hamster", "Hamster", "pet", "", ""],
  ["mouse", "Maus", "pet", "", ""],
  ["guinea_pig", "Meerschweinchen", "pet", "", "side", "guinea pig"],
  // mammals: farm animals
  ["cow", "Kuh", "farm_animal", "", ""],
  ["pig", "Schwein", "farm_animal", "", ""],
  ["sheep", "Schaf", "farm_animal", "", "side"],
  ["horse", "Pferd", "farm_animal", "", "side"],
  ["goat", "Ziege", "farm_animal", "", "side"],
  ["donkey", "Esel", "farm_animal", "", "side"],
  // mammals: wild animals
  ["lion", "Löwe", "wild_animal", "", ""],
  ["elephant", "Elefant", "wild_animal", "", "side"],
  ["giraffe", "Giraffe", "wild_animal", "", "side"],
  ["monkey", "Affe", "wild_animal", "", ""],
  ["bear", "Bär", "wild_animal", "", ""],
  ["panda", "Panda", "wild_animal", "", ""],
  ["koala", "Koala", "wild_animal", "", "f:0.9"],
  ["dolphin", "Delfin", "wild_animal", "", "side"],
  ["whale", "Wal", "wild_animal", "", "side"],
  // birds
  ["duck", "Ente", "bird", "", "side"],
  ["chicken", "Huhn", "bird", "", "side"],
  ["chick", "Küken", "bird", "yellow", "fix"],
  ["owl", "Eule", "bird", "", ""],
  ["eagle", "Adler", "bird", "", ""],
  ["penguin", "Pinguin", "bird", "", ""],
  ["parrot", "Papagei", "bird", "green", "fix side"],
  ["swan", "Schwan", "bird", "", "side"],
  ["robin", "Rotkehlchen", "bird", "red", "fix side f:0.9"],
  ["flamingo", "Flamingo", "bird", "", "side f:0.9"],
  // fish
  ["goldfish", "Goldfisch", "fish", "orange", "fix side"],
  ["shark", "Hai", "fish", "", "side"],
  ["trout", "Forelle", "fish", "", "side f:0.9"],
  ["pufferfish", "Kugelfisch", "fish", "", "f:0.75"],
  ["seahorse", "Seepferdchen", "fish", "", "side f:0.8"],
  ["swordfish", "Schwertfisch", "fish", "", "side f:0.75"],
  // bugs
  ["bee", "Biene", "bug", "yellow", "fix"],
  ["butterfly", "Schmetterling", "bug", "orange", "fix"],
  ["ladybird", "Marienkäfer", "bug", "red", "fix"],
  ["ant", "Ameise", "bug", "", ""],
  ["spider", "Spinne", "bug", "", ""],
  ["snail", "Schnecke", "bug", "", "side"],
  ["caterpillar", "Raupe", "bug", "green", "fix side"],
  ["grasshopper", "Heuschrecke", "bug", "", "side f:0.8"],
  ["worm", "Wurm", "bug", "", "side f:0.9"],
  // fruit: citrus
  ["lemon", "Zitrone", "citrus", "yellow", "fix"],
  ["lime", "Limette", "citrus", "green", "fix"],
  ["mandarin", "Mandarine", "citrus", "orange", "fix"],
  ["orange_fruit", "Orange", "citrus", "orange", "fix", "orange"],
  ["grapefruit", "Grapefruit", "citrus", "", "f:0.9"],
  // fruit: berries
  ["strawberry", "Erdbeere", "berry", "red", "fix"],
  ["cherry", "Kirsche", "berry", "", ""],
  ["grapes", "Weintraube", "berry", "", ""],
  ["blueberry", "Blaubeere", "berry", "", ""],
  ["raspberry", "Himbeere", "berry", "", "f:0.9"],
  // fruit: other
  ["apple", "Apfel", "orchard_fruit", "red", "fix"],
  ["pear", "Birne", "orchard_fruit", "green", "fix"],
  ["plum", "Pflaume", "orchard_fruit", "", ""],
  ["peach", "Pfirsich", "orchard_fruit", "", ""],
  ["apricot", "Aprikose", "orchard_fruit", "", "f:0.9"],
  ["banana", "Banane", "tropical_fruit", "yellow", "fix side"],
  ["pineapple", "Ananas", "tropical_fruit", "", ""],
  ["watermelon", "Wassermelone", "tropical_fruit", "", "side"],
  ["mango", "Mango", "tropical_fruit", "", "f:0.9"],
  ["coconut", "Kokosnuss", "tropical_fruit", "", "f:0.9"],
  // vegetables
  ["tomato", "Tomate", "vegetable", "red", "fix"],
  ["carrot", "Karotte", "vegetable", "orange", "fix"],
  ["potato", "Kartoffel", "vegetable", "", "side"],
  ["cucumber", "Gurke", "vegetable", "", "side"],
  ["broccoli", "Brokkoli", "vegetable", "green", "fix"],
  ["corn", "Maiskolben", "vegetable", "yellow", "fix", "corn"],
  ["onion", "Zwiebel", "vegetable", "", ""],
  ["pepper", "Paprika", "vegetable", "", ""],
  ["pumpkin", "Kürbis", "vegetable", "", ""],
  ["lettuce", "Salat", "vegetable", "", ""],
  ["mushroom", "Pilz", "vegetable", "", ""],
  ["garlic", "Knoblauch", "vegetable", "", "f:0.9"],
  // baked goods
  ["bread", "Brot", "baked_good", "", "side"],
  ["croissant", "Croissant", "baked_good", "", ""],
  ["pretzel", "Brezel", "baked_good", "", ""],
  ["cake", "Kuchen", "baked_good", "", ""],
  ["cookie", "Keks", "baked_good", "", "rot:inf"],
  ["muffin", "Muffin", "baked_good", "", ""],
  ["pizza", "Pizza", "baked_good", "", "rot:8"],
  ["gingerbread", "Lebkuchen", "baked_good", "", "f:0.7"],
  // land vehicles
  ["car", "Auto", "land_vehicle", "", ""],
  ["bus", "Bus", "land_vehicle", "", ""],
  ["bicycle", "Fahrrad", "land_vehicle", "", "side"],
  ["train", "Zug", "land_vehicle", "", "big"],
  ["tractor", "Traktor", "land_vehicle", "green", "fix side big"],
  ["fire_engine", "Feuerwehrauto", "land_vehicle", "red", "fix side", "fire engine"],
  ["motorbike", "Motorrad", "land_vehicle", "", ""],
  ["truck", "Lastwagen", "land_vehicle", "", ""],
  ["scooter", "Roller", "land_vehicle", "", "side"],
  ["tram", "Straßenbahn", "land_vehicle", "", "big f:0.9"],
  ["ambulance", "Krankenwagen", "land_vehicle", "", "f:0.9"],
  ["school_bus", "Schulbus", "land_vehicle", "yellow", "fix side", "school bus"],
  ["taxi", "Taxi", "land_vehicle", "", ""],
  ["police_car", "Polizeiauto", "land_vehicle", "", "", "police car"],
  ["van", "Lieferwagen", "land_vehicle", "", ""],
  ["jeep", "Geländewagen", "land_vehicle", "", "f:0.9"],
  // air vehicles
  ["aeroplane", "Flugzeug", "air_vehicle", "", ""],
  ["helicopter", "Hubschrauber", "air_vehicle", "", "side"],
  ["hot_air_balloon", "Heißluftballon", "air_vehicle", "", "big", "hot air balloon"],
  ["rocket", "Rakete", "air_vehicle", "", ""],
  ["glider", "Segelflugzeug", "air_vehicle", "", "side f:0.7"],
  ["airship", "Luftschiff", "air_vehicle", "", "side big f:0.65"],
  // water vehicles
  ["boat", "Boot", "water_vehicle", "", "side"],
  ["ship", "Schiff", "water_vehicle", "", "side big"],
  ["sailboat", "Segelboot", "water_vehicle", "", ""],
  ["canoe", "Kanu", "water_vehicle", "", "side f:0.85"],
  ["submarine", "U-Boot", "water_vehicle", "", "side f:0.9"],
  ["ferry", "Fähre", "water_vehicle", "", "side big f:0.75"],
  // furniture: seats
  ["chair", "Stuhl", "seat", "", ""],
  ["armchair", "Sessel", "seat", "", ""],
  ["sofa", "Sofa", "seat", "", ""],
  ["stool", "Hocker", "seat", "", ""],
  ["bench", "Bank", "seat", "", ""],
  ["rocking_chair", "Schaukelstuhl", "seat", "", "side f:0.85", "rocking chair"],
  ["high_chair", "Hochstuhl", "seat", "", "f:0.8", "high chair"],
  ["deckchair", "Liegestuhl", "seat", "", "side f:0.75"],
  // furniture: tables
  ["table", "Tisch", "table_like", "", ""],
  ["desk", "Schreibtisch", "table_like", "", ""],
  ["coffee_table", "Couchtisch", "table_like", "", "f:0.9", "coffee table"],
  ["picnic_table", "Picknicktisch", "table_like", "", "f:0.9", "picnic table"],
  ["bedside_table", "Nachttisch", "table_like", "", "f:0.85", "bedside table"],
  ["dressing_table", "Frisiertisch", "table_like", "", "f:0.7", "dressing table"],
  // furniture: storage
  ["wardrobe", "Kleiderschrank", "storage", "", "big"],
  ["shelf", "Regal", "storage", "", ""],
  ["bookcase", "Bücherregal", "storage", "", "big"],
  ["chest_of_drawers", "Kommode", "storage", "", "f:0.85", "chest of drawers"],
  ["cupboard", "Schrank", "storage", "", "f:0.9"],
  ["toy_chest", "Spielzeugkiste", "storage", "", "f:0.8", "toy chest"],
  // tools: kitchen
  ["spoon", "Löffel", "kitchen_tool", "", ""],
  ["fork", "Gabel", "kitchen_tool", "", ""],
  ["knife", "Messer", "kitchen_tool", "", "side"],
  ["frying_pan", "Pfanne", "kitchen_tool", "", "side", "frying pan"],
  ["pot", "Topf", "kitchen_tool", "", ""],
  ["whisk", "Schneebesen", "kitchen_tool", "", "f:0.9"],
  ["ladle", "Schöpfkelle", "kitchen_tool", "", "f:0.9"],
  ["rolling_pin", "Nudelholz", "kitchen_tool", "", "f:0.9", "rolling pin"],
  ["grater", "Reibe", "kitchen_tool", "", "f:0.9"],
  ["kettle", "Wasserkocher", "kitchen_tool", "", "side f:0.9"],
  ["colander", "Sieb", "kitchen_tool", "", "f:0.9"],
  ["spatula", "Pfannenwender", "kitchen_tool", "", "f:0.9"],
  // tools: garden
  ["spade", "Spaten", "garden_tool", "", ""],
  ["rake", "Rechen", "garden_tool", "", ""],
  ["watering_can", "Gießkanne", "garden_tool", "", "side", "watering can"],
  ["wheelbarrow", "Schubkarre", "garden_tool", "", "side"],
  ["hose", "Gartenschlauch", "garden_tool", "", "side"],
  ["shears", "Gartenschere", "garden_tool", "", "f:0.75"],
  ["lawnmower", "Rasenmäher", "garden_tool", "", "side f:0.9"],
  // tools: workshop
  ["hammer", "Hammer", "workshop_tool", "", ""],
  ["saw", "Säge", "workshop_tool", "", "side"],
  ["screwdriver", "Schraubenzieher", "workshop_tool", "", ""],
  ["pliers", "Zange", "workshop_tool", "", ""],
  ["wrench", "Schraubenschlüssel", "workshop_tool", "", ""],
  ["drill", "Bohrmaschine", "workshop_tool", "", "side"],
  ["axe", "Axt", "workshop_tool", "", ""],
  ["tape_measure", "Maßband", "workshop_tool", "", "f:0.8", "tape measure"],
  ["scissors", "Schere", "workshop_tool", "", ""],
  // clothing
  ["tshirt", "T-Shirt", "garment", "", "", "t-shirt"],
  ["jumper", "Pullover", "garment", "", ""],
  ["dress", "Kleid", "garment", "", ""],
  ["trousers", "Hose", "garment", "", ""],
  ["shorts", "Shorts", "garment", "", ""],
  ["skirt", "Rock", "garment", "", ""],
  ["jacket", "Jacke", "garment", "", ""],
  ["coat", "Mantel", "garment", "", ""],
  ["hat", "Hut", "garment", "", ""],
  ["cap", "Kappe", "garment", "", "side"],
  ["scarf", "Schal", "garment", "", ""],
  ["glove", "Handschuh", "garment", "", "side"],
  ["sock", "Socke", "garment", "", "side"],
  ["shoe", "Schuh", "footwear", "", "side"],
  ["boot", "Stiefel", "footwear", "", "side"],
  ["sandal", "Sandale", "footwear", "", "side"],
  ["slipper", "Hausschuh", "footwear", "", "side"],
  ["trainer", "Turnschuh", "footwear", "", "side"],
  ["flip_flop", "Flipflop", "footwear", "", "side f:0.85", "flip-flop"],
  // instruments
  ["guitar", "Gitarre", "string_instrument", "", "side"],
  ["violin", "Geige", "string_instrument", "", "side"],
  ["harp", "Harfe", "string_instrument", "", "side f:0.85"],
  ["cello", "Cello", "string_instrument", "", "f:0.8"],
  ["piano", "Klavier", "string_instrument", "", "big"],
  ["ukulele", "Ukulele", "string_instrument", "", "f:0.7"],
  ["trumpet", "Trompete", "wind_instrument", "", "side"],
  ["flute", "Flöte", "wind_instrument", "", "side"],
  ["saxophone", "Saxophon", "wind_instrument", "", "side f:0.8"],
  ["recorder", "Blockflöte", "wind_instrument", "", "f:0.9"],
  ["harmonica", "Mundharmonika", "wind_instrument", "", "f:0.8"],
  ["drum", "Trommel", "percussion", "", ""],
  ["xylophone", "Xylophon", "percussion", "", ""],
  ["tambourine", "Tamburin", "percussion", "", "f:0.85"],
  ["maraca", "Maraca", "percussion", "", "f:0.8"],
  ["cymbal", "Becken", "percussion", "", "f:0.8"],
  // plants: flowers
  ["rose", "Rose", "flower", "red", "fix"],
  ["tulip", "Tulpe", "flower", "", ""],
  ["sunflower", "Sonnenblume", "flower", "yellow", "fix rot:12"],
  ["daisy", "Gänseblümchen", "flower", "", "rot:6"],
  ["dandelion", "Löwenzahn", "flower", "", "f:0.9"],
  ["poppy", "Mohn", "flower", "", "rot:4 f:0.8"],
  ["lily", "Lilie", "flower", "", "f:0.9"],
  ["orchid", "Orchidee", "flower", "", "f:0.65"],
  // plants: trees (recolourable, but the artwork has a natural green)
  ["pine_tree", "Kiefer", "tree", "green", "", "pine tree"],
  ["palm_tree", "Palme", "tree", "green", "", "palm tree"],
  ["oak_tree", "Eiche", "tree", "green", "", "oak tree"],
  ["christmas_tree", "Weihnachtsbaum", "tree", "green", "", "Christmas tree"],
  ["apple_tree", "Apfelbaum", "tree", "green", "f:0.9", "apple tree"],
  ["birch_tree", "Birke", "tree", "", "f:0.75", "birch tree"],
  ["willow", "Weide", "tree", "", "f:0.65"],
];

// ---- facts --------------------------------------------------------------------------------------------------------------

const RELATION_ROWS: [id: string, subject: string, object: string, world: "open" | "closed"][] = [
  ["lives_in", "animal", "habitat", "closed"],
  ["can", "thing", "ability", "closed"],
  ["eaten", "food", "preparation", "open"],
  ["found_in", "thing", "place", "closed"],
  ["made_of", "tool", "material", "open"],
];

/** Pictogram ids that belong (via closure) to a concept. */
const PARENT: Record<string, string> = Object.fromEntries(CONCEPT_ROWS.map((c) => [c[0], c[2]]));
function membersOf(concept: string): string[] {
  return PICTO_ROWS.filter((p) => {
    for (let c = p[2]; c; c = PARENT[c]) if (c === concept) return true;
    return false;
  }).map((p) => p[0]);
}

const words = (s: string): string[] => s.split(" ");

/** Stated-true lists per relation object. Contested / explicit-false facts are added in `build()`. */
const TRUE_FACTS: Record<string, Record<string, string[]>> = {
  lives_in: {
    water: words("goldfish shark trout pufferfish seahorse swordfish dolphin whale duck swan penguin"),
    land: [...membersOf("mammal").filter((id) => id !== "dolphin" && id !== "whale"), ...words("chicken penguin owl eagle parrot robin ant spider snail worm grasshopper caterpillar ladybird")],
    air: words("duck swan owl eagle parrot robin flamingo bee butterfly ladybird"),
  },
  can: {
    flying: words("aeroplane helicopter hot_air_balloon rocket glider airship bee butterfly ladybird owl eagle parrot robin flamingo swan duck"),
    swimming: words("goldfish shark trout pufferfish seahorse swordfish dolphin whale duck swan penguin dog elephant bear"),
    rolling: [...words("car bus bicycle train tractor fire_engine motorbike truck scooter tram ambulance school_bus taxi police_car van jeep wheelbarrow"), ...words("apple orange_fruit watermelon coconut")],
    cutting: words("knife saw axe shears scissors lawnmower grater pliers"),
    making_music: membersOf("instrument"),
  },
  found_in: {
    kitchen: [...membersOf("kitchen_tool"), ...membersOf("baked_good"), ...words("apple banana tomato carrot potato onion")],
    garden: [...membersOf("garden_tool"), ...membersOf("flower"), ...membersOf("tree"), ...membersOf("bug"), ...words("bench deckchair")],
    street: [...membersOf("land_vehicle"), ...words("bench lawnmower")],
    bedroom: words("wardrobe chest_of_drawers toy_chest slipper shelf bookcase rocking_chair armchair tshirt sock jumper bedside_table dressing_table"),
    farm: words("cow pig sheep horse goat donkey chicken duck tractor wheelbarrow"),
    zoo: words("lion elephant giraffe monkey bear panda koala dolphin penguin flamingo"),
  },
  eaten: {
    raw: [...membersOf("fruit"), ...words("tomato carrot cucumber lettuce pepper mushroom")],
    cooked: words("potato broccoli corn pumpkin carrot onion mushroom garlic pepper tomato apple"),
    baked: [...membersOf("baked_good"), ...words("potato apple pumpkin")],
  },
  made_of: {
    wood: words("spoon ladle rolling_pin spade rake hammer saw axe wheelbarrow spatula"),
    metal: words("spoon fork knife frying_pan pot whisk ladle grater kettle colander spatula spade rake wheelbarrow shears lawnmower hammer saw screwdriver pliers wrench drill axe tape_measure scissors"),
    plastic: words("spoon spatula kettle colander watering_can hose tape_measure drill scissors lawnmower screwdriver pliers"),
  },
};

/** Extra explicit facts: [pictogram, relation, object, value]. The four "contested" ones are all in closed relations. */
const EXTRA_FACTS: Fact[] = [
  ["shark", "lives_in", "land", false],
  ["dog", "lives_in", "water", false],
  ["snail", "lives_in", "air", false],
  ["penguin", "lives_in", "air", false],
  ["duck", "lives_in", "land", "contested"],
  ["penguin", "can", "flying", false],
  ["snail", "can", "flying", false],
  ["dog", "can", "flying", false],
  ["elephant", "can", "flying", false],
  ["chicken", "can", "flying", "contested"],
  ["cat", "can", "swimming", "contested"],
  ["bicycle", "can", "swimming", false],
  ["hammer", "can", "swimming", false],
  ["snail", "can", "rolling", false],
  ["chair", "can", "rolling", false],
  ["lion", "can", "rolling", false],
  ["pumpkin", "can", "rolling", "contested"],
  ["spoon", "can", "making_music", false],
  ["hammer", "can", "making_music", false],
  ["lion", "found_in", "kitchen", false],
  ["cow", "found_in", "bedroom", false],
  ["whale", "found_in", "street", false],
];

function buildFacts(): Fact[] {
  const facts: Fact[] = [];
  for (const [relation, byObject] of Object.entries(TRUE_FACTS)) {
    for (const [object, ids] of Object.entries(byObject)) {
      for (const id of new Set(ids)) facts.push([id, relation, object, true]);
    }
  }
  // Open-world relations must be complete: state every (subject-domain pictogram x object) pair, false where not true.
  for (const [relation, subject, object] of RELATION_ROWS.filter((r) => r[3] === "open")) {
    const objects = CONCEPT_ROWS.filter((c) => c[2] === object).map((c) => c[0]);
    for (const id of membersOf(subject)) {
      for (const o of objects) if (!TRUE_FACTS[relation][o]?.includes(id)) facts.push([id, relation, o, false]);
    }
  }
  return [...facts, ...EXTRA_FACTS.map((f): Fact => [...f])];
}

// ---- expansion ----------------------------------------------------------------------------------------------------------

function buildPictogram(row: PictoRow): PictogramDef {
  const [, , concept, colours, flags] = row;
  const def: PictogramDef = {
    asset: `${row[0]}.svg`,
    concepts: [concept],
    natural_colours: colours === "" ? [] : words(colours),
    recolourable: true,
    rotation_order: 1,
    mirror_axes: 1,
    familiarity: 0.95,
  };
  for (const flag of flags === "" ? [] : words(flags)) {
    if (flag === "fix") def.recolourable = false;
    else if (flag === "side") def.mirror_axes = 0;
    else if (flag === "big") def.repeatable = false;
    else if (flag.startsWith("rot:")) def.rotation_order = def.mirror_axes = flag === "rot:inf" ? "inf" : Number(flag.slice(4));
    else if (flag.startsWith("f:")) def.familiarity = Number(flag.slice(2));
    else throw new Error(`reference dictionary: unknown flag ${flag} on ${row[0]}`);
  }
  return def;
}

function buildConcepts(): Record<string, ConceptDef> {
  const concepts: Record<string, ConceptDef> = {};
  const siblings: Record<string, string[]> = {};
  for (const [id, level, parent] of CONCEPT_ROWS) {
    concepts[id] = { level, parents: parent === "" ? [] : [parent] };
    (siblings[parent] ??= []).push(id);
  }
  // Children of one parent are mutually disjoint; the roots (children of "") are disjoint as well.
  for (const group of Object.values(siblings)) {
    for (const id of group) if (group.length > 1) concepts[id].disjoint = group.filter((o) => o !== id);
  }
  return concepts;
}

function build(): Dictionary {
  const colours: Record<string, ColourDef> = {};
  for (const [id, hex, family, en, de] of COLOUR_ROWS) colours[id] = { hex, family, name: { en, de } };

  const shapes: Record<string, ShapeDef> = {};
  for (const [id, sides, rotation_order, mirror_axes] of SHAPE_ROWS) shapes[id] = { outline: `builtin:${id}`, sides, rotation_order, mirror_axes };

  const pictograms: Record<string, PictogramDef> = {};
  const en: Record<string, string> = {};
  const de: Record<string, string> = {};
  for (const row of PICTO_ROWS) {
    pictograms[row[0]] = buildPictogram(row);
    en[row[0]] = row[5] ?? row[0].replace(/_/g, " ");
    de[row[0]] = row[1];
  }
  for (const [id, , , cen, cde] of CONCEPT_ROWS) {
    en[id] = cen;
    de[id] = cde;
  }
  for (const [id, , , , sen, sde] of SHAPE_ROWS) {
    en[id] = sen;
    de[id] = sde;
  }

  const relations: Record<string, RelationDef> = {};
  for (const [id, subject, object, world] of RELATION_ROWS) relations[id] = { subject, object, world };

  return {
    meta: { id: "reference", version: "1.0.0", schema_version: "1", locales: ["en", "de"], default_locale: "en" },
    colours,
    shapes,
    pictograms,
    concepts: buildConcepts(),
    relations,
    facts: buildFacts(),
    templates: { pair: { slots: [[0.05, 0.25, 0.4, 0.5], [0.55, 0.25, 0.4, 0.5]] } },
    labels: { en, de },
  };
}

/** A fresh, independent copy of the reference dictionary (callers may mutate it freely). */
export function referenceDictionary(): Dictionary {
  return build();
}
