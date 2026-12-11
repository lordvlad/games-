const list = (s: string) => s.split(" ");

/** Themed pools. Look-alike levels draw every pair from ONE pool so the faces are harder to tell apart. */
export const POOLS: Record<string, string[]> = {
  animals: list("🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🐙 🐠 🐬 🐳"),
  food: list("🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥝 🥑 🍅 🥕 🌽 🥦 🍞 🧀 🥚 🍕 🍔 🍟 🌭 🍦 🍩 🍪 🎂 🍫 🍿"),
  things: list("🚗 🚕 🚌 🚒 🚑 🚜 🚲 🛵 🚂 ✈️ 🚀 ⛵ 🚁 🎈 🎁 ⚽ 🏀 🎸 🎹 🎨 📚 🔔 🔑 🎩 👑 ⌚ 🧸 🎺 🪁 🧩"),
  nature: list("🌈 ☀️ 🌙 🌸 🌻 🌹 🌷 🌵 🌲 🍄 🍀 🔥 💧 ❄️ ⚡ ☁️ 🌊 🍁 🌍 🌴 🌼 🪐 🌋 🏔️ 🪨 🐚 🌾"),
};

export function shuffle<T>(list: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** `count` distinct symbols. With `lookAlike` they all come from one themed pool. */
export function pickSymbols(count: number, lookAlike: boolean, rng: () => number = Math.random): string[] {
  const pool = lookAlike ? shuffle(Object.values(POOLS), rng).find(p => p.length >= count)! : Object.values(POOLS).flat();
  return shuffle(pool, rng).slice(0, count);
}
