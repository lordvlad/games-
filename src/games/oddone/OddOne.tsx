import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { getLang, t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { buildRound, GAME_ID, layoutGrid, LEVELS, MAX_LEVEL, parSeconds, START_LEVELS, starsForRound, tilePos, type OddLevel } from "./logic";
import { PatternSvg } from "./PatternSvg";
import "./oddone.css";

const now = () => performance.now() / 1000;

/** Word tiles are wide; this many characters of the longest word set the type size. */
const CHAR_W = 0.56;

/**
 * Eight questions in a row. Tap the one that does not belong: a wrong tap shakes (and dims) the tile and counts as a mistake,
 * the right one moves on. Stars come from questions got right at the first tap, and from pace.
 */
function Round({ cfg, band, onDone }: { cfg: OddLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const lang = getLang();
  const questions = useMemo(() => buildRound(cfg, lang), [cfg, lang]);
  const par = useMemo(() => parSeconds(cfg, questions, band), [cfg, questions, band]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();

  const [qi, setQi] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [right, setRight] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: 0, qi: 0, tries: 0, mistakes: 0, firstTry: 0, wrongHere: 0, locked: false, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const q = questions[qi];
  const isWord = q.kind === "word";
  const layout = layoutGrid(w, h, cfg.n, isWord ? 1.7 : 1, isWord ? 300 : 240);
  const ready = layout.cw > 0;

  useEffect(() => {
    if (!ready || g.current.start) return;
    g.current.start = now();
    const tick = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
    timers.current.push(tick as unknown as ReturnType<typeof setTimeout>);
  }, [ready]);
  useEffect(() => () => timers.current.forEach(x => { clearTimeout(x); clearInterval(x as unknown as number); }), []);

  const finish = () => {
    const s = g.current;
    s.over = true;
    const seconds = now() - s.start;
    setElapsed(seconds);
    setDone(true);
    sound.celebrate();
    const stars = starsForRound(s.firstTry, questions.length, seconds, par);
    later(() => onDone(stars, { tries: s.tries, mistakes: s.mistakes, resultMs: s.mistakes === 0 ? seconds * 1000 : undefined }), 800);
  };

  const press = (i: number) => {
    const s = g.current;
    if (s.over || s.locked || !s.start || wrong.includes(i)) return;
    s.tries++;
    if (i === q.odd) {
      s.locked = true;
      if (s.wrongHere === 0) s.firstTry++;
      const clean = s.wrongHere === 0;
      sound.match();
      setRight(i);
      setResults(r => [...r, clean]);
      later(() => {
        if (s.qi + 1 >= questions.length) return finish();
        s.qi++;
        s.wrongHere = 0;
        s.locked = false;
        setQi(s.qi);
        setWrong([]);
        setRight(null);
      }, 700);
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

  const longest = q.kind === "word" ? Math.max(...q.items.map(x => x.length)) : 0;
  const wordFont = Math.min(layout.ch * 0.34, (layout.cw * 0.88) / (Math.max(longest, 4) * CHAR_W));

  return (
    <>
      <div class="clock" aria-live="off">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{elapsed.toFixed(0)}</b>
        </span>
        <div class="pips" role="img" aria-label={`${Math.min(qi + 1, questions.length)}/${questions.length}`}>
          {questions.map((_, i) => (
            <i key={i} class={`pip ${i < results.length ? (results[i] ? "ok" : "miss") : i === qi ? "now" : ""}`} />
          ))}
        </div>
      </div>
      <div class="board-area odd-area" ref={areaRef}>
        {ready && (
          <div class="odd-grid" key={qi} style={{ width: `${w}px`, height: `${h}px` }} aria-label={t("oddone")}>
            {Array.from({ length: cfg.n }, (_, i) => {
              const { x, y } = tilePos(layout, i, cfg.n);
              const cls = `odd-tile ${q.kind} ${wrong.includes(i) ? "dim" : ""} ${shake === i ? "wobble" : ""} ${right === i ? "yes" : right !== null || done ? "rest" : ""}`;
              return (
                <button
                  key={i}
                  class={cls}
                  style={{ width: `${layout.cw}px`, height: `${layout.ch}px`, left: `${x}px`, top: `${y}px`, animationDelay: `${i * 40}ms` }}
                  aria-label={q.kind === "pattern" ? `${i + 1}` : q.items[i]}
                  disabled={wrong.includes(i)}
                  onPointerDown={e => { e.preventDefault(); press(i); }}
                >
                  {q.kind === "emoji" && <span class="glyph" style={{ fontSize: `${layout.cw * 0.54}px` }}>{q.items[i]}</span>}
                  {q.kind === "word" && <span class="word" style={{ fontSize: `${wordFont}px` }}>{q.items[i]}</span>}
                  {q.kind === "pattern" && <PatternSvg tile={q.tiles[i]} marksOn={q.tiles[i].marks > 0} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function OddOne({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
