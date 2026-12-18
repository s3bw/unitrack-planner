import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, connections, partsList, costOf, removePiece, bounds } from "../js/layout.js";
import { autoJoin, findFill } from "../js/autojoin.js";
import { PIECES, planCost } from "../js/catalog.js";

const parts = (L) => Object.fromEntries(partsList(L).map((r) => [r.part || r.key, r.count]));

for (const name of ["v3", "v4", "v5", "v6"]) {
  test(`${name} example closes with no open ends or gaps`, () => {
    const L = PRESETS[name].build();
    const c = connections(L);
    assert.equal(c.open.length, 0);
    assert.equal(c.gaps.length, 0);
  });
}

test("V5 sits 33 mm inside M1 with 8 R282 curves", () => {
  const L = PRESETS.v5.build();
  const p = parts(L);
  assert.equal(p["20-110"], 8);
  assert.equal(p["20-120"], 8);
  const b = bounds(L);
  assert.ok(Math.abs(b.w - 1337) < 3 && Math.abs(b.h - 655) < 3);
});

test("V6 sits 33 mm outside M1 with 8 R348 curves", () => {
  const p = parts(PRESETS.v6.build());
  assert.equal(p["20-132"], 8);
});

test("V4 uses one left and one right #4 turnout", () => {
  const p = parts(PRESETS.v4.build());
  assert.equal(p["20-220"], 1);
  assert.equal(p["20-221"], 1);
});

test("V3 has three #6 turnouts and three buffer stops", () => {
  const L = PRESETS.v3.build();
  const T = L.pieces.filter((x) => x.type === "T6").length;
  const E = L.pieces.filter((x) => x.type === "E62").length;
  assert.equal(T, 3);
  assert.equal(E, 3);
});

test("cost: whole packets, and unpriced items listed", () => {
  const rows = partsList(PRESETS.m1.build());
  const c = costOf(rows);
  // 1 pack of 4 S248 (9.80), 1 S124 (8.80), 1 S62 (8.75), 2 packs of R315 (11.75),
  // the feeder (7.79) and a guessed £6 for the road crossing
  assert.ok(Math.abs(c.total - (9.8 + 8.8 + 8.75 + 2 * 11.75 + 7.79 + 6)) < 0.01);
  assert.deepEqual(c.estimated.map((r) => r.part), ["20-021"]);
  assert.equal(c.unpriced.length, 0);
});

test("set-only pieces cost more to plan with than common ones", () => {
  assert.ok(planCost("R718_15") > planCost("R481_15") * 2);
  for (const k of Object.keys(PIECES)) assert.ok(["common", "less", "set"].includes(PIECES[k].tier), k);
});

test("auto-join refills pieces taken out of the M1 oval", () => {
  for (const ids of [[2], [6, 7], [4, 5, 6], [12, 13, 14, 15]]) {
    const L = PRESETS.m1.build();
    for (const id of ids) removePiece(L, id);
    const r = autoJoin(L);
    assert.ok(!r.error, r.error);
    assert.equal(connections(L).open.length, 0, "closed after removing " + ids);
    assert.ok(r.steps.every((s) => PIECES[s.type].tier === "common"));
  }
});

test("auto-join refuses ends that can't line up", () => {
  const r = findFill({ x: 0, y: 0, a: 0 }, { x: 600, y: 0, a: 173 });
  assert.equal(r, null);
});

test("auto-join from a chosen end", () => {
  const L = PRESETS.m1.build();
  removePiece(L, 6);
  const c = connections(L);
  const end = c.open[0];
  const r = autoJoin(L, { piece: end.piece, end: end.end });
  assert.ok(!r.error);
  assert.equal(connections(L).open.length, 0);
});

test("the inner-loop layout closes, in 7 fed blocks", () => {
  const L = PRESETS.innerLoop.build();
  const c = connections(L);
  assert.equal(c.open.length, 0);
  assert.equal(c.gaps.length, 0);
  const p = parts(L);
  assert.equal(p["20-220"], 3);
  assert.equal(p["20-221"], 3);
  const b = bounds(L);
  assert.ok(b.w < 1700 && b.h < 700);
});

for (const name of ["dogbone117", "dogbone315"]) {
  test(`${name} is one closed loop`, () => {
    const L = PRESETS[name].build();
    const c = connections(L);
    assert.equal(c.open.length, 0);
    assert.equal(c.gaps.length, 0);
    assert.equal(c.joints.length, L.pieces.length); // a single loop has as many joints as pieces
  });
}

test("the video's dog-bone closes, with two joints taking up about 2 mm of play", () => {
  const L = PRESETS.dogboneVideo.build();
  const c = connections(L);
  assert.equal(c.open.length, 0);
  assert.equal(c.gaps.length, 0);
  const play = c.joints.filter((j) => j.play);
  assert.equal(play.length, 2);
  for (const j of play) assert.ok(j.d < 2.5);
  // the short straights share one 20-092 pack
  const rows = partsList(L).filter((r) => r.part === "20-092");
  assert.equal(rows.reduce((a, r) => a + r.packs, 0), 1);
});
