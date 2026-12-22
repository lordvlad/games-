/**
 * Readiness report of the Odd one out dictionary: builds the engine dictionary of each language from src/dict, runs the engine's
 * full validation (all eight checks, the probe of 200 trial puzzles per combination) for every (tier, options, mode) the game's levels
 * use and prints the Ready / Limited / Blocked matrix with the findings. Slow (a few minutes per language).
 *
 *   bun scripts/oddone-dict-report.ts [en|de] [--all] [--tiers T1,T2] [--trials N] [--write]
 *
 * --all     validate every combination (without the colour-only mode C) instead of the ones the levels use; words from T3 on are in
 *           it (T1 and T2 are Blocked for them: the engine's rule that the youngest cannot read)
 * --tiers   only these tiers
 * --write   store the result for the combinations the levels use in src/games/oddone/readiness.ts (needs both languages, no --all/--tiers)
 */
import { MODES, WORD_MODES, validate, type FamilyId, type Mode, type ValidationReport } from "../src/oddone-engine";
import { buildEngineDictionary, kindOf, type DictKind } from "../src/games/oddone/engine-dict";
import { usedCombinations } from "../src/games/oddone/levels";
import { readinessKey } from "../src/games/oddone/engine";
import { compile } from "../src/oddone-engine";

const args = process.argv.slice(2);
const picked = args.filter((a): a is "en" | "de" => a === "en" || a === "de");
const langs = picked.length ? picked : (["en", "de"] as const);
const all = args.includes("--all");
const write = args.includes("--write");
const trials = Number(args[args.indexOf("--trials") + 1]) || undefined;
const onlyTiers = args.includes("--tiers") ? (args[args.indexOf("--tiers") + 1] as string).split(",") : null;
if (write && (all || onlyTiers || picked.length === 1)) throw new Error("--write needs both languages and the combinations of the levels");

interface Entry {
  status: "Ready" | "Limited" | "Blocked";
  families: FamilyId[];
  success: number;
  trials: number;
  distinct: number;
  reuse: number;
  findings: string[];
}
const table: Record<string, Record<string, Entry>> = {};
const hashes: Record<string, Record<string, string>> = {};
const KINDS: DictKind[] = ["pictures", "figures", "words"];

