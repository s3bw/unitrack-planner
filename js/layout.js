// The layout: placed pieces, how their ends join, the parts list, and preset layouts.
import { PIECES, EXTRAS, shapeOf, partOf, hasSide, clampLen } from "./catalog.js";

export const JOIN_TOL = 1.5; // mm: Unitrack joiners take up this much play
export const ANGLE_TOL = 1.0; // degrees
export const GAP_NEAR = 60;
// Unitrack joiners have a little give: ends this close still go together, with some play
export const PLAY_TOL = 2.5; // mm: report open ends this close to each other as a gap

const rad = (d) => (d * Math.PI) / 180;
export const norm = (a) => {
  a = a % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
};

export function newLayout() {
  return { version: 1, nextId: 1, pieces: [], joints: {}, scenery: [], board: { w: 3200, h: 900 } };
}

function toWorld(inst, x, y) {
  const c = Math.cos(rad(inst.rot)), s = Math.sin(rad(inst.rot));
  return { x: inst.x + c * x - s * y, y: inst.y + s * x + c * y };
}

export function worldEnds(inst) {
  return shapeOf(inst.type, inst.side, inst.len).ends.map((e, i) => {
    const p = toWorld(inst, e.x, e.y);
    return { piece: inst.id, end: i, x: p.x, y: p.y, a: norm(e.a + inst.rot) };
  });
}

// Points along a piece's centrelines, for drawing, hit tests and size.
export function piecePolylines(inst, step = 8) {
  const out = [];
  for (const p of shapeOf(inst.type, inst.side, inst.len).paths) {
    const pts = [];
    if (p.kind === "line") {
      pts.push(toWorld(inst, p.x1, p.y1), toWorld(inst, p.x2, p.y2));
    } else {
      const n = Math.max(2, Math.ceil((p.r * rad(p.deg)) / step));
      for (let i = 0; i <= n; i++) {
        const t = rad((p.deg * i) / n);
        pts.push(toWorld(inst, p.r * Math.sin(t), p.s * p.r * (1 - Math.cos(t))));
      }
    }
    out.push(pts);
  }
  return out;
}

export function findPiece(L, id) {
  return L.pieces.find((p) => p.id === id);
}

// Place a piece so that its end `via` meets the open end `at` (or the origin if none).
export function attach(L, at, type, side = "L", via = 0, len) {
  if (!PIECES[type]) throw new Error("Unknown piece " + type);
  side = hasSide(type) ? side : "L";
  if (PIECES[type].adjustable) len = clampLen(type, len ?? PIECES[type].len);
  else len = undefined;
  const ends = shapeOf(type, side, len).ends;
  via = ((via % ends.length) + ends.length) % ends.length;
  const le = ends[via];
  let px = 0, py = 0, h = 0;
  if (at) {
    const host = findPiece(L, at.piece);
    const we = worldEnds(host)[at.end];
    px = we.x; py = we.y; h = we.a;
  } else {
    h = 0; // first piece: end `via` at the origin, pointing west
  }
  // turn the piece so end `via` faces back along the open end (with no open end, h is 0,
  // so end `via` ends up facing west)
  const rot = norm(h + 180 - le.a);
  const inst = { id: L.nextId++, type, side, x: 0, y: 0, rot };
  if (len !== undefined) inst.len = len;
  const off = toWorld({ x: 0, y: 0, rot }, le.x, le.y);
  inst.x = px - off.x;
  inst.y = py - off.y;
  L.pieces.push(inst);
  return inst;
}

// How long an expansion track at open end `at` must be to meet an open end straight ahead.
// Returns the length, or null if no end lines up within the piece's range.
export function fitExpansion(L, at, type = "XP", conn = connections(L)) {
  const a = PIECES[type].adjustable;
  const host = findPiece(L, at.piece);
  if (!host || !a) return null;
  const from = worldEnds(host)[at.end];
  const c = Math.cos(rad(from.a)), s = Math.sin(rad(from.a));
  let best = null;
  for (const e of conn.open) {
    if (e.piece === at.piece) continue;
    if (Math.abs(norm(e.a - from.a - 180)) > ANGLE_TOL) continue;
    const dx = e.x - from.x, dy = e.y - from.y;
    const along = dx * c + dy * s, side = -dx * s + dy * c;
    if (Math.abs(side) > JOIN_TOL || along < a.min - JOIN_TOL || along > a.max + JOIN_TOL) continue;
    if (best === null || along < best) best = along;
  }
  return best === null ? null : clampLen(type, best);
}

