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
import { boxOf, clashes, colOf, emptyCount, freeDigits, GAME_ID, generate, geometry, LEVELS, MAX_LEVEL, parSeconds, rowOf, START_LEVELS, starsForRun, useDots } from "./logic";
import "./sudoku.css";

const now = () => performance.now() / 1000;

/** Colour dots: every one has its own colour AND its own mark inside, so they stay apart without colour vision. */
const DOTS = [
  { fill: "#ec6a5e", edge: "#c8473b", ink: "#fff", mark: <path d="M50 27 73 68H27z" /> },
  { fill: "#5b8def", edge: "#3967cb", ink: "#fff", mark: <rect x="32" y="32" width="36" height="36" rx="4" /> },
  { fill: "#f4c542", edge: "#d19e17", ink: "#6b4f00", mark: <path d="M50 24 76 50 50 76 24 50z" /> },
  { fill: "#52bd83", edge: "#2f995f", ink: "#fff", mark: <path d="M42 27h16v15h15v16H58v15H42V58H27V42h15z" /> },
  { fill: "#a577e0", edge: "#7e4fbf", ink: "#fff", mark: <circle cx="50" cy="50" r="17" fill="none" stroke-width="9" /> },
  { fill: "#f28c38", edge: "#cb6916", ink: "#fff", mark: <><rect x="27" y="34" width="46" height="10" rx="5" /><rect x="27" y="56" width="46" height="10" rx="5" /></> },
];

function Sym({ v, dots }: { v: number; dots: boolean }) {
  if (!dots) return <>{v}</>;
  const d = DOTS[v - 1];
  return (
    <svg class="sdk-dot" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill={d.fill} stroke={d.edge} stroke-width="5" />
      <g fill={d.ink} stroke={d.ink}>{d.mark}</g>
    </svg>
  );
}

const FRAME = 8; // board border, both sides
const MIN_CELL = 34;
const MIN_CELL_TIGHT = 30;

interface Lay {
  land: boolean;
  cell: number;
  /** Palette key width and height. */
  key: number;
  keyH: number;
  cols: number;
  /** Space between board, keys and tools, and the size of the tool buttons. */
  gap: number;
  tool: number;
}

/** Board and keypad share the area: keypad under the board in portrait, beside it in landscape, whichever leaves the bigger board. */
function layouts(w: number, h: number, n: number, tight: boolean): Lay[] {
  const gap = tight ? 8 : 12;
  const tool = tight ? 44 : 48;
  const keyGap = n === 9 ? 4 : 8;
  const kw = Math.min(64, Math.floor((w - keyGap * (n - 1)) / n));
  const kh = n === 9 ? (tight ? 46 : 56) : Math.min(kw, tight ? 48 : 64);
  const portrait: Lay = { land: false, cell: Math.floor((Math.min(w, h - kh - tool - 2 * gap) - FRAME) / n), key: kw, keyH: kh, cols: n, gap, tool };

  const cols = n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const kl = Math.max(44, Math.min(64, Math.floor((h - tool - gap - 8 * (rows - 1)) / rows)));
  const panelW = Math.max(4 * tool + 24, cols * kl + 8 * (cols - 1));
  const land: Lay = { land: true, cell: Math.floor((Math.min(h, w - panelW - gap) - FRAME) / n), key: kl, keyH: kl, cols, gap, tool };
  return [portrait, land];
}

function fit(w: number, h: number, n: number): Lay {
  for (const [tight, min] of [[false, MIN_CELL], [true, MIN_CELL_TIGHT]] as const) {
    const [portrait, land] = layouts(w, h, n, tight);
    const best = land.cell > portrait.cell ? land : portrait;
    if (best.cell >= min) return best;
  }
  // Too small to play (a phone held sideways): smallest tappable cells, the area scrolls; keys stay beside the board in landscape.
  const [portrait, land] = layouts(w, h, n, true);
  const pick = w > h ? land : portrait;
  return { ...pick, cell: Math.max(MIN_CELL_TIGHT, Math.min(pick.cell, Math.floor((w - FRAME - (pick.land ? 4 * pick.tool + 24 + pick.gap : 0)) / n))) };
}

interface Bad {
  cell: number;
  v: number;
  /** Peers already showing this symbol. */
  why: number[];
}

