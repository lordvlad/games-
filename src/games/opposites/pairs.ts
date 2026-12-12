import type { Lang } from "../../core/i18n";
import type { Pos } from "../words/vocab";

/**
 * Antonym pairs per language, part of speech and tier. Tiers match the word-search vocabulary (words/vocab.ts):
 *   2  ages 6-9    everyday opposites of early school
 *   3  ages 10-15  richer words, nouns like "success / failure"
 *   4  16+         abstract and literary words
 * Tier 1 (ages 3-5) does not exist: the game needs reading and is hidden from the youngest band.
 * `a` also holds adverbs and prepositions (up / down, always / never). Both words of a pair work as the prompt.
 * Letters are a-z plus ä ö ü ß; German nouns keep their capital because the words are shown as written, never upper-cased.
 * Every word occurs in exactly one pair, so a prompt has one right answer; see `RELATED` for the rest of the ambiguity.
 */
export interface Pair {
  a: string;
  b: string;
  pos: Pos;
  tier: number;
}

/** The tier of the first line of every list. */
export const FIRST_TIER = 2;

type Table = Record<Pos, string[]>; // index 0 = FIRST_TIER

const en: Table = {
  a: [
    "hot/cold big/small happy/sad fast/slow new/old long/short wet/dry soft/hard heavy/light loud/quiet full/empty clean/dirty dark/bright rich/poor strong/weak thick/thin wide/narrow deep/shallow sweet/sour early/late near/far easy/difficult up/down in/out always/never left/right good/bad high/low kind/mean cheap/expensive awake/asleep alive/dead same/different healthy/sick before/after above/below safe/dangerous smooth/rough true/false",
    "generous/stingy ancient/modern brave/cowardly polite/rude humble/arrogant calm/nervous fragile/sturdy loose/tight sharp/blunt cheerful/gloomy wise/foolish gentle/harsh optimistic/pessimistic cautious/reckless rare/common public/private major/minor complex/simple vivid/dull flexible/rigid innocent/guilty wild/tame fresh/stale tidy/messy steep/flat straight/crooked huge/tiny freezing/boiling correct/wrong visible/hidden",
    "ephemeral/permanent benevolent/malevolent frugal/lavish candid/guarded tranquil/turbulent meticulous/sloppy eloquent/inarticulate vague/precise explicit/implicit audacious/timid diligent/indolent verbose/concise lethargic/energetic hostile/amicable superficial/profound transparent/opaque abundant/scarce ardent/apathetic artificial/genuine mundane/extraordinary pragmatic/idealistic reluctant/eager jovial/morose tentative/decisive trivial/significant volatile/stable hasty/deliberate lenient/strict robust/frail abstract/concrete fertile/barren futile/worthwhile sporadic/constant gradual/abrupt inferior/superior proficient/inept overt/covert",
  ],
  n: [
    "day/night boy/girl mother/father brother/sister king/queen friend/enemy summer/winter beginning/end question/answer north/south east/west peace/war top/bottom front/back life/death",
    "hero/villain success/failure victory/defeat entrance/exit pride/shame courage/cowardice wealth/poverty noise/silence guest/host profit/loss majority/minority arrival/departure compliment/insult truth/lie ancestor/descendant",
    "virtue/vice optimist/pessimist novice/expert zenith/nadir predator/prey cause/effect surplus/deficit ignorance/knowledge supply/demand theory/practice asset/liability growth/decline ascent/descent benefit/drawback fiction/fact solitude/company",
  ],
  v: [
    "open/close win/lose buy/sell push/pull laugh/cry come/go give/take remember/forget love/hate start/stop find/hide wake/sleep whisper/shout catch/throw enter/leave",
    "arrive/depart accept/refuse increase/decrease include/exclude attack/defend build/destroy lend/borrow save/spend float/sink rise/fall gather/scatter tighten/loosen succeed/fail advance/retreat grow/shrink inhale/exhale praise/criticize appear/vanish",
    "conceal/reveal approve/reject expand/contract commend/condemn construct/demolish ascend/descend amplify/diminish assemble/dismantle indulge/abstain cooperate/compete advocate/oppose admire/despise provoke/pacify exaggerate/understate emerge/submerge",
  ],
};