// The ids of every piece joined to piece `id`, through any chain of joints.
export function groupOf(L, id, conn = connections(L)) {
  const adj = new Map();
  for (const j of conn.joints) {
    for (const [p, q] of [[j.a.piece, j.b.piece], [j.b.piece, j.a.piece]]) {
      if (!adj.has(p)) adj.set(p, []);
      adj.get(p).push(q);
    }
  }
  const seen = new Set([id]);
  const todo = [id];
  while (todo.length) {
    for (const q of adj.get(todo.pop()) || []) if (!seen.has(q)) { seen.add(q); todo.push(q); }
  }
  return seen;
}

// Turn a set of pieces by `deg` about the point (cx, cy).
export function rotatePieces(L, ids, deg, cx, cy) {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  for (const p of L.pieces) {
    if (!ids.has(p.id)) continue;
    const dx = p.x - cx, dy = p.y - cy;
    p.x = cx + c * dx - s * dy;
    p.y = cy + s * dx + c * dy;
    p.rot = norm(p.rot + deg);
  }
}

// After moving a set of pieces, nudge them so one of their open ends meets an open end
// of other track, if one is within `near` mm and facing it. Returns true if it snapped.
export function snapPieces(L, ids, near = 12) {
  const conn = connections(L);
  let best = null;
  for (const a of conn.open) {
    if (!ids.has(a.piece)) continue;
    for (const b of conn.open) {
      if (ids.has(b.piece)) continue;
      if (Math.abs(norm(a.a - b.a - 180)) > ANGLE_TOL) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d <= near && (!best || d < best.d)) best = { d, dx: b.x - a.x, dy: b.y - a.y };
    }
  }
  if (!best) return false;
  for (const p of L.pieces) if (ids.has(p.id)) { p.x += best.dx; p.y += best.dy; }
  return true;
}

export function removePiece(L, id) {
  L.pieces = L.pieces.filter((p) => p.id !== id);
  for (const k of Object.keys(L.joints)) {
    if (k.split("|").some((s) => Number(s.split(":")[0]) === id)) delete L.joints[k];
  }
}

const endKey = (e) => e.piece + ":" + e.end;
export const jointKey = (a, b) => [endKey(a), endKey(b)].sort().join("|");

// Which ends meet, which are open, and near misses between open ends.
export function connections(L) {
  const ends = L.pieces.flatMap(worldEnds);
  const cands = [];
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j];
      if (a.piece === b.piece) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > GAP_NEAR) continue;
      const turn = Math.abs(norm(a.a - b.a - 180));
      cands.push({ a, b, d, turn });
    }
  }
  cands.sort((p, q) => p.d - q.d);
  const used = new Set();
  const joints = [];
  for (const c of cands) {
    if (c.d > PLAY_TOL || c.turn > ANGLE_TOL) continue;
    if (used.has(endKey(c.a)) || used.has(endKey(c.b))) continue;
    used.add(endKey(c.a)); used.add(endKey(c.b));
    joints.push({ ...c, key: jointKey(c.a, c.b), x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2, play: c.d > JOIN_TOL });
  }
  const open = ends.filter((e) => !used.has(endKey(e)));
  const gaps = [];
  for (const c of cands) {
    if (used.has(endKey(c.a)) || used.has(endKey(c.b))) continue;
    if (c.turn > 20) continue;
    gaps.push({ a: c.a, b: c.b, d: c.d, turn: c.turn });
  }
  return { ends, joints, open, gaps };
}

