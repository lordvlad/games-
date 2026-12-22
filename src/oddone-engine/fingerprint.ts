/** Puzzle fingerprints: sha256 of the canonical options, independent of their order. */
import type { CScene } from "./scene";
import { sha256 } from "./sha256";

export function fingerprintOfKeys(keys: readonly string[]): string {
  return `sha256:${sha256([...keys].sort().join("\n"))}`;
}

export function fingerprintOf(scenes: readonly CScene[]): string {
  return fingerprintOfKeys(scenes.map((s) => s.key));
}