const de: Table = {
  a: [
    "heiß/kalt groß/klein fröhlich/traurig schnell/langsam neu/alt lang/kurz nass/trocken weich/hart schwer/leicht laut/leise voll/leer sauber/schmutzig dunkel/hell reich/arm stark/schwach dick/dünn breit/schmal tief/flach süß/sauer früh/spät nah/fern oben/unten drinnen/draußen immer/nie links/rechts gut/schlecht hoch/niedrig nett/gemein billig/teuer lebendig/tot richtig/falsch gleich/verschieden gesund/krank vorher/nachher hungrig/satt sicher/gefährlich glatt/rau eckig/rund schön/hässlich fleißig/faul offen/geschlossen",
    "großzügig/geizig altmodisch/modern mutig/feige höflich/frech bescheiden/eingebildet ruhig/nervös zerbrechlich/stabil locker/fest scharf/stumpf heiter/düster klug/dumm sanft/grob optimistisch/pessimistisch vorsichtig/leichtsinnig selten/häufig öffentlich/privat kompliziert/einfach lebhaft/träge wild/zahm frisch/verdorben ordentlich/schlampig steil/eben gerade/krumm riesig/winzig sichtbar/verborgen unschuldig/schuldig sparsam/verschwenderisch eng/weit gesellig/zurückgezogen wichtig/nebensächlich ehrlich/verlogen künstlich/echt durchsichtig/undurchsichtig",
    "vergänglich/dauerhaft wohlwollend/böswillig genügsam/anspruchsvoll offenherzig/verschlossen gelassen/aufgebracht sorgfältig/nachlässig redegewandt/wortkarg vage/präzise ausdrücklich/stillschweigend wagemutig/zaghaft emsig/untätig weitschweifig/knapp feindselig/freundlich oberflächlich/tiefgründig reichlich/spärlich leidenschaftlich/gleichgültig alltäglich/außergewöhnlich pragmatisch/idealistisch widerwillig/bereitwillig zögerlich/entschlossen belanglos/bedeutsam sprunghaft/stetig übereilt/besonnen nachsichtig/streng robust/empfindlich abstrakt/konkret fruchtbar/karg allmählich/plötzlich minderwertig/hochwertig barmherzig/grausam lethargisch/energisch",
  ],
  n: [
    "Tag/Nacht Junge/Mädchen Mutter/Vater Bruder/Schwester König/Königin Mann/Frau Freund/Feind Sommer/Winter Anfang/Ende Frage/Antwort Norden/Süden Osten/Westen Leben/Tod Frieden/Krieg Berg/Tal Himmel/Erde",
    "Held/Schurke Sieg/Niederlage Erfolg/Versagen Eingang/Ausgang Stolz/Scham Mut/Angst Reichtum/Armut Lärm/Stille Gast/Gastgeber Gewinn/Verlust Mehrheit/Minderheit Ankunft/Abfahrt Wahrheit/Lüge Vorfahre/Nachkomme Lob/Tadel Hitze/Kälte Ebbe/Flut Vorteil/Nachteil Freude/Trauer Gesundheit/Krankheit",
    "Tugend/Laster Optimist/Pessimist Anfänger/Experte Höhepunkt/Tiefpunkt Raubtier/Beutetier Ursache/Wirkung Überschuss/Mangel Unwissenheit/Wissen Angebot/Nachfrage Theorie/Praxis Vermögen/Schulden Wachstum/Rückgang Aufstieg/Abstieg Fiktion/Tatsache Einsamkeit/Gemeinschaft Segen/Fluch",
  ],
  v: [
    "öffnen/schließen gewinnen/verlieren kaufen/verkaufen schieben/ziehen lachen/weinen kommen/gehen geben/nehmen suchen/finden lieben/hassen anfangen/aufhören aufwachen/einschlafen einsteigen/aussteigen anziehen/ausziehen fragen/antworten werfen/fangen flüstern/schreien",
    "ankommen/abfahren annehmen/ablehnen zunehmen/abnehmen einschließen/ausschließen angreifen/verteidigen bauen/zerstören sparen/ausgeben steigen/sinken sammeln/verteilen gelingen/misslingen wachsen/schrumpfen verbinden/trennen loben/tadeln einatmen/ausatmen erscheinen/verschwinden erlauben/verbieten zustimmen/widersprechen heben/senken einschalten/ausschalten verstecken/zeigen",
    "verbergen/enthüllen unterstützen/behindern errichten/abreißen verstärken/abschwächen zusammenbauen/zerlegen verzichten/beanspruchen kooperieren/konkurrieren aufwiegeln/beschwichtigen übertreiben/untertreiben aufsteigen/absteigen belohnen/bestrafen bejahen/verneinen aufblühen/verwelken bewundern/verachten erhöhen/verringern",
  ],
};

