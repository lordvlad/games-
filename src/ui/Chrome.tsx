import { getLang, t, type Key } from "../core/i18n";
import { store, useStore } from "../core/store";
import { sound } from "../core/sound";
import { nextTheme, type ThemeSetting } from "../core/theme";
import { Icon, type IconName } from "./Icon";

export function SoundButton() {
  const on = useStore().sound;
  return (
    <button class="btn round" aria-label={t("sound")} title={t("sound")} aria-pressed={on} onClick={() => { store.setSound(!on); if (!on) sound.tap(); }}>
      <Icon name={on ? "sound" : "mute"} />
    </button>
  );
}

export function StarCount({ stars }: { stars: number }) {
  return (
    <span class="pill star-count" aria-label={t("stars")}>
      <Icon name="star" size={22} />
      <b>{stars}</b>
    </span>
  );
}

/** One dot per level; the current level is emphasised, levels never reached are faint. */
export function LevelPips({ level, best, max }: { level: number; best: number; max: number }) {
  return (
    <span class="pips" role="img" aria-label={`${t("level")} ${level}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} class={i + 1 === level ? "now" : i + 1 <= best ? "done" : ""} />
      ))}
    </span>
  );
}

/** Compact level readout for tight headers: "4/10". */
export function LevelBadge({ level, max }: { level: number; max: number }) {
  return (
    <span class="pill level" role="img" aria-label={`${t("level")} ${level}`}>
      <b>{level}</b>
      <small>/{max}</small>
    </span>
  );
}

const THEME_LABEL = { system: "themeSystem", light: "themeLight", dark: "themeDark" } as const satisfies Record<ThemeSetting, Key>;
const THEME_ICON = { system: "auto", light: "sun", dark: "moon" } as const satisfies Record<ThemeSetting, IconName>;

/** Cycles the colour scheme: automatic (device) -> light -> dark. The icon shows the current setting. */
export function ThemeButton() {
  const theme = useStore().theme;
  return (
    <button class="btn round" aria-label={t(THEME_LABEL[theme])} title={t(THEME_LABEL[theme])} onClick={() => store.setTheme(nextTheme(theme))}>
      <Icon name={THEME_ICON[theme]} />
    </button>
  );
}

/** Language and theme buttons pinned to the top right, for screens without a header. */
export function FloatTools() {
  return (
    <div class="float-tools">
      <ThemeButton />
      <LangButton />
    </div>
  );
}

/** Toggles between English and German. */
export function LangButton() {
  useStore();
  const lang = getLang();
  return (
    <button class="btn round lang" aria-label={t("language")} title={t("language")} onClick={() => store.setLang(lang === "de" ? "en" : "de")}>
      {lang === "de" ? "DE" : "EN"}
    </button>
  );
}
