import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Dot } from "../dots";
import { cycle, EMPTY, freshRow, GAME_ID, generate, hintSlot, MAX_LEVEL, place, score, START_LEVELS, starsForGuesses, type Guess, type Level } from "./logic";
import "./codebreaker.css";

/** Row height, gap between rows, and the width of a row, all in token diameters (`d`), so one number sizes the whole board. */
const ROW_H = 1.22;
const ROW_GAP = 0.14;
const MAX_D = 54;
/** Pause before the result dialog: after a win a moment of joy, after a loss time to look at the code. */
const WON_MS = 1200;
const LOST_MS = 2400;

/** Width of a row in token diameters: padding, the tokens and their gaps, and (when counted, not positional) the peg cluster. */
const rowWidth = (slots: number, positional: boolean) => 0.6 + slots + (slots - 1) * 0.16 + (positional ? 0 : 0.36 + Math.ceil(slots / 2) * 0.34 + (Math.ceil(slots / 2) - 1) * 0.1);

interface Lay {
  /** Columns the rows are dealt into (read down, then right) and rows per column. */
  cols: number;
  per: number;
  d: number;
}

/** Secret row and guess rows are dealt into 1-3 columns, whichever gives the biggest tokens: tall narrow boards keep one column, wide short ones use more. */
function layout(w: number, h: number, rows: number, slots: number, positional: boolean): Lay {
  const k = rowWidth(slots, positional);
  const colGap = 0.5 * 16;
  let best: Lay = { cols: 1, per: rows, d: 0 };
  for (let cols = 1; cols <= 3; cols++) {
    const per = Math.ceil(rows / cols);
    const byW = (w - (cols - 1) * colGap) / cols / k;
    const byH = h / (per * ROW_H + (per - 1) * ROW_GAP);
    const d = Math.floor(Math.min(byW, byH, MAX_D));
    if (d > best.d) best = { cols, per, d };
  }
  return best;
}

/** One token: a dot of the symbol, or an empty socket. */
function Token({ sym }: { sym: number }) {
  return sym === EMPTY ? null : <Dot key={sym} i={sym} class="cb-dot" />;
}

function Tick() {
  return (
    <svg class="cb-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 12.500l4 4L18 8" />
    </svg>
  );
}

/** The score of a past guess: filled pegs for right symbol, right slot; rings for right symbol, wrong slot; sorted, not tied to slots. */
function Pegs({ guess, slots }: { guess: Guess; slots: number }) {
  const { exact, near } = guess.score;
  return (
    <span class="cb-pegs" style={{ "--pc": Math.ceil(slots / 2) }} role="img" aria-label={`${exact} ${t("codebreakerRight")}, ${near} ${t("codebreakerWrong")}`}>
      {Array.from({ length: slots }, (_, i) => (
        <i key={i} class={i < exact ? "hit" : i < exact + near ? "near" : "off"} />
      ))}
    </span>
  );
}

type Status = "play" | "won" | "lost";