/**
 * Words that must never meet in one question: near-synonyms of the prompt (they are wrong answers but read like right ones),
 * second-best opposites ("cool" for "hot") and the neighbours of the answer. Each line is one meaning field; two words of a line
 * are never prompt and distractor, nor answer and distractor. Only words of the pair lists belong here.
 */
const enRelated = [
  "hot cold freezing boiling summer winter",
  "big small huge tiny major minor trivial significant superficial profound mundane extraordinary majority minority",
  "new old fresh stale modern ancient",
  "fast slow gradual abrupt hasty deliberate lethargic energetic",
  "brave cowardly cautious reckless audacious timid courage cowardice hasty deliberate tentative decisive nervous calm wise foolish reluctant eager hero villain",
  "happy sad laugh cry cheerful gloomy optimistic pessimistic jovial morose optimist pessimist idealistic pragmatic up down",
  "good bad kind mean benevolent malevolent gentle harsh polite rude hostile amicable friend enemy hero villain lenient strict compliment insult praise criticize commend condemn admire despise virtue vice inferior superior generous stingy love hate approve reject advocate oppose innocent guilty cold hot",
  "soft hard gentle harsh smooth rough lenient strict flexible rigid",
  "easy difficult hard complex simple",
  "heavy light strong weak fragile sturdy robust frail healthy sick inferior superior flexible rigid",
  "dark bright light vivid dull sharp blunt cheerful gloomy day night",
  "visible hidden transparent opaque covert overt conceal reveal public private candid guarded explicit implicit vague precise",
  "rich poor cheap expensive wealth poverty frugal lavish generous stingy asset liability profit loss surplus deficit kind mean benefit drawback supply demand",
  "give take buy sell lend borrow save spend accept refuse indulge abstain supply demand",
  "win lose victory defeat success failure succeed fail profit loss find remember forget",
  "true false correct wrong right left truth lie genuine artificial fiction fact good bad",
  "clean dirty tidy messy meticulous sloppy",
  "loud quiet noise silence calm nervous tranquil turbulent wild tame whisper shout soft cry peace solitude company",
  "up down high low above below rise fall ascend descend ascent descent zenith nadir top bottom float sink superior inferior emerge submerge appear vanish",
  "early late before after beginning end start stop open close life death",
  "in out enter leave arrive depart arrival departure entrance exit come go emerge submerge appear vanish include exclude advance retreat inhale exhale",
  "increase decrease grow shrink expand contract amplify diminish growth decline rise fall ascent descent exaggerate understate",
  "build destroy construct demolish assemble dismantle gather scatter",
  "conceal reveal hide find appear vanish emerge submerge",
  "approve reject accept refuse advocate oppose",
  "attack defend advance retreat peace war friend enemy provoke pacify cooperate compete oppose advocate criticize condemn",
  "provoke pacify cooperate compete peace war",
  "wake sleep awake asleep alive dead life death rise",
  "wise foolish ignorance knowledge novice expert proficient inept bright dull sharp inferior superior",
  "reluctant eager ardent apathetic lethargic energetic diligent indolent meticulous sloppy",
  "pride shame humble arrogant",
  "idealistic pragmatic abstract concrete theory practice",
  "sporadic constant volatile stable permanent ephemeral long short always never",
  "fertile barren futile worthwhile",
  "rare common abundant scarce mundane extraordinary full empty majority minority same different always never sporadic constant",
  "loose tight tighten loosen wide narrow thick thin",
  "deep shallow superficial profound trivial significant",
  "verbose concise eloquent inarticulate long short vague precise",
  "smooth rough flat steep gradual abrupt",
  "boy girl mother father brother sister king queen",
  "near far close open",
  "long short high low",
  "sweet sour fresh stale",
  "safe dangerous cautious reckless volatile stable",
  "beginning end life death",
];

