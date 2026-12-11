import { useState } from "preact/hooks";
import { t, type Key } from "../core/i18n";
import { store } from "../core/store";
import { BANDS, type Band, type Profile } from "../core/types";
import { LangButton } from "./Chrome";
import { Icon } from "./Icon";

const AVATARS = ["🦊", "🐼", "🐸", "🦄", "🐙", "🦉", "🐯", "🐨", "🐰", "🐻", "🦁", "🐧"];
const TINTS = ["#ffe3dc", "#dff1e6", "#e3e5ff", "#fff1cf", "#f6e1f5", "#d9f0f5"];
export const tintFor = (p: Pick<Profile, "created">, i = 0) => TINTS[(i + Math.floor(p.created / 1000)) % TINTS.length];

export function Avatar({ profile, index = 0, size = 56 }: { profile: Profile; index?: number; size?: number }) {
  return (
    <span class="avatar" style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.56}px`, background: TINTS[index % TINTS.length] }} aria-hidden="true">
      {profile.avatar}
    </span>
  );
}

/** "Who is playing?" grid, with an edit mode for removing players. */
export function ProfilePicker({ profiles, onPick, onNew }: { profiles: Profile[]; onPick: (p: Profile) => void; onNew: () => void }) {
  const [editing, setEditing] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);

  const remove = (p: Profile) => {
    if (armed !== p.id) {
      setArmed(p.id);
      setTimeout(() => setArmed(a => (a === p.id ? null : a)), 3000);
    } else {
      setArmed(null);
      store.removeProfile(p.id);
    }
  };

  return (
    <section class="screen center">
      <LangButton float />
      <h1 class="title">{t("who")}</h1>
      <div class="profile-grid">
        {profiles.map((p, i) => (
          <div class="profile-tile-wrap" key={p.id}>
            <button class="profile-tile" onClick={() => (editing ? remove(p) : onPick(p))} aria-label={p.name}>
              <Avatar profile={p} index={i} size={88} />
              <span class="profile-name">{p.name}</span>
              <span class="profile-stars">
                <Icon name="star" size={16} /> {p.stars}
              </span>
            </button>
            {editing && (
              <button class={`badge-btn ${armed === p.id ? "danger" : ""}`} onClick={() => remove(p)} aria-label={armed === p.id ? t("delConfirm") : t("del")} title={armed === p.id ? t("delConfirm") : t("del")}>
                <Icon name={armed === p.id ? "check" : "trash"} size={20} />
              </button>
            )}
          </div>
        ))}
        {!editing && (
          <button class="profile-tile add" onClick={onNew} aria-label={t("newPlayer")}>
            <span class="avatar add-avatar">
              <Icon name="plus" size={36} />
            </span>
            <span class="profile-name">{t("newPlayer")}</span>
          </button>
        )}
      </div>
      <button class="btn ghost" onClick={() => { setEditing(e => !e); setArmed(null); }} aria-label={editing ? t("done") : t("edit")} title={editing ? t("done") : t("edit")}>
        <Icon name={editing ? "check" : "edit"} />
      </button>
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
      <LangButton float />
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
