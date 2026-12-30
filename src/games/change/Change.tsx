import { useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { getLang, t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { Icon } from "../../ui/Icon";
import { decimalMark, fmtMoney, parseMoney } from "../money";
import { buildQuestion, GAME_ID, LEVELS, MAX_LEVEL, QUESTIONS, START_LEVELS, starsForAnswers, type ChangeLevel } from "./logic";

function Round({ cfg, onDone }: { cfg: ChangeLevel; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const questions = useMemo(() => Array.from({ length: QUESTIONS }, () => buildQuestion(cfg)), [cfg]);
  const first = cfg.askTotal ? "total" : "change";
  const [qi, setQi] = useState(0);
  const [stage, setStage] = useState<"total" | "change">(first);
  const [text, setText] = useState("");
  const [shake, setShake] = useState(false);
  const g = useRef({ answers: 0, mistakes: 0, slips: 0, missed: false, busy: false });
  const lang = getLang();
  const decimals = cfg.step % 100 !== 0;
  const money = (c: number) => fmtMoney(c, lang, decimals);

  const q = questions[qi];
  const want = stage === "total" ? q.total : q.change;

  const answer = (cents: number | null) => {
    const s = g.current;
    if (s.busy || cents === null) return;
    if (cents === want) {
      s.answers++;
      s.missed = false;
      sound.match();
      buzz(10);
      setText("");
      if (stage === "total") return setStage("change");
      if (qi + 1 === QUESTIONS) {
        s.busy = true;
        sound.celebrate();
        setTimeout(() => onDone(starsForAnswers(s.answers, s.slips), { tries: s.answers + s.mistakes, mistakes: s.mistakes }), 600);
        return;
      }
      setQi(qi + 1);
      setStage(first);
    } else {
      s.mistakes++;
      if (!s.missed) s.slips++;
      s.missed = true;
      sound.miss();
      setText("");
      setShake(true);
      setTimeout(() => setShake(false), 400);
    }
  };

  const press = (k: string) => {
    sound.tap();
    if (k === "⌫") return setText(x => x.slice(0, -1));
    if (k === "✓") return answer(parseMoney(text));
    if (k === ".") return setText(x => (x.includes(".") ? x : (x || "0") + "."));
    setText(x => (x.length >= 7 || /\.\d\d$/.test(x) ? x : x + k));
  };

  return (
    <div class="shop">
      <div class="dots" aria-label={`${qi + 1}/${QUESTIONS}`}>
        {Array.from({ length: QUESTIONS }, (_, i) => <i key={i} class={i < qi ? "done" : i === qi ? "now" : ""} />)}
      </div>
      <div class="receipt">
        {q.items.map((it, i) => (
          <span class="line" key={i}>
            <span class="emoji">{it.emoji}</span>
            <b>{money(it.price)}</b>
          </span>
        ))}
        {stage === "change" && (
          <span class="line sum">
            <span>{t("total")}</span>
            <b>{money(q.total)}</b>
          </span>
        )}
        <span class="line paid">
          <span>{t("paid")}</span>
          <b class="note">{money(q.paid)}</b>
        </span>
      </div>
      <div class="ask">{t(stage === "total" ? "askTotal" : "askChange")}</div>

      {cfg.keypad ? (
        <>
          <div class={`answer ${shake ? "shake" : ""}`} aria-live="polite">
            {text ? text.replace(".", decimalMark(lang)) : "\u00a0"}
          </div>
          <div class="pad">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", decimals ? "." : "", "0", "⌫"].map((k, i) =>
              k ? (
                <button key={i} class="btn" onClick={() => press(k)} aria-label={k === "." ? decimalMark(lang) : k}>
                  {k === "." ? decimalMark(lang) : k}
                </button>
              ) : (
                <span key={i} />
              ),
            )}
            <button class="btn success ok" onClick={() => press("✓")} aria-label={t("answer")}>
              <Icon name="check" size={28} />
            </button>
          </div>
        </>
      ) : (
        <div class={`choices ${shake ? "shake" : ""}`}>
          {q.options.map(o => (
            <button key={o} class="btn choice" onClick={() => answer(o)}>
              {money(o)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Change({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} onDone={onDone} />}
    </GameShell>
  );
}
