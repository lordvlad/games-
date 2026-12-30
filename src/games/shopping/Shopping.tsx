import { useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { getLang, t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { Icon } from "../../ui/Icon";
import { fmtMoney } from "../money";
import { buildPuzzle, GAME_ID, LEVELS, MAX_LEVEL, PUZZLES, START_LEVELS, starsForPuzzles, sumOf, type ShoppingLevel } from "./logic";

function Round({ cfg, onDone }: { cfg: ShoppingLevel; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzles = useMemo(() => Array.from({ length: PUZZLES }, () => buildPuzzle(cfg)), [cfg]);
  const [pi, setPi] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [won, setWon] = useState(false);
  const g = useRef({ solved: 0, mistakes: 0, over: false });
  const lang = getLang();
  const decimals = cfg.step % 100 !== 0;
  const money = (c: number) => fmtMoney(c, lang, decimals);

  const p = puzzles[pi];
  const sum = sumOf(p, picked);
  const left = p.budget - sum;

  const toggle = (i: number) => {
    if (won) return;
    const next = picked.includes(i) ? picked.filter(x => x !== i) : [...picked, i];
    const total = sumOf(p, next);
    sound.tap();
    buzz(6);
    if (total > p.budget && sum <= p.budget) {
      g.current.mistakes++; // went over the money
      sound.miss();
    }
    setPicked(next);
    if (total === p.budget) {
      const s = g.current;
      s.solved++;
      setWon(true);
      sound.match();
      setTimeout(() => {
        if (s.solved === PUZZLES) {
          sound.celebrate();
          onDone(starsForPuzzles(cfg, s.solved, s.mistakes), { tries: s.solved + s.mistakes, mistakes: s.mistakes });
        } else {
          setPi(pi + 1);
          setPicked([]);
          setWon(false);
        }
      }, 900);
    }
  };

  return (
    <div class="shop">
      <div class="dots" aria-label={`${pi + 1}/${PUZZLES}`}>
        {Array.from({ length: PUZZLES }, (_, i) => <i key={i} class={i < pi ? "done" : i === pi ? "now" : ""} />)}
      </div>
      <div class="wallet">
        <span class="pill">
          <span class="emoji">💰</span>
          <b>{money(p.budget)}</b>
        </span>
        <span class={`pill sum ${left < 0 ? "over" : won ? "ok" : ""}`} aria-live="polite">
          <span class="emoji">🛒</span>
          <b>{money(sum)}</b>
        </span>
        <button class="btn round" onClick={() => setPicked([])} aria-label={t("clear")} title={t("clear")} disabled={won || !picked.length}>
          <Icon name="close" />
        </button>
      </div>
      <div class="shelf">
        {p.shelf.map((it, i) => (
          <button key={i} class={`product ${picked.includes(i) ? "in" : ""} ${won && picked.includes(i) ? "ok" : ""}`} onClick={() => toggle(i)} aria-pressed={picked.includes(i)}>
            <span class="emoji">{it.emoji}</span>
            <b>{money(it.price)}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Shopping({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} onDone={onDone} />}
    </GameShell>
  );
}
