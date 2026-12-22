/**
 * Built-in words for explanations and descriptions (English and German). Everything dictionary specific (names of pictograms,
 * concepts, colours) comes from the dictionary's labels, never from here.
 */
import type { Dictionary } from "./types";
import { colourName, labelOf } from "./index-dict";

type Table = Record<string, Record<string, string>>;

export const WORDS: Table = {
  en: {
    small: "small",
    medium: "medium-sized",
    large: "large",
    solid: "solid",
    outline: "outlined",
    striped: "striped",
    none: "plain",
    even: "even",
    odd: "odd",
    even_number: "an even number",
    odd_number: "an odd number",
    sides: "sides",
    elements: "items",
    colour: "colour",
    shape: "shape",
    size: "size",
    fill: "fill",
    turn: "turn",
    mirror: "mirror image",
    degrees: "turned {n} degrees",
    swatch: "colour swatch",
    row: "row",
    scatter: "scattered",
    ring: "ring",
    grid: "grid",
    nested: "nested",
    overlap: "overlapping",
    linked: "linked",
    split: "split",
    single: "single",
    of: "of",
    and: "and",
    with: "with",
    in: "in",
    left: "left-handed",
    right: "right-handed",
    count: "number",
    item: "item",
    items: "items",
    word_one: "word",
    words: "words",
    words_of: "words",
  },
  de: {
    small: "klein",
    medium: "mittelgroß",
    large: "groß",
    solid: "gefüllt",
    outline: "umrandet",
    striped: "gestreift",
    none: "schlicht",
    even: "gerade",
    odd: "ungerade",
    even_number: "eine gerade Anzahl",
    odd_number: "eine ungerade Anzahl",
    sides: "Ecken",
    elements: "Bildern",
    colour: "Farbe",
    shape: "Form",
    size: "Größe",
    fill: "Füllung",
    turn: "Drehung",
    mirror: "Spiegelbild",
    degrees: "um {n} Grad gedreht",
    swatch: "Farbfeld",
    row: "Reihe",
    scatter: "verstreut",
    ring: "Kreis",
    grid: "Raster",
    nested: "ineinander",
    overlap: "überlappend",
    linked: "verbunden",
    split: "geteilt",
    single: "einzeln",
    of: "von",
    and: "und",
    with: "mit",
    in: "in",
    left: "linkshändig",
    right: "rechtshändig",
    count: "Anzahl",
    item: "Stück",
    items: "Stück",
    word_one: "Wort",
    words: "Wörter",
    words_of: "Wörtern",
  },
};

export function word(locale: string, key: string, vars?: Record<string, string | number>): string {
  const t = WORDS[locale]?.[key] ?? WORDS.en?.[key] ?? key;
  return vars ? t.replace(/\{(\w+)\}/g, (_, n: string) => String(vars[n] ?? "")) : t;
}

/** Display name of a glyph, concept, colour or object id. */
export function nameOf(dict: Dictionary, id: string, locale: string): string {
  if (dict.colours?.[id]) return colourName(dict, id, locale);
  return labelOf(dict, id, locale);
}
