import { useState } from "preact/hooks";
import { getLang, t } from "../core/i18n";
import { accuracy, daysPlayed, weekRows, type WeekStats } from "../core/stats";
import { store } from "../core/store";
import type { Profile } from "../core/types";
import { GAMES } from "../games/registry";
import { Icon } from "./Icon";
import { Avatar } from "./Profiles";

const gameName = (id: string) => {
  const g = GAMES.find(x => x.id === id);
  return g ? `${g.icon} ${t(g.name)}` : id;
};

export function fmtDuration(ms: number): string {
  const min = ms / 60000;
  if (min < 1) return `${Math.round(ms / 1000)} s`;
  return min < 10 ? `${min.toFixed(1)} min` : `${Math.round(min)} min`;
}

const weekLabel = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(getLang() === "de" ? "de-DE" : "en-US", { day: "numeric", month: "short" });
};

const Cells = ({ w }: { w: WeekStats }) => (
  <>
    <td>{fmtDuration(w.ms)}</td>
    <td>{w.rounds}</td>
    <td>{w.stars}</td>
    <td>{Math.round(accuracy(w) * 100)}%</td>
    <td>{daysPlayed(w)}/7</td>
  </>
);

/** Week-to-week activity of one profile: one row per week (newest first, bar = time relative to the busiest week); tap a week for its per-game split. */
function Stats({ profile }: { profile: Profile }) {
  const rows = weekRows(profile, 12);
  const [open, setOpen] = useState<string | null>(rows[0]?.key ?? null);
  if (!rows.length) return <p class="muted">{t("noStats")}</p>;
  const peak = Math.max(...rows.map(r => r.total.ms), 1);
  return (
    <div class="stats-wrap">
      <table class="stats">
        <thead>
          <tr>
            <th scope="col">{t("weekOf")}</th>
            <th scope="col">{t("time")}</th>
            <th scope="col">{t("rounds")}</th>
            <th scope="col">{t("stars")} ★</th>
            <th scope="col">{t("accuracy")}</th>
            <th scope="col">{t("daysPlayed")}</th>
          </tr>
        </thead>
        {rows.map(r => (
          <tbody key={r.key} class={open === r.key ? "open" : ""}>
            <tr class="week" onClick={() => setOpen(open === r.key ? null : r.key)} aria-expanded={open === r.key}>
              <th scope="row">
                {weekLabel(r.key)}
                <i class="bar" style={{ width: `${Math.max(6, (r.total.ms / peak) * 100)}%` }} />
              </th>
              <Cells w={r.total} />
            </tr>
            {open === r.key &&
              r.games.map(([id, w]) => (
                <tr class="game" key={id}>
                  <th scope="row">{gameName(id)}</th>
                  <Cells w={w} />
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

type Armed = { id: string; what: "reset" | "delete" } | null;

/** Grown-up area: rename, reset or remove players and read their weekly stats. Opened from the player picker after the maths gate. */
export function Settings({ profiles, onClose }: { profiles: Profile[]; onClose: () => void }) {
  const [viewing, setViewing] = useState<string | null>(profiles[0]?.id ?? null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [armed, setArmed] = useState<Armed>(null);

  const arm = (id: string, what: "reset" | "delete") => {
    if (armed?.id === id && armed.what === what) {
      setArmed(null);
      if (what === "reset") store.resetProfile(id);
      else {
        store.removeProfile(id);
        if (viewing === id) setViewing(null);
      }
      return;
    }
    setArmed({ id, what });
    setTimeout(() => setArmed(a => (a?.id === id && a.what === what ? null : a)), 3000);
  };

  const saveName = () => {
    if (editing) store.renameProfile(editing.id, editing.name);
    setEditing(null);
  };

  return (
    <section class="screen settings">
      <header class="topbar">
        <button class="btn round" onClick={onClose} aria-label={t("back")} title={t("back")}>
          <Icon name="back" />
        </button>
        <h1 class="title small">{t("settings")}</h1>
      </header>
      <div class="settings-list">
        {profiles.map((p, i) => (
          <div class="settings-card" key={p.id}>
            <div class="settings-head">
              <Avatar profile={p} index={i} size={48} />
              {editing?.id === p.id ? (
                <form class="rename" onSubmit={e => { e.preventDefault(); saveName(); }}>
                  <input value={editing.name} maxLength={16} autoFocus onInput={e => setEditing({ id: p.id, name: (e.target as HTMLInputElement).value })} aria-label={t("rename")} />
                  <button class="btn round success" type="submit" aria-label={t("save")} title={t("save")}>
                    <Icon name="check" />
                  </button>
                </form>
              ) : (
                <span class="settings-name">{p.name}</span>
              )}
              <span class="spacer" />
              {editing?.id !== p.id && (
                <>
                  <button class={`btn round ${viewing === p.id ? "primary" : ""}`} onClick={() => setViewing(viewing === p.id ? null : p.id)} aria-label={t("stats")} title={t("stats")} aria-pressed={viewing === p.id}>
                    <Icon name="chart" />
                  </button>
                  <button class="btn round" onClick={() => setEditing({ id: p.id, name: p.name })} aria-label={t("rename")} title={t("rename")}>
                    <Icon name="edit" />
                  </button>
                  <button class={`btn round ${armed?.id === p.id && armed.what === "reset" ? "danger" : ""}`} onClick={() => arm(p.id, "reset")} aria-label={armed?.id === p.id && armed.what === "reset" ? t("resetConfirm") : t("resetProgress")} title={armed?.id === p.id && armed.what === "reset" ? t("resetConfirm") : t("resetProgress")}>
                    <Icon name={armed?.id === p.id && armed.what === "reset" ? "check" : "refresh"} />
                  </button>
                  <button class={`btn round ${armed?.id === p.id && armed.what === "delete" ? "danger" : ""}`} onClick={() => arm(p.id, "delete")} aria-label={armed?.id === p.id && armed.what === "delete" ? t("delConfirm") : t("del")} title={armed?.id === p.id && armed.what === "delete" ? t("delConfirm") : t("del")}>
                    <Icon name={armed?.id === p.id && armed.what === "delete" ? "check" : "trash"} />
                  </button>
                </>
              )}
            </div>
            {viewing === p.id && <Stats profile={p} />}
          </div>
        ))}
      </div>
    </section>
  );
}
