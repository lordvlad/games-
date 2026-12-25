import { useState } from "preact/hooks";
import { t, type Key } from "../core/i18n";
import { store } from "../core/store";
import { BANDS, type Band, type Profile } from "../core/types";
import { FloatTools } from "./Chrome";
import { Donate } from "./Donate";
import { GateDialog } from "./Gate";
import { Icon } from "./Icon";

const AVATARS = ["🦊", "🐼", "🐸", "🦄", "🐙", "🦉", "🐯", "🐨", "🐰", "🐻", "🦁", "🐧"];
/** Avatar backgrounds: light pastel and its dark-mode counterpart. */
const TINTS = [
  ["#ffe3dc", "#5a453f"],
  ["#dff1e6", "#3f5a4a"],
  ["#e3e5ff", "#3f415a"],
  ["#fff1cf", "#5a523f"],
  ["#f6e1f5", "#5a3f58"],
  ["#d9f0f5", "#3f555a"],
];

export function Avatar({ profile, index = 0, size = 56 }: { profile: Profile; index?: number; size?: number }) {
  return (
    <span class="avatar" style={`width: ${size}px; height: ${size}px; font-size: ${size * 0.56}px; --tint: ${TINTS[index % TINTS.length][0]}; --tint-dark: ${TINTS[index % TINTS.length][1]}`} aria-hidden="true">
      {profile.avatar}
    </span>
  );
}

const isApp = !!(window as any).AndroidBridge;

/** "Who is playing?" grid. Download, donate and the (grown-up gated) settings live here, away from the games. */
export function ProfilePicker({ profiles, onPick, onNew, onSettings }: { profiles: Profile[]; onPick: (p: Profile) => void; onNew: () => void; onSettings: () => void }) {
  const [gate, setGate] = useState(false);
  return (
    <section class="screen center">
      <FloatTools />
      <h1 class="title">{t("who")}</h1>
      <div class="profile-grid">
        {profiles.map((p, i) => (
          <div class="profile-tile-wrap" key={p.id}>
            <button class="profile-tile" onClick={() => onPick(p)} aria-label={p.name}>
              <Avatar profile={p} index={i} size={88} />
              <span class="profile-name">{p.name}</span>
              <span class="profile-stars">
                <Icon name="star" size={16} /> {p.stars}
              </span>
            </button>
          </div>
        ))}
        <button class="profile-tile add" onClick={onNew} aria-label={t("newPlayer")}>
          <span class="avatar add-avatar">
            <Icon name="plus" size={36} />
          </span>
          <span class="profile-name">{t("newPlayer")}</span>
        </button>
      </div>
      <button class="btn ghost" onClick={() => setGate(true)} aria-label={t("settings")} title={t("settings")}>
        <Icon name="gear" />
      </button>
      {!isApp && (
        <a class="btn round corner" href="guide.html" aria-label={t("apk")} title={t("apk")}>
          <Icon name="download" />
        </a>
      )}
      <Donate />
      {gate && <GateDialog onClose={() => setGate(false)} onSolved={() => { setGate(false); onSettings(); }} />}
    </section>
  );
}

export function NewProfile({ first, onDone, onCancel }: { first: boolean; onDone: (p: Profile) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [band, setBand] = useState<Band>("kid");

  const submit = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    onDone(store.addProfile(name, avatar, band));
  };

  return (
    <form class="screen center form" onSubmit={submit}>
      <FloatTools />
      <h1 class="title">{first ? t("firstRun") : t("newPlayer")}</h1>
      <div class="panel">
        <label class="field">
          <span>{t("name")}</span>
          <input value={name} onInput={e => setName((e.target as HTMLInputElement).value)} maxLength={16} autoFocus autocomplete="off" />
        </label>
        <div class="field">
          <span>{t("age")}</span>
          <div class="chips">
            {BANDS.map(b => (
              <button type="button" key={b} class={`chip ${band === b ? "on" : ""}`} onClick={() => setBand(b)}>
                {t(b as Key)}
              </button>
            ))}
          </div>
        </div>
        <div class="avatar-pick">
          {AVATARS.map(a => (
            <button type="button" key={a} class={`avatar-opt ${avatar === a ? "on" : ""}`} onClick={() => setAvatar(a)} aria-label={a}>
              {a}
            </button>
          ))}
        </div>
      </div>
      <div class="row">
        {!first && (
          <button type="button" class="btn ghost" onClick={onCancel} aria-label={t("cancel")} title={t("cancel")}>
            <Icon name="close" />
          </button>
        )}
        <button class="btn primary" type="submit" disabled={!name.trim()} aria-label={t("save")} title={t("save")}>
          <Icon name="check" size={28} />
        </button>
      </div>
    </form>
  );
}
