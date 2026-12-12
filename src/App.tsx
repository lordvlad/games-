import { useState } from "preact/hooks";
import { store, useStore } from "./core/store";
import { gameById } from "./games/registry";
import { Home } from "./ui/Home";
import { go, useRoute } from "./ui/hooks";
import { NewProfile, ProfilePicker } from "./ui/Profiles";
import { Settings } from "./ui/Settings";

export function App() {
  const data = useStore();
  const route = useRoute();
  // With several players the picker shows first on every launch; a single player goes straight in.
  const [picking, setPicking] = useState(data.profiles.length > 1);
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);

  const profile = store.active();
  const index = Math.max(0, data.profiles.findIndex(p => p.id === profile?.id));

  if (settings && data.profiles.length) return <Settings profiles={data.profiles} onClose={() => setSettings(false)} />;

  if (!profile || adding)
    return (
      <NewProfile
        first={data.profiles.length === 0}
        onCancel={() => setAdding(false)}
        onDone={() => { setAdding(false); setSettings(false); setPicking(false); go(""); }}
      />
    );

  if (picking)
    return (
      <ProfilePicker
        profiles={data.profiles}
        onPick={p => { store.setActive(p.id); setPicking(false); go(""); }}
        onNew={() => setAdding(true)}
        onSettings={() => setSettings(true)}
      />
    );

  const gameId = route.startsWith("g/") ? route.slice(2) : null;
  const game = gameId ? gameById(gameId) : null;
  if (game) return <game.Component profile={profile} />;

  return <Home profile={profile} index={index} onSwitch={() => setPicking(true)} />;
}
