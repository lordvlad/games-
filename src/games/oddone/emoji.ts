/**
 * Emoji categories for "Odd one out". Every emoji belongs to exactly ONE category (the tests check this), so "three of one
 * category and one of another" always has exactly one odd member.
 *
 * `group` ties siblings together: two categories of different groups are far apart (animals vs fruit), two of the same group
 * are close (mammals vs birds). Categories were chosen so that no member is a plausible member of another category it may meet:
 * no whales/dolphins/penguins/turtles (sea animal and mammal, bird, reptile), no tomatoes/avocados/cucumbers (fruit or vegetable),
 * no scissors/rulers (tool or school), no sun (weather or sky), the rocket sits with the stars and not with the planes, no
 * graduation cap among school things, no knife, cup or pan (kitchenware that is also food or a tool), no toys (balls, kites and
 * instruments are toys too), no farm birds or dinosaurs among birds and reptiles, no farm animals among the wild mammals, shoes and
 * hats inside "clothes".
 * `easy` marks categories a 3-year-old can name; level 1 draws from those only.
 */
export interface Cat {
  id: string;
  group: string;
  items: string[];
  easy?: boolean;
}

const cat = (id: string, group: string, items: string, easy = false): Cat => ({ id, group, items: items.split(" "), ...(easy ? { easy } : {}) });

export const EMOJI_CATS: Cat[] = [
  // animals
  cat("mammal", "animals", "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐵 🐘 🦒 🦓", true),
  cat("farm", "animals", "🐮 🐷 🐴 🐑 🐐"),
  cat("bird", "animals", "🐦 🦉 🦅 🦜 🐤 🦢 🕊️"),
  cat("sea", "animals", "🐟 🐠 🐡 🦈 🐙 🦑 🦀 🦞 🦐"),
  cat("bug", "animals", "🐝 🐛 🦋 🐌 🐞 🐜 🦗 🕷️ 🦟"),
  cat("reptile", "animals", "🐍 🦎 🐊 🐸"),
  // food
  cat("fruit", "food", "🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥭 🍈", true),
  cat("vegetable", "food", "🥕 🥦 🌽 🥔 🧅 🧄 🥬"),
  cat("sweet", "food", "🍩 🍪 🎂 🍫 🍬 🍭 🍦 🧁 🍰 🍮", true),
  cat("snack", "food", "🍕 🍔 🌭 🥪 🌮 🍝"),
  cat("drink", "food", "☕ 🍵 🥛 🧃 🥤"),
  // transport
  cat("land", "transport", "🚗 🚕 🚌 🚎 🚒 🚑 🚜 🚲 🛵 🏍️ 🚂 🚓 🚚 🚐 🚛", true),
  cat("air", "transport", "✈️ 🚁 🛩️ 🛫 🛬 🪂"),
  cat("water", "transport", "⛵ 🚤 🛳️ 🚢 ⛴️ 🛶"),
  // clothes
  // shoes and hats are clothes too, so they never play the odd one out against shirts and dresses
  cat("clothes", "clothes", "👕 👖 👗 🧥 👚 👔 👟 👢 🧢 🎩 👒", true),
  // nature
  cat("flower", "nature", "🌸 🌻 🌹 🌷 🌼 🌺 💐", true),
  cat("greenery", "nature", "🌲 🌳 🌴 🌵 🌿 🍀 🌱"),
  cat("weather", "nature", "🌧️ ⛈️ ❄️ 🌈 ☁️ 🌪️"),
  cat("space", "nature", "🌙 ⭐ 🪐 🌍 🌠 🚀 🛸"),
  // things
  cat("instrument", "things", "🎸 🎹 🥁 🎺 🎷 🎻"),
  cat("ball", "things", "⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱", true),
  cat("tool", "things", "🔨 🔧 🪓 ⛏️ 🔩 🧰"),
  cat("home", "things", "🛏️ 🛋️ 🪑 🚪 🛁 🚽"),
  cat("school", "things", "✏️ 📚 🖍️ 🎒 📎 🖊️ 📓 📝"),
  cat("tech", "things", "📱 💻 🖥️ 🎮 📷 📺 📻"),
];