const deRelated = [
  "heiß kalt Hitze Kälte Sommer Winter",
  "groß klein riesig winzig wichtig nebensächlich belanglos bedeutsam lang kurz hoch niedrig breit schmal weit eng alltäglich außergewöhnlich",
  "neu alt frisch verdorben altmodisch modern sauer",
  "schnell langsam allmählich plötzlich übereilt besonnen sprunghaft stetig träge lethargisch",
  "mutig feige vorsichtig leichtsinnig wagemutig zaghaft Mut Angst zögerlich entschlossen übereilt besonnen sorgfältig nachlässig widerwillig bereitwillig energisch lethargisch sicher gefährlich Held",
  "fröhlich traurig lachen weinen heiter düster optimistisch pessimistisch Freude Trauer Optimist Pessimist",
  "gut schlecht nett gemein schön hässlich höflich frech sanft grob freundlich feindselig Freund Feind Held Schurke Lob Tadel loben tadeln Tugend Laster wohlwollend böswillig barmherzig grausam nachsichtig streng minderwertig hochwertig Segen Fluch großzügig geizig süß verdorben belohnen bestrafen bewundern verachten lieben hassen Vorteil Nachteil",
  "gesund krank gut schlecht richtig falsch Gesundheit Krankheit",
  "weich hart sanft grob rau glatt streng nachsichtig scharf stumpf",
  "weich hart locker fest zerbrechlich stabil dauerhaft vergänglich",
  "schwer leicht kompliziert einfach stark schwach zerbrechlich stabil robust empfindlich gesund krank",
  "dunkel hell heiter düster Tag Nacht",
  "sichtbar verborgen durchsichtig undurchsichtig verbergen enthüllen verstecken zeigen öffentlich privat",
  "reich arm Reichtum Armut großzügig geizig sparsam verschwenderisch genügsam anspruchsvoll Vermögen Schulden Gewinn Verlust Überschuss Mangel reichlich spärlich karg",
  "billig teuer minderwertig hochwertig hoch niedrig",
  "geben nehmen kaufen verkaufen sparen ausgeben annehmen ablehnen",
  "gewinnen verlieren Sieg Niederlage Erfolg Versagen gelingen misslingen Gewinn Verlust Vorteil Nachteil",
  "richtig falsch Wahrheit Lüge echt künstlich Fiktion Tatsache links rechts ehrlich verlogen",
  "sauber schmutzig ordentlich schlampig sorgfältig nachlässig",
  "laut leise ruhig nervös Lärm Stille gelassen aufgebracht wild zahm flüstern schreien sanft lebhaft träge sauer besonnen aufwiegeln beschwichtigen",
  "oben unten hoch niedrig steigen sinken heben senken aufsteigen absteigen Aufstieg Abstieg Höhepunkt Tiefpunkt Himmel Erde Berg Tal tief flach Ebbe Flut",
  "früh spät vorher nachher Anfang Ende anfangen aufhören",
  "drinnen draußen einsteigen aussteigen ankommen abfahren Ankunft Abfahrt kommen gehen Eingang Ausgang erscheinen verschwinden einschließen ausschließen",
  "zunehmen abnehmen wachsen schrumpfen erhöhen verringern verstärken abschwächen Wachstum Rückgang",
  "bauen zerstören errichten abreißen zusammenbauen zerlegen",
  "suchen finden verstecken zeigen verbergen enthüllen",
  "erlauben verbieten zustimmen widersprechen bejahen verneinen annehmen ablehnen unterstützen behindern",
  "angreifen verteidigen Frieden Krieg",
  "aufwiegeln beschwichtigen kooperieren konkurrieren Frieden Krieg",
  "aufwachen einschlafen lebendig tot Leben Tod lebhaft träge",
  "klug dumm Unwissenheit Wissen Anfänger Experte",
  "widerwillig bereitwillig leidenschaftlich gleichgültig lethargisch energisch fleißig faul emsig untätig lebhaft träge sorgfältig nachlässig oberflächlich tiefgründig ordentlich schlampig",
  "Stolz Scham bescheiden eingebildet genügsam anspruchsvoll",
  "pragmatisch idealistisch abstrakt konkret Theorie Praxis",
  "sprunghaft stetig vergänglich dauerhaft immer nie",
  "fruchtbar karg nass trocken",
  "selten häufig reichlich spärlich alltäglich außergewöhnlich voll leer satt hungrig Mehrheit Minderheit Überschuss Mangel karg fruchtbar knapp immer nie",
  "locker fest eng weit breit schmal dick dünn nah fern",
  "tief flach oberflächlich tiefgründig steil eben glatt rau",
  "redegewandt wortkarg weitschweifig knapp lang kurz vage präzise ausdrücklich stillschweigend",
  "Vorteil Nachteil Segen Fluch",
  "offen geschlossen öffnen schließen offenherzig verschlossen öffentlich privat einschließen ausschließen",
  "einschalten ausschalten verbinden trennen einatmen ausatmen",
  "Junge Mädchen Mutter Vater Bruder Schwester König Königin Mann Frau",
  "Frage Antwort fragen antworten",
  "Einsamkeit Gemeinschaft gesellig zurückgezogen",
  "süß sauer scharf",
  "scharf stumpf weich hart",
  "gerade krumm eckig rund eben steil",
  "schieben ziehen anziehen ausziehen",
];

