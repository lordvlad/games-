import { levelOf } from "../core/adaptive";
import { t } from "../core/i18n";
import { gamesFor } from "../games/registry";
import type { Profile } from "../core/types";
import { LangButton, LevelPips, SoundButton, StarCount } from "./Chrome";
import { go } from "./hooks";
import { Icon } from "./Icon";
import { Donate } from "./Donate";
import { Avatar } from "./Profiles";

const isApp = !!(window as any).AndroidBridge;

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
        <SoundButton />
      </header>

      <div class="hero">
        <h1 class="title">{t("app")}</h1>
        <p class="sub">{t("tagline")}</p>
      </div>

      <div class="game-grid">
        {gamesFor(profile.band).map(g => {
          const stats = profile.games[g.id];
          const level = levelOf(stats?.rating ?? g.start[profile.band], g.maxLevel);
          return (
            <button key={g.id} class="game-tile" style={{ background: g.tint }} onClick={() => go(`g/${g.id}`)}>
              <span class="game-icon">{g.icon}</span>
              <span class="game-name">{t(g.name)}</span>
              <span class="game-hint">{t(g.hint)}</span>
              <LevelPips level={level} best={stats?.best ?? level} max={g.maxLevel} />
            </button>
          );
        })}
      </div>

      {!isApp && (
        <a class="btn round corner" href="guide.html" aria-label={t("apk")} title={t("apk")}>
          <Icon name="download" />
        </a>
      )}
      <Donate />
    </section>
  );
}
