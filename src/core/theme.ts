/** What the player chose: follow the device, or force one look. */
export type ThemeSetting = "system" | "light" | "dark";
/** What is actually shown. */
export type Theme = "light" | "dark";

/** Cycle order of the theme button. */
export const THEME_SETTINGS: ThemeSetting[] = ["system", "light", "dark"];
export const DEFAULT_THEME: ThemeSetting = "system";

/** Top of the page gradient (--bg-1 in styles.css): browser chrome, status bar and Android frame use it. Keep in sync with index.html. */
export const THEME_COLORS: Record<Theme, string> = { light: "#eaf1ff", dark: "#151832" };

/** Anything unknown (saves from before the setting existed, hand-edited storage) means "system". */
export const parseTheme = (v: unknown): ThemeSetting => (v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME);

/** The look to show for a setting and the device's current colour scheme. */
export const resolveTheme = (setting: ThemeSetting, systemDark: boolean): Theme => (setting === "system" ? (systemDark ? "dark" : "light") : setting);

/** Next setting when the button is tapped: system -> light -> dark -> system. */
export const nextTheme = (setting: ThemeSetting): ThemeSetting => THEME_SETTINGS[(THEME_SETTINGS.indexOf(setting) + 1) % THEME_SETTINGS.length];

const system = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
let current: ThemeSetting = DEFAULT_THEME;

function paint(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute?.("data-theme", theme);
  if (root.style) root.style.colorScheme = theme;
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);
  // The Android shell recolours its frame and status bar.
  (globalThis as { AndroidBridge?: { setTheme?: (dark: boolean) => void } }).AndroidBridge?.setTheme?.(theme === "dark");
}

/** Applies a setting to the page; "system" keeps following the device's colour scheme live. */
export function applyTheme(setting: ThemeSetting) {
  current = setting;
  paint(resolveTheme(setting, !!system?.matches));
}

system?.addEventListener("change", () => paint(resolveTheme(current, !!system?.matches)));
