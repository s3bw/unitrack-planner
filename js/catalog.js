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

// part: Kato item number (null where it isn't sold on its own under one number)
// pack: how many pieces come in one packet
export const PIECES = {
  S248: { label: "248 mm straight", short: "S248", part: "20-000", pack: 4, group: "Straight", ...straight(248) },
  S186: { label: "186 mm straight", short: "S186", part: "20-010", pack: 4, group: "Straight", ...straight(186) },
  S124: { label: "124 mm straight", short: "S124", part: "20-020", pack: 4, group: "Straight", ...straight(124) },
  S64: { label: "64 mm straight", short: "S64", part: "20-030", pack: 2, group: "Straight", ...straight(64) },
  S62: { label: "62 mm straight", short: "S62", part: "20-040", pack: 4, group: "Straight", ...straight(62) },
  F62: { label: "62 mm feeder track", short: "Feed", part: "20-041", pack: 1, group: "Straight", feeder: true, ...straight(62) },
  X124: { label: "124 mm road crossing / rerailer", short: "X124", part: "20-021", pack: 1, group: "Straight", ...straight(124),
    note: "In the M1 and M2 sets; check the pack size if buying separately" },

  R183_45: { label: "R183 45° curve", short: "R183", part: "20-172", pack: 4, group: "Curve", r: 183, deg: 45 },
  R282_45: { label: "R282 45° curve", short: "R282", part: "20-110", pack: 4, group: "Curve", r: 282, deg: 45 },
  R315_45: { label: "R315 45° curve", short: "R315", part: "20-120", pack: 4, group: "Curve", r: 315, deg: 45 },
  R315_15: { label: "R315 15° curve", short: "R315·15", part: "20-121", pack: 4, group: "Curve", r: 315, deg: 15 },
  R481_15: { label: "R481 15° curve", short: "R481·15", part: "20-160", pack: 4, group: "Curve", r: 481, deg: 15 },
  R718_15: { label: "R718 15° curve", short: "R718·15", part: null, pack: 1, group: "Curve", r: 718, deg: 15,
    note: "Comes with the V1 passing siding set" },

  T6: { label: "#6 electric turnout", short: "#6", parts: { L: "20-202", R: "20-203" }, pack: 1, group: "Turnout",
    len: 186, r: 718, deg: 15 },
};

// Geometry for a piece type, with its side (L/R) for curves and turnouts.
export function shapeOf(type, side = "L") {
  const p = PIECES[type];
  if (!p) throw new Error("Unknown piece " + type);
  if (p.group === "Curve") return curve(p.r, p.deg, side);
  if (p.group === "Turnout") return turnout(p.len, p.r, p.deg, side);
  return { ends: p.ends, paths: p.paths, length: p.length };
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
  insulated: { label: "Insulated UniJoiners", part: "24-816", pack: 20 },
  feeder: { label: "Terminal UniJoiner (power feed)", part: "24-818", pack: 2 },
  switch: { label: "Turnout control switch", part: "24-840", pack: 1 },
};
