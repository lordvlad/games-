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
import { buildRound, fitBoard, GAME_ID, LEVELS, MAX_LEVEL, PROMPTS, START_LEVELS, starsForRound, type OppositesLevel } from "./logic";
import "./opposites.css";

const now = () => performance.now() / 1000;
const NEXT_MS = 750;

type Outcome = "first" | "missed";

/** One round: a word, several options, tap its opposite. A wrong tap greys that option out; the clock only runs while a word waits for its answer. */
function Round({ cfg, band, lang, pick, onDone }: { cfg: OppositesLevel; band: Band; lang: Lang; pick: boolean; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const questions = useMemo(() => buildRound(cfg, band, lang), [cfg, band, lang]);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();

  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const g = useRef({ spent: 0, since: 0, picks: 0, mistakes: 0, firstTry: 0, missed: false, locked: false, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ticker = useRef<ReturnType<typeof setInterval>>(undefined);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const ready = w > 0 && h > 0;
  const read = () => g.current.spent + (g.current.since ? now() - g.current.since : 0);
  useEffect(() => {
    if (!ready || g.current.since || g.current.over) return;
    g.current.since = now();
    ticker.current = setInterval(() => setElapsed(read()), 100);
  }, [ready]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearInterval(ticker.current); }, []);

  const q = questions[Math.min(index, questions.length - 1)];

  const choose = (option: string) => {
    const s = g.current;
    if (s.over || s.locked || !s.since || wrong.includes(option)) return;
    s.picks++;
    if (option !== q.answer) {
      s.mistakes++;
      s.missed = true;
      setWrong(list => [...list, option]);
      sound.miss();
      buzz(12);
      return;
    }
    s.locked = true;
    s.spent += now() - s.since;
    s.since = 0;
    if (!s.missed) s.firstTry++;
    setElapsed(s.spent);
    setRight(true);
    setOutcomes(list => [...list, s.missed ? "missed" : "first"]);
    sound.match();
    if (index === questions.length - 1) {
      s.over = true;
      clearInterval(ticker.current);
      sound.celebrate();
      later(() => onDone(starsForRound(cfg, band, s.firstTry, s.spent), { tries: s.picks, mistakes: s.mistakes, resultMs: s.spent * 1000 }), 900);
      return;
    }
    later(() => {
      s.missed = false;
      s.locked = false;
      s.since = now();
      setIndex(i => i + 1);
      setWrong([]);
      setRight(false);
    }, NEXT_MS);
  };

  // live stars: what the round would earn at the pace and accuracy so far
  const answered = outcomes.length;
  const slips = outcomes.filter(o => o === "missed").length + (g.current.missed && !right ? 1 : 0);
  const live = starsForRound(cfg, band, PROMPTS - slips, answered ? (Math.max(elapsed, 0.1) / answered) * PROMPTS : 0.1);

  const fit = fitBoard(w, h, q.options.length, Math.max(...q.options.map(o => o.length)), q.prompt.length);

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
      <div class="opp-dots" role="img" aria-label={`${answered}/${PROMPTS}`}>
        {questions.map((_, i) => (
          <i key={i} class={outcomes[i] ?? (i === index ? "now" : "")} />
        ))}
      </div>
      <div class="board-area opp" ref={areaRef}>
        {ready && (
          <div class={`opp-board ${fit.wide ? "wide" : ""}`} key={index}>
            <div class="opp-side">
              <div class="opp-card" role="heading" aria-level={2} aria-label={`${t("oppositeOf")} ${q.prompt}`} style={{ fontSize: `${fit.promptSize}px` }}>
                {q.prompt}
              </div>
              <div class="opp-arrow" aria-hidden="true">↔️</div>
            </div>
            <div class="opp-options" style={{ gridTemplateColumns: `repeat(${fit.cols}, minmax(0, 1fr))`, gridAutoRows: `${fit.rowHeight}px`, fontSize: `${fit.optionSize}px` }}>
              {q.options.map(o => {
                const miss = wrong.includes(o);
                const good = right && o === q.answer;
                return (
                  <button
                    key={o}
                    class={`opp-option ${miss ? "miss" : ""} ${good ? "good" : ""} ${right && !good ? "rest" : ""}`}
                    disabled={miss}
                    onPointerDown={e => { e.preventDefault(); choose(o); }}
                    onClick={e => e.detail === 0 && choose(o)}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function Opposites({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => {
        const pick = canPickLang(profile.band, level);
        const lang = pick && profile.wordLang ? profile.wordLang : getLang();
        // keyed by language: switching starts a fresh round
        return <Round key={lang} cfg={LEVELS[level - 1]} band={profile.band} lang={lang} pick={pick} onDone={onDone} />;
      }}
    </GameShell>
  );
}
