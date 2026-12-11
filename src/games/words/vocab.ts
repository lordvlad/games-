import type { Lang } from "../../core/i18n";

/**
 * Word lists per language, part of speech and tier. Tiers follow reading age, not frequency counts alone:
 *   1  ages 3-5   concrete, picturable, short words a first reader can sound out (emoji shown next to them)
 *   2  ages 6-9   everyday words of early school
 *   3  ages 10-15 richer, longer words
 *   4  16+        abstract and technical words
 * Letters are a-z plus ä ö ü; no ß, so every word survives upper-casing. German nouns are lower case here and shown in capitals.
 */
export type Pos = "n" | "a" | "v";
export interface Word {
  w: string;
  pos: Pos;
  tier: number;
  /** Picture for tier-1 nouns. */
  emoji?: string;
}

type Table = Record<Pos, string[]>; // index 0 = tier 1
const en: Table = {
  n: [
    "cat:🐱 dog:🐶 sun:☀️ cow:🐮 pig:🐷 hen:🐔 fox:🦊 bee:🐝 ant:🐜 bat:🦇 owl:🦉 fish:🐟 frog:🐸 duck:🦆 bird:🐦 cake:🎂 milk:🥛 egg:🥚 hat:🎩 bus:🚌 car:🚗 boat:⛵ moon:🌙 star:⭐ tree:🌳 bed:🛏️ cup:☕ key:🔑 book:📖 ball:⚽ drum:🥁 bear:🐻 lion:🦁 rain:🌧️ snow:❄️ apple:🍎 pear:🍐 bread:🍞 shoe:👟 rose:🌹",
    "garden window kitchen school table chair pillow button ladder basket candle circus rocket mirror camera guitar flower cheese butter banana orange cherry cookie tiger zebra horse sheep mouse snake whale shark clock cloud plant rabbit turtle monkey dragon planet island forest river bridge castle pirate doctor farmer pencil",
    "mountain volcano library museum harbor tunnel captain explorer treasure thunder compass lantern blanket journey kingdom dolphin penguin giraffe pyramid diamond magnet crystal anchor glacier jungle meadow village fortress lagoon canyon",
    "adventure discovery landscape telescope algorithm democracy ecosystem chemistry philosophy orchestra lighthouse carnival horizon paradox universe labyrinth paradigm symphony skeleton trajectory equation satellite peninsula architect synthesis atmosphere",
  ],
  a: [
    "big red hot sad wet new old fat sick cold soft fast slow dark long kind tiny warm blue green dry",
    "happy brave quiet loud funny round sticky sweet fluffy shiny gentle bright sleepy hungry lonely clever silly fancy proud grumpy",
    "curious ancient fragile generous clumsy fearless gloomy hollow humble fierce rugged polite cunning restless delicate vibrant stubborn fragrant mighty",
    "ambiguous resilient meticulous eloquent obscure serene ephemeral tranquil frugal vivid ingenious formidable candid pensive elusive tenacious luminous audacious",
  ],
  v: [
    "run sit eat hop jump sing play swim walk read nap hug cry dig fly mix skip sleep wash draw kick",
    "climb dance laugh paint catch throw build smile drink bounce listen splash shout wander gather tickle hurry cheer whistle",
    "explore whisper squeeze stumble discover imagine balance capture deliver glimmer hesitate navigate protect wonder rescue wriggle trample shimmer",
    "persevere illuminate negotiate elaborate fascinate transform intrigue assemble deduce rejoice ponder evaluate cultivate scrutinize anticipate celebrate harmonize",
  ],
};

const de: Table = {
  n: [
    "katze:🐱 hund:🐶 sonne:☀️ kuh:🐮 huhn:🐔 fuchs:🦊 biene:🐝 eule:🦉 fisch:🐟 ente:🦆 hut:🎩 bus:🚌 auto:🚗 boot:⛵ mond:🌙 stern:⭐ baum:🌳 bett:🛏️ tasse:☕ buch:📖 ball:⚽ bär:🐻 löwe:🦁 regen:🌧️ schnee:❄️ apfel:🍎 birne:🍐 brot:🍞 schuh:👟 hase:🐰 rose:🌹 kuchen:🎂 milch:🥛 frosch:🐸 vogel:🐦 trommel:🥁",
    "garten fenster küche schule tisch stuhl kissen knopf leiter korb kerze zirkus rakete spiegel kamera gitarre blume käse butter banane orange kirsche keks tiger zebra pferd schaf schlange hai uhr wolke pflanze schiff brücke burg pirat arzt bauer insel wald fluss",
    "gebirge vulkan bibliothek museum hafen tunnel kapitän entdecker schatz donner kompass laterne decke reise königreich delfin pinguin giraffe pyramide diamant magnet planet fernglas kristall anker gletscher dschungel wiese dorf festung lagune schlucht",
    "abenteuer landschaft teleskop mathematik demokratie ökosystem chemie logik orchester leuchtturm karneval horizont universum labyrinth skelett geschichte erfindung gleichung satellit halbinsel architekt atmosphäre",
  ],
  a: [
    "rot blau gelb grün nass neu alt dick dünn weich schnell lang lieb arm froh müde stark klein warm trocken dunkel hell leise",
    "lustig mutig laut rund klebrig bunt flauschig schlau glatt hungrig einsam frech brav zahm schlank glänzend ruhig sanft stolz ehrlich",
    "neugierig uralt freundlich furchtlos düster hohl bescheiden listig ruhelos wild zart mächtig duftend stur kühn schüchtern gemütlich lebendig",
    "sorgfältig mehrdeutig flüchtig beharrlich klar kunstvoll gelassen erhaben lebhaft ehrgeizig hartnäckig leuchtend anmutig bedächtig rätselhaft gründlich prächtig wertvoll",
  ],
  v: [
    "laufen sitzen essen hüpfen singen spielen schwimmen lachen weinen malen tanzen rufen sehen gehen schlafen waschen lesen graben fliegen treten",
    "klettern fangen werfen bauen trinken spritzen flüstern warten sammeln kitzeln rennen lächeln klatschen pfeifen jubeln zeichnen springen",
    "erkunden entdecken drücken stolpern retten schützen wandern staunen forschen überlegen bewahren erzählen beobachten schimmern glitzern zögern bewegen",
    "verändern verwandeln erfinden begeistern verhandeln prüfen entwickeln beweisen erforschen bewundern nachdenken feiern erleuchten ergründen vollenden",
  ],
};

function parse(t: Table): Word[] {
  return (["n", "a", "v"] as const).flatMap(pos =>
    t[pos].flatMap((line, i) =>
      line.split(" ").map(tok => {
        const [w, emoji] = tok.split(":");
        return { w, pos, tier: i + 1, ...(emoji ? { emoji } : {}) };
      }),
    ),
  );
}

const cache: Partial<Record<Lang, Word[]>> = {};
export const vocab = (lang: Lang): Word[] => (cache[lang] ??= parse(lang === "de" ? de : en));

/** Letters used to fill the empty cells, weighted roughly like the language so the filler does not stand out. */
export const FILLER: Record<Lang, string> = {
  en: "EEEEEEEEEEEETTTTTTTTTAAAAAAAAOOOOOOOIIIIIIINNNNNNSSSSSSHHHHHHRRRRRRDDDDLLLLCCCUUUMMWWFFGGYYPPBVKJXQZ",
  de: "EEEEEEEEEEEEEEENNNNNNNNNIIIIIIIRRRRRRSSSSSSTTTTTAAAAAHHHHHDDDDUUUULLLLCCCGGGMMMOOOBBWWFFKKZZPPVÄÖÜ",
};
