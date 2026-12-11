// Bundles src/ with Bun into dist/ (the web root for Pages, the dev server and the Android asset copy).
import { cp, rm } from "node:fs/promises";

const root = import.meta.dir + "/..";
await rm(`${root}/dist`, { recursive: true, force: true });

const res = await Bun.build({
  entrypoints: [`${root}/src/main.tsx`],
  outdir: `${root}/dist`,
  minify: true,
  target: "browser",
  naming: "[name].[ext]", // stable names: sw.js precaches them
});
if (!res.success) {
  for (const log of res.logs) console.error(log);
  process.exit(1);
}

await cp(`${root}/index.html`, `${root}/dist/index.html`);
await cp(`${root}/public`, `${root}/dist`, { recursive: true });
console.log("built dist/:", res.outputs.map(o => o.path.split("/").pop()).join(", "));
