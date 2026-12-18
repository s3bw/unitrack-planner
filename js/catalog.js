// Kato N gauge Unitrack pieces with their real geometry.
// Units are millimetres and degrees. Each piece is drawn in its own frame:
// end 0 sits at the origin facing -x (180 degrees), and the track runs towards +x.
// An end's heading points out of the piece, the way a train would leave it.
// "Left" curves bend towards +y, which is drawn upwards on screen.

const rad = (d) => (d * Math.PI) / 180;

function straight(len) {
  return {
    ends: [
      { x: 0, y: 0, a: 180 },
      { x: len, y: 0, a: 0 },
    ],
    paths: [{ kind: "line", x1: 0, y1: 0, x2: len, y2: 0 }],
    length: len,
  };
}

function curve(r, deg, side) {
  const s = side === "R" ? -1 : 1;
  const t = rad(deg);
  return {
    ends: [
      { x: 0, y: 0, a: 180 },
      { x: r * Math.sin(t), y: s * r * (1 - Math.cos(t)), a: s * deg },
    ],
    paths: [{ kind: "arc", r, deg, s }],
    length: r * t,
  };
}

// An electric turnout: a straight route plus a diverging curve from the points.
function turnout(len, r, deg, side) {
  const s = side === "R" ? -1 : 1;
  const t = rad(deg);
  return {
    ends: [
      { x: 0, y: 0, a: 180 },
      { x: len, y: 0, a: 0 },
      { x: r * Math.sin(t), y: s * r * (1 - Math.cos(t)), a: s * deg },
    ],
    paths: [
      { kind: "line", x1: 0, y1: 0, x2: len, y2: 0 },
      { kind: "arc", r, deg, s },
    ],
    length: len,
  };
}

// Kato double track: two straights side by side, 33 mm apart, as one piece.
// Ends 0 and 1 are the first track, 2 and 3 the second (on the left, +y).
function double(len, sp = 33) {
  return {
    ends: [
      { x: 0, y: 0, a: 180 },
      { x: len, y: 0, a: 0 },
      { x: 0, y: sp, a: 180 },
      { x: len, y: sp, a: 0 },
    ],
    paths: [
      { kind: "line", x1: 0, y1: 0, x2: len, y2: 0 },
      { kind: "line", x1: 0, y1: sp, x2: len, y2: sp },
    ],
    routes: [[0, 1, 0], [2, 3, 1]],
    length: 2 * len,
  };
}

// A buffer stop: a straight with a stop block at the far end, so only one end joins.
function bumper(len) {
  const s = straight(len);
  return { ...s, ends: [s.ends[0]] };
}

// part: Kato item number (null where it isn't sold on its own under one number)
// pack: how many pieces come in one packet
// price: UK price for one packet in pounds, including VAT (null where we haven't found one)
// est: a rough guess for the packet where we have no price, from similar packs; shown with a ~
// tier: how easy the piece is to buy in the UK
//   "common"  stocked by most UK Kato dealers
//   "less"    sold on its own, but fewer shops keep it in stock
//   "set"     only comes inside a set or with another piece
export const TIERS = {
  common: { label: "Common", note: "Stocked by most UK Kato dealers" },
  less: { label: "Less common", note: "Sold on its own, but fewer shops keep it" },
  set: { label: "Set only", note: "Only comes inside a set or with another piece" },
};

