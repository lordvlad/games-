import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Stars } from "../../ui/Stars";
import { cubeGeometry, nearestNode, pickNeighbour, type Pt } from "./graph";
import { drag, emptyPaths, GAME_ID, generate, graphOf, hint, isJoined, MAX_LEVEL, nextCell, ownerMap, PALETTE, parSeconds, press, release, START_LEVELS, starsForRound, validate, type Paths, type Puzzle } from "./logic";
import "./friends.css";

/** Free space around the cube's outline, in cell edges. */
const CUBE_MARGIN = 0.05;
/** A touch this close to a dot's centre (in cell edges) grabs it; dots are 0.87-1 apart, so nearly the whole cube is a target. */
const GRAB = 0.62;

/**
 * One puzzle: press a friend and drag through the dots to its partner; every pair gets its own colour and all dots must be used.
 * The pen rules (cutting, retracting, taps) live in `logic.ts`; this component turns the finger into steps (`nextCell`) and keeps score:
 * a path cut by another path is a mistake (once per path per stroke), so is a board that joins every pair but leaves dots empty.
 */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo<Puzzle>(() => generate(level), [level]);
  const { n, pairs } = puzzle;
  const graph = useMemo(() => graphOf(puzzle), [puzzle]);
  const geo = useMemo(() => (puzzle.cube ? cubeGeometry(n) : null), [puzzle]);
  const par = useMemo(() => parSeconds(graph.size, pairs.length, band), [puzzle, band]);

  const [paths, setPaths] = useState<Paths>(() => emptyPaths(puzzle));
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [solved, setSolved] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [pop, setPop] = useState(-1);
  const [gap, setGap] = useState(false);
  const [flash, setFlash] = useState<number[]>([]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  // the view box: the flat grid is n x n; the cube is its hexagon outline (about 1.73 n wide and 2 n high) plus a margin
  const vb = geo
    ? { x: geo.minX - CUBE_MARGIN, y: geo.minY - CUBE_MARGIN, w: geo.width + 2 * CUBE_MARGIN, h: geo.height + 2 * CUBE_MARGIN }
    : { x: 0, y: 0, w: n, h: n };
  const fit = Math.min(w / vb.w, h / vb.h);
  const size = Math.floor(Math.min(w, h));
  const boxW = geo ? Math.floor(vb.w * fit) : size;
  const boxH = geo ? Math.floor(vb.h * fit) : size;
  /** Centre of a dot in view box units. */
  const xy = (c: number): Pt => (geo ? geo.centres[c] : [(c % n) + 0.5, Math.floor(c / n) + 0.5]);

  const g = useRef({ paths, start: performance.now(), tries: 0, mistakes: 0, hints: 0, over: false, active: -1, tap: false, moved: false, cut: new Set<number>() });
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

  const commit = (next: Paths) => {
    g.current.paths = next;
    setPaths(next);
  };

  const finish = () => {
    const s = g.current;
    s.over = true;
    s.active = -1;
    const seconds = (performance.now() - s.start) / 1000;
    setElapsed(seconds);
    setSolved(true);
    sound.celebrate();
    buzz(14);
    later(() => onDone(starsForRound(s.mistakes, seconds, par, s.hints, level), { tries: Math.max(1, s.tries), mistakes: s.mistakes, resultMs: seconds * 1000 }), 1100);
  };

  const mistake = () => {
    const s = g.current;
    s.mistakes++;
    setMistakes(s.mistakes);
    sound.miss();
    buzz(10);
  };

  const at = (e: PointerEvent): [number, number] => {
    const b = svg.current!.getBoundingClientRect();
    return [vb.x + ((e.clientX - b.left) / b.width) * vb.w, vb.y + ((e.clientY - b.top) / b.height) * vb.h];
  };

  const onDown = (e: PointerEvent) => {
    const s = g.current;
    if (s.over) return;
    e.preventDefault();
    const [x, y] = at(e);
    let cell: number;
    if (geo) cell = nearestNode(geo.centres, x, y, GRAB);
    else cell = x < 0 || y < 0 || x >= n || y >= n ? -1 : Math.floor(y) * n + Math.floor(x);
    if (cell < 0) return;
    const pr = press(puzzle, s.paths, cell);
    if (!pr) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    s.active = pr.active;
    s.tap = pr.tap;
    s.moved = false;
    s.cut.clear();
    commit(pr.paths);
    sound.tap();
  };

  const onMove = (e: PointerEvent) => {
    const s = g.current;
    if (s.active < 0 || s.over) return;
    const [x, y] = at(e);
    let paths = s.paths;
    // a fast finger crosses several dots between two events: follow it one dot at a time
    for (let guard = 0; guard < (geo ? 4 : 2) * n; guard++) {
      const k = s.active;
      const tipCell = paths[k][paths[k].length - 1];
      const c = geo ? pickNeighbour(graph, geo.centres, tipCell, x, y) : nextCell(n, tipCell, x, y);
      if (c < 0) break;
      const step = drag(puzzle, paths, k, c);
      if (step.kind === "none") break;
      if (!s.moved) {
        s.moved = true;
        s.tries++;
      }
      paths = step.paths;
      if (step.cut >= 0 && !s.cut.has(step.cut)) {
        s.cut.add(step.cut);
        mistake();
      }
      if (step.joined) {
        sound.match();
        buzz(8);
        setPop(k);
        later(() => setPop(p => (p === k ? -1 : p)), 500);
        if (pairs.every((q, i) => isJoined(q, paths[i]))) {
          const verdict = validate(puzzle, paths);
          if (verdict === "ok") {
            commit(paths);
            return finish();
          }
          mistake();
          setGap(true);
          later(() => setGap(false), 1400);
        }
      } else if (step.kind === "extend") sound.tap();
    }
    if (paths !== s.paths) commit(paths);
  };

  const onUp = () => {
    const s = g.current;
    if (s.active < 0) return;
    const k = s.active;
    s.active = -1;
    commit(release(s.paths, k, s.tap && !s.moved));
  };

  const tip = () => {
    const s = g.current;
    if (s.over || s.active >= 0) return;
    const h = hint(puzzle, s.paths);
    if (!h) return;
    s.hints++;
    setHints(s.hints);
    commit(h.paths);
    setFlash(h.cells);
    sound.tap();
    later(() => setFlash(f => (f === h.cells ? [] : f)), 1800);
    if (validate(puzzle, h.paths) === "ok") finish();
  };

  const live = starsForRound(mistakes, Math.max(elapsed, 0.1), par, hints, level);
  const owner = ownerMap(puzzle, paths);
  const joined = pairs.map((q, i) => isJoined(q, paths[i]));
  const dotR = geo ? 0.2 : 0.3;
  const discR = 0.42;

  return (
    <div class="fr">
      <div class="fr-panel">
        <div class="fr-chips" role="status" aria-label={`${joined.filter(Boolean).length}/${pairs.length}`}>
          {pairs.map((q, i) => (
            <span key={i} class={`fr-chip ${joined[i] ? "on" : ""}`} style={{ "--c": PALETTE[i] }}>
              {q.emoji}
            </span>
          ))}
        </div>
        <div class="fr-tools">
          <Stars earned={live} size={24} total={3} />
          <button class="btn round fr-tip" onClick={tip} disabled={solved} aria-label={t("friendsTip")} title={t("friendsTip")}>
            <span aria-hidden="true">💡</span>
          </button>
        </div>
      </div>
      <div class="fr-board" ref={areaRef}>
        {boxW > 0 && boxH > 0 && (
          <svg
            ref={svg}
            class={`fr-svg ${geo ? "cube" : ""} ${solved ? "solved" : ""} ${gap ? "gap" : ""}`}
            style={{ width: `${boxW}px`, height: `${boxH}px` }}
            viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
            role="group"
            aria-label={t("friendsBoard")}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {geo ? (
              <>
                <polygon class="fr-hull" points={geo.outline.map(([px, py]) => `${px},${py}`).join(" ")} />
                {geo.tiles.map((tile, c) => (
                  <polygon key={c} class={`fr-tile f${geo.face[c]}`} points={tile.map(([px, py]) => `${px},${py}`).join(" ")} />
                ))}
              </>
            ) : (
              <rect class="fr-field" x={0} y={0} width={n} height={n} rx={0.28} />
            )}
            {Array.from({ length: graph.size }, (_, c) => (
              <circle key={c} class={`fr-dot ${owner[c] < 0 ? "empty" : ""}`} cx={xy(c)[0]} cy={xy(c)[1]} r={dotR} />
            ))}
            {paths.map((path, i) =>
              path.length > 1 ? (
                <polyline key={i} class={`fr-path ${joined[i] ? "joined" : ""}`} style={{ stroke: PALETTE[i] }} points={path.map(c => xy(c).join(",")).join(" ")} />
              ) : null,
            )}
            {flash.map(c => (
              <circle key={`f${c}`} class="fr-flash" cx={xy(c)[0]} cy={xy(c)[1]} r={discR - 0.02} />
            ))}
            {pairs.map((q, i) =>
              [q.a, q.b].map(c => (
                <g key={`${i}-${c}`} class={`fr-friend ${joined[i] ? "joined" : ""} ${pop === i ? "pop" : ""}`} data-pair={i} data-cell={c}>
                  <circle class="fr-disc" cx={xy(c)[0]} cy={xy(c)[1]} r={discR} />
                  <circle class="fr-tint" style={{ fill: PALETTE[i], stroke: PALETTE[i] }} cx={xy(c)[0]} cy={xy(c)[1]} r={discR} />
                  <text class="fr-emoji" x={xy(c)[0]} y={xy(c)[1] + 0.04} font-size={geo ? 0.56 : 0.5}>
                    {q.emoji}
                  </text>
                </g>
              )),
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

export function Friends({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
