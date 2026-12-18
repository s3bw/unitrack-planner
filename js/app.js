import { PIECES, TIERS, shapeOf, hasSide, clampLen } from "./catalog.js";
import { _, _n, getLang, setLang, translateDom } from "./i18n.js";
import { SCENERY, addScenery, removeScenery, findScenery, hitScenery, snapPlatform } from "./scenery.js";
import { CAR, MAX_CARS, carOf, STYLES, trainCars, nearestTrack, addTrain, moveTrain, hitTrain, trainLength } from "./train.js";
import { autoJoin, describeSteps } from "./autojoin.js";
import {
  newLayout, attach, removePiece, connections, blocks, partsList, bounds, trackLength,
  piecePolylines, worldEnds, findPiece, PRESETS, serialize, deserialize, autoFeeds, costOf,
  fitExpansion, groupOf, rotatePieces, snapPieces,
} from "./layout.js";

const STORE = "unitrack-planner-layout";
const $ = (id) => document.getElementById(id);
const canvas = $("view");
const ctx = canvas.getContext("2d");

const PALETTE = ["S248", "S186", "S124", "S64", "S62", "F62", "X124", "R315_45", "R315_15", "R282_45", "R348_45", "R183_45",
  "R481_15", "R718_15", "R117_45", "R249_15", "T6", "T4", "XP", "S45", "S38", "S33", "S29", "S60", "E62", "DT248"];
const SCENE_PALETTE = ["train", "shorty", "platform", "station", "shop", "tree"];
const isTrain = (it) => it.kind === "train";
// hit test for any scenery item, the train included
function hitItem(it, x, y, slack) {
  return isTrain(it) ? hitTrain(state.L, it, x, y, slack) : hitScenery(it, x, y, slack);
}

const state = {
  L: loadSaved() || PRESETS.m1.build(),
  view: { cx: 0, cy: 0, scale: 0.3 }, // world mm at the centre, pixels per mm
  sel: null, // { kind: "end"|"piece"|"joint", ... }
  side: "L",
  last: null, // the piece just placed, and how, so Left/Right and Flip can redo it
  undo: [],
  conn: null,
  ghost: null, // a piece or scenery item being dragged in from the tray
};

// ---- storage -------------------------------------------------------------------
function loadSaved() {
  try {
    const t = localStorage.getItem(STORE);
    return t ? deserialize(t) : null;
  } catch {
    return null;
  }
}
function save() {
  try { localStorage.setItem(STORE, serialize(state.L)); } catch { /* storage can be unavailable */ }
}
function snapshot() {
  state.undo.push(serialize(state.L));
  if (state.undo.length > 100) state.undo.shift();
}
function changed() {
  state.L.scenery = state.L.scenery.filter((t) => !isTrain(t) || findPiece(state.L, t.piece));
  state.conn = connections(state.L);
  save();
  render();
  refreshTools();
  if (!$("parts").hidden) renderParts();
}

// ---- view ------------------------------------------------------------------------
function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  render();
}
const sx = (x) => (x - state.view.cx) * state.view.scale + W / 2;
const sy = (y) => H / 2 - (y - state.view.cy) * state.view.scale;
const wx = (px) => (px - W / 2) / state.view.scale + state.view.cx;
const wy = (py) => (H / 2 - py) / state.view.scale + state.view.cy;

function fit() {
  const b = bounds(state.L);
  if (!b) { state.view = { cx: 300, cy: 0, scale: 0.6 }; return; }
  state.view.cx = (b.x0 + b.x1) / 2;
  state.view.cy = (b.y0 + b.y1) / 2;
  state.view.scale = Math.min((W - 40) / b.w, (H - 70) / b.h, 3);
}

function render() {
  if (!W) return;
  const conn = state.conn || (state.conn = connections(state.L));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawGrid();
  drawBoard();
  const k = state.view.scale;
  const selPiece = state.sel?.kind === "piece" ? state.sel.id : null;

  // scenery sits under the track
  for (const item of state.L.scenery) if (!isTrain(item)) drawScenery(item, state.sel?.kind === "scenery" && state.sel.id === item.id);

  // roadbed
  for (const p of state.L.pieces) {
    ctx.strokeStyle = p.id === selPiece ? css("--accent") : css("--roadbed");
    ctx.globalAlpha = p.id === selPiece ? 0.55 : 1;
    ctx.lineWidth = Math.max(25 * k, 3);
    ctx.lineCap = "butt";
    for (const line of piecePolylines(p)) strokeLine(line);
  }
  ctx.globalAlpha = 1;
  // rails, 9 mm apart
  for (const p of state.L.pieces) {
    ctx.strokeStyle = css("--rail");
    ctx.lineWidth = Math.max(1.2 * k, 0.8);
    for (const line of piecePolylines(p)) {
      if (k > 0.25) { strokeOffset(line, 4.5); strokeOffset(line, -4.5); }
      else strokeLine(line);
    }
  }
  // trains ride on top of the rails
  for (const item of state.L.scenery) if (isTrain(item)) drawTrain(item, state.sel?.kind === "scenery" && state.sel.id === item.id);
  // piece borders and labels
  for (const p of state.L.pieces) {
    if (k > 0.35) {
      for (const e of worldEnds(p)) tick(e, css("--paper"), 25);
    }
    if (k > 0.5) label(p);
    if (PIECES[p.type].bumper) {
      const line = piecePolylines(p)[0];
      const a = line[0], b = line[line.length - 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      tick({ x: b.x, y: b.y, a: (ang * 180) / Math.PI }, css("--gap"), 22, 5);
    }
  }
  // joints
  for (const j of conn.joints) {
    const st = state.L.joints[j.key];
    const isSel = state.sel?.kind === "joint" && state.sel.key === j.key;
    if (j.play && !st) dot(j.x, j.y, 5, css("--less"));
    if (st === "ins") tick(j.a, css("--gap"), 34, 4);
    if (st === "feed") dot(j.x, j.y, 7, css("--feed"), "F");
    if (isSel) ring(j.x, j.y, 13, css("--accent"));
  }
  // gaps between ends that nearly meet
  for (const g of conn.gaps) {
    ctx.strokeStyle = css("--gap");
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(g.a.x), sy(g.a.y));
    ctx.lineTo(sx(g.b.x), sy(g.b.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = css("--gap");
    ctx.font = "600 12px system-ui";
    ctx.fillText(g.turn > 1 ? _("{d} mm gap, {t}° out", { d: g.d.toFixed(1), t: g.turn.toFixed(0) }) : _("{d} mm gap", { d: g.d.toFixed(1) }),
      sx((g.a.x + g.b.x) / 2) + 8, sy((g.a.y + g.b.y) / 2) - 8);
  }
  // open ends
  for (const e of conn.open) {
    const isSel = state.sel?.kind === "end" && state.sel.piece === e.piece && state.sel.end === e.end;
    arrow(e, isSel ? css("--accent") : css("--open"), isSel);
  }
  if (state.ghost) drawGhost(state.ghost);
  if (!state.L.pieces.length && !state.L.scenery.length && !state.ghost) {
    ctx.fillStyle = css("--muted");
    ctx.font = "15px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(_("Tap a piece below, or drag it up here"), W / 2, H / 2);
    ctx.textAlign = "start";
  }
  renderStatus(conn);
}

const rad = (d) => (d * Math.PI) / 180;

// Top-down scenery, drawn in board millimetres
function drawScenery(item, selected, alpha = 1) {
  const d = SCENERY[item.kind];
  const k = state.view.scale;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(sx(item.x), sy(item.y));
  ctx.scale(k, -k);
  ctx.rotate(rad(item.rot));
  ctx.lineWidth = 1 / k;
  if (item.kind === "tree") {
    ctx.fillStyle = dark ? "#2f5d2a" : "#5c9a46";
    ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark ? "#3f7a37" : "#79b65f";
    ctx.beginPath(); ctx.arc(-d.r * 0.25, d.r * 0.25, d.r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark ? "#1d3b1a" : "#3d6e2e";
    ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.stroke();
  } else if (item.kind === "platform") {
    ctx.fillStyle = dark ? "#55524c" : "#d6d1c6";
    ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
    // yellow safety lines along both long edges
    ctx.fillStyle = dark ? "#c9a227" : "#e0b43a";
    ctx.fillRect(-d.w / 2, d.h / 2 - 2.5, d.w, 1.2);
    ctx.fillRect(-d.w / 2, -d.h / 2 + 1.3, d.w, 1.2);
    ctx.strokeStyle = dark ? "#77736b" : "#a9a397";
    ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
  } else {
    // a building seen from above: a pitched roof with a ridge line
    const roof = item.kind === "shop" ? (dark ? "#8c4636" : "#c0644b") : (dark ? "#4d5d73" : "#7d8fa8");
    ctx.fillStyle = roof;
    ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h / 2);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.moveTo(-d.w / 2 + d.h / 2, 0); ctx.lineTo(d.w / 2 - d.h / 2, 0); ctx.stroke();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * d.w / 2, d.h / 2); ctx.lineTo(sgn * (d.w / 2 - d.h / 2), 0); ctx.lineTo(sgn * d.w / 2, -d.h / 2);
      ctx.stroke();
    }
    ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
  }
  if (selected) {
    ctx.strokeStyle = css("--accent");
    ctx.lineWidth = 2.5 / k;
    if (d.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, d.r + 3, 0, Math.PI * 2); ctx.stroke(); }
    else ctx.strokeRect(-d.w / 2 - 3, -d.h / 2 - 3, d.w + 6, d.h + 6);
  }
  ctx.restore();
  if (k > 0.45 && item.kind !== "tree") {
    ctx.fillStyle = css("--ink");
    ctx.globalAlpha = 0.65;
    ctx.font = "11px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(_(d.short), sx(item.x), sy(item.y));
    ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;
  }
}

