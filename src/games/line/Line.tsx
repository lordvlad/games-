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
import { oddVertices, orient, pathData, pointAt, solve, type Oriented, type Pt, type Shape } from "./graph";
import { GAME_ID, MAX_LEVEL, pickShape, presentation, START_LEVELS, starsForAttempts, Tracer } from "./logic";

let lastShape = "";

/** What is drawn in ink right now: whole lines, one line part way, and where the pen tip is. */
interface Ink {
  /** Path data of the lines drawn completely. */
  full: string[];
  part: { pts: Pt[]; s: number } | null;
  head: Pt | null;
}

function partial(o: Oriented, s: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < o.pts.length && o.cum[i] <= s; i++) pts.push(o.pts[i]);
  pts.push(pointAt(o, s));
  return pts;
}

/** One figure to trace. Lifting the finger costs an attempt (young players may lift and carry on); the solution can be watched once for 1 star. */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const shape = useMemo<Shape>(() => {
    const s = pickShape(level, lastShape);
    lastShape = s.id;
    return s;
  }, [level]);
  const tracer = useMemo(() => new Tracer(shape, band === "tiny"), [shape, band]);
  const pres = presentation(level);
  const odd = useMemo(() => oddVertices(shape), [shape]);

  const [, redraw] = useState(0);
  const [attempts, setAttempts] = useState(1);
  const [peeked, setPeeked] = useState(false);
  const [demo, setDemo] = useState<Ink | null>(null);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const size = Math.floor(Math.min(w, h));

  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const busy = useRef(false); // fail/solve/demo animation running: ignore the pointer
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const frame = useRef(0);
  useEffect(() => () => { timers.current.forEach(clearTimeout); cancelAnimationFrame(frame.current); }, []);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const at = (e: PointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };

  const settle = () => {
    if (tracer.status === "solved") {
      busy.current = true;
      setSolved(true);
      sound.celebrate();
      later(() => onDone(starsForAttempts(attempts, peeked), { tries: attempts, mistakes: attempts - 1 }), 1000);
    } else if (tracer.status === "failed") {
      busy.current = true;
      dragging.current = false;
      sound.miss();
      setShake(true);
      later(() => {
        tracer.reset();
        setShake(false);
        setAttempts(n => n + 1);
        busy.current = false;
        redraw(n => n + 1);
      }, 550);
    }
    redraw(n => n + 1);
  };

  const onDown = (e: PointerEvent) => {
    if (busy.current) return;
    e.preventDefault();
    if (tracer.down(at(e))) {
      dragging.current = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      sound.tap();
      buzz(6);
      redraw(n => n + 1);
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging.current || busy.current) return;
    const before = tracer.used.size;
    tracer.move(at(e));
    if (tracer.used.size !== before) {
      sound.tap();
      buzz(8);
    }
    settle();
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (busy.current) return;
    tracer.up();
    settle();
  };

  const showSolution = () => {
    if (busy.current) return;
    const walk = solve(shape)!;
    const orients = walk.map(w => orient(shape, w.edge, w.rev));
    const total = orients.reduce((n, o) => n + o.len, 0);
    busy.current = true;
    tracer.reset();
    setPeeked(true);
    const speed = Math.max(45, total / 7); // units per second: at most about seven seconds
    const t0 = performance.now();
    const step = (now: number) => {
      let u = Math.min(total, ((now - t0) / 1000) * speed);
      const ink: Ink = { full: [], part: null, head: null };
      for (const o of orients) {
        if (u >= o.len) {
          ink.full.push(shape.edges[o.edge].d);
          u -= o.len;
        } else {
          ink.part = { pts: partial(o, u), s: u };
          ink.head = pointAt(o, u);
          break;
        }
      }
      setDemo(ink);
      if (((now - t0) / 1000) * speed < total) frame.current = requestAnimationFrame(step);
      else
        later(() => {
          setDemo(null);
          busy.current = false;
        }, 700);
    };
    frame.current = requestAnimationFrame(step);
  };

  const ink: Ink = demo ?? {
    full: tracer.trail.map(x => tracer.shape.edges[x.edge].d),
    part: tracer.lock ? { pts: partial(tracer.lock.o, tracer.lock.s), s: tracer.lock.s } : null,
    head: tracer.head(),
  };
  const showStart = pres.startHint && odd.length === 2 && tracer.used.size === 0 && !tracer.lock && !demo;
  const live = starsForAttempts(attempts, peeked);

  return (
    <>
      <div class="clock">
        <Stars earned={live} size={26} total={3} />
        <button class="btn round" onClick={showSolution} aria-label={t("showMe")} title={t("showMe")}>
          <Icon name="eye" />
        </button>
      </div>
      <div class="board-area" ref={areaRef}>
        {size > 0 && (
          <svg
            ref={svg}
            class={`line-svg ${shake ? "shake" : ""} ${solved ? "solved" : ""}`}
            style={{ width: `${size}px`, height: `${size}px` }}
            viewBox="0 0 100 100"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <rect class="line-panel" width="100" height="100" rx="7" />
            <g class="shape">
              {shape.edges.map((e, i) => (
                <path key={i} class="guide" d={e.d} />
              ))}
              {shape.dots.map((d, i) => (
                <circle key={i} class="deco" cx={d.x} cy={d.y} r={d.r} />
              ))}
              {ink.full.map((d, i) => (
                <path key={i} class="ink" d={d} />
              ))}
              {ink.part && <path class="ink" d={pathData(ink.part.pts)} />}
              {pres.dots && shape.verts.map((v, i) => <circle key={i} class="vert" cx={v[0]} cy={v[1]} r="2.2" />)}
              {showStart && odd.map(i => <circle key={`s${i}`} class="start" cx={shape.verts[i][0]} cy={shape.verts[i][1]} r="5" />)}
              {ink.head && !solved && <circle class="pen" cx={ink.head[0]} cy={ink.head[1]} r="3.2" />}
            </g>
          </svg>
        )}
      </div>
    </>
  );
}

export function Line({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
