import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { levelOf, type Stars as StarRating, type StartLevels } from "../core/adaptive";
import { t } from "../core/i18n";
import { sound } from "../core/sound";
import { store } from "../core/store";
import type { Profile } from "../core/types";
import { LevelBadge, SoundButton, StarCount } from "./Chrome";
import type { RoundDetail } from "../core/stats";
import { goBack, useStopwatch } from "./hooks";
import { Icon } from "./Icon";
import { Stars } from "./Stars";

export interface GameInfo {
  id: string;
  maxLevel: number;
  start: StartLevels;
}

interface Result {
  stars: StarRating;
  from: number;
  to: number;
}

/**
 * Everything around a round that games share: header, restart button, the win dialog and the adaptive level loop.
 * `children` renders one round at the given level; it is remounted for every deal and calls `onDone` with the star result and
 * what happened (tries, mistakes, result time). The shell keeps time: active time per round, and abandoned rounds.
 */
export function GameShell({ profile, game, children }: { profile: Profile; game: GameInfo; children: (round: { level: number; onDone: (stars: StarRating, detail?: RoundDetail) => void }) => ComponentChildren }) {
  const startRating = game.start[profile.band];
  const current = levelOf(profile.games[game.id]?.rating ?? startRating, game.maxLevel);

  const [round, setRound] = useState({ id: 0, level: current });
  const [result, setResult] = useState<Result | null>(null);

  const watch = useStopwatch();
  const open = useRef(true); // a round is on screen and not finished
  const gameId = game.id;
  // Leaving mid-round (back button) counts the time as an abandoned round.
  useEffect(() => () => { if (open.current) store.recordAbandoned(gameId, watch.read()); }, []);

  const finish = (stars: StarRating, detail?: RoundDetail) => {
    open.current = false;
    const to = store.recordResult(game.id, { level: round.level, stars, maxLevel: game.maxLevel, startRating, ms: watch.read(), detail });
    setResult({ stars, from: round.level, to });
  };
  const deal = (level: number) => {
    if (open.current) store.recordAbandoned(game.id, watch.read());
    open.current = true;
    watch.reset();
    setResult(null);
    setRound(r => ({ id: r.id + 1, level }));
  };

  return (
    <section class="screen game">
      <header class="topbar">
        <button class="btn round" onClick={goBack} aria-label={t("back")} title={t("back")}>
          <Icon name="back" />
        </button>
        <span class="spacer" />
        <LevelBadge level={round.level} max={game.maxLevel} />
        <StarCount stars={profile.stars} />
        <SoundButton />
      </header>

      <div class="round-area" key={round.id}>
        {children({ level: round.level, onDone: finish })}
      </div>

      <footer class="bottombar">
        <button class="btn primary round big" onClick={() => deal(current)} aria-label={t("restart")} title={t("restart")}>
          <Icon name="refresh" size={30} />
        </button>
      </footer>

      {result && (
        <div class="overlay" role="dialog" aria-modal="true">
          <div class="dialog">
            <Stars earned={result.stars} pop />
            {result.to !== result.from && (
              <span class={`delta ${result.to > result.from ? "up" : "down"}`} aria-label={`${t("level")} ${result.to}`}>
                <Icon name={result.to > result.from ? "up" : "down"} size={22} />
                <b>{result.to}</b>
              </span>
            )}
            <button class="btn success round huge" autoFocus onClick={() => { sound.tap(); deal(result.to); }} aria-label={t("next")} title={t("next")}>
              <Icon name="play" size={40} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
