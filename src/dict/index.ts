import type { Lang } from "../core/i18n";
import { compile } from "./compile";
import { de } from "./data/de";
import { en } from "./data/en";
import { tagTree } from "./data/tagtree";
import type { Dict } from "./types";

const cache: Partial<Record<Lang, Dict>> = {};

/** The dictionary of a language, compiled on first use (a few milliseconds) and kept. */
export const dict = (lang: Lang): Dict => (cache[lang] ??= compile(lang, lang === "de" ? de : en, { text: tagTree }));

export * from "./pictures";
export * from "./query";
export * from "./relations";
export * from "./types";