/**
 * One puzzle: a hidden code of symbols. Pick a symbol below and tap the slots to put it there, or tap a slot to run through the
 * symbols; check the row to see how close it is. Every guess stays on the board, so the clues can be put together. The hint button
 * shows one slot of the code for good (and caps the stars); running out of guesses reveals the code and counts as one star.
 */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo(() => generate(level, Math.random, band), [level, band]);
  const { cfg, code, positional, par } = puzzle;
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [row, setRow] = useState<number[]>(() => freshRow(cfg.slots, code, []));
  const [sel, setSel] = useState(EMPTY);
  const [status, setStatus] = useState<Status>("play");
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();

  const timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const playing = status === "play";
  const full = !row.includes(EMPTY);
  const lay = useMemo(() => layout(w, h, cfg.guesses + 1, cfg.slots, positional), [w, h, cfg, positional]);

  const onSlot = (k: number) => {
    if (!playing || revealed.includes(k)) return;
    const next = sel === EMPTY ? cycle(row, k, cfg, revealed) : place(row, k, sel, cfg, revealed);
    setRow(next);
    sound.tap();
  };

  const check = () => {
    if (!playing || !full) return;
    const guess: Guess = { code: row, score: score(code, row, cfg.symbols) };
    const made = [...guesses, guess];
    setGuesses(made);
    setSel(EMPTY);
    const won = guess.score.exact === cfg.slots;
    if (!won && made.length < cfg.guesses) {
      setRow(freshRow(cfg.slots, code, revealed));
      sound.tap();
      return;
    }
    setStatus(won ? "won" : "lost");
    if (won) {
      sound.celebrate();
      buzz(14);
    } else sound.miss();
    const stars = starsForGuesses(made.length, won, par, puzzle.level, revealed.length);
    const detail = { tries: made.length, mistakes: won ? Math.max(0, made.length - par) : made.length };
    timer.current = window.setTimeout(() => onDone(stars, detail), won ? WON_MS : LOST_MS);
  };

  const hint = () => {
    if (!playing || revealed.length >= cfg.slots - 1) return;
    const k = hintSlot(puzzle, guesses, revealed);
    const next = [...revealed, k];
    setRevealed(next);
    // the symbol goes into its slot; without repeats it cannot belong anywhere else in the row
    setRow(row.map((s, i) => (i === k ? code[k] : s === code[k] && !cfg.repeats ? EMPTY : s)));
    sound.match();
    buzz(10);
  };

  const clear = () => {
    if (!playing) return;
    setRow(freshRow(cfg.slots, code, revealed));
    setSel(EMPTY);
    sound.tap();
  };

  const shown = status === "play" ? null : code;
  const cells: Array<"secret" | number> = ["secret", ...Array.from({ length: cfg.guesses }, (_, i) => i)];

  return (
    <div class={`cb ${status}`}>
      <div class="cb-area" ref={areaRef}>
        {lay.d > 0 && (
          <div
            class="cb-board"
            role="group"
            aria-label={t("codebreakerBoard")}
            style={{ "--d": `${lay.d}px`, "--k": rowWidth(cfg.slots, positional), gridTemplateRows: `repeat(${lay.per}, calc(var(--d) * ${ROW_H}))`, gridTemplateColumns: `repeat(${lay.cols}, auto)` }}
          >
            {cells.map(c =>
              c === "secret" ? (
                <div key="secret" class="cb-row secret" role="img" aria-label={t("codebreakerSecret")}>
                  {Array.from({ length: cfg.slots }, (_, k) => (
                    <span key={k} class={`cb-tok ${shown || revealed.includes(k) ? (revealed.includes(k) ? "lock" : "open") : "cover"}`} style={{ animationDelay: `${k * 90}ms` }}>
                      {shown || revealed.includes(k) ? <Token sym={code[k]} /> : <b>?</b>}
                    </span>
                  ))}
                </div>
              ) : c < guesses.length ? (
                <div key={c} class="cb-row past">
                  {guesses[c].code.map((s, k) => (
                    <span key={k} class="cb-tok">
                      <Token sym={s} />
                      {positional && guesses[c].score.mask & (1 << k) ? <Tick /> : null}
                    </span>
                  ))}
                  {!positional && <Pegs guess={guesses[c]} slots={cfg.slots} />}
                </div>
              ) : c === guesses.length && playing ? (
                <div key={c} class="cb-row now">
                  {row.map((s, k) => (
                    <button key={k} class={`cb-tok slot ${s === EMPTY ? "blank" : ""} ${revealed.includes(k) ? "lock" : ""}`} onClick={() => onSlot(k)} aria-label={`${t("codebreakerSlot")} ${k + 1}`}>
                      <Token sym={s} />
                    </button>
                  ))}
                </div>
              ) : (
                <div key={c} class="cb-row ghost" aria-hidden="true">
                  {Array.from({ length: cfg.slots }, (_, k) => (
                    <span key={k} class="cb-tok" />
                  ))}
                </div>
              ),
            )}
          </div>
        )}
      </div>
      <Panel cfg={cfg} sel={sel} row={row} onPick={s => setSel(c => (c === s ? EMPTY : s))} onCheck={check} onClear={clear} onHint={hint} canCheck={playing && full} canClear={playing && row.some((s, k) => s !== EMPTY && !revealed.includes(k))} canHint={playing && revealed.length < cfg.slots - 1} />
    </div>
  );
}

interface PanelProps {
  cfg: Level;
  sel: number;
  row: number[];
  onPick: (s: number) => void;
  onCheck: () => void;
  onClear: () => void;
  onHint: () => void;
  canCheck: boolean;
  canClear: boolean;
  canHint: boolean;
}

/** The symbols to pick from, and the check, clear and hint buttons. Without repeats a symbol already in the row is dimmed. */
function Panel({ cfg, sel, row, onPick, onCheck, onClear, onHint, canCheck, canClear, canHint }: PanelProps) {
  const cols = cfg.symbols <= 4 ? 2 : cfg.symbols <= 6 ? 3 : 4;
  return (
    <div class="cb-panel">
      <div class="cb-palette" style={{ "--n": cfg.symbols, "--cols": cols }}>
        {Array.from({ length: cfg.symbols }, (_, s) => (
          <button key={s} class={`cb-pal ${sel === s ? "sel" : ""} ${!cfg.repeats && row.includes(s) ? "used" : ""}`} onClick={() => onPick(s)} aria-pressed={sel === s} aria-label={`${t("codebreakerSymbol")} ${s + 1}`}>
            <Dot i={s} class="cb-dot" />
          </button>
        ))}
      </div>
      <div class="cb-tools">
        <button class="btn round" onClick={onClear} disabled={!canClear} aria-label={t("codebreakerClear")} title={t("codebreakerClear")}>
          <Icon name="trash" size={26} />
        </button>
        <button class="btn success round big" onClick={onCheck} disabled={!canCheck} aria-label={t("codebreakerCheck")} title={t("codebreakerCheck")}>
          <Icon name="check" size={34} />
        </button>
        <button class="btn round" onClick={onHint} disabled={!canHint} aria-label={t("codebreakerTip")} title={t("codebreakerTip")}>
          <Icon name="bulb" size={26} />
        </button>
      </div>
    </div>
  );
}

export function Codebreaker({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