export const PIECES = {
  S248: { label: "248 mm straight", short: "S248", part: "20-000", pack: 4, price: 9.8, tier: "common", group: "Straight", ...straight(248) },
  S186: { label: "186 mm straight", short: "S186", part: "20-010", pack: 4, price: 8.0, tier: "common", group: "Straight", ...straight(186) },
  S124: { label: "124 mm straight", short: "S124", part: "20-020", pack: 4, price: 8.8, tier: "common", group: "Straight", ...straight(124) },
  S64: { label: "64 mm straight", short: "S64", part: "20-030", pack: 2, price: 4.5, tier: "common", group: "Straight", ...straight(64) },
  S62: { label: "62 mm straight", short: "S62", part: "20-040", pack: 4, price: 8.75, tier: "common", group: "Straight", ...straight(62) },
  S45: { label: "45.5 mm straight", short: "S45", part: "20-091", pack: 2, mixedPack: true, price: 15.2, tier: "common", group: "Straight", ...straight(45.5),
    note: "In Kato's short straight pack with eight 29 mm straights" },
  S29: { label: "29 mm straight", short: "S29", part: "20-091", pack: 8, mixedPack: true, price: 15.2, tier: "common", group: "Straight", ...straight(29),
    note: "In Kato's short straight pack with two 45.5 mm straights" },
  S38: { label: "38 mm straight", short: "S38", part: "20-092", pack: 4, mixedPack: true, price: 13, tier: "common", group: "Straight", ...straight(38),
    note: "In Kato's short straight pack B with four 33 mm straights" },
  S33: { label: "33 mm straight", short: "S33", part: "20-092", pack: 4, mixedPack: true, price: 13, tier: "common", group: "Straight", ...straight(33),
    note: "In Kato's short straight pack B with four 38 mm straights" },
  S60: { label: "60 mm cut-side straight", short: "S60", part: null, pack: 1, price: null, tier: "set", group: "Straight", ...straight(60),
    note: "Comes in the box with each #4 turnout" },
  F62: { label: "62 mm feeder track", short: "Feed", part: "20-041", pack: 1, price: 7.79, tier: "less", group: "Straight", feeder: true, ...straight(62) },
  X124: { label: "124 mm road crossing / rerailer", short: "X124", part: "20-021", pack: 1, price: null, est: 6, tier: "less", group: "Straight", ...straight(124),
    note: "In the M1 and M2 sets; check the pack size if buying separately" },
  XP: { label: "Expansion track, 78–108 mm", short: "Exp", part: "20-050", pack: 1, price: 7.2, tier: "common", group: "Straight",
    adjustable: { min: 78, max: 108 }, len: 78, ...straight(78), note: "Slides to any length from 78 to 108 mm" },
  DT248: { label: "248 mm double track", short: "Double", part: "20-004", pack: 2, price: null, est: 11, tier: "common", group: "Double",
    ...double(248), note: "Concrete-sleeper double track, two tracks 33 mm apart" },
  E62: { label: "62 mm buffer stop", short: "Stop", part: "20-047", pack: 2, price: 8.4, tier: "common", group: "Straight", bumper: true, ...bumper(62) },

  R117_45: { label: "R117 45° curve", short: "R117", part: "20-176", pack: 4, price: 8.6, tier: "common", group: "Curve", r: 117, deg: 45,
    note: "Very tight: only for small trains such as Pocket Line or B-Train Shorty, not 20 m cars" },
  R183_45: { label: "R183 45° curve", short: "R183", part: "20-172", pack: 4, price: null, est: 9.8, tier: "less", group: "Curve", r: 183, deg: 45 },
  R249_15: { label: "R249 15° curve", short: "R249·15", part: "20-101", pack: 4, price: 7.8, tier: "common", group: "Curve", r: 249, deg: 15 },
  R282_45: { label: "R282 45° curve", short: "R282", part: "20-110", pack: 4, price: null, est: 9.8, tier: "common", group: "Curve", r: 282, deg: 45 },
  R315_45: { label: "R315 45° curve", short: "R315", part: "20-120", pack: 4, price: 11.75, tier: "common", group: "Curve", r: 315, deg: 45 },
  R315_15: { label: "R315 15° curve", short: "R315·15", part: "20-121", pack: 4, price: 7.2, tier: "common", group: "Curve", r: 315, deg: 15 },
  R348_45: { label: "R348 45° curve", short: "R348", part: "20-132", pack: 4, price: 11.25, tier: "common", group: "Curve", r: 348, deg: 45 },
  R481_15: { label: "R481 15° curve", short: "R481·15", part: "20-160", pack: 4, price: 7.6, tier: "common", group: "Curve", r: 481, deg: 15 },
  R718_15: { label: "R718 15° curve", short: "R718·15", part: null, pack: 1, price: null, tier: "set", group: "Curve", r: 718, deg: 15,
    note: "Comes with the V1 passing siding and V3 yard sets" },

  T6: { label: "#6 electric turnout", short: "#6", parts: { L: "20-202", R: "20-203" }, pack: 1, price: 18.6, tier: "common", group: "Turnout",
    len: 186, r: 718, deg: 15 },
  T4: { label: "#4 electric turnout", short: "#4", parts: { L: "20-220", R: "20-221" }, pack: 1, price: 30.6, tier: "common", group: "Turnout",
    len: 126, r: 481, deg: 15, note: "Box also has an R481 15° curve, left and right 60 mm cut straights and two 64 mm straights" },
};

// Geometry for a piece type, with its side (L/R) for curves and turnouts.
export function shapeOf(type, side = "L", len) {
  const p = PIECES[type];
  if (!p) throw new Error("Unknown piece " + type);
  if (p.adjustable) return straight(clampLen(type, len ?? p.len));
  if (p.group === "Curve") return curve(p.r, p.deg, side);
  if (p.group === "Turnout") return turnout(p.len, p.r, p.deg, side);
  return { ends: p.ends, paths: p.paths, length: p.length, ...(p.routes ? { routes: p.routes } : {}) };
}

// The ways a train can run through a piece: [from end, to end, path index]
export function routesOf(type, side, len) {
  const sh = shapeOf(type, side, len);
  if (sh.routes) return sh.routes;
  if (sh.ends.length === 3) return [[0, 1, 0], [0, 2, 1]];
  if (sh.ends.length === 1) return [[0, 0, 0]];
  return [[0, 1, 0]];
}

// Keep an adjustable piece's length inside what it can really stretch to.
export function clampLen(type, len) {
  const a = PIECES[type].adjustable;
  return a ? Math.min(a.max, Math.max(a.min, len)) : len;
}

export function partOf(type, side = "L") {
  const p = PIECES[type];
  return p.parts ? p.parts[side] : p.part;
}

export function hasSide(type) {
  const g = PIECES[type].group;
  return g === "Curve" || g === "Turnout";
}

// Accessories that go on the parts list
export const EXTRAS = {
  insulated: { label: "Insulated UniJoiners", part: "24-816", pack: 20, price: 4.65, tier: "common" },
  feeder: { label: "Terminal UniJoiner (power feed)", part: "24-818", pack: 2, price: 3.6, tier: "common" },
  switch: { label: "Turnout control switch", part: "24-840", pack: 1, price: 5.6, tier: "common" },
};

// What one piece costs for planning: its share of a packet, or a stand-in by tier where
// we have no price. Hard-to-find pieces cost more, so the auto-join avoids them.
const STAND_IN = { common: 3, less: 4, set: 8 };
const TIER_WEIGHT = { common: 1, less: 1.6, set: 4 };
export function planCost(type) {
  const p = PIECES[type];
  const each = p.price != null ? p.price / p.pack : STAND_IN[p.tier];
  return each * TIER_WEIGHT[p.tier];
}
