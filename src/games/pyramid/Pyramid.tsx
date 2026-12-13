import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t, type Key } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { choicesFor, colOf, fillOrder, GAME_ID, generate, idx, LEVELS, MAX_LEVEL, parSeconds, rowOf, START_LEVELS, starsForRun, type Kind, type PyramidLevel, type Puzzle } from "./logic";
import "./pyramid.css";

const now = () => performance.now() / 1000;
const GAP = 0.09;
const PITCH = 1 + GAP;
const MARGIN = 0.12;

const RULE: Record<Kind, { sign: string; label: Key }> = {
  sum: { sign: "+", label: "pyramidSum" },
  diff: { sign: "\u2212", label: "pyramidDiff" },
  prod: { sign: "\u00d7", label: "pyramidProd" },
};

/** Two small bricks side by side under a third: the rule of this pyramid in one picture. */
function RuleIcon({ kind }: { kind: Kind }) {
  const { sign, label } = RULE[kind];
  return (
    <span class="pill rule" role="img" aria-label={t(label)} title={t(label)}>
      <svg viewBox="0 0 4.2 2.4" width="56" height="32">
        <rect class="rb top" x="1.55" y="0.05" width="1.1" height="1.1" rx="0.2" />
        <rect class="rb" x="0.1" y="1.2" width="1.1" height="1.1" rx="0.2" />
        <rect class="rb" x="3" y="1.2" width="1.1" height="1.1" rx="0.2" />
        <text class="rs" x="2.1" y="1.78">{sign}</text>
      </svg>
    </span>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "\u232b", "0", "\u2713"];

/**
 * One number pyramid. The first blank is selected; tap another blank to work on it, in any order. Type the number (keypad or
 * keyboard, then the check mark) or, on the first levels, tap one of three suggestions. A wrong number is a mistake and the brick
 * stays open. Clock runs from the moment the pyramid shows; stars come from mistakes and time against par.
 */
function Round({ cfg, band, onDone }: { cfg: PyramidLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo<Puzzle>(() => generate(cfg), [cfg]);
  const order = useMemo(() => fillOrder(puzzle), [puzzle]);
  const options = useMemo(() => (cfg.choices ? Object.fromEntries(order.map(i => [i, choicesFor(puzzle.solution[i])])) : {}), [puzzle]);
  const par = useMemo(() => parSeconds(cfg, puzzle.blanks, band), [puzzle]);
  const h = puzzle.height;
  const maxLen = String(cfg.max).length;

  const [filled, setFilled] = useState<number[]>([]);
  const [sel, setSel] = useState<number | null>(order[0] ?? null);
  const [text, setText] = useState("");
  const [bad, setBad] = useState<number | null>(null);
  const [out, setOut] = useState<Record<number, number[]>>({});
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: now(), entries: 0, mistakes: 0, over: false, filled: new Set<number>() });
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => {
    const tick = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
    return () => {
      clearInterval(tick);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const pick = (i: number) => {
    const s = g.current;
    if (s.over || puzzle.given[i] || s.filled.has(i) || i === sel) return;
    sound.tap();
    setSel(i);
    setText("");
  };

  /** A number is entered for the selected brick. */
  const enter = (value: number) => {
    const s = g.current;
    if (s.over || sel === null) return;
    s.entries++;
    if (value !== puzzle.solution[sel]) {
      s.mistakes++;
      setMistakes(s.mistakes);
      sound.miss();
      buzz(10);
      setText("");
      setOut(o => ({ ...o, [sel]: [...(o[sel] ?? []), value] }));
      setBad(sel);
      later(() => setBad(b => (b === sel ? null : b)), 500);
      return;
    }
    s.filled.add(sel);
    setFilled([...s.filled]);
    setText("");
    sound.match();
    buzz(8);
    const at = order.indexOf(sel);
    const next = [...order.slice(at + 1), ...order.slice(0, at)].find(i => !s.filled.has(i));
    if (next !== undefined) return setSel(next);
    setSel(null);
    s.over = true;
    setDone(true);
    const seconds = now() - s.start;
    setElapsed(seconds);
    sound.celebrate();
    later(() => onDone(starsForRun(par, seconds, s.mistakes), { tries: s.entries, mistakes: s.mistakes, resultMs: seconds * 1000 }), 1100);
  };

  const press = (k: string) => {
    if (g.current.over) return;
    if (k === "\u232b") return setText(x => x.slice(0, -1));
    if (k === "\u2713") return text ? enter(Number(text)) : undefined;
    sound.tap();
    setText(x => (x.length >= maxLen || (x === "" && k === "0") ? x : x + k));
  };

  // Physical keyboard (desktop): digits, backspace, enter.
  const keys = useRef(press);
  keys.current = press;
  useEffect(() => {
    if (cfg.choices) return;
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) keys.current(e.key);
      else if (e.key === "Backspace") keys.current("\u232b");
      else if (e.key === "Enter") keys.current("\u2713");
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [cfg]);

  const live = starsForRun(par, Math.max(elapsed, 0.1), mistakes);
  const fs = Math.min(0.46, 0.86 / (0.6 * maxLen));
  const side = h * PITCH - GAP;
  const vb = side + 2 * MARGIN;

  const bricks = puzzle.solution.map((v, i) => {
    const r = rowOf(i), c = colOf(i);
    const x = (c - r / 2 + (h - 1) / 2) * PITCH, y = r * PITCH;
    const given = puzzle.given[i];
    const mine = filled.includes(i);
    const open = !given && !mine;
    const selected = i === sel;
    const wrong = i === bad;
    const label = given || mine ? String(v) : selected && text ? text : "";
    const tilt = ((i * 37) % 7 - 3) * 0.9;
    return (
      <g
        key={i}
        class={`brick ${given ? "given" : mine ? "mine" : "blank"} ${selected ? "sel" : ""} ${wrong ? "wrong" : ""}`}
        style={done ? { animationDelay: `${(h - 1 - r) * 90 + c * 30}ms` } : undefined}
        onPointerDown={open ? (e: PointerEvent) => { e.preventDefault(); pick(i); } : undefined}
        role={open ? "button" : undefined}
        aria-label={given || mine ? String(v) : "?"}
      >
        <rect class="shadow" x={x} y={y + 0.05} width={1} height={1} rx={0.12} />
        <rect class="face" x={x} y={y} width={1} height={1} rx={0.12} />
        {label ? (
          <text x={x + 0.5} y={y + 0.52} font-size={fs} transform={mine ? `rotate(${tilt} ${x + 0.5} ${y + 0.5})` : undefined}>{label}</text>
        ) : selected ? (
          <>
            {cfg.choices ? <text class="unk" x={x + 0.5} y={y + 0.52} font-size={fs}>?</text> : <rect class="caret" x={x + 0.5 - 0.02} y={y + 0.27} width={0.04} height={0.46} rx={0.02} />}
          </>
        ) : null}
      </g>
    );
  });

  const choices = sel !== null ? (options[sel] as number[] | undefined) : undefined;

  return (
    <div class="pyr">
      <div class="clock" aria-live="off">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{elapsed.toFixed(1)}</b>
        </span>
        <RuleIcon kind={puzzle.kind} />
        <Stars earned={live} size={26} total={3} />
      </div>
      <div class="board-area pyr-area">
        <svg class={`pyr-svg ${done ? "won" : ""}`} viewBox={`${-MARGIN} ${-MARGIN} ${vb} ${vb}`} role="img" aria-label={t("pyramid")}>
          {bricks}
        </svg>
      </div>
      {cfg.choices ? (
        <div class="pyr-pad opts" aria-live="polite">
          {(choices ?? [0, 0, 0]).map((n, k) => (
            <button
              key={sel === null ? k : n}
              class="btn"
              disabled={sel === null || done || (out[sel]?.includes(n) ?? false)}
              onClick={() => enter(n)}
            >
              {sel === null ? "" : n}
            </button>
          ))}
        </div>
      ) : (
        <div class="pyr-pad keys">
          {KEYS.map(k => (
            <button
              key={k}
              class={`btn key ${k === "\u2713" ? "success" : ""}`}
              disabled={done}
              onClick={() => press(k)}
              aria-label={k === "\u232b" ? t("pyramidErase") : k === "\u2713" ? t("answer") : k}
            >
              {k === "\u2713" ? <Icon name="check" size={28} /> : k}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Pyramid({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
