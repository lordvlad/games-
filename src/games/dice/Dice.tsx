import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t, type Key } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { FACES, GAME_ID, generate, MAX_LEVEL, matrixOf, orientsOf, parSeconds, sideOf, START_LEVELS, starsForRound, STEP, type Dir, type Face, type Orient, type Puzzle, type Side } from "./logic";
import "./dice.css";

/** The game is drawn like the puzzle book: seen from the south-east above, grid corner NW at the top. North points up-right, east down-right. */
const TILT = 52;
const COS = Math.cos((TILT * Math.PI) / 180);
const SIN = Math.sin((TILT * Math.PI) / 180);
/** Cube edge as a share of the cell edge: small enough to leave the path around it readable. */
const DIE = 0.66;

const PIPS: Record<Face, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [2, 1], [3, 1], [1, 3], [2, 3], [3, 3]],
};

function Pips({ v }: { v: Face }) {
  return (
    <>
      {PIPS[v].map(([r, c]) => (
        <i key={`${r}${c}`} class={v === 1 ? "pip one" : "pip"} style={{ gridRow: `${r}`, gridColumn: `${c}` }} />
      ))}
    </>
  );
}

/** Brightness per place the face lies at, so top, front-left and front-right read as three different planes. */
const LIGHT: Record<Side, number> = { U: 1.06, S: 0.93, E: 0.8, N: 0.74, W: 0.82, D: 0.6 };

/** Six faces in the die's own frame (1 up, 2 south, 3 east, 4 west, 5 north, 6 down); the cube's transform turns them. `hide` covers one face with a question mark. */
function Cube({ cubeRef, hide }: { cubeRef: { current: HTMLDivElement | null }; hide: Face | null }) {
  return (
    <div class="d3" ref={cubeRef}>
      {FACES.map(v => (
        <div key={v} data-v={v} class={`f f${v} ${hide === v ? "blank" : ""}`}>
          {hide === v ? <b aria-label={t("diceUnknown")}>?</b> : <Pips v={v} />}
        </div>
      ))}
    </div>
  );
}

/** Lays the cube in orientation `o`, lifted by `lift` px; faces take their light from where they lie in `shade` (the next pose while a roll is under way). */
function poseCube(el: HTMLElement, o: Orient, lift: number, shade: Orient = o) {
  el.style.transform = `translateZ(${lift}px) matrix3d(${matrixOf(o).join(",")})`;
  for (const f of Array.from(el.children) as HTMLElement[]) f.style.filter = `brightness(${LIGHT[sideOf(shade, Number(f.dataset.v) as Face)]})`;
}

/** The die rolls about the bottom edge it tips over, while sliding the rest of the way to the middle of the next cell (the cube is smaller than a cell). */
const TIP: Record<Dir, { axis: string; deg: number }> = {
  E: { axis: "0,1,0", deg: 90 },
  W: { axis: "0,1,0", deg: -90 },
  S: { axis: "1,0,0", deg: -90 },
  N: { axis: "1,0,0", deg: 90 },
};

function rollFrames(dir: Dir, s: number, c: number): Keyframe[] {
  const { axis, deg } = TIP[dir];
  const { dc, dr } = STEP[dir];
  const h = s / 2;
  const slide = c - s;
  const at = (k: number) => `translate3d(${dc * slide * k}px,${dr * slide * k}px,0) translate3d(${dc * h}px,${dr * h}px,0) rotate3d(${axis},${deg * k}deg) translate3d(${-dc * h}px,${-dr * h}px,0)`;
  return [{ transform: at(0) }, { transform: at(1) }];
}

// ---- the question icon ----

type P3 = [number, number, number];
const CORNERS: Record<Side, P3[]> = {
  U: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  D: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]],
  S: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  N: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]],
  E: [[1, -1, 1], [1, 1, 1], [1, 1, -1], [1, -1, -1]],
  W: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
};
/** Same view as the board: turn 45 degrees about the vertical, then tilt. */
const project = ([x, y, z]: P3) => `${((Math.SQRT1_2 * (x - y)) * 0.5).toFixed(3)},${((Math.SQRT1_2 * (x + y) * COS - z * SIN) * 0.5).toFixed(3)}`;
const outline = (s: Side) => CORNERS[s].map(project).join(" ");
const NAME: Record<Side, Key> = { U: "diceTop", D: "diceBottom", S: "diceFrontLeft", E: "diceFrontRight", W: "diceBackLeft", N: "diceBackRight" };
const HIDDEN_SIDES: Side[] = ["D", "N", "W"];
const SEEN_SIDES: Side[] = ["U", "S", "E"];