// Electrical blocks: pieces joined by anything but an insulated joint.
export function blocks(L, conn = connections(L)) {
  const parent = new Map(L.pieces.map((p) => [p.id, p.id]));
  const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
  for (const j of conn.joints) {
    if (L.joints[j.key] === "ins") continue;
    parent.set(find(j.a.piece), find(j.b.piece));
  }
  const groups = new Map();
  for (const p of L.pieces) {
    const r = find(p.id);
    if (!groups.has(r)) groups.set(r, { pieces: [], fed: false });
    const g = groups.get(r);
    g.pieces.push(p.id);
    if (PIECES[p.type].feeder) g.fed = true;
  }
  for (const j of conn.joints) {
    if (L.joints[j.key] === "feed") groups.get(find(j.a.piece)).fed = true;
  }
  return [...groups.values()];
}

// Give every block without a power feed one, on a joint inside the block,
// preferring joints away from turnouts. Returns how many feeds were added.
export function autoFeeds(L, conn = connections(L)) {
  let added = 0;
  const isTurnout = (id) => PIECES[findPiece(L, id).type].group === "Turnout";
  for (const g of blocks(L, conn)) {
    if (g.fed) continue;
    const inBlock = new Set(g.pieces);
    const cands = conn.joints.filter((j) => !L.joints[j.key] && inBlock.has(j.a.piece) && inBlock.has(j.b.piece));
    cands.sort((p, q) => (isTurnout(p.a.piece) + isTurnout(p.b.piece)) - (isTurnout(q.a.piece) + isTurnout(q.b.piece)));
    if (cands.length) { L.joints[cands[0].key] = "feed"; added++; }
  }
  return added;
}

export function bounds(L) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of L.pieces) {
    for (const line of piecePolylines(p, 20)) {
      for (const q of line) {
        x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
        x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
      }
    }
  }
  if (x0 === Infinity) return null;
  const pad = 12.5; // half the width of the Unitrack roadbed
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

export function trackLength(L) {
  return L.pieces.reduce((s, p) => s + shapeOf(p.type, p.side, p.len).length, 0);
}

// The parts list: pieces by Kato item, packets to buy, and the joiners.
export function partsList(L, conn = connections(L)) {
  const rows = new Map();
  for (const p of L.pieces) {
    const def = PIECES[p.type];
    const part = partOf(p.type, p.side);
    const key = p.type + (def.parts ? p.side : "");
    if (!rows.has(key)) {
      const sideName = def.parts ? (p.side === "L" ? " (left)" : " (right)") : "";
      rows.set(key, { key, label: def.label + sideName, part, pack: def.pack, count: 0, note: def.note || "",
        price: def.price ?? null, est: def.est ?? null, tier: def.tier });
    }
    rows.get(key).count++;
  }
  const out = [...rows.values()].sort((a, b) => order(a.key) - order(b.key));
  for (const r of out) r.packs = Math.ceil(r.count / r.pack);
  // pieces that come together in one mixed pack (like Kato's short straight packs):
  // buy enough packs for whichever runs out first, and count them once
  const byPart = new Map();
  for (const r of out) {
    if (!PIECES[r.key]?.mixedPack) continue;
    if (!byPart.has(r.part)) byPart.set(r.part, []);
    byPart.get(r.part).push(r);
  }
  for (const group of byPart.values()) {
    if (group.length < 2) continue;
    const packs = Math.max(...group.map((r) => r.packs));
    group.forEach((r, i) => {
      r.packs = i === 0 ? packs : 0;
      if (i > 0) r.note = `In the same ${r.part} packs as the ${group[0].label}s`;
    });
  }

  const ins = conn.joints.filter((j) => L.joints[j.key] === "ins").length;
  const feeds = conn.joints.filter((j) => L.joints[j.key] === "feed").length;
  const turnouts = L.pieces.filter((p) => PIECES[p.type].group === "Turnout").length;
  const X = EXTRAS;
  if (ins) out.push({ key: "ins", label: X.insulated.label, part: X.insulated.part, pack: 20, price: X.insulated.price, tier: "common",
    count: ins * 2, packs: Math.ceil((ins * 2) / 20), note: ins + " insulated joints, 2 joiners each" });
  if (feeds) out.push({ key: "feed", label: X.feeder.label, part: X.feeder.part, pack: 1, price: X.feeder.price, tier: "common",
    count: feeds, packs: feeds, note: "One packet (a pair of joiners) per feed" });
  if (turnouts) out.push({ key: "sw", label: X.switch.label, part: X.switch.part, pack: 1, price: X.switch.price, tier: "common",
    count: turnouts, packs: turnouts, note: "Only if you use Kato's switches rather than your own control" });
  for (const r of out) {
    r.cost = r.price != null ? r.packs * r.price : r.est != null ? r.packs * r.est : null;
    r.estimated = r.price == null && r.est != null;
  }
  return out;
}