// The little red train, seen from above: one rounded box per car, cabs at both ends
function drawTrain(t, selected, alpha = 1) {
  const cars = trainCars(state.L, t, state.conn);
  const k = state.view.scale;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const car = carOf(t);
  const short = t.style === "shorty";
  const L2 = car.length / 2, w2 = car.width / 2;
  cars.forEach((c, i) => {
    const ang = Math.atan2(c.front.y - c.back.y, c.front.x - c.back.x);
    const mx = (c.front.x + c.back.x) / 2, my = (c.front.y + c.back.y) / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx(mx), sy(my));
    ctx.scale(k, -k);
    ctx.rotate(ang);
    ctx.lineWidth = 1 / k;
    // body
    ctx.fillStyle = short ? (dark ? "#2fb5a3" : "#179a88") : (dark ? "#e2463f" : "#cf2a27");
    roundRect(-L2, -w2, car.length, car.width, 4);
    ctx.fill();
    // roof: a pale strip with vents
    ctx.fillStyle = dark ? "#c9c9c9" : "#ececec";
    ctx.fillRect(-L2 + 9, -3.5, car.length - 18, 7);
    ctx.fillStyle = dark ? "#8a8a8a" : "#a5a5a5";
    for (let v = -L2 + 17; v < L2 - 15; v += 22) ctx.fillRect(v, -2.5, 8, 5);
    // a pantograph on the second car
    if (i === 1) {
      ctx.strokeStyle = "#444"; ctx.lineWidth = 1.2 / k + 0.6;
      ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(10, 6); ctx.moveTo(-10, 6); ctx.lineTo(10, -6); ctx.stroke();
    }
    // cabs: dark windscreens at the front of the first car and the back of the last
    ctx.fillStyle = "#1d2228";
    if (i === 0) roundRect(L2 - 7, -w2 + 2, 5, car.width - 4, 2), ctx.fill();
    if (i === cars.length - 1) roundRect(-L2 + 2, -w2 + 2, 5, car.width - 4, 2), ctx.fill();
    // headlights on the leading end
    if (i === 0) {
      ctx.fillStyle = "#ffe9a3";
      ctx.beginPath(); ctx.arc(L2 - 1.2, -w2 + 4, 1.4, 0, Math.PI * 2); ctx.arc(L2 - 1.2, w2 - 4, 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = selected ? css("--accent") : "rgba(0,0,0,0.45)";
    ctx.lineWidth = (selected ? 2.5 : 1) / k;
    roundRect(-L2, -w2, car.length, car.width, 4);
    ctx.stroke();
    ctx.restore();
  });
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// The piece being dragged in from the tray, where it would land
function drawGhost(g) {
  if (g.scenery && (g.kind === "train" || g.kind === "shorty")) {
    const at = nearestTrack(state.L, g.wx, g.wy, 80);
    const style = g.kind === "shorty" ? "shorty" : "emu";
    if (at) drawTrain({ kind: "train", style, piece: at.piece, route: at.route, u: at.u, dir: 1, cars: style === "shorty" ? 3 : 2 }, false, 0.6);
    return;
  }
  if (g.scenery) {
    drawScenery({ kind: g.kind, x: g.wx, y: g.wy, rot: g.rot || 0 }, false, 0.6);
    return;
  }
  const inst = ghostPiece(g);
  if (!inst) return;
  const k = state.view.scale;
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = g.at ? css("--accent") : css("--roadbed");
  ctx.lineWidth = Math.max(25 * k, 3);
  for (const line of piecePolylines(inst)) strokeLine(line);
  ctx.strokeStyle = css("--rail");
  ctx.lineWidth = Math.max(1.2 * k, 0.8);
  for (const line of piecePolylines(inst)) strokeLine(line);
  ctx.globalAlpha = 1;
}

// Where a dragged piece would go: joined to the open end it's over, or loose where it is.
function ghostPiece(g) {
  const L = state.L;
  const temp = { ...L, pieces: [...L.pieces], nextId: L.nextId };
  const len = g.at ? fitExpansion(L, g.at, g.type, state.conn) ?? undefined : undefined;
  const inst = attach(temp, g.at, g.type, state.side, 0, len);
  if (!g.at) {
    // centre the loose piece on the pointer
    const pts = piecePolylines(inst).flat();
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    inst.x += g.wx - cx; inst.y += g.wy - cy;
  }
  return inst;
}

function drawGrid() {
  const k = state.view.scale;
  const step = k > 0.8 ? 50 : k > 0.25 ? 100 : 500;
  ctx.strokeStyle = css("--line");
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.floor(wx(0) / step) * step; x < wx(W); x += step) { ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), H); }
  for (let y = Math.floor(wy(H) / step) * step; y < wy(0); y += step) { ctx.moveTo(0, sy(y)); ctx.lineTo(W, sy(y)); }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawBoard() {
  const b = bounds(state.L);
  const { w, h } = state.L.board;
  if (!b || !w || !h) return;
  // centre the board on the layout
  const x0 = (b.x0 + b.x1) / 2 - w / 2, y0 = (b.y0 + b.y1) / 2 - h / 2;
  ctx.strokeStyle = css("--muted");
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx(x0), sy(y0 + h), w * state.view.scale, h * state.view.scale);
  ctx.setLineDash([]);
  ctx.fillStyle = css("--muted");
  ctx.font = "12px system-ui";
  ctx.fillText(_("Board {w} × {h} mm", { w, h }), sx(x0) + 4, sy(y0 + h) - 6);
}

