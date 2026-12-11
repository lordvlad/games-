import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { layoutTable, placeToken } from "../pairs/logic";
import { buildDeal, GAME_ID, LEVELS, MAX_LEVEL, START_LEVELS, starsForTime, WRONG_PENALTY_S, type LadderLevel } from "./logic";

const now = () => performance.now() / 1000;

/** One table of numbered tiles. Each colour is a ladder tapped in its own order; the clock stops with the last tile, wrong taps cost time. */
function Round({ cfg, band, onDone }: { cfg: LadderLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const deal = useMemo(() => buildDeal(cfg), [cfg]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const table = layoutTable(w, h, deal.tiles.length);

  const [gone, setGone] = useState<number[]>([]);
  const [shake, setShake] = useState<number[]>([]);
  const [penalty, setPenalty] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: 0, step: deal.chains.map(() => 0), left: deal.tiles.length, penalty: 0, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ticker = useRef<ReturnType<typeof setInterval>>(undefined);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const ready = table.d > 0;
  useEffect(() => {
    if (!ready || g.current.start) return;
    g.current.start = now();
    ticker.current = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
  }, [ready]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearInterval(ticker.current); }, []);

  const seconds = elapsed + penalty;
  const live = starsForTime(cfg, band, Math.max(seconds, 0.1));

  const press = (i: number) => {
    const s = g.current;
    const tile = deal.tiles[i];
    if (s.over || !s.start || gone.includes(i)) return;
    if (deal.chains[tile.color][s.step[tile.color]] === tile.n) {
      s.step[tile.color]++;
      s.left--;
      setGone(list => [...list, i]);
      sound.tap();
      buzz(6);
      if (s.left === 0) {
        s.over = true;
        const total = now() - s.start + s.penalty;
        setElapsed(now() - s.start);
        sound.celebrate();
        later(() => onDone(starsForTime(cfg, band, total), { tries: deal.tiles.length + s.penalty / WRONG_PENALTY_S, mistakes: s.penalty / WRONG_PENALTY_S, resultMs: total * 1000 }), 700);
      }
    } else {
      sound.miss();
      s.penalty += WRONG_PENALTY_S;
      setPenalty(s.penalty);
      setShake([i]);
      later(() => setShake([]), 450);
    }
  };

  return (
    <>
      <div class="clock">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{seconds.toFixed(1)}</b>
          {penalty > 0 && <small class="penalty">+{penalty}</small>}
        </span>
        <Stars earned={live} size={26} total={3} />
      </div>
      <div class="board-area table" ref={areaRef}>
        {ready && (
          <div class="felt" style={{ width: `${w}px`, height: `${h}px` }}>
            {deal.tiles.map((tile, i) => {
              const { x, y } = placeToken(table, i, deal.tiles.length, tile);
              return (
                <button
                  key={tile.id}
                  class={`token num c${cfg.colors > 1 ? tile.color : 3} ${deal.down[tile.color] ? "down" : ""} ${gone.includes(i) ? "gone" : ""} ${shake.includes(i) ? "wobble" : ""}`}
                  style={{ width: `${table.d}px`, height: `${table.d}px`, left: `${x}px`, top: `${y}px`, fontSize: `${table.d * 0.42}px` }}
                  aria-label={String(tile.n)}
                  disabled={gone.includes(i)}
                  onPointerDown={e => { e.preventDefault(); press(i); }}
                >
                  <span class="symbol">{tile.n}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function Ladder({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