/** A small see-through die with the asked place painted. */
function AskIcon({ side }: { side: Side }) {
  return (
    <svg class="dice-ask" viewBox="-0.62 -0.62 1.24 1.24" role="img" aria-label={t(NAME[side])}>
      {HIDDEN_SIDES.map(s => (
        <polygon key={s} class={`ak back ${s === side ? "on" : ""}`} points={outline(s)} />
      ))}
      {SEEN_SIDES.map(s => (
        <polygon key={s} class={`ak front ${s === side ? "on" : ""}`} points={outline(s)} />
      ))}
      {HIDDEN_SIDES.includes(side) && <polygon class="ak mark" points={outline(side)} />}
    </svg>
  );
}

// ---- the board ----

/** The floor: pastel cells, the shaded end cell, the red path with an arrowhead on every step. `done` steps are drawn darker. */
function Floor({ puzzle, size, done }: { puzzle: Puzzle; size: number; done: number }) {
  const { n, cells } = puzzle;
  const mid = cells.map(p => ({ x: p.c + 0.5, y: p.r + 0.5 }));
  const end = cells[cells.length - 1], first = cells[0];
  const line = (upTo: number) => mid.slice(0, upTo + 1).map(p => `${p.x},${p.y}`).join(" ");
  const arrows = puzzle.dirs.map((_, i) => {
    const a = mid[i], b = mid[i + 1];
    const mx = a.x + (b.x - a.x) * 0.58, my = a.y + (b.y - a.y) * 0.58;
    const dx = b.x - a.x, dy = b.y - a.y;
    const f = (u: number, v: number) => `${(mx + dx * u - dy * v).toFixed(3)},${(my + dy * u + dx * v).toFixed(3)}`;
    return <polygon key={i} class={`arrow ${i < done ? "walked" : ""}`} points={`${f(0.2, 0)} ${f(-0.14, 0.17)} ${f(-0.14, -0.17)}`} />;
  });
  return (
    <svg class="dice-floor" viewBox={`0 0 ${n} ${n}`} width={size} height={size} aria-hidden="true">
      <rect class="base" x="-0.05" y="-0.05" width={n + 0.1} height={n + 0.1} rx="0.2" />
      {Array.from({ length: n * n }, (_, i) => {
        const c = i % n, r = Math.floor(i / n);
        const isEnd = c === end.c && r === end.r;
        return <rect key={i} class={`cell ${(c + r) % 2 ? "alt" : ""} ${isEnd ? "end" : ""} ${c === first.c && r === first.r ? "start" : ""}`} x={c + 0.04} y={r + 0.04} width="0.92" height="0.92" rx="0.14" />;
      })}
      <circle class="goal" cx={end.c + 0.5} cy={end.r + 0.5} r="0.3" />
      <polyline class="trail" points={line(cells.length - 1)} />
      {done > 0 && <polyline class="trail walked" points={line(done)} />}
      {arrows}
    </svg>
  );
}

