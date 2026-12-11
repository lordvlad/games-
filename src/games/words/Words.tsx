import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { getLang, t, type Lang } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import { store } from "../../core/store";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { buildPuzzle, canPickLang, cellKey, GAME_ID, LEVELS, matchCells, MAX_LEVEL, snapLine, START_LEVELS, starsForTime, type WordsLevel } from "./logic";

const now = () => performance.now() / 1000;
const TONES = 6;

/** One puzzle. Drag over the letters of a word; found words stay coloured and are crossed off the list. */
function Round({ cfg, band, lang, pick, onDone }: { cfg: WordsLevel; band: Band; lang: Lang; pick: boolean; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo(() => buildPuzzle(cfg, band, lang), [cfg, band, lang]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const cell = Math.floor(Math.min(w, h) / puzzle.size);

  const [found, setFound] = useState<string[]>([]);
  const [sel, setSel] = useState<[number, number][]>([]);
  const [bad, setBad] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const g = useRef({ start: 0, anchor: null as [number, number] | null, found: new Set<string>(), mistakes: 0, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ticker = useRef<ReturnType<typeof setInterval>>(undefined);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    if (cell <= 0 || g.current.start) return;
    g.current.start = now();
    ticker.current = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
  }, [cell > 0]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearInterval(ticker.current); }, []);

  const tone = useMemo(() => {
    const m = new Map<string, number>();
    puzzle.words.forEach((p, i) => p.cells.forEach(([c, r]) => m.set(`${p.word.w}|${cellKey(c, r)}`, i % TONES)));
    return m;
  }, [puzzle]);
  const foundCells = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of puzzle.words) if (found.includes(p.word.w)) p.cells.forEach(([c, r]) => m.set(cellKey(c, r), tone.get(`${p.word.w}|${cellKey(c, r)}`)!));
    return m;
  }, [found, puzzle]);
  const selKeys = new Set(sel.map(([c, r]) => cellKey(c, r)));

  const cellAt = (e: PointerEvent): [number, number] => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const px = (e.clientX - r.left) / (r.width / puzzle.size);
    const py = (e.clientY - r.top) / (r.height / puzzle.size);
    return [Math.min(puzzle.size - 1, Math.max(0, Math.floor(px))), Math.min(puzzle.size - 1, Math.max(0, Math.floor(py)))];
  };
  const onDown = (e: PointerEvent) => {
    if (g.current.over) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    g.current.anchor = cellAt(e);
    setSel([g.current.anchor]);
    sound.tap();
  };
  const onMove = (e: PointerEvent) => {
    const a = g.current.anchor;
    if (a) setSel(snapLine(a, cellAt(e), puzzle.size));
  };
  const onUp = () => {
    const s = g.current;
    if (!s.anchor) return;
    s.anchor = null;
    const hit = matchCells(puzzle, sel, s.found);
    if (hit) {
      s.found.add(hit.w);
      setFound([...s.found]);
      sound.match();
      buzz(10);
      if (s.found.size === puzzle.words.length) {
        s.over = true;
        const total = now() - s.start;
        setElapsed(total);
        sound.celebrate();
        later(() => onDone(starsForTime(cfg, band, total), { tries: s.found.size + s.mistakes, mistakes: s.mistakes, resultMs: total * 1000 }), 900);
      }
    } else if (sel.length >= 2) {
      s.mistakes++;
      sound.miss();
      setBad(true);
      later(() => setBad(false), 350);
    }
    setSel([]);
  };

  const live = starsForTime(cfg, band, Math.max(elapsed, 0.1));

  return (
    <>
      <div class="clock">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{elapsed.toFixed(1)}</b>
        </span>
        <Stars earned={live} size={26} total={3} />
        {pick && (
          <button class="btn round lang" onClick={() => store.setWordLang(lang === "de" ? "en" : "de")} aria-label={t("wordLang")} title={t("wordLang")}>
            {lang.toUpperCase()}
          </button>
        )}
      </div>
      <div class="board-area" ref={areaRef}>
        {cell > 0 && (
          <div
            class={`ws-grid ${bad ? "bad" : ""}`}
            style={{ gridTemplateColumns: `repeat(${puzzle.size}, ${cell}px)`, gridAutoRows: `${cell}px`, fontSize: `${Math.max(11, cell * 0.52)}px` }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {puzzle.grid.flatMap((row, r) =>
              row.map((letter, c) => {
                const k = cellKey(c, r);
                const f = foundCells.get(k);
                return (
                  <span key={k} class={`ws-cell ${f !== undefined ? `found t${f}` : ""} ${selKeys.has(k) ? "sel" : ""}`}>
                    {letter}
                  </span>
                );
              }),
            )}
          </div>
        )}
      </div>
      <ul class="ws-words" aria-label={t("words")}>
        {puzzle.words.map(p => (
          <li key={p.word.w} class={found.includes(p.word.w) ? "done" : ""}>
            {band === "tiny" && p.word.emoji && <span class="ws-emoji">{p.word.emoji}</span>}
            {p.word.w.toUpperCase()}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Words({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => {
        const pick = canPickLang(profile.band, level);
        const lang = pick && profile.wordLang ? profile.wordLang : getLang();
        // keyed by language: switching starts a fresh puzzle
        return <Round key={lang} cfg={LEVELS[level - 1]} band={profile.band} lang={lang} pick={pick} onDone={onDone} />;
      }}
    </GameShell>
  );
}
