import { test } from "node:test";
import assert from "node:assert/strict";
import { _, _n, setLang, getLang, JA } from "../js/i18n.js";
import { PIECES, TIERS, EXTRAS } from "../js/catalog.js";
import { SCENERY } from "../js/scenery.js";
import { PRESETS, partsList } from "../js/layout.js";

const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

test("English by default, and unknown text falls back to English", () => {
  assert.equal(getLang(), "en");
  assert.equal(_("Delete"), "Delete");
  setLang("ja");
  assert.equal(_("Delete"), "削除");
  assert.equal(_("Something not translated"), "Something not translated");
  assert.equal(_n(3, "{n} car", "{n} cars"), "3 両");
  setLang("en");
  assert.equal(_n(1, "{n} car", "{n} cars"), "1 car");
});

test("every Japanese string keeps the same {placeholders} as its English", () => {
  for (const [en, ja] of Object.entries(JA)) {
    assert.ok(ja && ja.length, "empty translation for " + en);
    assert.equal(holes(ja), holes(en), "placeholders differ for: " + en);
  }
});

test("every piece, rarity, extra and scenery item has a Japanese name", () => {
  const names = [
    ...Object.values(PIECES).map((p) => p.label),
    ...Object.values(PIECES).filter((p) => p.note).map((p) => p.note),
    ...Object.values(TIERS).flatMap((t) => [t.label, t.note]),
    ...Object.values(EXTRAS).map((x) => x.label),
    ...Object.values(SCENERY).flatMap((s) => [s.label, s.short, s.note]),
    ...new Set(Object.values(PIECES).map((p) => p.group)),
  ];
  for (const n of names) assert.ok(JA[n] !== undefined, "no Japanese for: " + n);
});

test("the parts list comes out in Japanese", () => {
  setLang("ja");
  const rows = partsList(PRESETS.innerLoop.build());
  setLang("en");
  const labels = rows.map((r) => r.label);
  assert.ok(labels.includes("直線線路 248mm"));
  assert.ok(labels.some((l) => l.startsWith("#4 電動ポイント")));
  assert.ok(labels.includes("絶縁ユニジョイナー"));
});