function strokeLine(pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
  ctx.stroke();
}
function strokeOffset(pts, off) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    const x = pts[i].x - (dy / l) * off, y = pts[i].y + (dx / l) * off;
    i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y));
  }
  ctx.stroke();
}
// a short bar across the track at an end
function tick(e, color, len, width = 1.5) {
  const a = (e.a * Math.PI) / 180, k = state.view.scale;
  const nx = -Math.sin(a), ny = Math.cos(a);
  const h = Math.max((len / 2) * k, 6);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(sx(e.x) + nx * h, sy(e.y) - ny * h);
  ctx.lineTo(sx(e.x) - nx * h, sy(e.y) + ny * h);
  ctx.stroke();
}
function dot(x, y, r, color, text) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(sx(x), sy(y), r, 0, Math.PI * 2); ctx.fill();
  if (text) {
    ctx.fillStyle = "#fff";
    ctx.font = "700 9px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, sx(x), sy(y) + 0.5);
    ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  }
}
function ring(x, y, r, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(sx(x), sy(y), r, 0, Math.PI * 2); ctx.stroke();
}
function arrow(e, color, big) {
  const a = (e.a * Math.PI) / 180;
  const r = big ? 11 : 8;
  const px = sx(e.x), py = sy(e.y);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - Math.cos(a) * r * 0.5, py + Math.sin(a) * r * 0.5);
  ctx.lineTo(px + Math.cos(a) * r * 0.6, py - Math.sin(a) * r * 0.6);
  ctx.stroke();
}
function label(p) {
  const lines = piecePolylines(p);
  const line = lines[0];
  const m = line[Math.floor(line.length / 2)];
  ctx.fillStyle = css("--ink");
  ctx.globalAlpha = 0.7;
  ctx.font = "11px system-ui";
  ctx.textAlign = "center";
  const sideTxt = hasSide(p.type) ? (p.side === "L" ? " L" : " R") : "";
  const name = PIECES[p.type].adjustable ? `${Math.round(p.len)} mm` : PIECES[p.type].short + sideTxt;
  ctx.fillText(name, sx(m.x), sy(m.y) - Math.max(16 * state.view.scale, 8) - 2);
  ctx.textAlign = "start";
  ctx.globalAlpha = 1;
}

function renderStatus(conn) {
  const b = bounds(state.L);
  const bl = blocks(state.L, conn);
  const parts = [];
  const np = state.L.pieces.length;
  parts.push(_(np === 1 ? "{n} piece" : "{n} pieces", { n: `<b>${np}</b>` }));
  if (b) parts.push(`${(b.w / 1000).toFixed(2)} × ${(b.h / 1000).toFixed(2)} m`);
  if (conn.joints.some((j) => state.L.joints[j.key] === "ins")) parts.push(_n(bl.length, "{n} block", "{n} blocks"));
  if (conn.open.length) parts.push(_n(conn.open.length, "{n} open end", "{n} open ends"));
  if (state.L.scenery.length) parts.push(_("{n} scenery", { n: state.L.scenery.length }));
  const play = conn.joints.filter((j) => j.play);
  if (play.length) parts.push(_n(play.length, "{n} joint with play", "{n} joints with play"));
  if (conn.gaps.length) parts.push(`<span class="warn">${_n(conn.gaps.length, "{n} gap", "{n} gaps")}</span>`);
  $("status").innerHTML = parts.join(" · ");
}

