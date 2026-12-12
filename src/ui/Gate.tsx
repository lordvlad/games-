import { useState } from "preact/hooks";
import { t } from "../core/i18n";
import { Icon } from "./Icon";

const newQuestion = () => ({ a: 3 + Math.floor(Math.random() * 7), b: 3 + Math.floor(Math.random() * 7) });

/** A multiplication question only grown-ups answer quickly. A wrong answer asks a new one. */
export function Gate({ onSolved }: { onSolved: () => void }) {
  const [q, setQ] = useState(newQuestion);
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(0);

  const submit = (e: Event) => {
    e.preventDefault();
    if (value.trim() !== "" && Number(value.trim()) === q.a * q.b) onSolved();
    else {
      setQ(newQuestion());
      setValue("");
      setWrong(n => n + 1);
    }
  };

  return (
    <form key={wrong} class={`gate ${wrong ? "wrong" : ""}`} onSubmit={submit} autocomplete="off">
      <p>{t("gate")}</p>
      <div class="gate-q">{q.a} × {q.b} = ?</div>
      <div class="row">
        <input value={value} onInput={e => setValue((e.target as HTMLInputElement).value)} inputMode="numeric" pattern="[0-9]*" maxLength={3} aria-label={t("answer")} autoFocus />
        <button class="btn success round" type="submit" aria-label={t("answer")}>
          <Icon name="check" />
        </button>
      </div>
    </form>
  );
}

/** Full-screen dialog around the gate; `onClose` on the X or a tap outside. */
export function GateDialog({ onSolved, onClose }: { onSolved: () => void; onClose: () => void }) {
  return (
    <div class="overlay" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="dialog donate">
        <button class="btn round close" onClick={onClose} aria-label={t("close")} title={t("close")}>
          <Icon name="close" />
        </button>
        <Gate onSolved={onSolved} />
      </div>
    </div>
  );
}
