import { useEffect, useState } from "preact/hooks";
import { levelOf } from "../core/adaptive";
import { t } from "../core/i18n";
import { GAMES } from "../games/registry";
import type { Profile } from "../core/types";
import { LevelPips, SoundButton, StarCount } from "./Chrome";
import { go } from "./hooks";
import { Icon } from "./Icon";
import { Avatar } from "./Profiles";

const isApp = !!(window as any).AndroidBridge;

export function Home({ profile, index, onSwitch }: { profile: Profile; index: number; onSwitch: () => void }) {
  // The APK only exists on the deployed site (or after a local `bun run android`), so probe for it.
  const [apk, setApk] = useState(false);
  useEffect(() => {
    if (!isApp) fetch("games.apk", { method: "HEAD" }).then(r => setApk(r.ok)).catch(() => {});
  }, []);

  return (
    <section class="screen">
      <header class="topbar">
        <button class="btn pill-btn" onClick={onSwitch} aria-label={t("switchPlayer")} title={t("switchPlayer")}>
          <Avatar profile={profile} index={index} size={40} />
          <span class="who">{profile.name}</span>
        </button>
        <span class="spacer" />
        <StarCount stars={profile.stars} />
        <SoundButton />
      </header>

      <div class="hero">
        <h1 class="title">{t("app")}</h1>
        <p class="sub">{t("tagline")}</p>
      </div>

      <div class="game-grid">
        {GAMES.map(g => {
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

      {apk && (
        <a class="btn round corner" href="games.apk" download="games.apk" aria-label={t("apk")} title={t("apk")}>
          <Icon name="download" />
        </a>
      )}
    </section>
  );
}
