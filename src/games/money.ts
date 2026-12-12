import type { Lang } from "../core/i18n";

/**
 * Play money. Amounts are whole cents (integers). The currency follows the UI language: dollars for English, euros for German.
 * Prices are not realistic on purpose: the games are about the arithmetic.
 */
const CURRENCY: Record<Lang, { locale: string; code: string }> = { en: { locale: "en-US", code: "USD" }, de: { locale: "de-DE", code: "EUR" } };

export function fmtMoney(cents: number, lang: Lang, decimals = true): string {
  const { locale, code } = CURRENCY[lang];
  return new Intl.NumberFormat(locale, { style: "currency", currency: code, minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 }).format(cents / 100);
}

export const decimalMark = (lang: Lang) => (lang === "de" ? "," : ".");

/** "3,45" or "3.45" -> 345; null when it is not a number. */
export function parseMoney(text: string): number | null {
  const n = Number.parseFloat(text.replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Things to buy: just pictures, so the games need almost no text. */
export const PRODUCTS = [
  "🍎", "🍌", "🍓", "🥕", "🍞", "🧀", "🥛", "🍫", "🍪", "🍦", "🍩", "🧃", "🍕", "🍔", "🍉", "🍇", "🍐", "🍅",
  "🧸", "⚽", "🎈", "📚", "✏️", "🎨", "🚗", "🪁", "🧢", "🧦", "👕", "🎒",
];

export const randInt = (lo: number, hi: number, rng: () => number = Math.random) => lo + Math.floor(rng() * (hi - lo + 1));
