import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { getLang, t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { describeOption, touchTarget, type Puzzle } from "../../oddone-engine";
import { boardLayout } from "./board";
import { enginesFor, makePuzzle } from "./engine";
import { GAME_ID, levelFor, MAX_LEVEL, LEVELS, parSeconds, QUESTIONS, slotSchedule, START_LEVELS, starsForRound, type OddLevel, type Slot } from "./levels";
import { SceneSvg } from "./SceneSvg";
import "./oddone.css";

const now = () => performance.now() / 1000;
const seed = () => Math.floor(Math.random() * 0x7fffffff);

/** Room under the board for the explanation after a puzzle that was got wrong at first. */
const EXPLAIN_H = 140;

/** The seconds counter: its own component, so the board is not drawn again ten times a second. */
function Clock({ read }: { read: () => number }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setT(read()), 200);
    return () => clearInterval(id);
  }, [read]);
  return <b class="time">{t.toFixed(0)}</b>;
}

/**
 * Eight puzzles in a row, each made by the odd-one-out engine (src/oddone-engine) for the level's tier, option count and ingredients.
 * Tap the option that does not belong: a wrong tap shakes (and dims) the tile and counts as a mistake; the right one moves on. After a
 * puzzle that needed more than one try the engine's explanation is shown until the player taps on (not for the youngest band, who do not
 * read yet). Stars come from puzzles got right at the first tap, and from pace (the time spent reading does not count).
 */
function Round({ cfg, band, onDone }: { cfg: OddLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const lang = getLang();
  const played = useMemo(() => levelFor(cfg, band), [cfg, band]);
  const schedule = useMemo(() => slotSchedule(played, Math.random), [played]);
  const par = useMemo(() => parSeconds(cfg, band), [cfg, band]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();

  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [qi, setQi] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [right, setRight] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [done, setDone] = useState(false);
  const [explain, setExplain] = useState<string | null>(null);

  const g = useRef({ start: 0, qi: 0, tries: 0, mistakes: 0, firstTry: 0, wrongHere: 0, locked: false, over: false, paused: 0, pausedAt: 0, seconds: 0 });
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));

  const engines = useMemo(() => enginesFor(lang, played.slots), [lang, played]);

  // The puzzles are made one after the other while the player plays: the first one after the first paint (it includes compiling the
  // dictionary on first use), the rest in the gaps between timer ticks.
  useEffect(() => {
    const shown: string[] = [];
    let cancelled = false;
    const step = (i: number) => {
      if (cancelled || i >= schedule.length) return;
      const p = makePuzzle(lang, engines, schedule[i] as Slot, seed, shown);
      shown.push(p.fingerprint);
      setPuzzles(list => [...list, p]);
      later(() => step(i + 1), 0);
    };
    later(() => step(0), 30);
    return () => { cancelled = true; };
  }, [schedule, engines, lang]);

  const q: Puzzle | undefined = puzzles[qi];
  const c = q ? engines.of(q.mode) : null;
  const reading = explain !== null;
  const board = q && c ? boardLayout(w, Math.max(0, h - (reading ? EXPLAIN_H : 0)), q.option_count, touchTarget(q.tier)) : null;
  const ready = !!board && board.tile > 0;

  useEffect(() => {
    if (ready && !g.current.start) g.current.start = now();
  }, [ready]);
  useEffect(() => () => timers.current.forEach(x => { clearTimeout(x); clearInterval(x); }), []);

  /** Seconds played: the clock stands still while the explanation is read and after the last puzzle. */
  const active = () => {
    const s = g.current;
    if (!s.start) return 0;
    if (s.over) return s.seconds;
    return (s.pausedAt || now()) - s.start - s.paused;
  };

  const finish = () => {
    const s = g.current;
    const seconds = active();
    s.seconds = seconds;
    s.over = true;
    setDone(true);
    sound.celebrate();
    const stars = starsForRound(s.firstTry, QUESTIONS, seconds, par);
    later(() => onDone(stars, { tries: s.tries, mistakes: s.mistakes, resultMs: s.mistakes === 0 ? seconds * 1000 : undefined }), 800);
  };

  const next = () => {
    const s = g.current;
    if (s.qi + 1 >= QUESTIONS) return finish();
    s.qi++;
    s.wrongHere = 0;
    s.locked = false;
    setQi(s.qi);
    setWrong([]);
    setRight(null);
  };

  const press = (i: number) => {
    const s = g.current;
    if (!q || s.over || s.locked || !s.start || wrong.includes(i)) return;
    s.tries++;
    if (i === q.answer_index) {
      s.locked = true;
      const clean = s.wrongHere === 0;
      if (clean) s.firstTry++;
      sound.match();
      setRight(i);
      setResults(r => [...r, clean]);
      if (clean || band === "tiny") later(next, 700);
      else later(() => {
        s.pausedAt = now();
        setExplain(q.explanation);
      }, 600);
    } else {
      s.mistakes++;
      s.wrongHere++;
      sound.miss();
      buzz(12);
      setWrong(list => [...list, i]);
      setShake(i);
      later(() => setShake(null), 450);
    }
  };

  const goOn = () => {
    const s = g.current;
    if (s.pausedAt) {
      s.paused += now() - s.pausedAt;
      s.pausedAt = 0;
    }
    setExplain(null);
    sound.tap();
    next();
  };

  return (
    <>
      <div class="clock" aria-live="off">
        <span class="pill">
          <Icon name="clock" size={22} />
          <Clock read={active} />
        </span>
        <div class="pips" role="img" aria-label={`${Math.min(qi + 1, QUESTIONS)}/${QUESTIONS}`}>
          {Array.from({ length: QUESTIONS }, (_, i) => (
            <i key={i} class={`pip ${i < results.length ? (results[i] ? "ok" : "miss") : i === qi ? "now" : ""}`} />
          ))}
        </div>
      </div>
      <div class="board-area odd-area" ref={areaRef}>
        {q && c && board && ready && (
          <div class="odd-grid" key={qi} style={{ width: `${w}px`, height: `${h}px` }} aria-label={t("oddone")}>
            {q.options.map((scene, i) => {
              const pos = board.positions[i] as { x: number; y: number };
              const cls = `odd-tile ${wrong.includes(i) ? "dim" : ""} ${shake === i ? "wobble" : ""} ${right === i ? "yes" : right !== null || done ? "rest" : ""}`;
              return (
                <button
                  key={i}
                  class={cls}
                  style={{ width: `${board.tile}px`, height: `${board.tile}px`, left: `${pos.x}px`, top: `${pos.y}px`, animationDelay: `${i * 40}ms` }}
                  aria-label={describeOption(c, scene, lang)}
                  disabled={wrong.includes(i)}
                  onPointerDown={e => { e.preventDefault(); press(i); }}
                  onClick={e => e.detail === 0 && press(i)} /* keyboard and screen readers: a click without a pointer */
                >
                  <SceneSvg scene={scene} dict={c.dict} />
                </button>
              );
            })}
          </div>
        )}
        {!q && <div class="odd-loading" role="status" aria-label="…"><i /><i /><i /></div>}
        {reading && (
          <div class="odd-explain" role="status" style={{ height: `${EXPLAIN_H - 20}px` }}>
            <p>{explain}</p>
            <button class="btn success round big" autoFocus onClick={goOn} aria-label={t("next")} title={t("next")}>
              <Icon name="play" size={30} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

export function OddOne({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1] as OddLevel} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