export interface Entry {
  /** The word as shown. */
  w: string;
  /** The word it is the opposite of. */
  other: string;
  pos: Pos;
  tier: number;
  /** Index into `pairs(lang)`. */
  pair: number;
}

function parse(t: Table): Pair[] {
  return (["a", "n", "v"] as const).flatMap(pos =>
    t[pos].flatMap((line, i) =>
      line.split(" ").map(tok => {
        const [a, b] = tok.split("/");
        return { a, b, pos, tier: i + FIRST_TIER };
      }),
    ),
  );
}

const cache: Partial<Record<Lang, Pair[]>> = {};
export const pairs = (lang: Lang): Pair[] => (cache[lang] ??= parse(lang === "de" ? de : en));

const entryCache: Partial<Record<Lang, Entry[]>> = {};
/** Every word as a prompt: two entries per pair. */
export const entries = (lang: Lang): Entry[] =>
  (entryCache[lang] ??= pairs(lang).flatMap((p, pair) => [
    { w: p.a, other: p.b, pos: p.pos, tier: p.tier, pair },
    { w: p.b, other: p.a, pos: p.pos, tier: p.tier, pair },
  ]));

const relatedCache: Partial<Record<Lang, Map<string, Set<string>>>> = {};
/** For every word, the words that may not share a question with it, itself and its pair partner included. */
export function related(lang: Lang): Map<string, Set<string>> {
  const cached = relatedCache[lang];
  if (cached) return cached;
  const map = new Map<string, Set<string>>();
  const link = (x: string, y: string) => {
    let s = map.get(x);
    if (!s) map.set(x, (s = new Set()));
    s.add(y);
  };
  for (const e of entries(lang)) {
    link(e.w, e.w);
    link(e.w, e.other);
  }
  for (const line of lang === "de" ? deRelated : enRelated) {
    const words = line.split(" ");
    for (const x of words) for (const y of words) link(x, y);
  }
  return (relatedCache[lang] = map);
}

/** The related-word lines, for tests that every word in them exists. */
export const relatedLines = (lang: Lang): string[] => (lang === "de" ? deRelated : enRelated);
