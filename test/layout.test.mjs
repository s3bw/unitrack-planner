import test from "node:test";
import assert from "node:assert/strict";
import { shapeOf } from "../js/catalog.js";
import {
  newLayout, attach, chain, connections, blocks, partsList, bounds, removePiece,
  PRESETS, serialize, deserialize, worldEnds, norm,
} from "../js/layout.js";

const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

test("eight R315 45° curves make a closed circle", () => {
  const L = newLayout();
  const first = attach(L, null, "R315_45", "L");
  chain(L, { piece: first.id, end: 1 }, Array(7).fill({ type: "R315_45", side: "L" }));
  const c = connections(L);
  assert.equal(c.open.length, 0);
  assert.equal(c.joints.length, 8);
});

test("a #6 turnout and an R718 15° curve put the tracks about 49 mm apart", () => {
  const L = newLayout();
  const t = attach(L, null, "T6", "L");
  const r = attach(L, { piece: t.id, end: 2 }, "R718_15", "R");
  const e = worldEnds(r)[1];
  assert.ok(near(norm(e.a), 0, 1e-6), "back parallel");
  assert.ok(near(e.y, 48.9, 0.2), "offset " + e.y);
});

test("a piece attached by its far end faces the right way", () => {
  const L = newLayout();
  const a = attach(L, null, "S248");
  const b = attach(L, { piece: a.id, end: 1 }, "R315_45", "L", 1);
  const c = connections(L);
  assert.equal(c.joints.length, 1);
  assert.ok(c.joints[0].a.piece === a.id || c.joints[0].b.piece === a.id);
  assert.ok(b);
});

test("the oval preset closes with no open ends", () => {
  const L = PRESETS.oval315.build();
  const c = connections(L);
  assert.equal(c.open.length, 0);
  assert.equal(c.gaps.length, 0);
});

test("four passing loops: closed, 12 blocks, the right turnouts", () => {
  const L = PRESETS.fourStations.build();
  const c = connections(L);
  assert.equal(c.open.length, 0, "no open ends");
  assert.equal(blocks(L, c).length, 12, "8 station tracks + 4 sections");
  assert.ok(blocks(L, c).every((g) => g.fed), "every block has a feed");
  const parts = Object.fromEntries(partsList(L, c).map((r) => [r.part || r.key, r]));
  assert.equal(parts["20-202"].count, 4);
  assert.equal(parts["20-203"].count, 4);
  assert.equal(parts["24-816"].count, 32);
  assert.equal(parts["24-818"].packs, 12, "one terminal joiner packet per block");
  assert.equal(parts["20-120"].packs, 2);
  const b = bounds(L);
  assert.ok(b.w > 3000 && b.w < 3300, "length " + b.w);
  assert.ok(b.h > 600 && b.h < 700, "width " + b.h);
});

test("Kato M1 set: closes with the set's pieces", () => {
  const L = PRESETS.m1.build();
  const c = connections(L);
  assert.equal(c.open.length, 0);
  const n = Object.fromEntries(partsList(L, c).map((r) => [r.part, r.count]));
  assert.deepEqual(n, { "20-000": 4, "20-020": 1, "20-021": 1, "20-040": 1, "20-041": 1, "20-120": 8 });
});

test("Kato M2 set: closes, the set's pieces, about 2019 mm long", () => {
  const L = PRESETS.m2.build();
  const c = connections(L);
  assert.equal(c.open.length, 0);
  const n = Object.fromEntries(partsList(L, c).map((r) => [r.part || r.key, r.count]));
  assert.equal(n["20-000"], 10);
  assert.equal(n["20-120"], 8);
  assert.equal(n["20-202"], 1);
  assert.equal(n["20-203"], 1);
  assert.ok(near(bounds(L).w, 2019, 3), "length " + bounds(L).w);
});

test("longer loops make a longer layout", () => {
  const a = bounds(PRESETS.fourStations.build(2));
  const b = bounds(PRESETS.fourStations.build(3));
  assert.ok(near(b.w - a.w, 2 * 248, 1), "two loops a side, 248 mm each");
});

test("removing a piece opens its neighbours' ends and drops its joints", () => {
  const L = PRESETS.fourStations.build();
  const id = L.pieces[3].id;
  removePiece(L, id);
  const c = connections(L);
  assert.ok(c.open.length >= 2);
  assert.ok(Object.keys(L.joints).every((k) => !k.split("|").some((s) => Number(s.split(":")[0]) === id)));
});

test("save and load keep the layout", () => {
  const L = PRESETS.fourStations.build();
  const M = deserialize(serialize(L));
  assert.deepEqual(M.pieces, L.pieces);
  assert.deepEqual(M.joints, L.joints);
  assert.throws(() => deserialize('{"pieces":[{"type":"Nope"}]}'));
});

test("every piece shape has its ends where its paths end", () => {
  for (const type of ["S248", "R315_45", "T6"]) {
    for (const side of ["L", "R"]) {
      const s = shapeOf(type, side);
      assert.ok(s.ends.length >= 2);
      assert.equal(s.ends[0].x, 0);
      assert.equal(s.ends[0].a, 180);
    }
  }
});