// The estimated cost of a parts list, and what it leaves out.
export function costOf(rows) {
  const priced = rows.filter((r) => r.cost != null);
  return {
    total: priced.reduce((s, r) => s + r.cost, 0),
    estimated: rows.filter((r) => r.estimated),
    unpriced: rows.filter((r) => r.cost == null),
    hard: rows.filter((r) => r.tier && r.tier !== "common"),
  };
}
const ORDER = Object.keys(PIECES);
function order(key) {
  const i = ORDER.findIndex((k) => key.startsWith(k));
  return i < 0 ? 999 : i;
}

// ---- building layouts from a list of steps -----------------------------------

// Lay pieces one after another. A step is a type name, or { type, side, via, out }.
// Returns the last piece and the end to carry on from.
export function chain(L, from, steps) {
  let at = from;
  let last = null;
  for (const raw of steps) {
    const s = typeof raw === "string" ? { type: raw } : raw;
    last = attach(L, at, s.type, s.side || "L", s.via || 0, s.len);
    at = { piece: last.id, end: s.out ?? (s.via === 1 ? 0 : 1) };
  }
  return { last, at };
}

const rep = (t, n) => Array.from({ length: n }, () => t);

// A passing loop in the style of Kato's V1 set: #6 turnouts at each end, the loop
// on the side given, joined back parallel with R718 15° curves (about 49 mm apart).
// mainFill is the extra straight on the main line that keeps the two routes the same length.
export function passingLoop(L, from, opts = {}) {
  const loopSide = opts.side || "L";
  const other = loopSide === "L" ? "R" : "L";
  const straights = opts.straights ?? 2;
  const A = attach(L, from, "T6", loopSide, 0);
  // the loop
  const loop = chain(L, { piece: A.id, end: 2 }, [
    { type: "R718_15", side: other },
    ...rep("S248", straights),
    { type: "R718_15", side: other },
  ]);
  const B = attach(L, loop.at, "T6", other, 2);
  // the main line: 372 mm longer than the loop's straights makes up for the two R718 curves
  const main = chain(L, { piece: A.id, end: 1 }, [...rep("S248", straights + 1), "S124"]);
  return { A, B, out: { piece: B.id, end: 0 }, mainEnd: main.at };
}

const curves4 = rep({ type: "R315_45", side: "L" }, 4);

// The M1 oval's two sides: 682 mm of straight each, between R315 semicircles.
const M1_SIDE_A = ["S248", "S248", "X124", "S62"];
const M1_SIDE_B = ["S248", "S248", "S124", "F62"];

// Build a layout, then move everything built after `fromId` by (dx, dy).
function shift(L, fromId, dx, dy) {
  for (const p of L.pieces) if (p.id >= fromId) { p.x += dx; p.y += dy; }
}

// An oval with 682 mm sides and the given 45° curves, starting at the origin.
function oval682(L, curve) {
  const c4 = rep({ type: curve, side: "L" }, 4);
  const first = attach(L, null, M1_SIDE_A[0]);
  chain(L, { piece: first.id, end: 1 }, [...M1_SIDE_A.slice(1), ...c4, ...M1_SIDE_B, ...c4]);
}

