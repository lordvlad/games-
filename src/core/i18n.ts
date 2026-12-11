const en = {
  app: "Brain Train",
  tagline: "Little games for a sharp mind",
  who: "Who is playing?",
  newPlayer: "New player",
  name: "Name",
  age: "Age",
  tiny: "3–5",
  kid: "6–9",
  teen: "10–15",
  adult: "16+",
  save: "Save",
  cancel: "Cancel",
  edit: "Edit players",
  done: "Done",
  del: "Remove player",
  delConfirm: "Tap again to remove",
  back: "Back",
  sound: "Sound",
  switchPlayer: "Switch player",
  restart: "New board",
  next: "Next",
  apk: "Get the Android app",
  donate: "Buy me a coffee",
  kofi: "Support on Ko-fi",
  close: "Close",
  answer: "Answer",
  gate: "For grown-ups: solve this to continue.",
  level: "Level",
  stars: "Stars",
  memory: "Memory",
  memoryHint: "Find all the pairs",
  line: "Line",
  lineHint: "Draw the shape in one stroke",
  showMe: "Show me",
  words: "Words",
  wordLang: "Word language",
  wordsearch: "Word search",
  wordsearchHint: "Find the hidden words",
  ladder: "Number ladder",
  ladderHint: "Tap the numbers in order, fast",
  pairs: "Pairs",
  pairsHint: "Spot the matching pairs, fast",
  card: "Card",
  matched: "Matched",
  firstRun: "Let's set up your first player",
  language: "Language",
};
const de: typeof en = {
  app: "Brain Train",
  tagline: "Kleine Spiele für einen wachen Kopf",
  who: "Wer spielt?",
  newPlayer: "Neuer Spieler",
  name: "Name",
  age: "Alter",
  tiny: "3–5",
  kid: "6–9",
  teen: "10–15",
  adult: "16+",
  save: "Speichern",
  cancel: "Abbrechen",
  edit: "Spieler bearbeiten",
  done: "Fertig",
  del: "Spieler entfernen",
  delConfirm: "Nochmal tippen zum Entfernen",
  back: "Zurück",
  sound: "Ton",
  switchPlayer: "Spieler wechseln",
  restart: "Neues Spiel",
  next: "Weiter",
  apk: "Android-App holen",
  donate: "Spendiere mir einen Kaffee",
  kofi: "Auf Ko-fi unterstützen",
  close: "Schließen",
  answer: "Antwort",
  gate: "Für Erwachsene: Löse die Aufgabe, um fortzufahren.",
  level: "Stufe",
  stars: "Sterne",
  memory: "Memory",
  memoryHint: "Finde alle Paare",
  line: "Linie",
  lineHint: "Zeichne die Figur in einem Zug",
  showMe: "Zeig es mir",
  words: "Wörter",
  wordLang: "Sprache der Wörter",
  wordsearch: "Wortsuche",
  wordsearchHint: "Finde die versteckten Wörter",
  ladder: "Zahlenleiter",
  ladderHint: "Tippe die Zahlen der Reihe nach, schnell",
  pairs: "Paare",
  pairsHint: "Finde die passenden Paare, schnell",
  card: "Karte",
  matched: "Gefunden",
  firstRun: "Legen wir den ersten Spieler an",
  language: "Sprache",
};

export type Key = keyof typeof en;
export type Lang = "en" | "de";
export const LANGS: Lang[] = ["en", "de"];
const tables: Record<Lang, Record<Key, string>> = { en, de };

/** The browser's language, English unless it is German. */
export const detectLang = (): Lang => (((typeof navigator !== "undefined" && navigator.language) || "en").toLowerCase().startsWith("de") ? "de" : "en");

let current: Lang = detectLang();

/** Switches the UI language. Callers re-render (the store does, via its subscribers). */
export function setLang(lang: Lang) {
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}
setLang(current);

export const getLang = () => current;
export const t = (key: Key) => tables[current][key];
