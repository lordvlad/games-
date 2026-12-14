import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { conflicts, EMPTY, generate, GAME_ID, hintCell, isSolved, LEVELS, MAX_LEVEL, openCount, parSeconds, START_LEVELS, starsForRun, type BineroLevel, type Grid } from "./logic";
import "./binero.css";

const now = () => performance.now() / 1000;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Room kept around the board for the info row and tool row (portrait) or the side column (landscape), and the gap to them. */
const INFO_H = 48;
const TOOLS_H = 64;
const SIDE_W = 96;
const GAP = 14;
/** A wrong symbol that stays this long on its cell counts as a mistake. */
const SETTLE_MS = 1200;

/**
 * One Binero puzzle. Tapping a cell cycles it: empty, dark disc, light ring, empty. Given cells (grey) and revealed hints are fixed. Rule breaks (three alike in a row, too many of a symbol in a
 * line, two equal lines) are tinted as they appear - always on the early levels, a switch on the later ones. A symbol that differs
 * from the unique solution is a mistake once it has stayed on the cell for a moment (cycling past the wrong symbol on the way to the
 * right one does not count); the board never says which cell is wrong, only which rules are broken.
 * One or two hints cap the round at two stars, more at one.
 */
function Round({ cfg, band, onDone }: { cfg: BineroLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const puzzle = useMemo(() => generate(cfg), [cfg]);
  const { n, solution } = puzzle;
  const open = useMemo(() => openCount(puzzle.grid), [puzzle]);
  const par = useMemo(() => parSeconds(cfg.level, open, band), [cfg, open, band]);

  const [grid, setGrid] = useState<Grid>(puzzle.grid);
  const [marks, setMarks] = useState(cfg.marks);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [pulse, setPulse] = useState(-1);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: now(), tries: 0, mistakes: 0, hints: 0, over: false });
  const gridRef = useRef<Grid>(puzzle.grid);
  /** Pending "this symbol stayed" checks, per cell. */
  const settle = useRef<Map<number, number>>(new Map());
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => {
    const tick = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 250);
    return () => {
      clearInterval(tick);
      timers.current.forEach(clearTimeout);
      settle.current.forEach(clearTimeout);
    };
  }, []);

  const finish = () => {
    const s = g.current;
    s.over = true;
    const seconds = now() - s.start;
    setDone(true);
    setElapsed(seconds);
    sound.celebrate();
    later(() => onDone(starsForRun(par, seconds, s.mistakes, open, s.hints), { tries: Math.max(1, s.tries), mistakes: s.mistakes, resultMs: seconds * 1000 }), 1000);
  };

  const place = (c: number) => {
    const s = g.current;
    if (s.over || puzzle.grid[c] >= 0 || revealed.includes(c)) return;
    const v = grid[c] < 0 ? 0 : grid[c] === 0 ? 1 : EMPTY;
    clearTimeout(settle.current.get(c));
    settle.current.delete(c);
    if (v !== EMPTY) {
      s.tries++;
      if (v !== solution[c]) {
        // a wrong symbol only counts once it is left standing: the next tap may just be passing through it
        settle.current.set(
          c,
          window.setTimeout(() => {
            settle.current.delete(c);
            if (gridRef.current[c] === v && !g.current.over) g.current.mistakes++;
          }, SETTLE_MS),
        );
      }
    }
    sound.tap();
    buzz(6);
    const next = grid.slice();
    next[c] = v;
    gridRef.current = next;
    setGrid(next);
    if (isSolved(next, n)) finish();
  };

  const tip = () => {
    const s = g.current;
    if (s.over) return;
    const c = hintCell(grid, solution, n);
    if (c < 0) return;
    s.hints++;
    const next = grid.slice();
    next[c] = solution[c];
    clearTimeout(settle.current.get(c));
    settle.current.delete(c);
    gridRef.current = next;
    setGrid(next);
    setRevealed([...revealed, c]);
    setPulse(c);
    later(() => setPulse(-1), 1300);
    sound.tap();
    if (isSolved(next, n)) finish();
  };

  const empties = grid.reduce((k, v) => k + (v < 0 ? 1 : 0), 0);
  // A full board that is not right shows its rule breaks even where the switch is off, so nobody is left staring at it.
  const bad = useMemo(() => (marks || empties === 0 ? conflicts(grid, n) : null), [grid, marks, empties, n]);

  const ready = w > 0 && h > 0;
  const land = w > h * 1.15;
  const side = land ? Math.min(h, w - SIDE_W - GAP) : Math.min(w, h - INFO_H - TOOLS_H - 2 * GAP);
  // Cells stay close to 28 px even on a 12x12 board on a 390 px phone: the gaps shrink with the grid, not the cells.
  const gap = n >= 10 ? 1.5 : n >= 8 ? 3 : 5;
  const inset = n >= 10 ? 3 : 8;
  const cell = Math.max(0, (side - 2 * inset - (n - 1) * gap) / n);

  const label = (c: number) => `${Math.floor(c / n) + 1}, ${(c % n) + 1}: ${grid[c] < 0 ? t("bineroEmpty") : grid[c] === 0 ? t("bineroDark") : t("bineroLight")}`;

  const info = (
    <div class="bin-info">
      <span class="pill">
        <Icon name="clock" size={22} />
        <b class="time">{clock(elapsed)}</b>
      </span>
      <span class="pill bin-left" aria-label={`${empties}`}>
        <i class="bin-dots" />
        <b>{empties}</b>
      </span>
    </div>
  );

  const tools = (
    <div class="bin-tools">
      <button class="bin-tool bulb" onClick={tip} disabled={done} aria-label={t("bineroTip")} title={t("bineroTip")}>
        <span aria-hidden="true">💡</span>
      </button>
      {!cfg.marks && (
        <button class={`bin-tool eye ${marks ? "on" : ""}`} onClick={() => setMarks(!marks)} aria-pressed={marks} aria-label={t("bineroCheck")} title={t("bineroCheck")}>
          <Icon name="eye" size={28} />
        </button>
      )}
    </div>
  );

  return (
    <div class={`bin-wrap ${land ? "land" : ""}`} ref={areaRef}>
      {ready && (
        <>
          {!land && info}
          <div
            class={`bin-board ${n >= 10 ? "dense" : ""} ${done ? "won" : ""}`}
            style={{ "--cell": `${cell}px`, "--gap": `${gap}px`, "--inset": `${inset}px`, gridTemplateColumns: `repeat(${n}, ${cell}px)` }}
            role="group"
            aria-label={t("binero")}
          >
            {Array.from(grid, (v, c) => {
              const fixed = puzzle.grid[c] >= 0 || revealed.includes(c);
              const cls = `bin-cell ${puzzle.grid[c] >= 0 ? "given" : ""} ${revealed.includes(c) ? "tip" : ""} ${bad?.[c] ? "bad" : ""} ${pulse === c ? "pulse" : ""}`;
              return (
                <button key={c} class={cls} onClick={() => place(c)} disabled={fixed || done} aria-disabled={fixed || done} aria-label={label(c)}>
                  {v >= 0 && <i class={`sym s${v}`} />}
                </button>
              );
            })}
          </div>
          {land ? (
            <div class="bin-side">
              {info}
              {tools}
            </div>
          ) : (
            tools
          )}
        </>
      )}
    </div>
  );
}

export function Binero({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
