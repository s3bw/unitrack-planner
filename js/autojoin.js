// Fill the space between two open ends with track.
// A best-first search over chains of everyday pieces, cheapest first, where a piece's
// cost is its price share weighted by how hard it is to buy (see planCost).
import { PIECES, shapeOf, planCost } from "./catalog.js";
import { _ } from "./i18n.js";
import { connections, findPiece, chain, norm, JOIN_TOL, ANGLE_TOL } from "./layout.js";

const rad = (d) => (d * Math.PI) / 180;

// Pieces the search may use. Feeders, crossings, stops, turnouts and set-only pieces are left out.
export const FILL_PIECES = ["S248", "S186", "S124", "S64", "S62", "R315_45", "R315_15", "R481_15", "R282_45", "R348_45", "R183_45"];
const JOINT_COST = 0.4; // every extra joint is a little worse
const XP = PIECES.XP.adjustable;
const XP_COST = planCost("XP") + JOINT_COST;
const GRID = 1.5; // mm: states closer than this count as the same place

function moves() {
  const out = [];
  for (const type of FILL_PIECES) {
    const sides = PIECES[type].group === "Curve" ? ["L", "R"] : ["L"];
    for (const side of sides) {
      const e = shapeOf(type, side).ends[1];
      out.push({ type, side, x: e.x, y: e.y, a: e.a, cost: planCost(type) + JOINT_COST, size: shapeOf(type, side).length });
    }
  }
  return out;
}

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(v) {
    const a = this.a; a.push(v);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

// Find pieces leading from world end `from` (x, y, a = heading out of the track) to `to`.
// Returns a list of { type, side } or null.
export function findFill(from, to, opts = {}) {
  const maxPieces = opts.maxPieces ?? 12;
  const budget = opts.budget ?? 150000;
  const goalA = norm(to.a + 180); // arriving heading
  // headings change in 15° steps, so the ends must line up to a multiple of 15°
  const turn = norm(goalA - from.a);
  if (Math.abs(turn / 15 - Math.round(turn / 15)) * 15 > ANGLE_TOL) return null;
  const M = moves();
  const perMm = Math.min(...M.map((m) => m.cost / m.size)); // cheapest cost per mm, for the estimate
  const d0 = Math.hypot(to.x - from.x, to.y - from.y);
  const roam = d0 + 700; // don't wander far from the two ends
  const seen = new Map();
  const heap = new Heap();
  heap.push({ x: from.x, y: from.y, a: from.a, g: 0, f: d0 * perMm, n: 0, prev: null, move: null });
  let expanded = 0;
  const deadline = opts.deadline ?? Infinity;
  while (heap.size && expanded < budget) {
    if ((expanded & 1023) === 0 && Date.now() > deadline) break;
    const s = heap.pop();
    expanded++;
    const d = Math.hypot(to.x - s.x, to.y - s.y);
    if (s.n > 0 && d <= JOIN_TOL + (s.goal ? 0.01 : 0) && Math.abs(norm(s.a - goalA)) <= ANGLE_TOL) {
      const steps = [];
      for (let t = s; t.move; t = t.prev) {
        steps.push(t.move.len !== undefined ? { type: t.move.type, side: t.move.side, len: t.move.len } : { type: t.move.type, side: t.move.side });
      }
      return steps.reverse();
    }
    if (s.goal || s.n >= maxPieces) continue;
    const c = Math.cos(rad(s.a)), sn = Math.sin(rad(s.a));
    // can an expansion track reach the target from here, straight ahead?
    if (Math.abs(norm(s.a - goalA)) <= ANGLE_TOL) {
      const dx = to.x - s.x, dy = to.y - s.y;
      const along = dx * c + dy * sn, side = -dx * sn + dy * c;
      if (Math.abs(side) <= JOIN_TOL && along >= XP.min - JOIN_TOL && along <= XP.max + JOIN_TOL) {
        const g = s.g + XP_COST;
        heap.push({ x: to.x, y: to.y, a: s.a, g, f: g, n: s.n + 1, prev: s, goal: true,
          move: { type: "XP", side: "L", len: Math.min(XP.max, Math.max(XP.min, along)) } });
      }
    }
    for (const m of M) {
      const x = s.x + c * m.x - sn * m.y;
      const y = s.y + sn * m.x + c * m.y;
      if (Math.hypot(x - from.x, y - from.y) > roam || Math.hypot(x - to.x, y - to.y) > roam) continue;
      const a = norm(s.a + m.a);
      const g = s.g + m.cost;
      const hi = ((Math.round(norm(a - from.a) / 15) % 24) + 24) % 24;
      const key = ((Math.round((x - from.x) / GRID) + 60000) * 120000 + (Math.round((y - from.y) / GRID) + 60000)) * 24 + hi;
      const best = seen.get(key);
      if (best !== undefined && best <= g) continue;
      seen.set(key, g);
      const h = Math.max(0, Math.hypot(to.x - x, to.y - y) - JOIN_TOL) * perMm;
      heap.push({ x, y, a, g, f: g + h, n: s.n + 1, prev: s, move: m });
    }
  }
  return null;
}

// Which open end to join a given open end to: the nearest others first.
export function candidatesFor(L, end, conn = connections(L)) {
  return conn.open
    .filter((e) => e.piece !== end.piece)
    .map((e) => ({ e, d: Math.hypot(e.x - end.x, e.y - end.y) }))
    .sort((p, q) => p.d - q.d)
    .map((c) => c.e);
}

// Join `end` (an open end, or null for "the closest gap") to another open end.
// Adds the pieces to the layout and returns { steps, from, to } or { error }.
export function autoJoin(L, end = null, opts = {}) {
  const conn = connections(L);
  if (conn.open.length < 2) return { error: "There are no two open ends to join" };
  let pairs = [];
  if (end) {
    const from = conn.open.find((e) => e.piece === end.piece && e.end === end.end);
    if (!from) return { error: "That end is already joined" };
    pairs = candidatesFor(L, from, conn).slice(0, 4).map((to) => [from, to]);
  } else {
    // nearest pairs of open ends first
    const all = [];
    for (let i = 0; i < conn.open.length; i++) {
      for (let j = i + 1; j < conn.open.length; j++) {
        const a = conn.open[i], b = conn.open[j];
        if (a.piece === b.piece) continue;
        all.push({ a, b, d: Math.hypot(a.x - b.x, a.y - b.y) });
      }
    }
    pairs = all.sort((p, q) => p.d - q.d).slice(0, 4).map((p) => [p.a, p.b]);
  }
  const deadline = Date.now() + (opts.timeLimit ?? 2500);
  for (const [from, to] of pairs) {
    const steps = findFill(from, to, { deadline, ...opts });
    if (steps) {
      chain(L, { piece: from.piece, end: from.end }, steps);
      return { steps, from, to };
    }
  }
  const short = pairs.find(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) < 62);
  if (short) return { error: "That gap is too short for any piece: delete the piece next to it and join again, and an expansion track can fill the space" };
  return { error: Date.now() > deadline
    ? "Couldn't find a fit quickly: lay a few pieces towards the other end, then try again"
    : "Couldn't find standard pieces that fit there" };
}

export function describeSteps(steps) {
  const counts = new Map();
  for (const s of steps) {
    const p = PIECES[s.type];
    const name = s.len !== undefined ? _("expansion track at {n} mm", { n: Math.round(s.len) }) : p.short + (p.group === "Curve" ? " " + s.side : "");
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].map(([n, c]) => (c > 1 ? c + " × " : "") + n).join(", ");
}

export { findPiece };