// A dog-bone: two parallel tracks 33 mm apart, with a balloon loop at each end.
// At each end the back track swings out one way and the front track the other; the back
// one runs 270° round the loop and back to meet the front one. `fill` is the straight on
// each diagonal that centres the loop between the two tracks, so the ends meet exactly.
function dogbone({ diverge, loop, fill, mid, board }) {
  const L = newLayout();
  // the front track has a feeder in the middle
  const f0 = attach(L, null, "S248");
  const front = chain(L, { piece: f0.id, end: 1 }, [...rep("S248", mid - 2), "S186", "F62"]);
  const b0 = attach(L, null, "S248");
  b0.y = 33;
  const back = chain(L, { piece: b0.id, end: 1 }, rep("S248", mid - 1));
  const C = (side, n) => rep({ type: loop, side }, n);
  // left balloon
  chain(L, { piece: b0.id, end: 0 }, [{ type: diverge, side: "R" }, ...fill, ...C("L", 6), ...fill]);
  chain(L, { piece: f0.id, end: 0 }, [{ type: diverge, side: "L" }]);
  // right balloon, the mirror image
  chain(L, back.at, [{ type: diverge, side: "L" }, ...fill, ...C("R", 6), ...fill]);
  chain(L, front.at, [{ type: diverge, side: "R" }]);
  L.board = board;
  return L;
}

