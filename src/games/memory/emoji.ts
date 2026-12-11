const list = (s: string) => s.split(" ");

/** Themed pools. Look-alike levels draw every pair from ONE pool so the faces are harder to tell apart. */
export const POOLS: Record<string, string[]> = {
  animals: list("🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🐙 🐠 🐬 🐳"),
  food: list("🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥝 🥑 🍅 🥕 🌽 🥦 🍞 🧀 🥚 🍕 🍔 🍟 🌭 🍦 🍩 🍪 🎂 🍫 🍿"),
  things: list("🚗 🚕 🚌 🚒 🚑 🚜 🚲 🛵 🚂 ✈️ 🚀 ⛵ 🚁 🎈 🎁 ⚽ 🏀 🎸 🎹 🎨 📚 🔔 🔑 🎩 👑 ⌚ 🧸 🎺 🪁 🧩"),
  nature: list("🌈 ☀️ 🌙 🌸 🌻 🌹 🌷 🌵 🌲 🍄 🍀 🔥 💧 ❄️ ⚡ ☁️ 🌊 🍁 🌍 🌴 🌼 🪐 🌋 🏔️ 🪨 🐚 🌾"),
};

/** The free centre card on odd boards. Not part of any pool. */
export const FREE_CARD = "⭐";