for (const lang of langs) {
  hashes[lang] = {};
  table[lang] = {};
  const wanted = (
    all
      ? ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"].flatMap(tier => [4, 5, 6, 7, 8].flatMap(n => [...MODES.filter(m => m !== "C"), ...WORD_MODES].map(mode => ({ tier, n, mode }))))
      : usedCombinations()
  ).filter(w => !onlyTiers || onlyTiers.includes(w.tier));
  for (const kind of KINDS) {
    const { dictionary, conflicts } = buildEngineDictionary(lang, kind);
    const c = compile(dictionary, { skipProbe: true, scope: { tiers: ["T3"], options: [5], modes: [kind === "pictures" ? "P" : kind === "words" ? "W" : "S"] } });
    if (!c.ok) throw new Error(c.message);
    hashes[lang][kind] = c.hash;
    console.log(`\n== ${lang} ${kind}: ${Object.keys(dictionary.pictograms ?? {}).length} pictograms, ${Object.keys(dictionary.shapes ?? {}).length} shapes, ${Object.keys(dictionary.concepts ?? {}).length} concepts, ${dictionary.facts?.length ?? 0} facts, conflicts: ${conflicts.length ? conflicts.join("; ") : "none"}`);
    // one validation per (tier, options) with the modes wanted there
    const groups = new Map<string, { tier: string; n: number; modes: Mode[] }>();
    for (const w of wanted.filter(x => kindOf(x.mode) === kind)) {
      const g = groups.get(`${w.tier}|${w.n}`) ?? { tier: w.tier, n: w.n, modes: [] };
      g.modes.push(w.mode);
      groups.set(`${w.tier}|${w.n}`, g);
    }
    const reports: ValidationReport[] = [];
    const t0 = performance.now();
    for (const g of groups.values()) reports.push(validate(dictionary, { tiers: [g.tier], options: [g.n], modes: g.modes }, { probeTrials: trials }));
    console.log(`validated in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    for (const r of reports) {
      for (const c of r.combinations) {
        const p = c.probe ? ` probe ${c.probe.succeeded}/${c.probe.trials}, ${c.probe.distinct} distinct, reuse ${(c.probe.max_reuse * 100).toFixed(0)}%` : "";
        const why = c.findings.map(i => r.findings[i]).filter(f => f.severity !== "note").map(f => `${f.code}(${f.severity})`);
        console.log(`${c.tier} n=${c.options} ${c.mode.padEnd(3)} ${c.status.padEnd(7)} cap ${String(c.capacity).padStart(12)} families ${c.families.join(",") || "-"}${p} ${why.join(" ")}`);
        table[lang][readinessKey(c.tier, c.options, c.mode)] = {
          status: c.status,
          families: c.families,
          success: c.probe?.succeeded ?? 0,
          trials: c.probe?.trials ?? 0,
          distinct: c.probe?.distinct ?? 0,
          reuse: Math.round((c.probe?.max_reuse ?? 0) * 100) / 100,
          findings: why,
        };
      }
    }
  }
}

// the matrix: one row per (language, mode), one column per (tier, options): R ready, L limited, B blocked
for (const lang of langs) {
  const entries = Object.entries(table[lang] ?? {});
  const cols = [...new Set(entries.map(([k]) => k.split("|").slice(0, 2).join("|")))].sort();
  const modes = [...new Set(entries.map(([k]) => k.split("|")[2] as string))].sort();
  console.log(`\n== ${lang} matrix (R ready, L limited, B blocked, . not validated)\n${"".padEnd(5)}${cols.map(c => c.replace("|", "/").padEnd(6)).join("")}`);
  for (const mode of modes) console.log(`${mode.padEnd(5)}${cols.map(c => (table[lang]?.[`${c}|${mode}`]?.status.charAt(0) ?? ".").padEnd(6)).join("")}`);
}

if (write) {
  const used = new Set(usedCombinations().map(s => readinessKey(s.tier, s.n, s.mode)));
  const body = (lang: string) => Object.entries(table[lang] ?? {})
    .filter(([k]) => used.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, e]) => `    "${k}": { status: "${e.status}", families: ${JSON.stringify(e.families)}, success: ${e.success}, trials: ${e.trials}, distinct: ${e.distinct}, reuse: ${e.reuse}${e.findings.length ? `, findings: ${JSON.stringify(e.findings)}` : ""} },`)
    .join("\n");
  const text = `/**
 * GENERATED by \`bun scripts/oddone-dict-report.ts --write\`: what the engine's probe (200 trial puzzles per combination) measured for the
 * combinations the levels use, per language: status, the rule families that survived the probe (requests name exactly these), success count,
 * distinct puzzles, and the largest share of the probe's puzzles containing one item. \`hash\` is the content hash of the engine dictionaries
 * (pictures, figures and words) the numbers belong to; test/oddone-engine-dict.test.ts fails when the data changed and this file was not regenerated.
 */
import type { Lang } from "../../core/i18n";
import type { FamilyId } from "../../oddone-engine";

export interface Readiness {
  status: "Ready" | "Limited" | "Blocked";
  families: FamilyId[];
  success: number;
  trials: number;
  distinct: number;
  reuse: number;
  findings?: string[];
}

export const DICTIONARY_HASH: Record<Lang, Record<"pictures" | "figures" | "words", string>> = {
  en: { pictures: "${hashes.en?.pictures}", figures: "${hashes.en?.figures}", words: "${hashes.en?.words}" },
  de: { pictures: "${hashes.de?.pictures}", figures: "${hashes.de?.figures}", words: "${hashes.de?.words}" },
};

export const READINESS: Record<Lang, Record<string, Readiness>> = {
  en: {
${body("en")}
  },
  de: {
${body("de")}
  },
};
`;
  await Bun.write(new URL("../src/games/oddone/readiness.ts", import.meta.url), text);
  console.log("\nwrote src/games/oddone/readiness.ts");
}
