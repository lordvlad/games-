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
import { boardPath, GAME_ID, generate, hintFor, lastOf, MAX_LEVEL, nextNumber, parSeconds, START_LEVELS, starsForRound, touch, type Pt, type Puzzle } from "./logic";
import "./numpath.css";

/** A circle takes a finger on the circle itself (`CIRCLE`) and a little round it (`ACCEPT`) for a right number; wrong numbers only count on the circle. */
const CIRCLE = 1.02;
const ACCEPT = 1.55;
/** Two wrong touches closer together than this are one slip. */
const SLIP_MS = 600;

const fontSize = (label: number, r: number) => r * (label >= 100 ? 0.95 : label >= 10 ? 1.1 : 1.25);

function Arrow() {
  return (
    <svg class="np-arrow" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/**
 * One puzzle: a web of circles holding numbers. Drag (or tap) from the first number along the lines to the circle holding the next
 * one, and on to the last. A wrong number next to the pen is a mistake, lifting the finger keeps the route, and touching an
 * earlier circle of the route steps back to it (the way out of a dead end).
 */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo<Puzzle>(() => generate(level), [level]);
  const { rule, pts, r, edges, labels, adj } = puzzle;
  const par = useMemo(() => parSeconds(rule.n, pts.length, band), [puzzle, band]);

  const [route, setRoute] = useState<number[]>([]);
  const [slip, setSlip] = useState(-1);
  const [lit, setLit] = useState(-1);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [solved, setSolved] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const size = Math.floor(Math.min(w, h));

  const g = useRef({ route: [] as number[], start: performance.now(), tries: 0, mistakes: 0, hints: 0, over: false, down: false, prev: null as Pt | null, near: -1, onCircle: -1, slipAt: 0 });
  const svg = useRef<SVGSVGElement>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => {
    const tick = setInterval(() => !g.current.over && setElapsed((performance.now() - g.current.start) / 1000), 500);
    const timersNow = timers.current;
    return () => {
      clearInterval(tick);
      timersNow.forEach(clearTimeout);
      g.current.over = true;
    };
  }, []);

  const commit = (next: number[]) => {
    g.current.route = next;
    setRoute(next);
  };

  const finish = () => {
    const s = g.current;
    s.over = true;
    const seconds = (performance.now() - s.start) / 1000;
    setElapsed(seconds);
    setSolved(true);
    sound.celebrate();
    buzz(14);
    later(() => onDone(starsForRound(s.mistakes, seconds, par, s.hints, level), { tries: Math.max(1, s.tries), mistakes: s.mistakes, resultMs: seconds * 1000 }), 1100);
  };

  const mistake = (v: number) => {
    const s = g.current;
    const now = performance.now();
    if (now - s.slipAt < SLIP_MS) return;
    s.slipAt = now;
    s.tries++;
    s.mistakes++;
    setMistakes(s.mistakes);
    setSlip(v);
    sound.miss();
    buzz(10);
    later(() => setSlip(c => (c === v ? -1 : c)), 460);
  };

  /** A circle is touched: `circle` is true when the finger is on the circle itself (that is when a wrong number counts). */
  const reach = (v: number, tap: boolean, circle: boolean) => {
    const s = g.current;
    const kind = touch(puzzle, s.route, v, tap);
    if (kind === "wrong") return circle ? mistake(v) : undefined;
    if (circle || kind === "none") return;
    if (kind === "start") {
      s.tries++;
      commit([v]);
    } else if (kind === "next") {
      s.tries++;
      const next = [...s.route, v];
      commit(next);
      if (next.length === rule.n) finish();
    } else commit(s.route.slice(0, s.route.indexOf(v) + 1));
    sound.tap();
    buzz(6);
  };

  const at = (e: PointerEvent): Pt => {
    const b = svg.current!.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * 100, ((e.clientY - b.top) / b.height) * 100];
  };

  /** Feeds one point of the finger's path: which circle it is in (generously) and which one it is really on. */
  const sample = (p: Pt, tap: boolean) => {
    const s = g.current;
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - p[0], pts[i][1] - p[1]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const near = bd <= r * ACCEPT ? best : -1;
    const on = bd <= r * CIRCLE ? best : -1;
    if (near !== s.near) {
      s.near = near;
      if (near >= 0) reach(near, tap, false);
    }
    if (on !== s.onCircle) {
      s.onCircle = on;
      if (on >= 0) reach(on, tap, true);
    }
  };

  const onDown = (e: PointerEvent) => {
    if (g.current.over) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = at(e);
    g.current.down = true;
    g.current.prev = p;
    g.current.near = -1;
    g.current.onCircle = -1;
    sample(p, true);
  };
  const onMove = (e: PointerEvent) => {
    const s = g.current;
    if (!s.down || s.over) return;
    const p = at(e);
    const q = s.prev ?? p;
    // a fast finger skips circles: walk the stretch in small steps
    const steps = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / (r * 0.35)));
    for (let k = 1; k <= steps; k++) sample([q[0] + ((p[0] - q[0]) * k) / steps, q[1] + ((p[1] - q[1]) * k) / steps], false);
    s.prev = p;
  };
  const onUp = () => {
    g.current.down = false;
    g.current.prev = null;
  };

  const tip = () => {
    const s = g.current;
    if (s.over) return;
    s.hints++;
    setHints(s.hints);
    const v = hintFor(puzzle, s.route);
    setLit(v);
    sound.tap();
    later(() => setLit(c => (c === v ? -1 : c)), 2400);
  };

  const next = nextNumber(rule, route.length) ?? nextNumber(rule, rule.n - 1)!;
  const live = starsForRound(mistakes, Math.max(elapsed, 0.1), par, hints, level);
  const sign = (n: number) => (n < 0 ? "−" : "+") + Math.abs(n);
  const last = route[route.length - 1];
  const seen = new Set(route);
  const done = route.length >= rule.n;
  const field = useMemo(() => boardPath(puzzle.shape), [puzzle]);

  return (
    <div class="np">
      <div class="np-panel">
        <div class="np-goal" role="img" aria-label={`${rule.from} → ${lastOf(rule)}`}>
          <span class="np-chip">{rule.from}</span>
          <Arrow />
          <span class="np-chip">{lastOf(rule)}</span>
          <span class="np-rule" title={sign(rule.step)}>
            <Icon name={rule.step > 0 ? "up" : "down"} size={16} />
            <b>{sign(rule.step)}</b>
          </span>
        </div>
        <div class={`np-next ${done ? "done" : ""}`} role="status" aria-label={t("numpathNext")} title={t("numpathNext")}>
          {done ? <Icon name="check" size={28} /> : <b key={next}>{next}</b>}
        </div>
        <div class="np-tools">
          <Stars earned={live} size={24} total={3} />
          <button class="btn round np-tip" onClick={tip} disabled={solved} aria-label={t("numpathTip")} title={t("numpathTip")}>
            <span aria-hidden="true">💡</span>
          </button>
        </div>
      </div>
      <div class="np-board" ref={areaRef}>
        {size > 0 && (
          <svg
            ref={svg}
            class={`np-svg ${solved ? "solved" : ""}`}
            style={{ width: `${size}px`, height: `${size}px` }}
            viewBox="0 0 100 100"
            role="group"
            aria-label={t("numpathBoard")}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <path class="np-field" d={field} />
            <g class="np-edges">
              {edges.map(([a, b], i) => (
                <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} />
              ))}
            </g>
            {route.length > 1 && <polyline class="np-route" style={{ strokeWidth: r * 0.8 }} points={route.map(v => pts[v].join(",")).join(" ")} />}
            {pts.map((p, i) => (
              <g
                key={i}
                class={`np-node ${seen.has(i) ? "seen" : ""} ${i === last && !solved ? "cur" : ""} ${lit === i ? "lit" : ""} ${slip === i ? "slip" : ""}`}
                data-i={i}
                data-n={labels[i]}
                data-x={p[0]}
                data-y={p[1]}
              >
                {lit === i && <circle class="np-halo" cx={p[0]} cy={p[1]} r={r * 1.3} />}
                {i === last && !solved && <circle class="np-ring" cx={p[0]} cy={p[1]} r={r * 1.22} />}
                <circle class="np-disc" cx={p[0]} cy={p[1]} r={r} />
                <text x={p[0]} y={p[1]} dy="0.36em" font-size={fontSize(labels[i], r)} text-anchor="middle">
                  {labels[i]}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

export function NumPath({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