const quick = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One puzzle: roll the die along the red path in your head and tap what shows at the asked place. */
function Round({ level, band, onDone }: { level: number; band: Profile["band"]; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo<Puzzle>(() => generate(level), [level]);
  const orients = useMemo(() => orientsOf(puzzle), [puzzle]);
  const steps = puzzle.dirs.length;
  const par = useMemo(() => parSeconds(steps, band, puzzle.ask), [puzzle, band]);

  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<Face[]>([]);
  const [shake, setShake] = useState<Face | null>(null);
  const [good, setGood] = useState<Face | null>(null);
  const [peeked, setPeeked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ start: performance.now(), tries: 0, mistakes: 0, peeked: false, over: false, dead: false, token: 0 });
  const timers = useRef<number[]>([]);
  const anim = useRef<Animation | null>(null);
  const pose = useRef(0);
  const dieRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);
  const cubeRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const [stageRef, { w, h }] = useSize<HTMLDivElement>();

  const n = puzzle.n;
  const B = w > 0 && h > 0 ? Math.floor(Math.min(w / Math.SQRT2, h / (Math.SQRT2 * COS + (DIE * SIN) / n)) * 0.97) : 0;
  const cell = B / n;
  const s = cell * DIE;
  const geo = useRef({ cell, s });
  geo.current = { cell, s };

  const hide = puzzle.hidden && !revealed ? puzzle.start[puzzle.hidden] : null;

  useEffect(() => {
    const tick = setInterval(() => !g.current.over && setElapsed((performance.now() - g.current.start) / 1000), 500);
    const state = g.current;
    return () => {
      clearInterval(tick);
      state.dead = true;
      state.token++;
      timers.current.forEach(clearTimeout);
      anim.current?.cancel();
    };
  }, []);
  const sleep = (ms: number) => new Promise<void>(r => void timers.current.push(window.setTimeout(r, ms)));

  /** Puts the die at rest after step `i`. Only styles change, so a roll can be swapped for its end pose without a repaint in between. */
  const place = (i: number) => {
    const dp = dieRef.current, cube = cubeRef.current;
    if (!dp || !cube || geo.current.cell <= 0) return;
    const at = puzzle.cells[i];
    dp.style.transform = `translate3d(${(at.c + 0.5) * geo.current.cell}px,${(at.r + 0.5) * geo.current.cell}px,0)`;
    poseCube(cube, orients[i], geo.current.s / 2);
    pose.current = i;
  };
  useLayoutEffect(() => place(pose.current), [B, puzzle]);
  useLayoutEffect(() => {
    if (heroRef.current) poseCube(heroRef.current, orients[0], 0);
  }, [orients]);

  /** Rolls the die from the cell of step `i` to the next one; false if the round was left meanwhile. */
  const rollStep = (i: number, ms: number) =>
    new Promise<boolean>(resolve => {
      const el = rollRef.current, cube = cubeRef.current;
      if (!el || !cube || g.current.dead) return resolve(false);
      poseCube(cube, orients[i], geo.current.s / 2, orients[i + 1]);
      const a = el.animate(rollFrames(puzzle.dirs[i], geo.current.s, geo.current.cell), { duration: ms, easing: ms > 200 ? "cubic-bezier(0.45, 0.05, 0.55, 0.95)" : "linear", fill: "forwards" });
      anim.current = a;
      a.onfinish = () => {
        place(i + 1);
        a.oncancel = null;
        a.cancel();
        anim.current = null;
        resolve(true);
      };
      a.oncancel = () => resolve(false);
    });

  /** The whole walk from the start cell, one roll after the other. */
  const play = async (ms: number) => {
    const run = ++g.current.token;
    setBusy(true);
    place(0);
    setDone(0);
    if (quick()) ms = 1;
    await sleep(ms > 200 ? 350 : 80);
    for (let i = 0; i < steps; i++) {
      const ok = await rollStep(i, ms);
      if (!ok || g.current.token !== run || g.current.dead) return;
      setDone(i + 1);
      await sleep(ms > 200 ? 90 : 0);
    }
    setBusy(false);
  };

  const showMe = () => {
    if (busy || g.current.over) return;
    g.current.peeked = true;
    setPeeked(true);
    setRevealed(true);
    sound.tap();
    void play(560);
  };

  const answer = async (v: Face) => {
    const s0 = g.current;
    if (busy || s0.over || wrong.includes(v)) return;
    s0.tries++;
    if (v !== puzzle.answer) {
      s0.mistakes++;
      setMistakes(s0.mistakes);
      setWrong(x => [...x, v]);
      setShake(v);
      sound.miss();
      buzz(10);
      timers.current.push(window.setTimeout(() => setShake(c => (c === v ? null : c)), 500));
      return;
    }
    s0.over = true;
    const seconds = (performance.now() - s0.start) / 1000;
    setElapsed(seconds);
    setGood(v);
    setRevealed(true);
    sound.match();
    buzz(8);
    if (!s0.peeked) await play(Math.min(420, Math.max(150, 2800 / steps)));
    else setBusy(true);
    await sleep(500);
    if (s0.dead) return;
    sound.celebrate();
    await sleep(700);
    if (s0.dead) return;
    onDone(starsForRound(s0.mistakes, seconds, par, s0.peeked), { tries: s0.tries, mistakes: s0.mistakes, resultMs: seconds * 1000 });
  };

  const live = starsForRound(mistakes, Math.max(elapsed, 0.1), par, peeked);
  const sceneStyle =
    B > 0
      ? `width:${B}px;height:${B}px;left:${(w - B) / 2}px;top:${(h - B) / 2}px;--s:${s}px;transform:translateY(${(s * SIN) / 2}px) rotateX(${TILT}deg) rotateZ(45deg)`
      : "display:none";

  return (
    <div class="dice">
      <div class="clock">
        <Stars earned={live} size={26} total={3} />
        <button class="btn round" onClick={showMe} disabled={busy || good !== null} aria-label={t("showMe")} title={t("showMe")}>
          <Icon name="eye" />
        </button>
      </div>
      <div class="dice-stage" ref={stageRef}>
        <div class="dice-scene" style={sceneStyle}>
          <Floor puzzle={puzzle} size={B} done={done} />
          <div class="d-pos" ref={dieRef}>
            <div class="d-roll" ref={rollRef}>
              <Cube cubeRef={cubeRef} hide={hide} />
            </div>
          </div>
        </div>
      </div>
      <div class="dice-panel">
        <div class="dice-info">
          <div class="dice-hero" role="img" aria-label={t("diceYourDie")} title={t("diceYourDie")}>
            <div class="hero-scene" style={`transform:rotateX(${TILT}deg) rotateZ(45deg)`}>
              <Cube cubeRef={heroRef} hide={hide} />
            </div>
          </div>
          <AskIcon side={puzzle.ask} />
        </div>
        <div class="dice-answers" role="group">
          {FACES.map(v => (
            <button
              key={v}
              class={`dice-ans ${wrong.includes(v) ? "off" : ""} ${shake === v ? "bad" : ""} ${good === v ? "good" : ""}`}
              onClick={() => answer(v)}
              disabled={busy || wrong.includes(v)}
              aria-label={String(v)}
            >
              <span class="pipface">
                <Pips v={v} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Dice({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
