import { levelOf } from "../core/adaptive";
import { t } from "../core/i18n";
import { CATEGORIES, categoryOf } from "../games/categories";
import { gamesFor } from "../games/registry";
import type { Profile } from "../core/types";
import { LangButton, SoundButton, StarCount, ThemeButton } from "./Chrome";
import { go } from "./hooks";
import { Avatar } from "./Profiles";

export function Home({ profile, index, onSwitch }: { profile: Profile; index: number; onSwitch: () => void }) {
  return (
    <section class="screen">
      <header class="topbar">
        <button class="btn pill-btn" onClick={onSwitch} aria-label={t("switchPlayer")} title={t("switchPlayer")}>
          <Avatar profile={profile} index={index} size={40} />
          <span class="who">{profile.name}</span>
        </button>
        <span class="spacer" />
        <StarCount stars={profile.stars} />
        <LangButton />
        <ThemeButton />
        <SoundButton />
      </header>

      <div class="hero">
        <h1 class="title">{t("app")}</h1>
        <p class="sub">{t("tagline")}</p>
      </div>

      <div class="game-groups">
        {CATEGORIES.map(cat => {
          const games = gamesFor(profile.band).filter(g => categoryOf(g.id) === cat.id);
          if (!games.length) return null;
          return (
            <section class="game-group" key={cat.id}>
              <h2 class="group-title">{t(cat.title)}</h2>
              <div class="game-grid">
                {games.map(g => {
                  const stats = profile.games[g.id];
                  const level = levelOf(stats?.rating ?? g.start[profile.band], g.maxLevel);
                  return (
                    <button key={g.id} class="game-tile" style={`--tint: ${g.tint}; --tint-dark: ${g.tintDark}`} onClick={() => go(`g/${g.id}`)} title={t(g.hint)}>
                      <span class="game-icon">{g.icon}</span>
                      <span class="game-name">{t(g.name)}</span>
                      <span class="game-level" aria-label={`${t("level")} ${level}`}>{level}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
