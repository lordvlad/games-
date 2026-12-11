import { getLang, t } from "../core/i18n";
import { store, useStore } from "../core/store";
import { sound } from "../core/sound";
import { Icon } from "./Icon";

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

/** Toggles between English and German. `float` pins it to the top right on screens without a header. */
export function LangButton({ float = false }: { float?: boolean }) {
  useStore();
  const lang = getLang();
  return (
    <button class={`btn round lang ${float ? "float" : ""}`} aria-label={t("language")} title={t("language")} onClick={() => store.setLang(lang === "de" ? "en" : "de")}>
      {lang === "de" ? "DE" : "EN"}
    </button>
  );
}
