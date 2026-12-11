import { useEffect, useState } from "preact/hooks";
import { t } from "../core/i18n";
import { Icon } from "./Icon";

const KOFI = "https://ko-fi.com/waldemarreusch";
const bridge = (window as any).AndroidBridge as { openUrl(url: string): void } | undefined;

const newQuestion = () => {
  const a = 3 + Math.floor(Math.random() * 7);
  const b = 3 + Math.floor(Math.random() * 7);
  return { a, b };
};

/** The Ko-fi heart sits behind a maths question for adults; no third-party script is ever loaded. */
export function Donate() {
  // Browsers only show the heart once the page is trusted (HTTPS or service worker): the link must not appear on a plain dev origin.
  const [visible, setVisible] = useState(() => !!bridge || location.protocol === "https:" || !!navigator.serviceWorker?.controller);
  useEffect(() => {
    const on = () => setVisible(!!bridge || location.protocol === "https:" || !!navigator.serviceWorker?.controller);
    navigator.serviceWorker?.addEventListener("controllerchange", on);
    return () => navigator.serviceWorker?.removeEventListener("controllerchange", on);
  }, []);

  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(newQuestion);
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(0);
  const [solved, setSolved] = useState(false);

  const show = () => { setQ(newQuestion()); setValue(""); setSolved(false); setOpen(true); };
  const close = () => setOpen(false);

  const submit = (e: Event) => {
    e.preventDefault();
    if (Number(value.trim()) === q.a * q.b && value.trim() !== "") {
      if (bridge) {
        // The WebView must not navigate away from the app: hand the page to the system browser.
        close();
        bridge.openUrl(KOFI);
      } else setSolved(true);
    } else {
      setQ(newQuestion());
      setValue("");
      setWrong(n => n + 1);
    }
  };

  if (!visible) return null;
  return (
    <>
      <button class="btn round corner right heart" onClick={show} aria-label={t("donate")} title={t("donate")}>
        <svg class="icon" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20.500C5.500 15.500 3 12.200 3 8.800 3 6.300 4.900 4.500 7.200 4.500c1.800 0 3.500 1 4.800 3 1.300-2 3-3 4.800-3C19.100 4.500 21 6.300 21 8.800c0 3.400-2.500 6.700-9 11.700z" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <div class="overlay" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && close()}>
          <div class="dialog donate">
            <button class="btn round close" onClick={close} aria-label={t("close")} title={t("close")}>
              <Icon name="close" />
            </button>
            {solved ? (
              <a class="btn kofi" href={KOFI} target="_blank" rel="noopener noreferrer">
                {t("kofi")}
              </a>
            ) : (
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
            )}
          </div>
        </div>
      )}
    </>
  );
}
