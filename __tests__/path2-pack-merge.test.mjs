// Path 2 — pack-merge substrate smoke test.
// Proves mergeDictionaries() works end-to-end: load base, load Legal pack,
// merge, install merged dictionary, compile a Legal jargon brief, observe
// normalization.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mergeDictionaries,
  reloadDictionary,
  compileInputQuality,
} from "../src/index.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const base = JSON.parse(fs.readFileSync(path.join(ROOT, "src/brian-term-dictionary.json"), "utf8"));
const legal = JSON.parse(fs.readFileSync(path.join(ROOT, "examples/iqc-pack-legal.json"), "utf8"));

test("Path 2 · merge preserves base + adds pack entries", () => {
  const merged = mergeDictionaries(base, legal);
  const mergedCanonicals = new Set(merged.entries.map(e => e.canonical));
  for (const e of base.entries) {
    if (typeof e.canonical === "string") {
      assert.ok(mergedCanonicals.has(e.canonical), `base entry ${e.canonical} missing after merge`);
    }
  }
  for (const e of legal.entries) {
    assert.ok(mergedCanonicals.has(e.canonical), `pack entry ${e.canonical} missing after merge`);
  }
});

test("Path 2 · contextTokens union additively", () => {
  const merged = mergeDictionaries(base, legal);
  assert.ok(merged.contextTokens.legal, "legal context scope missing");
  assert.ok(merged.contextTokens.legal.includes("court"), "court trigger missing");
  assert.ok(merged.contextTokens.legal.includes("judge"), "judge trigger missing");
  assert.ok(merged.contextTokens.legal.includes("attorney"), "attorney trigger missing");
});

test("Path 2 · _meta records pack provenance", () => {
  const merged = mergeDictionaries(base, legal);
  assert.equal(merged._meta.packCount, 1);
  assert.deepEqual(merged._meta.packNames, ["@trelmir-os/iqc-pack-legal"]);
  assert.ok(typeof merged._meta.mergedAt === "string" && merged._meta.mergedAt.length > 10);
});

test("Path 2 · pack overrides base scalars but aliases UNION", () => {
  const customBase = {
    entries: [
      { canonical: "Counsel", aliases: ["counsil"], confidence: "high", phrase: false },
    ],
  };
  const customPack = {
    entries: [
      { canonical: "Counsel", aliases: ["council"], confidence: "medium", contextScope: "legal", phrase: false },
    ],
  };
  const merged = mergeDictionaries(customBase, customPack);
  const counsel = merged.entries.find(e => e.canonical === "Counsel");
  assert.equal(counsel.confidence, "medium", "pack should override confidence");
  assert.equal(counsel.contextScope, "legal", "pack should add contextScope");
  assert.ok(counsel.aliases.includes("counsil"), "base alias must survive");
  assert.ok(counsel.aliases.includes("council"), "pack alias must merge");
});

test("Path 2 · throws on malformed pack (fail-closed validation)", () => {
  assert.throws(() => mergeDictionaries(base, null), /must be an object/);
  assert.throws(() => mergeDictionaries(base, { entries: "not-array" }), /must be an array/);
  assert.throws(() => mergeDictionaries(base, { entries: [{ aliases: ["x"] }] }), /missing canonical/);
});

test("Path 2 · merged dictionary loads + IQC corrects legal typos", () => {
  const merged = mergeDictionaries(base, legal);
  const tmpPath = path.join(ROOT, "__tests__/.path2-merged.json");
  fs.writeFileSync(tmpPath, JSON.stringify(merged));
  try {
    reloadDictionary(tmpPath);
    // Trigger legal context tokens so contextScope-gated entries fire
    const r = compileInputQuality({
      rawInput: "Brian, we filed the subpena yesterday and need a depo before trial — the attorney wants pro bono advice on tortuous interference.",
    });
    assert.ok(
      r.cleanedText.includes("Subpoena"),
      `expected 'Subpoena' (from subpena) in cleanedText, got: ${r.cleanedText}`,
    );
    assert.ok(
      r.cleanedText.includes("Deposition"),
      `expected 'Deposition' (from depo) in cleanedText, got: ${r.cleanedText}`,
    );
    assert.ok(
      r.cleanedText.includes("Pro Bono"),
      `expected 'Pro Bono' phrase in cleanedText, got: ${r.cleanedText}`,
    );
    assert.ok(
      r.cleanedText.includes("Tortious Interference"),
      `expected 'Tortious Interference' (from tortuous interference) in cleanedText, got: ${r.cleanedText}`,
    );
  } finally {
    fs.unlinkSync(tmpPath);
    // Restore the bundled default for downstream tests.
    reloadDictionary(path.join(ROOT, "src/brian-term-dictionary.json"));
  }
});