export const PRESETS = {
  m1: {
    label: "Kato M1 basic oval (20-852, also in the starter sets)",
    // 4 × S248, S124, rerailer, S62, feeder, 8 × R315: about 1.34 × 0.66 m
    build() {
      const L = newLayout();
      oval682(L, "R315_45");
      L.board = { w: 1400, h: 700 };
      return L;
    },
  },
  m2: {
    label: "Kato M2 oval with passing siding (20-853)",
    // 10 × S248, S124, rerailer, S62, feeder, 8 × R315 and a passing siding on #6 turnouts:
    // about 2.0 m long, as Kato gives for the set. It's the M1 oval with a V1 set added.
    build() {
      const L = newLayout();
      const loop = passingLoop(L, null, { side: "R", straights: 2 });
      let at = chain(L, loop.out, ["S62", "F62", ...curves4]).at;
      at = chain(L, at, ["S248", "S248", "X124", "S248", "S248", "S248", ...curves4]).at;
      L.board = { w: 2100, h: 800 };
      return L;
    },
  },
  v3: {
    label: "M1 oval with the V3 yard (20-862)",
    // a #6 turnout off the main line leads to a three-road yard of stub sidings, 49.5 mm apart,
    // each ending in a buffer stop
    build() {
      const L = newLayout();
      const A = attach(L, null, "T6", "R", 0);
      chain(L, { piece: A.id, end: 1 }, ["S248", "S248", ...curves4, ...M1_SIDE_B, ...curves4]);
      // the yard: the lead swings back parallel, then two more #6 turnouts fan out the roads
      let at = chain(L, { piece: A.id, end: 2 }, [{ type: "R718_15", side: "L" }]).at;
      const B = attach(L, at, "T6", "R", 0);
      chain(L, { piece: B.id, end: 1 }, ["S248", "S248", "S64", "E62"]);
      at = chain(L, { piece: B.id, end: 2 }, [{ type: "R718_15", side: "L" }]).at;
      const C = attach(L, at, "T6", "R", 0);
      chain(L, { piece: C.id, end: 1 }, ["S248", "S186", "E62"]);
      chain(L, { piece: C.id, end: 2 }, [{ type: "R718_15", side: "L" }, "S248", "S186", "E62"]);
      L.board = { w: 1900, h: 900 };
      return L;
    },
  },
  v4: {
    label: "M1 oval with the V4 siding on #4 turnouts (20-863)",
    // #4 turnouts with R481 15° curves bring the siding back parallel 33 mm from the main line
    build() {
      const L = newLayout();
      const A = attach(L, null, "T4", "R", 0);
      const loop = chain(L, { piece: A.id, end: 2 }, [
        { type: "R481_15", side: "L" }, "S248", "S248", { type: "R481_15", side: "L" },
      ]);
      const B = attach(L, loop.at, "T4", "L", 2);
      // main line: matches the siding's 994 mm between the turnouts' points
      chain(L, { piece: A.id, end: 1 }, ["S60", "S248", "S248", "S124", "S62"]);
      chain(L, { piece: B.id, end: 0 }, [...curves4, "S248", "S248", "X124", "S64", "F62", "S248", ...curves4]);
      L.board = { w: 1700, h: 750 };
      return L;
    },
  },
  v5: {
    label: "M1 oval with the V5 inner oval (20-864)",
    // V5 has the same straights as M1 with R282 curves, so it sits 33 mm inside
    build() {
      const L = newLayout();
      oval682(L, "R315_45");
      const from = L.nextId;
      oval682(L, "R282_45");
      shift(L, from, 0, 33);
      L.board = { w: 1400, h: 700 };
      return L;
    },
  },
  v6: {
    label: "M1 oval with the V6 outer oval (20-865)",
    // V6 has the same straights as M1 with R348 curves, so it sits 33 mm outside
    build() {
      const L = newLayout();
      oval682(L, "R315_45");
      const from = L.nextId;
      oval682(L, "R348_45");
      shift(L, from, 0, -33);
      L.board = { w: 1450, h: 750 };
      return L;
    },
  },
  innerLoop: {
    label: "Oval with an inner loop and crossovers",
    // An outer R315 oval with a second track 33 mm inside it round the top, left and bottom
    // (R282 at the left end). #4 points merge the inner track into the outer one before the
    // right-hand curve, and #4 crossovers near the left let trains swap tracks.
    // Each stretch between points is its own block, ready for signalling.
    build(n = 3) {
      const L = newLayout();
      const c4 = (r) => rep({ type: r, side: "L" }, 4);
      // bottom-left crossover: one turnout on each track, curved routes joined
      const XA = attach(L, null, "T4", "L", 0);
      const XB = attach(L, { piece: XA.id, end: 2 }, "T4", "L", 2);
      // outer bottom, then the points where the inner track merges in
      let at = chain(L, { piece: XA.id, end: 1 }, rep("S248", n)).at;
      const M = attach(L, at, "T4", "R", 1);
      // inner bottom: 2 mm longer than whole 248s, so a 186 and a 64 make up the last one
      chain(L, { piece: XB.id, end: 0 }, [...rep("S248", n - 2), "S186", "S64"]);
      attach(L, { piece: M.id, end: 2 }, "R481_15", "L", 0);
      // right-hand curve and the top merge
      at = chain(L, { piece: M.id, end: 0 }, c4("R315_45")).at;
      const M2 = attach(L, at, "T4", "L", 0);
      attach(L, { piece: M2.id, end: 2 }, "R481_15", "R", 0);
      // outer top and the top-left crossover
      at = chain(L, { piece: M2.id, end: 1 }, rep("S248", n)).at;
      const XC = attach(L, at, "T4", "R", 1);
      const XD = attach(L, { piece: XC.id, end: 2 }, "T4", "R", 2);
      chain(L, { piece: XD.id, end: 0 }, [...rep("S248", n - 2), "S186", "S64"]);
      // the two left-hand ends: R315 outside, R282 inside
      chain(L, { piece: XC.id, end: 0 }, c4("R315_45"));
      chain(L, { piece: XD.id, end: 1 }, ["S124", ...c4("R282_45"), "S124"]);
      // blocks: gap every turnout's straight and curved ends, then feed each block
      const conn = connections(L);
      for (const j of conn.joints) {
        for (const e of [j.a, j.b]) if (findPiece(L, e.piece).type === "T4" && e.end !== 0) L.joints[j.key] = "ins";
      }
      autoFeeds(L);
      L.board = { w: 1800, h: 750 };
      return L;
    },
  },
  dogboneVideo: {
    label: "Desk dog-bone from Takanaka railway's video",
    // Track plan from the video "how to build kato n scale desktop layout": Kato double track
    // down the middle and an R117 balloon at each end. At each end the back track runs on
    // with short straights into five R117 curves, then an S-bend of two R249 15° curves
    // with an S33 between, and one last R117 into the front track.
    // The two short straights read as S33 and S38 on the plan; they leave about 2 mm,
    // which the Unitrack joiners take up.
    // Photos from the video put the straight between the balloons at about 0.6-0.7 m:
    // three 248 mm double-track pieces.
    build(n = 3) {
      const L = newLayout();
      const first = attach(L, null, "DT248");
      let last = first;
      for (let i = 1; i < n; i++) last = attach(L, { piece: last.id, end: 1 }, "DT248", "L", 0);
      const end = (from, turn, back) => chain(L, from, [
        "S33", "S38", "S64", "S124", ...rep({ type: "R117_45", side: turn }, 5),
        { type: "R249_15", side: turn }, "S33", { type: "R249_15", side: back }, { type: "R117_45", side: back },
      ]);
      end({ piece: first.id, end: 2 }, "L", "R"); // left balloon, from the back track
      end({ piece: last.id, end: 3 }, "R", "L"); // right balloon, the mirror image
      L.board = { w: 1600, h: 300 };
      return L;
    },
  },
  dogbone117: {
    label: "Dog-bone on R117 curves, for small trains",
    // Two tracks 33 mm apart down the middle, each end swinging apart into a balloon loop.
    // It's one continuous line with no points, like a squashed oval.
    // R117 is Kato's tightest curve: Pocket Line or B-Train Shorty sized trains only.
    build() { return dogbone({ diverge: "R117_45", loop: "R117_45", fill: ["S45"], mid: 4, board: { w: 1700, h: 300 } }); },
  },
  dogbone315: {
    label: "Dog-bone for 20 m cars",
    // The same shape with curves a full-size EMU can take: R315 where the tracks swing
    // apart and R282 round the loops
    build() { return dogbone({ diverge: "R315_45", loop: "R282_45", fill: ["S64", "S64"], mid: 3, board: { w: 2400, h: 650 } }); },
  },
  oval315: {
    label: "Oval, R315 curves",
    build() {
      const L = newLayout();
      const first = attach(L, null, "S248");
      let at = { piece: first.id, end: 1 };
      at = chain(L, at, ["S248", "S248", ...rep({ type: "R315_45", side: "L" }, 4), ...rep("S248", 3),
        ...rep({ type: "R315_45", side: "L" }, 4)]).at;
      return L;
    },
  },
  fourStations: {
    label: "Oval with 4 passing loops",
    build(straights = 2) {
      const L = newLayout();
      const s1 = passingLoop(L, null, { side: "L", straights });
      const s2 = passingLoop(L, s1.out, { side: "L", straights });
      let at = chain(L, s2.out, rep({ type: "R315_45", side: "L" }, 4)).at;
      const s3 = passingLoop(L, at, { side: "L", straights });
      const s4 = passingLoop(L, s3.out, { side: "L", straights });
      chain(L, s4.out, rep({ type: "R315_45", side: "L" }, 4));
      // make both tracks of each station a block of their own, ready for signalling:
      // gap the rails where they leave the turnouts on the station side
      const conn = connections(L);
      for (const s of [s1, s2, s3, s4]) {
        for (const j of conn.joints) {
          for (const e of [j.a, j.b]) {
            if ((e.piece === s.A.id || e.piece === s.B.id) && e.end !== 0) L.joints[j.key] = "ins";
          }
        }
      }
      autoFeeds(L);
      return L;
    },
  },
};

export function serialize(L) {
  return JSON.stringify(L);
}

export function deserialize(text) {
  const L = JSON.parse(text);
  if (!L || !Array.isArray(L.pieces)) throw new Error("Not a layout file");
  for (const p of L.pieces) {
    if (!PIECES[p.type]) throw new Error("Unknown piece in file: " + p.type);
  }
  L.joints = L.joints || {};
  L.scenery = Array.isArray(L.scenery) ? L.scenery : [];
  L.board = L.board || { w: 3200, h: 900 };
  L.nextId = Math.max(L.nextId || 1, ...L.pieces.map((p) => p.id + 1), ...L.scenery.map((s) => s.id + 1), 1);
  return L;
}
