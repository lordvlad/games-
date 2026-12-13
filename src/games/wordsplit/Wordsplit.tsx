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
import { canPickLang } from "../words/logic";
import { segments } from "./compounds";
import { buildSheet, cardAt, cardY, canLink, completable, fitSheet, formed, GAME_ID, isSolved, LEVELS, MAX_LEVEL, MIN_PITCH, START_LEVELS, starsForSheet, tryLink, type Link, type Ref, type SheetLevel } from "./logic";
import "./wordsplit.css";

const now = () => performance.now() / 1000;
const TONES = 8;
const DRAG_PX = 10;

type Tone = Link & { tone: number };
const key = (r: Ref) => `${r.col}:${r.i}`;
const same = (a: Ref, b: Ref) => a.col === b.col && a.i === b.i;

/**
 * One sheet, like a page of the puzzle book: words in columns, join two neighbouring words into a new one. Drag from one word to
 * the other, or tap one and then the other. A good link stays drawn in a soft colour and the new word appears below; a wrong one
 * shakes and counts as a mistake. Tapping a joined word loosens it again.
 */
function Round({ cfg, band, lang, pick, onDone }: { cfg: SheetLevel; band: Band; lang: Lang; pick: boolean; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const sheet = useMemo(() => buildSheet(cfg, band, lang), [cfg, band, lang]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const counts = sheet.cols.map(c => c.length);
  const longest = Math.max(...sheet.cols.flat().map(x => x.length));
  const stripH = Math.ceil(sheet.solution.length / (sheet.kind === "pairs" ? 3 : 2)) * 30;
  // A short window (a phone held sideways) cannot also spare room for the formed words: they move into the scrolling sheet.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (w > 0 && h > 0) setCompact((compact ? h - stripH : h) < Math.max(...counts) * MIN_PITCH);
  }, [w, h]);
  const fit = useMemo(() => (w > 0 && h > 0 ? fitSheet(w, h, counts, longest) : null), [w, h, sheet]);

  const [links, setLinks] = useState<Tone[]>([]);
  const [sel, setSel] = useState<Ref | null>(null);
  const [drag, setDrag] = useState<{ from: Ref; x: number; y: number } | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [stuck, setStuck] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const sheetRef = useRef<HTMLDivElement>(null);
  const g = useRef({ start: 0, tries: 0, mistakes: 0, wrong: new Set<string>(), over: false, press: null as null | { from: Ref; x: number; y: number; moved: boolean } });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ticker = useRef<ReturnType<typeof setInterval>>(undefined);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    if (!fit || g.current.start) return;
    g.current.start = now();
    ticker.current = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
  }, [!!fit]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearInterval(ticker.current); }, []);

  const word = (r: Ref) => sheet.cols[r.col][r.i];
  const flash = (keys: string[], set: (k: string[]) => void, ms: number) => {
    set(keys);
    later(() => set([]), ms);
  };

  const attempt = (from: Ref, to: Ref) => {
    const s = g.current;
    if (s.over || to.col === from.col || Math.abs(to.col - from.col) !== 1) return;
    const v = tryLink(sheet, links, from, to);
    if (!v.ok) {
      if (v.reason !== "word") return;
      s.tries++;
      const pair = [word(from), word(to)].sort().join("|");
      if (!s.wrong.has(pair)) {
        s.wrong.add(pair);
        s.mistakes++;
        setMistakes(s.mistakes);
      }
      sound.miss();
      buzz(12);
      flash([key(from), key(to)], setBad, 450);
      return;
    }
    s.tries++;
    const lo = from.col < to.col ? from : to;
    const hi = from.col < to.col ? to : from;
    const tone = links.find(l => l.col + 1 === lo.col && l.to === lo.i)?.tone ?? links.find(l => l.col === hi.col && l.from === hi.i)?.tone ?? [...Array(TONES).keys()].find(x => !links.some(l => l.tone === x)) ?? links.length % TONES;
    const next = [...links, { ...v.link, tone }];
    setLinks(next);
    sound.match();
    buzz(8);
    if (isSolved(sheet, next)) {
      s.over = true;
      const seconds = now() - s.start;
      setElapsed(seconds);
      setDone(true);
      clearInterval(ticker.current);
      sound.celebrate();
      later(() => onDone(starsForSheet(cfg, band, s.mistakes, seconds), { tries: s.tries, mistakes: s.mistakes, resultMs: seconds * 1000 }), 1100);
    } else if (!completable(sheet, next)) {
      s.mistakes++;
      setMistakes(s.mistakes);
      flash([key(lo), key(hi)], setStuck, 3500);
    }
  };

  const tap = (r: Ref) => {
    if (g.current.over) return;
    sound.tap();
    if (!canLink(links, r, sheet.cols.length)) {
      setLinks(links.filter(l => !((l.col === r.col && l.from === r.i) || (l.col + 1 === r.col && l.to === r.i))));
      setStuck([]);
      setSel(null);
    } else if (!sel || same(sel, r) || Math.abs(sel.col - r.col) !== 1) setSel(sel && same(sel, r) ? null : r);
    else {
      attempt(sel, r);
      setSel(null);
    }
  };

  const point = (e: PointerEvent) => {
    const rect = sheetRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const onDown = (e: PointerEvent) => {
    if (!fit || g.current.over) return;
    const p = point(e);
    const from = cardAt(fit, counts, p.x, p.y);
    if (!from) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    g.current.press = { from, ...p, moved: false };
  };
  const onMove = (e: PointerEvent) => {
    const press = g.current.press;
    if (!press) return;
    const p = point(e);
    if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) < DRAG_PX) return;
    press.moved = true;
    setDrag({ from: press.from, ...p });
  };
  const onUp = (e: PointerEvent) => {
    const press = g.current.press;
    g.current.press = null;
    setDrag(null);
    if (!press || !fit) return;
    if (!press.moved) return tap(press.from);
    const p = point(e);
    const to = cardAt(fit, counts, p.x, p.y);
    if (to) attempt(press.from, to);
    setSel(null);
  };
  const onCancel = () => {
    g.current.press = null;
    setDrag(null);
  };

  const live = starsForSheet(cfg, band, mistakes, Math.max(elapsed, 0.1));
  const words = formed(sheet, links);

  const strip = (
    <div class="wp-strip" style={compact ? undefined : { minHeight: `${stripH}px` }} aria-live="polite">
      {stuck.length > 0 && <p class="wp-nudge">{t("piecesStuck")}</p>}
      {stuck.length === 0 &&
        words.map(x => (
          <span key={`${x.link.from}:${x.link.to}`} class={`wp-chip wp-t${x.link.tone}`}>
            {segments(x.compound).map((seg, i) => (seg.link ? <b key={i} class="fuge">{seg.text}</b> : seg.text))}
          </span>
        ))}
    </div>
  );

  const anchor = (r: Ref, toward: number) => ({ x: fit!.xs[r.col] + (toward > r.col ? fit!.cw : 0), y: cardY(fit!, counts[r.col], r.i) });
  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const m = (x1 + x2) / 2;
    return `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
  };

  return (
    <>
      <div class="clock">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{elapsed.toFixed(0)}</b>
        </span>
        <Stars earned={live} size={26} total={3} />
        {pick && (
          <button class="btn round lang" onClick={() => store.setWordLang(lang === "de" ? "en" : "de")} aria-label={t("wordLang")} title={t("wordLang")}>
            {lang.toUpperCase()}
          </button>
        )}
      </div>
      <div class="board-area wp-area" ref={areaRef}>
        {fit && (
          <div class="wp-stack">
            <div
              class={`wp-sheet ${done ? "done" : ""} ${fit.height > h ? "scroll" : ""}`}
              ref={sheetRef}
              style={{ height: `${fit.height}px` }}
              aria-label={t("wordsplit")}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
            >
              <svg class="wp-lines" width={w} height={fit.height} aria-hidden="true">
                {links.map(l => {
                  const a = anchor({ col: l.col, i: l.from }, l.col + 1);
                  const b = anchor({ col: l.col + 1, i: l.to }, l.col);
                  return <path key={`${l.col}:${l.from}`} class={`wp-line wp-t${l.tone}`} d={curve(a.x, a.y, b.x, b.y)} />;
                })}
                {drag && (() => {
                  const a = anchor(drag.from, drag.x > fit.xs[drag.from.col] + fit.cw / 2 ? drag.from.col + 1 : drag.from.col - 1);
                  return <path class="wp-line rubber" d={curve(a.x, a.y, drag.x, drag.y)} />;
                })()}
              </svg>
              {sheet.cols.flatMap((col, c) =>
                col.map((text, i) => {
                  const r = { col: c, i };
                  const k = key(r);
                  const link = links.find(l => (l.col === c && l.from === i) || (l.col + 1 === c && l.to === i));
                  const cls = ["wp-card", link ? `linked wp-t${link.tone}` : "", sel && same(sel, r) ? "sel" : "", drag && same(drag.from, r) ? "sel" : "", bad.includes(k) ? "bad" : "", stuck.includes(k) ? "stuck" : ""].join(" ");
                  return (
                    <div
                      key={`${c}:${text}`}
                      class={cls}
                      role="button"
                      tabIndex={0}
                      aria-label={text}
                      aria-pressed={!!link}
                      style={{ left: `${fit.xs[c]}px`, top: `${cardY(fit, counts[c], i) - fit.ch / 2}px`, width: `${fit.cw}px`, height: `${fit.ch}px`, fontSize: `${fit.fontSize}px` }}
                      onKeyDown={e => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), tap(r))}
                    >
                      {text}
                    </div>
                  );
                }),
              )}
            </div>
            {compact && strip}
          </div>
        )}
      </div>
      {!compact && strip}
    </>
  );
}

export function Wordsplit({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => {
        const pick = canPickLang(profile.band, level);
        const lang = pick && profile.wordLang ? profile.wordLang : getLang();
        // keyed by language: switching starts a fresh sheet
        return <Round key={lang} cfg={LEVELS[level - 1]} band={profile.band} lang={lang} pick={pick} onDone={onDone} />;
      }}
    </GameShell>
  );
}
