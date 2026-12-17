import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, connections, removePiece, attach, chain, newLayout, fitExpansion, partsList,
  serialize, deserialize, groupOf, rotatePieces, snapPieces, worldEnds } from "../js/layout.js";
import { autoJoin } from "../js/autojoin.js";
import { addScenery, hitScenery, snapPlatform } from "../js/scenery.js";
import { piecePolylines } from "../js/layout.js";

test("an expansion track stretches to fill a straight gap", () => {
  const L = newLayout();
  const a = attach(L, null, "S248");
  const b = attach(L, null, "S248");
  b.x = 248 + 93; // a 93 mm gap straight ahead
  const end = { piece: a.id, end: 1 };
  assert.ok(Math.abs(fitExpansion(L, end) - 93) < 0.01);
  attach(L, end, "XP", "L", 0, fitExpansion(L, end));
  assert.equal(connections(L).joints.length, 2);
  const row = partsList(L).find((r) => r.part === "20-050");
  assert.equal(row.count, 1);
});

test("the expansion track won't stretch past 108 mm", () => {
  const L = newLayout();
  const a = attach(L, null, "S248");
  const b = attach(L, null, "S248");
  b.x = 248 + 130;
  assert.equal(fitExpansion(L, { piece: a.id, end: 1 }), null);
});

test("auto-join uses an expansion track for an odd gap", () => {
  const L = newLayout();
  const a = attach(L, null, "S248");
  const b = attach(L, null, "S248");
  b.x = 248 + 97;
  const r = autoJoin(L);
  assert.ok(!r.error, r.error);
  assert.equal(connections(L).open.length, 2);
  assert.ok(r.steps.some((s) => s.type === "XP"));
});

test("layouts keep expansion lengths and scenery through save and load", () => {
  const L = PRESETS.m1.build();
  addScenery(L, "tree", 100, 200);
  const x = attach(L, null, "XP", "L", 0, 100);
  const back = deserialize(serialize(L));
  assert.equal(back.scenery.length, 1);
  assert.equal(back.pieces.find((p) => p.id === x.id).len, 100);
  assert.ok(back.nextId > x.id);
});

test("a platform lines up beside the track it's dropped by", () => {
  const L = newLayout();
  attach(L, null, "S248");
  const plat = addScenery(L, "platform", 120, 15);
  assert.ok(snapPlatform(plat, L.pieces.flatMap((p) => piecePolylines(p))));
  assert.ok(Math.abs(plat.y - 24.5) < 0.01);
  assert.ok(Math.abs(plat.rot) < 0.01 || Math.abs(Math.abs(plat.rot) - 180) < 0.01);
  assert.ok(hitScenery(plat, 0, 24.5));
  assert.ok(!hitScenery(plat, 0, 0));
});

test("moving and turning a group keeps it joined, and it snaps back on", () => {
  const L = PRESETS.m1.build();
  removePiece(L, 9);
  const conn = connections(L);
  const ids = groupOf(L, 1, conn);
  assert.equal(ids.size, 15);
  rotatePieces(L, ids, 15, 0, 0);
  rotatePieces(L, ids, -15, 0, 0);
  assert.equal(connections(L).joints.length, conn.joints.length);
  // a loose straight dropped near an open end snaps on
  const s = attach(L, null, "S248");
  const open = conn.open.find((e) => e.a === 0) || conn.open[0];
  const target = worldEnds(s)[0];
  // face the loose piece's end 0 into the open end, 6 mm off
  rotatePieces(L, new Set([s.id]), open.a, target.x, target.y);
  const t2 = worldEnds(s)[0];
  s.x += open.x - t2.x + 6; s.y += open.y - t2.y;
  assert.ok(snapPieces(L, new Set([s.id])));
});

test("auto-join's fixed pieces don't carry a length", () => {
  const L = PRESETS.m1.build();
  removePiece(L, 2);
  const r = autoJoin(L);
  assert.ok(!r.error);
  assert.deepEqual(r.steps, [{ type: "S248", side: "L" }]);
});
