/**
 * Odd-one-out engine: public API.
 *
 * Five pure operations: validate, compile, generate, generateBatch, verify. The engine has no DOM, no clock and no unseeded
 * randomness; the same dictionary, engine version, request and seed always give the same puzzle.
 */
export { compile, fingerprint, generate, generateBatch, validate, verify } from "./api";
export type { PublicSingling, VerifyOptions, VerifyResult } from "./api";
export type { Compiled, Refusal } from "./compiled";
export { suggestLayout, touchTarget, describeOption } from "./render-data";
export type { Layout } from "./render-data";
export { DEFAULT_THRESHOLDS, DEFAULT_TIERS, effectiveTiers } from "./tiers";
export { difficulty, difficultyOf, difficultyParts, WEIGHTS } from "./difficulty";
export type { DifficultyInput, DifficultyParts } from "./difficulty";
export { binom, categoryCapacity, effectiveNumber, identityCapacity, nmi, splitCounts } from "./measures";
export { colourDistance, cvdDistance, ciede2000, colourPairOk, simulateCvd } from "./colour";
export { canonicalJson, sha256 } from "./sha256";
export { seedOf, Rng } from "./prng";
export { defineFamily } from "./rules";
export type { FacetDef, FamilySpec, Rule, RuleFamily } from "./rules";
export * from "./types";