// ---- parts panel ----------------------------------------------------------------
function renderParts() {
  const L = state.L;
  const conn = state.conn;
  const b = bounds(L);
  const rows = partsList(L, conn);
  const cost = costOf(rows);
  const money = (v) => "£" + v.toFixed(2);
  const bl = blocks(L, conn);
  const hasGaps = conn.joints.some((j) => L.joints[j.key] === "ins");
  const unfed = bl.filter((g) => !g.fed).length;
  const fits = b && b.w <= L.board.w && b.h <= L.board.h;
  const fitsTurned = b && b.h <= L.board.w && b.w <= L.board.h;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  $("partsBody").innerHTML = `
    <dl class="facts">
      <dt>${_("Size")}</dt><dd>${b ? `${Math.round(b.w)} × ${Math.round(b.h)} mm` : "–"}</dd>
      <dt>${_("Track")}</dt><dd>${(trackLength(L) / 1000).toFixed(2)} m</dd>
      ${hasGaps ? `<dt>${_("Blocks")}</dt><dd>${bl.length}${unfed ? ` <span class="bad">${_("({n} without a feed)", { n: unfed })}</span>` : ` <span class="ok">${_("all fed")}</span>`}</dd>` : ""}
      <dt>${_("Open ends")}</dt><dd>${conn.open.length || _("none")}</dd>
      ${conn.joints.some((j) => j.play) ? `<dt>${_("Play")}</dt><dd>${conn.joints.filter((j) => j.play).map((j) => j.d.toFixed(1) + " mm").join(", ")} <span class="note">${_("ends this close still join; the joiners take up the difference")}</span></dd>` : ""}
      ${conn.gaps.length ? `<dt>${_("Gaps")}</dt><dd class="bad">${conn.gaps.map((g) => g.d.toFixed(1) + " mm").join(", ")}</dd>` : ""}
    </dl>
    <div class="board">
      <span>${_("Board")}</span>
      <input id="boardW" type="number" inputmode="numeric" value="${L.board.w}" aria-label="${_("Board length in mm")}"> ×
      <input id="boardH" type="number" inputmode="numeric" value="${L.board.h}" aria-label="${_("Board width in mm")}"> mm
      ${b ? (fits ? `<span class="ok">${_("fits")}</span>` : fitsTurned ? `<span class="ok">${_("fits turned round")}</span>` : `<span class="bad">${_("doesn't fit")}</span>`) : ""}
    </div>
    <table class="parts">
      <thead><tr><th>${_("Item")}</th><th>${_("Kato no.")}</th><th class="n">${_("Pieces")}</th><th class="n">${_("Packets")}</th><th class="n">${_("Price")}</th></tr></thead>
      <tbody>
        ${rows.map((r) => `<tr>
          <td>${esc(r.label)}${r.tier && r.tier !== "common" ? ` <span class="tier t-${r.tier}">${_(TIERS[r.tier].label)}</span>` : ""}${r.note ? `<div class="note">${esc(r.note)}</div>` : ""}</td>
          <td>${r.part || "–"}</td>
          <td class="n">${r.count}</td>
          <td class="n">${r.packs}${r.pack > 1 ? `<div class="note">${_("of {n}", { n: r.pack })}</div>` : ""}</td>
          <td class="n">${r.cost != null ? (r.estimated ? "~" : "") + money(r.cost) : "–"}</td>
        </tr>`).join("") || `<tr><td colspan="5" class="small">${_("No track yet.")}</td></tr>`}
      </tbody>
      ${rows.length ? `<tfoot><tr><td colspan="4">${_("Estimated total")}${cost.unpriced.length ? `<div class="note">${_n(cost.unpriced.length, "Leaves out {n} item with no price: {list}", "Leaves out {n} items with no price: {list}", { list: cost.unpriced.map((r) => esc(r.label)).join(", ") })}</div>` : ""}</td><td class="n">${cost.estimated.length ? "~" : ""}${money(cost.total)}</td></tr></tfoot>` : ""}
    ${cost.estimated.length ? `<p class="small">${_("~ marks a guess from similar Kato packs, where we haven't found a UK price: {list}.", { list: cost.estimated.map((r) => esc(r.label)).join(", ") })}</p>` : ""}
    </table>
    ${cost.hard.length ? `<p class="small warnbox">${_("Harder to buy: {list}.", { list: cost.hard.map((r) => `${esc(r.label)} (${_(TIERS[r.tier].label).toLowerCase()})`).join(", ") })} ${cost.hard.some((r) => r.tier === "set") ? _("Set-only pieces mean buying the set they come in, or hunting for spares second-hand. ") : ""}${_("Swapping to common pieces usually costs less.")}</p>` : ""}
    ${L.scenery.length ? `<p class="small">${_("Scenery mock-ups ({n}) are only for planning space, so they aren't in the list.", { n: L.scenery.length })}</p>` : ""}
    <p class="small">${_("Packets are rounded up, and prices are for whole packets, from UK shops including VAT. Kato's V1 passing siding set (20-860) contains two #6 turnouts, two R718 15° curves and straights, so it can cover a passing loop.")}</p>
    <div class="actions">
      ${hasGaps && unfed ? `<button id="feedBtn">${_("Add a feed to every block")}</button>` : ""}
      <button id="copyParts">${_("Copy list")}</button>
      <button id="fitBtn">${_("Fit to screen")}</button>
    </div>`;
  const setBoard = () => {
    const w = Number($("boardW").value), h = Number($("boardH").value);
    if (w > 0 && h > 0) { L.board = { w, h }; save(); render(); renderParts(); }
  };
  $("boardW").onchange = setBoard;
  $("boardH").onchange = setBoard;
  $("fitBtn").onclick = () => { fit(); render(); };
  if ($("feedBtn")) $("feedBtn").onclick = () => { snapshot(); hint(_("Added {n} feeds", { n: autoFeeds(L, conn) })); changed(); };
  $("copyParts").onclick = async () => {
    const text = rows.map((r) => `${r.packs} × ${r.part || ""} ${r.label}${r.pack > 1 ? _(" (packs of {pack}, {count} pieces)", { pack: r.pack, count: r.count }) : ""}`).join("\n");
    try { await navigator.clipboard.writeText(text); hint(_("Parts list copied")); } catch { hint(_("Couldn't copy here")); }
  };
}

