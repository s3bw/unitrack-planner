// A little red train that sits on the track, for a sense of scale.
// Cars are about the size of a 20 m Japanese EMU car in N gauge (1:150): 133 mm over the
// couplers and 19 mm wide. The train is stored as where its front is on the track:
//   { kind: "train", piece, route, u, dir, cars }
// route: which end of the piece the front's route runs to from end 0 (1, or 2 on a turnout's curve)
// u: how far the front is from end 0 along that route, in mm
// dir: +1 if the train faces towards `route`'s end (so the cars trail back towards end 0), -1 if not
import { PIECES, shapeOf, routesOf } from "./catalog.js";
import { connections, findPiece } from "./layout.js";

export const CAR = { length: 130, gap: 3, width: 19 };
// Train styles. "emu" is a 20 m Japanese commuter car at 1:150. "shorty" is a half-length
// car the size of a Bandai B-Train Shorty (6 cm), for tight curves like R117.
export const STYLES = {
  emu: { ...CAR, label: "Train", short: "Train" },
  shorty: { length: 60, gap: 3, width: 19, label: "Short train", short: "Short" },
};
export const carOf = (t) => STYLES[t.style] || STYLES.emu;
export const MAX_CARS = 10;

const rad = (d) => (d * Math.PI) / 180;

function toWorld(inst, x, y) {
  const c = Math.cos(rad(inst.rot)), s = Math.sin(rad(inst.rot));
  return { x: inst.x + c * x - s * y, y: inst.y + s * x + c * y };
}

// Route number `ri` through a piece (see routesOf): its two ends, length and a
// point-at-distance function measured from the route's first end.
function route(inst, ri) {
  const sh = shapeOf(inst.type, inst.side, inst.len);
  const [a, b, pi] = routesOf(inst.type, inst.side, inst.len)[ri];
  const p = sh.paths[pi];
  if (p.kind === "line") {
    const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
    const ux = (p.x2 - p.x1) / len, uy = (p.y2 - p.y1) / len;
    return { a, b, len, at: (d) => toWorld(inst, p.x1 + ux * d, p.y1 + uy * d) };
  }
  const len = p.r * rad(p.deg);
  return { a, b, len, at: (d) => { const t = d / p.r; return toWorld(inst, p.r * Math.sin(t), p.s * p.r * (1 - Math.cos(t))); } };
}

// The route to take when a train comes into a piece at end `e` (straight route first at points)
function routeFrom(inst, e) {
  const rs = routesOf(inst.type, inst.side, inst.len);
  const i = rs.findIndex((r) => r[0] === e || r[1] === e);
  return i < 0 ? null : route(inst, i);
}

// Walk back along the track from the train's front, and return a function giving the
// point `s` mm behind the front. Turnouts are run through on their straight route when
// entered at the points, as if they were set that way.
export function trainPath(L, t, conn = connections(L)) {
  const partner = new Map();
  for (const j of conn.joints) {
    partner.set(j.a.piece + ":" + j.a.end, j.b);
    partner.set(j.b.piece + ":" + j.b.end, j.a);
  }
  const first = findPiece(L, t.piece);
  if (!first) return null;
  const segs = []; // { len, at(d) } where d runs away from the front
  // t.route is the route number plus one (so 1 is a piece's first route)
  const r0 = route(first, Math.max(0, (t.route || 1) - 1));
  const u = Math.min(Math.max(t.u, 0), r0.len);
  // first piece: from the front back to the end the train trails towards
  let exit;
  if (t.dir > 0) { segs.push({ len: u, at: (d) => r0.at(u - d) }); exit = r0.a; }
  else { segs.push({ len: r0.len - u, at: (d) => r0.at(u + d) }); exit = r0.b; }
  let cur = first;
  for (let guard = 0; guard < 200; guard++) {
    const next = partner.get(cur.id + ":" + exit);
    if (!next) break;
    const q = findPiece(L, next.piece);
    if (!q) break;
    const r = routeFrom(q, next.end);
    if (!r) break;
    if (r.a === r.b) { segs.push({ len: r.len, at: (d) => r.at(d) }); break; } // a buffer stop
    if (next.end === r.a) { segs.push({ len: r.len, at: (d) => r.at(d) }); exit = r.b; }
    else { segs.push({ len: r.len, at: (d) => r.at(r.len - d) }); exit = r.a; }
    cur = q;
  }
  const total = segs.reduce((a, s) => a + s.len, 0);
  return {
    total,
    at(s) {
      let rest = Math.max(0, s);
      for (const seg of segs) {
        if (rest <= seg.len) return seg.at(rest);
        rest -= seg.len;
      }
      // past the end of the track: carry on straight
      const last = segs[segs.length - 1];
      const a = last.at(Math.max(0, last.len - 1)), b = last.at(last.len);
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      return { x: b.x + (dx / l) * rest, y: b.y + (dy / l) * rest };
    },
  };
}

// Each car as its front and back points.
export function trainCars(L, t, conn) {
  const path = trainPath(L, t, conn);
  if (!path) return [];
  const out = [];
  const car = carOf(t);
  for (let i = 0; i < t.cars; i++) {
    const s = i * (car.length + car.gap);
    out.push({ front: path.at(s), back: path.at(s + car.length), mid: path.at(s + car.length / 2), lead: i === 0 });
  }
  return out;
}

// The closest point on any track to (x, y): which piece, route and distance along it.
export function nearestTrack(L, x, y, reach = Infinity) {
  let best = null;
  for (const p of L.pieces) {
    const n = routesOf(p.type, p.side, p.len).length;
    for (let ri = 0; ri < n; ri++) {
      const r = route(p, ri);
      const to = ri + 1;
      const steps = Math.max(2, Math.ceil(r.len / 4));
      for (let i = 0; i <= steps; i++) {
        const u = (r.len * i) / steps;
        const q = r.at(u);
        const d = Math.hypot(q.x - x, q.y - y);
        if (d <= reach && (!best || d < best.d)) best = { d, piece: p.id, route: to, u };
      }
    }
  }
  return best;
}

export function addTrain(L, x, y, cars = 3, style = "emu") {
  const at = nearestTrack(L, x, y);
  if (!at) return null;
  const t = { id: L.nextId++, kind: "train", style, piece: at.piece, route: at.route, u: at.u, dir: 1, cars };
  L.scenery.push(t);
  return t;
}

export function moveTrain(t, at) {
  t.piece = at.piece; t.route = at.route; t.u = at.u;
}

// Is (x, y) within `slack` mm of one of the train's cars?
export function hitTrain(L, t, x, y, slack = 0) {
  for (const c of trainCars(L, t)) {
    const ax = c.front.x, ay = c.front.y, bx = c.back.x, by = c.back.y;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    if (Math.hypot(x - (ax + k * dx), y - (ay + k * dy)) <= carOf(t).width / 2 + slack) return true;
  }
  return false;
}

export function trainLength(t) {
  const car = carOf(t);
  return t.cars * car.length + (t.cars - 1) * car.gap;
}

export { PIECES };
