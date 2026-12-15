import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { buildTokens, driftRadius, GAME_ID, layoutTable, LEVELS, MAX_LEVEL, placeToken, START_LEVELS, starsForTime, TABLE_FILL, WRONG_PENALTY_S, type PairsLevel } from "./logic";
import "./pairs.css";

const now = () => performance.now() / 1000;

/** One table with a few pairs hidden among one-off cards. The clock starts when the cards appear and stops with the last pair; wrong taps cost time. */
function Round({ cfg, band, onDone }: { cfg: PairsLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const tokens = useMemo(() => buildTokens(cfg), [cfg]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const table = layoutTable(w, h, tokens.length, 120, cfg.drift ? TABLE_FILL.drift : TABLE_FILL.still);
  const lap = cfg.drift ? driftRadius(table) : 0;

  const [picked, setPicked] = useState<number | null>(null);
  const [gone, setGone] = useState<number[]>([]);
  const [shake, setShake] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [penalty, setPenalty] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: 0, picked: null as number | null, left: cfg.pairs, penalty: 0, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const ready = table.d > 0;
  useEffect(() => {
    if (!ready || g.current.start) return;
    g.current.start = now();
    const tick = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
    timers.current.push(tick as unknown as ReturnType<typeof setTimeout>);
  }, [ready]);
  useEffect(() => () => timers.current.forEach(x => { clearTimeout(x); clearInterval(x as unknown as number); }), []);

  const seconds = elapsed + penalty;
  const live = starsForTime(cfg, band, Math.max(seconds, 0.1));

  const press = (i: number) => {
    const s = g.current;
    if (s.over || !s.start || gone.includes(i)) return;
    if (s.picked === null) {
      s.picked = i;
      setPicked(i);
      sound.tap();
      buzz(6);
      return;
    }
    if (s.picked === i) {
      s.picked = null;
      setPicked(null);
      return;
    }
    const a = s.picked;
    s.picked = null;
    setPicked(null);
    if (tokens[a].symbol === tokens[i].symbol) {
      sound.match();
      setGone(list => [...list, a, i]);
      s.left--;
      if (s.left === 0) {
        s.over = true;
        setDone(true);
        const total = now() - s.start + s.penalty;
        setElapsed(now() - s.start);
        sound.celebrate();
        later(() => onDone(starsForTime(cfg, band, total), { tries: cfg.pairs + s.penalty / WRONG_PENALTY_S, mistakes: s.penalty / WRONG_PENALTY_S, resultMs: total * 1000 }), 900);
      }
    } else {
      sound.miss();
      s.penalty += WRONG_PENALTY_S;
      setPenalty(s.penalty);
      setShake([a, i]);
      later(() => setShake([]), 450);
    }
  };

  return (
    <>
      <div class="clock" aria-live="off">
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
            {tokens.map((tk, i) => {
              const { x, y } = placeToken(table, i, tokens.length, tk);
              const out = gone.includes(i);
              return (
                <button
                  key={tk.id}
                  class={`token ${picked === i ? "picked" : ""} ${out ? "gone" : ""} ${done && !out ? "rest" : ""} ${shake.includes(i) ? "wobble" : ""} ${tk.drift ? "drifting" : ""}`}
                  style={{
                    width: `${table.d}px`,
                    height: `${table.d}px`,
                    left: `${x}px`,
                    top: `${y}px`,
                    fontSize: `${table.d * 0.52}px`,
                    ...(tk.drift ? { "--r": `${lap}px`, "--lap": `${tk.drift}s`, "--lap-delay": `${tk.driftDelay}s`, "--lap-dir": tk.driftDir === 1 ? "normal" : "reverse" } : {}),
                  }}
                  aria-label={tk.symbol}
                  disabled={out}
                  onPointerDown={e => { e.preventDefault(); press(i); }}
                >
                  <span
                    class={`symbol ${tk.spin ? "spins" : ""} ${tk.blink ? "blinks" : ""}`}
                    style={{
                      transform: `rotate(${tk.rot}deg)`,
                      ...(tk.spin ? { "--turn": `${Math.abs(tk.spin)}s`, "--turn-dir": tk.spin < 0 ? "reverse" : "normal" } : {}),
                      ...(tk.blink ? { "--blink": `${tk.blink}s`, "--blink-delay": `${tk.blinkDelay}s` } : {}),
                    }}
                  >
                    {tk.symbol}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function Pairs({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