/**
 * One sudoku. Tap a cell and then a symbol, or tap a symbol (it stays armed) and then cells. A symbol that is not the one the
 * solution has costs a mistake and is shown for a moment; correct ones stay. Hints fill a cell and cap the stars.
 */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const cfg = LEVELS[level - 1];
  const puzzle = useMemo(() => generate(level), [level]);
  const { spec } = puzzle;
  const n = spec.n;
  const { peers } = geometry(spec);
  const dots = useDots(cfg, band);
  const par = useMemo(() => parSeconds(cfg, emptyCount(puzzle), band), [puzzle]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const lay = w > 0 && h > 0 ? fit(w, h, n) : null;

  const [grid, setGrid] = useState<number[]>(puzzle.givens);
  const [notes, setNotes] = useState<number[]>(() => new Array(n * n).fill(0));
  const [sel, setSel] = useState<number | null>(null);
  const [armed, setArmed] = useState(0);
  const [pencil, setPencil] = useState(false);
  const [help, setHelp] = useState(cfg.help);
  const [bad, setBad] = useState<Bad | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: 0, grid: puzzle.givens.slice(), notes: new Array<number>(n * n).fill(0), tries: 0, mistakes: 0, hints: 0, over: false });
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
  const badTimer = useRef(0);

  const ready = !!lay;
  useEffect(() => {
    if (!ready || g.current.start) return;
    g.current.start = now();
    timers.current.push(window.setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 250));
  }, [ready]);
  useEffect(() => () => { timers.current.forEach(x => { clearTimeout(x); clearInterval(x); }); clearTimeout(badTimer.current); }, []);

  const seconds = elapsed;
  const live = starsForRun(par, Math.max(seconds, 0.1), mistakes, hints);

  const finish = () => {
    const s = g.current;
    s.over = true;
    setDone(true);
    const total = now() - s.start;
    setElapsed(total);
    sound.celebrate();
    later(() => onDone(starsForRun(par, total, s.mistakes, s.hints), { tries: s.tries + s.hints, mistakes: s.mistakes, resultMs: total * 1000 }), 1000);
  };

  const place = (c: number, v: number) => {
    const s = g.current;
    s.grid[c] = v;
    s.notes[c] = 0;
    for (const p of peers[c]) s.notes[p] &= ~(1 << (v - 1));
    setGrid(s.grid.slice());
    setNotes(s.notes.slice());
    clearTimeout(badTimer.current);
    setBad(null);
    if (!s.grid.includes(0)) finish();
  };

  /** Puts symbol `v` into cell `c`: a note in pencil mode, else the real answer (wrong ones flash and are taken back). */
  const put = (c: number, v: number) => {
    const s = g.current;
    if (s.over || !s.start || s.grid[c]) return;
    if (pencil && n === 9) {
      s.notes[c] ^= 1 << (v - 1);
      setNotes(s.notes.slice());
      sound.tap();
      return;
    }
    s.tries++;
    if (puzzle.solution[c] === v) {
      place(c, v);
      sound.tap();
      buzz(6);
      return;
    }
    s.mistakes++;
    setMistakes(s.mistakes);
    sound.miss();
    buzz(14);
    setBad({ cell: c, v, why: clashes(spec, s.grid, c, v) });
    clearTimeout(badTimer.current);
    badTimer.current = window.setTimeout(() => setBad(null), 1100);
  };

  const counts = useMemo(() => {
    const k = new Array<number>(n + 1).fill(0);
    for (const v of grid) k[v]++;
    return k;
  }, [grid]);

  const tapCell = (c: number) => {
    if (g.current.over) return;
    setSel(c);
    if (armed && !g.current.grid[c]) put(c, armed);
  };
  const tapKey = (v: number) => {
    const s = g.current;
    if (s.over || counts[v] >= n) return;
    if (sel !== null && !s.grid[sel]) put(sel, v);
    else setArmed(a => (a === v ? 0 : v));
  };
  const tip = () => {
    const s = g.current;
    if (s.over || !s.start) return;
    let c = sel !== null && !s.grid[sel] ? sel : -1;
    if (c < 0) {
      // The empty cell with the fewest digits left: the one a solver would do next.
      let fewest = 99;
      for (let i = 0; i < n * n; i++) {
        if (s.grid[i]) continue;
        const k = freeDigits(spec, s.grid, i).toString(2).replace(/0/g, "").length;
        if (k < fewest) { fewest = k; c = i; }
      }
    }
    s.hints++;
    setHints(s.hints);
    place(c, puzzle.solution[c]);
    setSel(c);
    setLit(c);
    later(() => setLit(null), 900);
    sound.match();
  };
  const eraseNotes = () => {
    const s = g.current;
    if (sel === null || s.grid[sel]) return;
    s.notes[sel] = 0;
    setNotes(s.notes.slice());
  };

  // Desktop: digits place, arrows move, Backspace clears notes.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const v = Number(e.key);
      if (v >= 1 && v <= n) return tapKey(v);
      const move: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      const m = move[e.key];
      if (m) {
        e.preventDefault();
        const from = sel ?? 0;
        const r = Math.min(n - 1, Math.max(0, rowOf(spec, from) + m[0])), c = Math.min(n - 1, Math.max(0, colOf(spec, from) + m[1]));
        setSel(sel === null ? 0 : r * n + c);
      } else if (e.key === "Backspace" || e.key === "Delete") eraseNotes();
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  });

  const symbol = armed || (sel !== null ? grid[sel] : 0);
  const near = help && sel !== null ? peers[sel] : [];
  const keys = Array.from({ length: n }, (_, i) => i + 1);
  const notesOn = n === 9;

  return (
    <>
      <div class="clock" aria-live="off">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{Math.floor(seconds)}</b>
        </span>
        <Stars earned={live} size={26} total={3} />
      </div>
      <div class="board-area sdk-area" ref={areaRef}>
        {lay && (
          <div class={`sdk ${lay.land ? "land" : ""} ${done ? "won" : ""}`} style={{ "--cell": `${lay.cell}px`, "--gap": `${lay.gap}px`, "--tool": `${lay.tool}px` }}>
            <div class="sdk-board" role="grid" style={{ width: `${lay.cell * n}px`, height: `${lay.cell * n}px`, gridTemplateColumns: `repeat(${n}, ${lay.cell}px)`, gridTemplateRows: `repeat(${n}, ${lay.cell}px)` }}>
              {grid.map((v, c) => {
                const r = rowOf(spec, c), k = colOf(spec, c);
                const wrong = bad?.cell === c;
                const shown = wrong ? bad!.v : v;
                const cls = [
                  "sdk-cell",
                  puzzle.givens[c] ? "given" : "",
                  k < n - 1 && (k + 1) % spec.bc === 0 ? "tr" : "",
                  r < n - 1 && (r + 1) % spec.br === 0 ? "tb" : "",
                  help && sel !== null && (near.includes(c) || boxOf(spec, c) === boxOf(spec, sel)) ? "near" : "",
                  help && symbol && v === symbol ? "same" : "",
                  help && bad?.why.includes(c) ? "clash" : "",
                  sel === c ? "sel" : "",
                  wrong ? "bad" : "",
                  lit === c ? "lit" : "",
                ].filter(Boolean).join(" ");
                return (
                  <button key={c} class={cls} role="gridcell" aria-label={`${r + 1}, ${k + 1}${shown ? `: ${shown}` : ""}`} onClick={() => tapCell(c)}>
                    {shown ? <Sym v={shown} dots={dots} /> : notesOn && notes[c] ? (
                      <span class="sdk-notes" aria-hidden="true">
                        {keys.map(d => <i key={d}>{notes[c] & (1 << (d - 1)) ? d : ""}</i>)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div class="sdk-panel">
              <div class={`sdk-keys ${dots ? "ball" : ""}`} style={{ gap: `${lay.land || n !== 9 ? 8 : 4}px`, gridTemplateColumns: `repeat(${lay.cols}, ${lay.key}px)`, gridAutoRows: `${lay.keyH}px` }}>
                {keys.map(v => (
                  <button key={v} class={`sdk-key ${armed === v ? "armed" : ""} ${counts[v] >= n ? "spent" : ""}`} aria-label={String(v)} aria-pressed={armed === v} onClick={() => tapKey(v)}>
                    <Sym v={v} dots={dots} />
                  </button>
                ))}
              </div>
              <div class="sdk-tools">
                {notesOn && (
                  <>
                    <button class={`btn round ${pencil ? "primary" : ""}`} aria-pressed={pencil} aria-label={t("sudokuNotes")} title={t("sudokuNotes")} onClick={() => setPencil(p => !p)}>
                      <Icon name="edit" />
                    </button>
                    <button class="btn round" aria-label={t("sudokuErase")} title={t("sudokuErase")} onClick={eraseNotes}>
                      <Icon name="close" />
                    </button>
                  </>
                )}
                <button class="btn round" aria-label={t("sudokuTip")} title={t("sudokuTip")} onClick={tip}>
                  <span class="sdk-bulb" aria-hidden="true">💡</span>
                </button>
                <button class={`btn round ${help ? "primary" : ""}`} aria-pressed={help} aria-label={t("sudokuHelp")} title={t("sudokuHelp")} onClick={() => setHelp(x => !x)}>
                  <Icon name="eye" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function Sudoku({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
