import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { avoidableMiss, bestFit, buildDeck, flipBackMs, GAME_ID, LEVELS, MAX_LEVEL, previewFor, START_LEVELS, starsForRound, type MemoryLevel } from "./logic";

interface Burst {
  id: number;
  left: number;
  top: number;
  bits: { emoji: string; dx: number; dy: number; rot: number }[];
}
let burstId = 0;
const BURST_EMOJI = ["⭐", "✨", "🌟", "🎈", "💛", "🌸"];

function makeBurst(left: number, top: number): Burst {
  const bits = Array.from({ length: 8 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
    const dist = 50 + Math.random() * 60;
    return { emoji: BURST_EMOJI[i % BURST_EMOJI.length], dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist - 24, rot: (Math.random() - 0.5) * 200 };
  });
  return { id: ++burstId, left, top, bits };
}

interface RoundProps {
  cfg: MemoryLevel;
  band: Band;
  onDone: (stars: StarRating, detail?: RoundDetail) => void;
}

/** One board. Remounted (via key) for every new deal, so all state starts clean. */
function Round({ cfg, band, onDone }: RoundProps) {
  const deck = useMemo(() => buildDeck(cfg), [cfg]);
  const pairsTotal = Math.floor(deck.length / 2);
  const previewMs = previewFor(cfg, band);

  const [peeking, setPeeking] = useState(true);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [wobble, setWobble] = useState<number[]>([]);
  const [bursts, setBursts] = useState<Burst[]>([]);

  // Mutable game state lives in a ref so the timers below never read stale closures.
  const g = useRef({ locked: true, attempts: 0, misses: 0, turned: new Set<number>(), pairs: 0, open: [] as number[] });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));

  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const gap = Math.round(Math.min(14, Math.max(6, Math.min(w, h) * 0.025)));
  const fit = bestFit(w, h, cfg.cols, cfg.rows, gap);
  const fitRef = useRef({ fit, gap });
  fitRef.current = { fit, gap };

  useEffect(() => {
    later(() => {
      setPeeking(false);
      g.current.locked = false;
      const free = deck.find(c => c.free);
      if (free) setMatched([free.id]);
    }, previewMs);
    return () => timers.current.forEach(clearTimeout);
  }, []);

  const burst = (index: number) => {
    const { fit, gap } = fitRef.current;
    const b = makeBurst((index % fit.cols) * (fit.size + gap) + fit.size / 2, Math.floor(index / fit.cols) * (fit.size + gap) + fit.size / 2);
    setBursts(list => [...list, b]);
    later(() => setBursts(list => list.filter(x => x.id !== b.id)), 1200);
  };

  const press = (i: number) => {
    const s = g.current;
    if (s.locked || matched.includes(i) || s.open.includes(i)) return;
    sound.tap();
    buzz(8);
    s.open = [...s.open, i];
    setOpen(s.open);
    if (s.open.length < 2) return;

    s.attempts++;
    s.locked = true;
    const [a, b] = s.open;
    if (deck[a].emoji === deck[b].emoji) {
      sound.match();
      later(() => {
        setMatched(m => [...m, a, b]);
        s.open = [];
        setOpen([]);
        s.pairs++;
        burst(b);
        if (s.pairs === pairsTotal) {
          sound.celebrate();
          later(() => onDone(starsForRound(pairsTotal, s.misses), { tries: s.attempts, mistakes: s.misses }), 750);
        } else s.locked = false;
      }, 260);
    } else {
      if (avoidableMiss(deck, s.turned, a, b)) s.misses++;
      s.turned.add(a).add(b);
      sound.miss();
      later(() => setWobble([a, b]), 280);
      later(() => {
        s.open = [];
        setOpen([]);
        setWobble([]);
        s.locked = false;
      }, flipBackMs[band]);
    }
  };

  return (
    <>
      <div class="peek" style={{ opacity: peeking ? "1" : "0" }} aria-hidden="true">
        <Icon name="eye" size={24} />
        <div class="peek-track">
          <div class="peek-bar" style={{ animationDuration: `${previewMs}ms` }} />
        </div>
      </div>
      <div class="board-area" ref={areaRef}>
        {fit.size > 0 && (
          <div class="board" style={{ gridTemplateColumns: `repeat(${fit.cols}, ${fit.size}px)`, gap: `${gap}px`, fontSize: `${fit.size * 0.5}px` }}>
            {deck.map((card, i) => {
              const isMatched = matched.includes(i);
              const faceUp = peeking || isMatched || open.includes(i);
              return (
                <button
                  key={card.id}
                  class={`card ${faceUp ? "up" : ""} ${isMatched ? "matched" : ""} ${wobble.includes(i) ? "wobble" : ""} ${card.free ? "free" : ""}`}
                  style={{ width: `${fit.size}px`, height: `${fit.size}px` }}
                  aria-label={faceUp ? card.emoji : t("card")}
                  onClick={() => press(i)}
                >
                  <span class="card-inner">
                    <span class="face back" />
                    <span class="face front">{card.emoji}</span>
                  </span>
                </button>
              );
            })}
            {bursts.map(b => (
              <span key={b.id} class="burst" style={{ left: `${b.left}px`, top: `${b.top}px` }}>
                {b.bits.map((p, k) => (
                  <i key={k} style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--rot": `${p.rot}deg` } as any}>
                    {p.emoji}
                  </i>
                ))}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function Memory({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
