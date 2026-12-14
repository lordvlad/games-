import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { levelOf, THREES_TO_LEVEL_UP, threesOf, type Stars as StarRating, type StartLevels } from "../core/adaptive";
import { t } from "../core/i18n";
import { sound } from "../core/sound";
import { store } from "../core/store";
import type { Profile } from "../core/types";
import { LevelBadge, SoundButton, StarCount } from "./Chrome";
import type { RoundDetail } from "../core/stats";
import { goBack, useStopwatch } from "./hooks";
import { fmtDuration, roundsFor, summarize, type RoundLog } from "./session";
import { Icon } from "./Icon";
import { Stars } from "./Stars";

export interface GameInfo {
  id: string;
  maxLevel: number;
  start: StartLevels;
  /** Rounds per session; defaults per game in session.ts. */
  rounds?: number;
}

interface Result {
  stars: StarRating;
  from: number;
  to: number;
}

/**
 * Everything around a round that games share: header, restart button, the result dialog, the adaptive level loop and the session:
 * a handful of rounds, then a summary where the player plays again or goes back to pick another game.
 * `children` renders one round at the given level; it is remounted for every deal and calls `onDone` with the star result and
 * what happened (tries, mistakes, result time). The shell keeps time: active time per round, and abandoned rounds.
 */
export function GameShell({ profile, game, children }: { profile: Profile; game: GameInfo; children: (round: { level: number; onDone: (stars: StarRating, detail?: RoundDetail) => void }) => ComponentChildren }) {
  const startRating = game.start[profile.band];
  const current = levelOf(profile.games[game.id]?.rating ?? startRating, game.maxLevel);

  const [round, setRound] = useState({ id: 0, level: current });
  const [result, setResult] = useState<Result | null>(null);
  const total = roundsFor(game.id, game.rounds);
  /** 3-star rounds collected towards the next level (profile is already updated when the dialog shows). */
  const threes = threesOf(profile.games[game.id]?.rating ?? startRating, game.maxLevel);
  const [log, setLog] = useState<RoundLog[]>([]);

  const watch = useStopwatch();
  const open = useRef(true); // a round is on screen and not finished
  const gameId = game.id;
  // Leaving mid-round (back button) counts the time as an abandoned round.
  useEffect(() => () => { if (open.current) store.recordAbandoned(gameId, watch.read()); }, []);

  const finish = (stars: StarRating, detail?: RoundDetail) => {
    open.current = false;
    const to = store.recordResult(game.id, { level: round.level, stars, maxLevel: game.maxLevel, startRating, ms: watch.read(), detail });
    setResult({ stars, from: round.level, to });
    setLog(l => [...l, { level: round.level, next: to, stars, ms: watch.read(), tries: detail?.tries ?? 1, mistakes: detail?.mistakes ?? 0 }]);
  };
  const again = () => {
    setLog([]);
    deal(current);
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
        <div class="dots session-dots" aria-label={`${Math.min(log.length + 1, total)}/${total}`}>
          {Array.from({ length: total }, (_, i) => <i key={i} class={i < log.length ? "done" : i === log.length ? "now" : ""} />)}
        </div>
        <button class="btn primary round big" onClick={() => deal(current)} aria-label={t("restart")} title={t("restart")}>
          <Icon name="refresh" size={30} />
        </button>
      </footer>

      {result && log.length < total && (
        <div class="overlay" role="dialog" aria-modal="true">
          <div class="dialog">
            <Stars earned={result.stars} pop />
            {result.to !== result.from ? (
              <span class={`delta ${result.to > result.from ? "up" : "down"}`} aria-label={`${t("level")} ${result.to}`}>
                <Icon name={result.to > result.from ? "up" : "down"} size={22} />
                <b>{result.to}</b>
              </span>
            ) : (
              <span class="climb" role="img" aria-label={`${threes}/${THREES_TO_LEVEL_UP}`}>
                {Array.from({ length: THREES_TO_LEVEL_UP }, (_, i) => (
                  <i key={i} class={i < threes ? "on" : ""} />
                ))}
              </span>
            )}
            <button class="btn success round huge" autoFocus onClick={() => { sound.tap(); deal(result.to); }} aria-label={t("next")} title={t("next")}>
              <Icon name="play" size={40} />
            </button>
          </div>
        </div>
      )}

      {result && log.length >= total && <Summary log={log} onAgain={() => { sound.tap(); again(); }} onHome={() => { sound.tap(); goBack(); }} />}
    </section>
  );
}

/** End of a session: the rounds at a glance, then play again or pick another game. */
function Summary({ log, onAgain, onHome }: { log: RoundLog[]; onAgain: () => void; onHome: () => void }) {
  const s = summarize(log);
  return (
    <div class="overlay" role="dialog" aria-modal="true">
      <div class="dialog summary">
        <div class="sum-total">
          <Icon name="star" size={34} />
          <b>{s.stars}</b>
          <span>/{s.maxStars}</span>
        </div>
        <div class="sum-rounds">
          {log.map((r, i) => (
            <span class="sum-round" key={i}>
              <small>{r.level}</small>
              <Stars earned={r.stars} size={14} />
            </span>
          ))}
        </div>
        <div class="sum-facts">
          <span><Icon name="clock" size={18} /> {fmtDuration(s.ms)}</span>
          <span>{Math.round(s.accuracy * 100)}% {t("accuracy")}</span>
          <span class={s.to > s.from ? "up" : s.to < s.from ? "down" : ""}>
            {t("level")} {s.from}{s.to !== s.from && <> <Icon name={s.to > s.from ? "up" : "down"} size={16} /> {s.to}</>}
          </span>
        </div>
        <div class="sum-actions">
          <button class="btn" onClick={onHome} aria-label={t("newGame")}>
            <Icon name="home" /> {t("newGame")}
          </button>
          <button class="btn success" autoFocus onClick={onAgain} aria-label={t("playAgain")}>
            <Icon name="play" /> {t("playAgain")}
          </button>
        </div>
      </div>
    </div>
  );
}