// ---- palette and tools -----------------------------------------------------------
function iconFor(type) {
  const s = shapeOf(type, "L");
  const pts = [];
  for (const p of s.paths) {
    if (p.kind === "line") pts.push([[p.x1, p.y1], [p.x2, p.y2]]);
    else {
      const seg = [];
      for (let i = 0; i <= 12; i++) {
        const t = ((p.deg * i) / 12) * Math.PI / 180;
        seg.push([p.r * Math.sin(t), p.s * p.r * (1 - Math.cos(t))]);
      }
      pts.push(seg);
    }
  }
  const all = pts.flat();
  const x0 = Math.min(...all.map((q) => q[0])), x1 = Math.max(...all.map((q) => q[0]));
  const y0 = Math.min(...all.map((q) => q[1])), y1 = Math.max(...all.map((q) => q[1]));
  const sc = Math.min(40 / Math.max(x1 - x0, 1), 18 / Math.max(y1 - y0, 1), 40 / 248);
  const d = pts.map((seg) => "M" + seg.map((q) => `${(2 + (q[0] - x0) * sc).toFixed(1)},${(20 - (q[1] - y0) * sc).toFixed(1)}`).join("L")).join(" ");
  return `<svg viewBox="0 0 44 22" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
}

function sceneryIcon(kind) {
  const shapes = {
    shorty: `<rect x="3" y="7" width="11" height="8" rx="2" fill="#179a88"/><rect x="16" y="7" width="11" height="8" rx="2" fill="#179a88"/><rect x="29" y="7" width="11" height="8" rx="2" fill="#179a88"/><rect x="5" y="9.5" width="7" height="3" fill="#ececec"/><rect x="18" y="9.5" width="7" height="3" fill="#ececec"/><rect x="31" y="9.5" width="7" height="3" fill="#ececec"/><rect x="36.5" y="8" width="2" height="6" fill="#1d2228"/>`,
    train: `<rect x="2" y="7" width="19" height="8" rx="2" fill="#cf2a27"/><rect x="23" y="7" width="19" height="8" rx="2" fill="#cf2a27"/><rect x="4.5" y="9.5" width="15" height="3" fill="#ececec"/><rect x="25.5" y="9.5" width="15" height="3" fill="#ececec"/><rect x="38" y="8" width="2" height="6" fill="#1d2228"/>`,
    tree: `<circle cx="22" cy="11" r="8" fill="#5c9a46"/><circle cx="20" cy="9" r="4" fill="#79b65f"/>`,
    shop: `<rect x="12" y="4" width="20" height="14" fill="#c0644b"/><path d="M12 4l7 7h6l7-7M12 18l7-7M32 18l-7-7" stroke="rgba(0,0,0,.35)" fill="none"/>`,
    station: `<rect x="3" y="6" width="38" height="11" fill="#7d8fa8"/><path d="M8 11.5h28" stroke="rgba(0,0,0,.35)"/>`,
    platform: `<rect x="2" y="8" width="40" height="7" fill="#d6d1c6" stroke="#a9a397"/><path d="M2 9.6h40M2 13.4h40" stroke="#e0b43a"/>`,
  };
  return `<svg viewBox="0 0 44 22" aria-hidden="true">${shapes[kind]}</svg>`;
}

function buildPalette() {
  const track = PALETTE.map((type) => {
    const p = PIECES[type];
    const tl = _(TIERS[p.tier].label);
    const tier = p.tier !== "common" ? `<span class="dot t-${p.tier}" title="${tl}"></span>` : "";
    return `<button data-piece="${type}" title="${_(p.label)} (${tl.toLowerCase()})">${tier}${iconFor(type)}<span class="lbl">${p.short}</span><span class="grp">${_(p.group)}</span></button>`;
  });
  const scene = SCENE_PALETTE.map((k) => {
    const trains = {
      train: { label: "Train", short: "Train", note: "A little red train, with 20 m cars at N gauge size" },
      shorty: { label: "Short train", short: "Short", note: "Half-length cars, the size of B-Train Shorty, for tight curves" },
    };
    const d = trains[k] || SCENERY[k];
    return `<button data-scenery="${k}" title="${_(d.label)}: ${_(d.note)}">${sceneryIcon(k)}<span class="lbl">${_(d.short)}</span><span class="grp">${_(trains[k] ? "Scale" : "Scenery")}</span></button>`;
  });
  $("palette").innerHTML = track.join("") + `<span class="pal-sep" aria-hidden="true"></span>` + scene.join("");
  $("palette").onclick = (ev) => {
    if (trayDrag.suppressClick) { trayDrag.suppressClick = false; return; }
    const b = ev.target.closest("button");
    if (b?.dataset.piece) place(b.dataset.piece);
    else if (b?.dataset.scenery) placeScenery(b.dataset.scenery, state.view.cx, state.view.cy);
  };
  if (!buildPalette.wired) { $("palette").addEventListener("pointerdown", trayDown); buildPalette.wired = true; }
}

// ---- dragging pieces up from the tray --------------------------------------------
// A press that moves upwards out of the tray picks the piece up; sideways scrolls the tray.
const trayDrag = { item: null, x: 0, y: 0, active: false, suppressClick: false };

function trayDown(e) {
  const b = e.target.closest("button");
  if (!b || !(b.dataset.piece || b.dataset.scenery)) return;
  trayDrag.item = b.dataset.piece ? { type: b.dataset.piece } : { scenery: true, kind: b.dataset.scenery };
  trayDrag.x = e.clientX; trayDrag.y = e.clientY;
  trayDrag.active = false;
  trayDrag.id = e.pointerId;
}
document.addEventListener("pointermove", (e) => {
  if (!trayDrag.item || e.pointerId !== trayDrag.id) return;
  const dx = e.clientX - trayDrag.x, dy = e.clientY - trayDrag.y;
  if (!trayDrag.active) {
    if (dy < -10 && Math.abs(dy) > Math.abs(dx)) trayDrag.active = true;
    else if (Math.abs(dx) > 10) { trayDrag.item = null; return; }
    else return;
  }
  const r = canvas.getBoundingClientRect();
  const px = e.clientX - r.left, py = e.clientY - r.top;
  if (px < 0 || py < 0 || px > r.width || py > r.height) { state.ghost = null; render(); return; }
  const g = { ...trayDrag.item, wx: wx(px), wy: wy(py) };
  if (!g.scenery) {
    // join to an open end if the pointer is near one
    const end = state.conn.open
      .map((o) => ({ o, d: Math.hypot(sx(o.x) - px, sy(o.y) - py) }))
      .filter((c) => c.d < 44).sort((a, b) => a.d - b.d)[0];
    g.at = end ? { piece: end.o.piece, end: end.o.end } : null;
  }
  state.ghost = g;
  render();
});
const trayUp = (e) => {
  if (!trayDrag.item || e.pointerId !== trayDrag.id) return;
  const g = state.ghost;
  const was = trayDrag.active;
  trayDrag.item = null;
  trayDrag.active = false;
  state.ghost = null;
  if (!was) return;
  trayDrag.suppressClick = true;
  setTimeout(() => { trayDrag.suppressClick = false; }, 400);
  if (!g || e.type === "pointercancel") { render(); return; }
  if (g.scenery) { placeScenery(g.kind, g.wx, g.wy, true); return; }
  snapshot();
  const inst = ghostPiece(g);
  inst.id = state.L.nextId++;
  state.L.pieces.push(inst);
  const out = defaultOut(g.type, 0);
  state.last = { id: inst.id, type: g.type, at: g.at, via: 0, out, side: state.side, len: inst.len };
  state.sel = { kind: "end", piece: inst.id, end: out };
  changed();
  if (PIECES[g.type].adjustable) hint(_("Expansion track set to {n} mm", { n: Math.round(inst.len) }));
  else if (!g.at) hint(_("Placed loose. Tap it, then drag to move it or Rotate to turn it"));
};
document.addEventListener("pointerup", trayUp);
document.addEventListener("pointercancel", trayUp);

function placeScenery(kind, x, y, dropped = false) {
  if (kind === "train" || kind === "shorty") {
    const near = nearestTrack(state.L, x, y, dropped ? 80 : Infinity);
    if (!near) { hint(_(dropped ? "Drop the train onto some track" : "Lay some track first, then add the train")); render(); return; }
    snapshot();
    const style = kind === "shorty" ? "shorty" : "emu";
    const t = addTrain(state.L, x, y, style === "shorty" ? 3 : 2, style);
    state.sel = { kind: "scenery", id: t.id };
    state.last = null;
    changed();
    hint(_("{train}. Use + to add cars, drag it along the track", { train: trainHint(t) }));
    return;
  }
  snapshot();
  const item = addScenery(state.L, kind, x, y, 0);
  const snapped = snapPlatform(item, state.L.pieces.flatMap((p) => piecePolylines(p)));
  state.sel = { kind: "scenery", id: item.id };
  state.last = null;
  changed();
  hint(snapped ? _("Platform lined up beside the track. Drag to move it, Rotate to turn it")
    : _("{label} added. Drag to move it, Rotate to turn it", { label: _(SCENERY[kind].label) }));
}

function place(type) {
  const L = state.L;
  let at = null;
  if (state.sel?.kind === "end") at = { piece: state.sel.piece, end: state.sel.end };
  else if (L.pieces.length) {
    // carry on from the last piece's free end, if it has one
    // or else from the newest piece that has a free end
    const open = state.conn.open;
    const lastFree = (state.last && open.find((e) => e.piece === state.last.id && e.end === state.last.out))
      || [...open].sort((a, b) => b.piece - a.piece || b.end - a.end)[0];
    if (lastFree) at = { piece: lastFree.piece, end: lastFree.end };
    else { hint(_("Tap an orange end first, to say where the piece goes")); return; }
  }
  snapshot();
  const len = PIECES[type].adjustable && at ? fitExpansion(L, at, type, state.conn) ?? undefined : undefined;
  const inst = attach(L, at, type, state.side, 0, len);
  const out = defaultOut(type, 0);
  state.last = { id: inst.id, type, at, via: 0, out, side: state.side, len: inst.len };
  if (PIECES[type].adjustable) {
    setTimeout(() => hint(len !== undefined ? _("Expansion track stretched to {n} mm to meet the next end", { n: Math.round(inst.len) })
      : _("Expansion track at {n} mm. Tap it to change its length", { n: inst.len })), 0);
  }
  state.sel = { kind: "end", piece: inst.id, end: out };
  if (!at) state.view = { cx: inst.x + 300, cy: inst.y, scale: Math.min(W / 1500, H / 900) };
  changed();
  keepInView(inst.id, out);
}

// pan so the end to carry on from stays on screen
function keepInView(id, end) {
  const p = findPiece(state.L, id);
  if (!p) return;
  const e = worldEnds(p)[end];
  const m = 60;
  if (sx(e.x) < m || sx(e.x) > W - m || sy(e.y) < m || sy(e.y) > H - m) {
    state.view.cx = e.x;
    state.view.cy = e.y;
    render();
  }
}

// the end to carry on from after placing a piece attached by end `via`
function defaultOut(type, via) {
  const n = shapeOf(type, "L").ends.length;
  if (n === 2) return via === 0 ? 1 : 0;
  return via === 0 ? 1 : 0; // turnouts: carry on along the straight route
}

// Redo the piece just placed with another side or end.
function redoLast(change) {
  const last = state.last;
  if (!last || !findPiece(state.L, last.id)) return false;
  const L = state.L;
  snapshot();
  removePiece(L, last.id);
  const n = shapeOf(last.type, "L").ends.length;
  const via = change.via ?? last.via;
  const side = change.side ?? findSideOf(last);
  const inst = attach(L, last.at, last.type, side, via, last.len);
  // keep the new piece where the old one was in the list of ids
  const out = defaultOut(last.type, via % n);
  state.last = { ...last, id: inst.id, via, out, side };
  state.sel = { kind: "end", piece: inst.id, end: out };
  changed();
  keepInView(inst.id, out);
  return true;
}
function findSideOf(last) { return last.side || state.side; }

function refreshTools() {
  $("sideL").classList.toggle("on", state.side === "L");
  $("sideR").classList.toggle("on", state.side === "R");
  const sel = state.sel;
  $("del").disabled = !(sel?.kind === "piece" || sel?.kind === "end" || sel?.kind === "scenery");
  $("rotate").hidden = !(sel?.kind === "piece" || sel?.kind === "scenery");
  const tr = sel?.kind === "scenery" ? findScenery(state.L, sel.id) : null;
  const onTrain = tr && isTrain(tr);
  $("rotate").textContent = _(onTrain ? "Turn round" : "Rotate");
  $("carTools").hidden = !onTrain;
  // track tools have nothing to do with scenery, so make room
  const scen = sel?.kind === "scenery";
  document.querySelector(".tools > .seg").hidden = scen;
  $("flip").hidden = scen;
  $("join").hidden = scen;
  if (onTrain) {
    $("carCount").textContent = _n(tr.cars, "{n} car", "{n} cars");
    $("carLess").disabled = tr.cars <= 1;
    $("carMore").disabled = tr.cars >= MAX_CARS;
  }
  const xp = sel?.kind === "piece" ? findPiece(state.L, sel.id) : null;
  const adj = xp && PIECES[xp.type].adjustable;
  $("lenTools").hidden = !adj;
  if (adj) {
    $("lenIn").min = adj.min; $("lenIn").max = adj.max; $("lenIn").value = xp.len;
    $("lenOut").textContent = Math.round(xp.len) + " mm";
  }
  $("jointTools").hidden = sel?.kind !== "joint";
  if (sel?.kind === "joint") {
    const st = state.L.joints[sel.key] || "";
    for (const b of document.querySelectorAll("[data-joint]")) b.classList.toggle("on", b.dataset.joint === st);
  }
  $("flip").disabled = !state.last || !findPiece(state.L, state.last.id);
  $("undo").disabled = !state.undo.length;
  $("join").disabled = (state.conn?.open.length || 0) < 2;
}

function setSide(side) {
  state.side = side;
  if (state.last && findPiece(state.L, state.last.id) && hasSide(state.last.type)
      && state.sel?.kind === "end" && state.sel.piece === state.last.id) {
    redoLast({ side });
  } else refreshTools();
}

// ---- pointer input ---------------------------------------------------------------
const pointers = new Map();
let gesture = null;

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 1) {
    gesture = { kind: "tap", x: e.offsetX, y: e.offsetY, cx: state.view.cx, cy: state.view.cy };
    // pressing on the selected piece or scenery item picks it up to move it
    const target = grabTarget(e.offsetX, e.offsetY);
    if (target) gesture.grab = target;
  }
  else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { kind: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), scale: state.view.scale,
      mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, wx: wx((a.x + b.x) / 2), wy: wy((a.y + b.y) / 2) };
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (!gesture) return;
  if (gesture.kind === "pinch" && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    state.view.scale = clampScale(gesture.scale * (d / gesture.d));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    state.view.cx = gesture.wx - (mx - W / 2) / state.view.scale;
    state.view.cy = gesture.wy + (my - H / 2) / state.view.scale;
    render();
  } else if (gesture.kind === "move" || (gesture.kind === "tap" && gesture.grab
      && Math.hypot(e.offsetX - gesture.x, e.offsetY - gesture.y) > 6)) {
    if (gesture.kind === "tap") { gesture.kind = "move"; snapshot(); gesture.lx = wx(gesture.x); gesture.ly = wy(gesture.y); }
    const mx = wx(e.offsetX), my = wy(e.offsetY);
    const ddx = mx - gesture.lx, ddy = my - gesture.ly;
    gesture.lx = mx; gesture.ly = my;
    const g = gesture.grab;
    if (g.kind === "train") {
      const t = findScenery(state.L, g.id);
      g.fx += ddx; g.fy += ddy;
      const at = nearestTrack(state.L, g.fx, g.fy);
      if (t && at) moveTrain(t, at);
    } else if (g.kind === "scenery") {
      const item = findScenery(state.L, g.id);
      if (item) { item.x += ddx; item.y += ddy; }
    } else {
      for (const p of state.L.pieces) if (g.ids.has(p.id)) { p.x += ddx; p.y += ddy; }
      state.conn = connections(state.L);
    }
    render();
  } else if (gesture.kind === "tap" || gesture.kind === "pan") {
    const dx = e.offsetX - gesture.x, dy = e.offsetY - gesture.y;
    if (gesture.kind === "tap" && Math.hypot(dx, dy) > 6) gesture.kind = gesture.grab ? "move" : "pan";
    if (gesture.kind === "pan") {
      state.view.cx = gesture.cx - dx / state.view.scale;
      state.view.cy = gesture.cy + dy / state.view.scale;
      render();
    }
  }
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (gesture?.kind === "tap" && pointers.size === 0 && e.type === "pointerup") tap(e.offsetX, e.offsetY);
  if (gesture?.kind === "move" && pointers.size === 0) finishMove(gesture.grab);
  if (pointers.size === 0) gesture = null;
  else if (gesture?.kind === "pinch") gesture = null;
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const before = { x: wx(e.offsetX), y: wy(e.offsetY) };
  state.view.scale = clampScale(state.view.scale * Math.exp(-e.deltaY * 0.0015));
  state.view.cx = before.x - (e.offsetX - W / 2) / state.view.scale;
  state.view.cy = before.y + (e.offsetY - H / 2) / state.view.scale;
  render();
}, { passive: false });
const clampScale = (s) => Math.min(6, Math.max(0.03, s));

function trainHint(t) {
  return _n(t.cars, "{label}: {n} car, {m} m long", "{label}: {n} cars, {m} m long", { label: _(carOf(t).label), m: (trainLength(t) / 1000).toFixed(2) });
}

function grabTarget(px, py) {
  const sel = state.sel;
  if (sel?.kind === "scenery") {
    const item = findScenery(state.L, sel.id);
    if (item && hitItem(item, wx(px), wy(py), 10 / state.view.scale)) {
      if (isTrain(item)) {
        // follow the train's front by how far the pointer moves, so it doesn't jump
        const front = trainCars(state.L, item, state.conn)[0]?.front;
        return { kind: "train", id: item.id, fx: front?.x ?? wx(px), fy: front?.y ?? wy(py) };
      }
      return { kind: "scenery", id: item.id };
    }
  }
  if (sel?.kind === "piece") {
    const p = pickPiece(px, py);
    if (p && p.id === sel.id) return { kind: "track", ids: groupOf(state.L, p.id, state.conn) };
  }
  return null;
}

function finishMove(g) {
  if (g.kind === "train") { /* already on the track */ }
  else if (g.kind === "scenery") {
    const item = findScenery(state.L, g.id);
    if (item && snapPlatform(item, state.L.pieces.flatMap((p) => piecePolylines(p)), 30)) hint(_("Platform lined up beside the track"));
  } else if (snapPieces(state.L, g.ids)) hint(_("Joined up"));
  changed();
}

function tap(px, py) {
  const conn = state.conn;
  const hit = (x, y, r) => Math.hypot(sx(x) - px, sy(y) - py) <= r;
  const end = conn.open.find((e) => hit(e.x, e.y, 22));
  if (end) {
    state.sel = { kind: "end", piece: end.piece, end: end.end };
    state.last = null;
    const p = findPiece(state.L, end.piece);
    hint(_("End of {label}: pick a piece to join on here, or Delete to remove this piece", { label: _(PIECES[p.type].label) }));
  } else {
    const joint = conn.joints.find((j) => hit(j.x, j.y, 16));
    if (joint) {
      state.sel = { kind: "joint", key: joint.key };
      hint(_("Joint: Normal passes power on, Gap cuts it (a block edge), Feed brings power in"));
    } else {
      const piece = pickPiece(px, py);
      // the train sits on top of the track, so it gets the first chance
      const train = state.L.scenery.find((it) => isTrain(it) && hitItem(it, wx(px), wy(py), 4 / state.view.scale));
      const item = train || (piece ? null : [...state.L.scenery].reverse().find((it) => hitItem(it, wx(px), wy(py), 6 / state.view.scale)));
      if (train) { state.sel = { kind: "scenery", id: train.id }; hint(_("{train}. Drag it along the track", { train: trainHint(train) })); render(); refreshTools(); return; }
      state.sel = piece ? { kind: "piece", id: piece.id } : item ? { kind: "scenery", id: item.id } : null;
      if (piece) {
        const n = groupOf(state.L, piece.id, conn).size;
        let label = _(PIECES[piece.type].label);
        if (hasSide(piece.type)) label = _(piece.side === "L" ? "{label}, left" : "{label}, right", { label });
        hint(n > 1 ? _("{label} selected. Drag to move it and the {n} pieces joined to it", { label, n: n - 1 })
          : _("{label} selected. Drag to move it", { label }));
      } else if (item) hint(_("{label} selected. Drag to move it", { label: _(SCENERY[item.kind].label) }));
    }
    state.last = null;
  }
  render();
  refreshTools();
}

function pickPiece(px, py) {
  let best = null, bestD = 16;
  for (const p of state.L.pieces) {
    for (const line of piecePolylines(p)) {
      for (let i = 1; i < line.length; i++) {
        const d = segDist(px, py, sx(line[i - 1].x), sy(line[i - 1].y), sx(line[i].x), sy(line[i].y));
        if (d < bestD) { bestD = d; best = p; }
      }
    }
  }
  return best;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ---- buttons ---------------------------------------------------------------------
$("sideL").onclick = () => setSide("L");
$("sideR").onclick = () => setSide("R");
$("flip").onclick = () => {
  const last = state.last;
  if (!last) return;
  const n = shapeOf(last.type, "L").ends.length;
  redoLast({ via: (last.via + 1) % n });
};
$("del").onclick = () => {
  if (state.sel?.kind === "scenery") {
    snapshot(); removeScenery(state.L, state.sel.id); state.sel = null; changed(); return;
  }
  // a selected piece, or the piece a selected end belongs to
  const id = state.sel?.kind === "piece" ? state.sel.id : state.sel?.kind === "end" ? state.sel.piece : null;
  if (!id) return;
  snapshot();
  const p = findPiece(state.L, id);
  // a train standing on this piece moves to the nearest track that's left
  const homeless = state.L.scenery.filter((t) => isTrain(t) && t.piece === id)
    .map((t) => ({ t, front: trainCars(state.L, t, state.conn)[0]?.front }));
  removePiece(state.L, id);
  for (const { t, front } of homeless) {
    const at = front && nearestTrack(state.L, front.x, front.y);
    if (at) moveTrain(t, at); else removeScenery(state.L, t.id);
  }
  state.sel = null;
  state.last = null;
  // select the end the piece was attached to, so the next piece goes there
  if (p) {
    const c = connections(state.L);
    const near = c.open.find((e) => worldEnds(p).some((q) => Math.hypot(q.x - e.x, q.y - e.y) < 1.5));
    if (near) state.sel = { kind: "end", piece: near.piece, end: near.end };
  }
  changed();
};
$("rotate").onclick = () => {
  const sel = state.sel;
  if (sel?.kind === "scenery") {
    const item = findScenery(state.L, sel.id);
    if (!item) return;
    if (isTrain(item)) { snapshot(); item.dir = -item.dir; changed(); hint(_("Turned round")); return; }
    snapshot(); item.rot = (item.rot + 15) % 360; changed();
  } else if (sel?.kind === "piece") {
    const p = findPiece(state.L, sel.id);
    if (!p) return;
    const ids = groupOf(state.L, p.id, state.conn);
    // turn the group about the selected piece's middle
    const pts = piecePolylines(p).flat();
    const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
    snapshot(); rotatePieces(state.L, ids, 15, cx, cy); changed();
  }
};
for (const [id, step] of [["carLess", -1], ["carMore", 1]]) {
  $(id).onclick = () => {
    const t = state.sel?.kind === "scenery" ? findScenery(state.L, state.sel.id) : null;
    if (!t || !isTrain(t)) return;
    const n = Math.min(MAX_CARS, Math.max(1, t.cars + step));
    if (n === t.cars) return;
    snapshot(); t.cars = n; changed(); hint(trainHint(t));
  };
}
let lenSnap = false;
$("lenIn").oninput = () => {
  const p = state.sel?.kind === "piece" ? findPiece(state.L, state.sel.id) : null;
  if (!p || !PIECES[p.type].adjustable) return;
  if (!lenSnap) { snapshot(); lenSnap = true; }
  p.len = clampLen(p.type, Number($("lenIn").value));
  $("lenOut").textContent = Math.round(p.len) + " mm";
  state.conn = connections(state.L);
  save(); render();
};
$("lenIn").onchange = () => { lenSnap = false; changed(); };
$("join").onclick = () => {
  const end = state.sel?.kind === "end" ? { piece: state.sel.piece, end: state.sel.end } : null;
  hint(_("Looking for pieces that fit…"));
  // let the hint show before the search runs
  setTimeout(() => {
    const before = serialize(state.L);
    const r = autoJoin(state.L, end);
    if (r.error) { hint(_(r.error)); return; }
    state.undo.push(before);
    state.sel = null;
    state.last = null;
    changed();
    hint(_("Joined with {steps}", { steps: describeSteps(r.steps) }));
  }, 30);
};
for (const b of document.querySelectorAll("[data-joint]")) {
  b.onclick = () => {
    if (state.sel?.kind !== "joint") return;
    snapshot();
    if (b.dataset.joint) state.L.joints[state.sel.key] = b.dataset.joint;
    else delete state.L.joints[state.sel.key];
    changed();
  };
}
$("undo").onclick = () => {
  const t = state.undo.pop();
  if (!t) return;
  state.L = deserialize(t);
  state.sel = null;
  state.last = null;
  changed();
};
$("partsBtn").onclick = () => { $("help").hidden = true; $("parts").hidden = false; renderParts(); };
$("helpBtn").onclick = () => { $("parts").hidden = true; $("help").hidden = false; };
$("helpClose").onclick = () => {
  $("help").hidden = true;
  try { localStorage.setItem(STORE + "-seen-help", "1"); } catch { /* fine */ }
};
$("partsClose").onclick = () => { $("parts").hidden = true; };
$("menuBtn").onclick = (e) => { e.stopPropagation(); $("menu").hidden = !$("menu").hidden; };
document.addEventListener("click", (e) => { if (!$("menu").contains(e.target)) $("menu").hidden = true; });
$("menu").onclick = (e) => {
  const act = e.target.closest("button")?.dataset.act;
  if (!act) return;
  $("menu").hidden = true;
  if (act === "new") {
    snapshot(); state.L = newLayout(); state.sel = null; state.last = null; fit(); changed();
  } else if (act.startsWith("preset:")) {
    snapshot();
    const name = act.slice(7);
    state.L = name === "fourStations3" ? PRESETS.fourStations.build(3) : PRESETS[name].build();
    state.sel = null; state.last = null; fit(); changed();
  } else if (act === "export") {
    const blob = new Blob([serialize(state.L)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "unitrack-layout.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } else if (act === "import") {
    $("fileIn").click();
  }
};
$("fileIn").onchange = async () => {
  const f = $("fileIn").files[0];
  if (!f) return;
  try {
    const L = deserialize(await f.text());
    snapshot(); state.L = L; state.sel = null; state.last = null; fit(); changed();
  } catch (err) {
    hint(_("That file isn't a layout: {msg}", { msg: err.message }));
  }
  $("fileIn").value = "";
};
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if ((e.metaKey || e.ctrlKey) && e.key === "z") { e.preventDefault(); $("undo").click(); }
  else if (e.key === "Delete" || e.key === "Backspace") $("del").click();
  else if (e.key === "f") $("flip").click();
  else if (e.key === "j") $("join").click();
  else if (e.key === "Escape") { state.sel = null; state.last = null; render(); refreshTools(); }
});

let hintTimer = 0;
function hint(text) {
  const h = $("hint");
  h.textContent = text;
  h.classList.add("show");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove("show"), 2600);
}

window.addEventListener("resize", resize);
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", render);
// English or Japanese: the button shows the other language
function applyLang() {
  translateDom();
  const ja = getLang() === "ja";
  $("langBtn").textContent = ja ? "EN" : "日本語";
  $("langBtn").lang = ja ? "en" : "ja";
  $("langBtn").title = ja ? "Show the planner in English" : _("Show the planner in Japanese");
  document.title = _("Unitrack Planner");
  buildPalette();
  refreshTools();
  render();
  if (!$("parts").hidden) renderParts();
}
$("langBtn").onclick = () => { setLang(getLang() === "ja" ? "en" : "ja"); applyLang(); };

state.conn = connections(state.L);
applyLang();
resize();
fit();
render();
refreshTools();
// show the help the first time someone opens the planner
try { if (!localStorage.getItem(STORE + "-seen-help")) $("help").hidden = false; } catch { /* fine */ }
// for the browser test
window.__planner = { state, place, setSide, connections, partsList, PRESETS };
