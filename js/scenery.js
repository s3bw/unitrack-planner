// Scenery mock-ups: simple top-down shapes at roughly N gauge size (1:150), for seeing
// how much room a layout leaves. They aren't on the parts list.
// Sizes are in mm on the board; w runs along the item's length, h across it.

export const SCENERY = {
  tree: { label: "Tree", short: "Tree", shape: "circle", r: 14, note: "About 4 m across" },
  shop: { label: "Shop", short: "Shop", shape: "rect", w: 40, h: 30, note: "A small shop, about 6 × 4.5 m" },
  station: { label: "Station building", short: "Station", shape: "rect", w: 120, h: 40, note: "About 18 × 6 m" },
  platform: { label: "Platform", short: "Platform", shape: "rect", w: 248, h: 22,
    note: "As long as one 248 mm straight, which takes about two 20 m cars; it lines itself up beside track you drop it next to" },
};

const rad = (d) => (d * Math.PI) / 180;

export function addScenery(L, kind, x, y, rot = 0) {
  if (!SCENERY[kind]) throw new Error("Unknown scenery " + kind);
  const item = { id: L.nextId++, kind, x, y, rot };
  L.scenery.push(item);
  return item;
}

export function removeScenery(L, id) {
  L.scenery = L.scenery.filter((s) => s.id !== id);
}

export function findScenery(L, id) {
  return L.scenery.find((s) => s.id === id);
}

// Is the world point (px, py) on the item, with `slack` mm to spare?
export function hitScenery(item, px, py, slack = 0) {
  const d = SCENERY[item.kind];
  const dx = px - item.x, dy = py - item.y;
  if (d.shape === "circle") return Math.hypot(dx, dy) <= d.r + slack;
  const c = Math.cos(rad(-item.rot)), s = Math.sin(rad(-item.rot));
  const lx = c * dx - s * dy, ly = s * dx + c * dy;
  return Math.abs(lx) <= d.w / 2 + slack && Math.abs(ly) <= d.h / 2 + slack;
}

// Line a platform up beside the nearest straight-ish bit of track, on the side it's on.
// `lines` is a list of polylines (arrays of {x, y}). Returns true if it moved.
export function snapPlatform(item, lines, reach = 40) {
  const d = SCENERY[item.kind];
  if (item.kind !== "platform") return false;
  let best = null;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((item.x - a.x) * vx + (item.y - a.y) * vy) / l2));
      const qx = a.x + t * vx, qy = a.y + t * vy;
      const dist = Math.hypot(item.x - qx, item.y - qy);
      if (dist <= reach && (!best || dist < best.dist)) best = { dist, qx, qy, vx, vy };
    }
  }
  if (!best) return false;
  const l = Math.hypot(best.vx, best.vy);
  const ux = best.vx / l, uy = best.vy / l;
  const nx = -uy, ny = ux;
  const side = (item.x - best.qx) * nx + (item.y - best.qy) * ny >= 0 ? 1 : -1;
  const off = 12.5 + 1 + d.h / 2; // half the roadbed, a little clearance, half the platform
  item.x = best.qx + side * nx * off;
  item.y = best.qy + side * ny * off;
  item.rot = (Math.atan2(uy, ux) * 180) / Math.PI;
  return true;
}
