import { beforeEach, expect, test } from "bun:test";
import { DEFAULT_THEME, THEME_SETTINGS, nextTheme, parseTheme, resolveTheme } from "../src/core/theme";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).document = { documentElement: {} };

beforeEach(() => mem.clear());

test("system follows the device, light and dark ignore it", () => {
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("system", false)).toBe("light");
  for (const dark of [true, false]) {
    expect(resolveTheme("light", dark)).toBe("light");
    expect(resolveTheme("dark", dark)).toBe("dark");
  }
});

test("the button cycles system -> light -> dark -> system", () => {
  expect(THEME_SETTINGS).toEqual(["system", "light", "dark"]);
  expect(nextTheme("system")).toBe("light");
  expect(nextTheme("light")).toBe("dark");
  expect(nextTheme("dark")).toBe("system");
});

test("unknown stored values mean system", () => {
  expect(DEFAULT_THEME).toBe("system");
  for (const bad of [undefined, null, "", "auto", "DARK", 1, {}]) expect(parseTheme(bad)).toBe("system");
  for (const ok of THEME_SETTINGS) expect(parseTheme(ok)).toBe(ok);
});

test("saves from before the setting load as system; a chosen theme is saved app-wide and survives a reload", async () => {
  mem.set("games:v1", JSON.stringify({ v: 1, activeId: null, sound: true, lang: null, profiles: [] }));
  const first = await import("../src/core/store?theme=" + Math.random());
  expect(first.store.get().theme).toBe("system");
  first.store.setTheme("dark");
  expect(JSON.parse(mem.get("games:v1")!).theme).toBe("dark");
  const again = await import("../src/core/store?theme=" + Math.random());
  expect(again.store.get().theme).toBe("dark");
  mem.set("games:v1", JSON.stringify({ v: 1, activeId: null, sound: true, lang: null, theme: "purple", profiles: [] }));
  const junk = await import("../src/core/store?theme=" + Math.random());
  expect(junk.store.get().theme).toBe("system");
});
