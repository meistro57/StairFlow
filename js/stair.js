// filename: js/stair.js
// The stair solver: floor-to-floor rise -> risers & treads -> flights and landings
// laid out in plan, walls, the floor opening, and the site context.
// Inches everywhere; plan coordinates [x, y], elevation z. Flight 1 runs up +x.
// Pure functions, no DOM.

import { CODE_BASES } from './data/rates.js';

export function codeBasis(project) {
  const b = CODE_BASES[project.code?.basis] || CODE_BASES.IBC2021;
  return project.code?.basis === 'CUSTOM' ? { ...b, ...(project.code.custom || {}) } : b;
}

/** Risers for one floor-to-floor rise. Auto mode: as close to the target riser as
 *  possible without going over the code maximum (or under the minimum). */
export function solveRisers(H, L, C) {
  const maxR = C.riserMax || 7, minR = C.riserMin || 0;
  if (!(H > 0)) return { n: 2, r: 0 };
  let n;
  if (L.riserMode === 'count' && L.risers >= 2) n = Math.round(L.risers);
  else {
    const nMin = Math.max(2, Math.ceil(H / maxR - 1e-9));
    const tgt = L.targetRiser > 0 ? Math.min(L.targetRiser, maxR) : maxR;
    n = Math.max(nMin, Math.round(H / tgt));
    if (minR > 0 && H / n < minR - 1e-9) n = Math.max(nMin, Math.floor(H / minR + 1e-9));
  }
  return { n, r: H / n };
}

/** Risers per flight for one story. */
export function splitRisers(n, config, L) {
  if (config === 'straight') return [n];
  const want = L.firstFlight > 0 ? Math.round(L.firstFlight) : Math.ceil(n / 2);
  const n1 = Math.min(n - 1, Math.max(1, want));
  return [n1, n - n1];
}

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const left = (u) => [-u[1], u[0]];
const neg = (u) => [-u[0], -u[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const r4 = (v) => Math.round(v * 1e4) / 1e4 + 0; // + 0 turns -0 into 0
const P2 = (p) => [r4(p[0]), r4(p[1])];

/** Plan point on a flight: s along the run from the bottom riser line, lat to the left. */
export function fpt(F, s, lat = 0) { return [F.O[0] + F.u[0] * s + F.v[0] * lat, F.O[1] + F.u[1] * s + F.v[1] * lat]; }
/** Elevation of the nosing line (line through the tread nosings) at station s. */
export function nosingZ(F, s) { return F.z0 + F.r + s * F.r / F.g; }

function rectOf(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return { x0: r4(Math.min(...xs)), y0: r4(Math.min(...ys)), x1: r4(Math.max(...xs)), y1: r4(Math.max(...ys)) };
}

/**
 * Resolve the layout: everything downstream (3D, plan, elevation, BOM, code check)
 * reads this. `stringerW` = what one stringer adds outside the tread width.
 */
export function resolveStair(project, lib) {
  const L = project.layout, C = codeBasis(project);
  const secMap = Object.fromEntries(lib.sections.map((s) => [s.key, s]));
  const stType = project.stringer.type;
  const strSec = secMap[project.stringer.section] || secMap['MC12x10.6'];
  const bf = stType === 'mono' ? 0 : (strSec ? strSec.w : 1.5);
  const W = Math.max(12, +L.width || 44), Wo = W + 2 * bf;
  const g = Math.max(4, +L.tread || 11), np = Math.max(0, +L.nosing || 0);
  const config = L.config in { straight: 1, landing: 1, l: 1, u: 1, tower: 1 } ? L.config : 'u';
  const stories = config === 'tower' ? Math.max(1, Math.min(20, Math.round(+L.stories || 1))) : 1;
  const H = Math.max(6, +L.ftf || 144);
  const { n, r } = solveRisers(H, L, C);
  const split = splitRisers(n, config, L);
  const turnSign = L.turn === 'right' ? -1 : 1;
  const gap = Math.max(0, +L.gap || 0);
  const D = Math.max(12, +L.landingDepth || 48);
  const info = [], warnings = [];

  const flights = [], landings = [];
  let P = [0, 0], u = [1, 0], z = 0;

  const addFlight = (nR, story, label) => {
    const t = nR - 1, run = t * g;
    const F = { id: `F${flights.length + 1}`, idx: flights.length, story, name: label, n: nR, t, r, g, np, run, W, Wo, bf, z0: z, z1: z + nR * r, O: P2(P), u: P2(u), v: P2(left(u)), sides: {}, startOn: null, endOn: null };
    F.theta = Math.atan2(r, g); F.slopeLen = Math.hypot(run, nR * r);
    flights.push(F);
    P = add(P, u, run); z += nR * r;
    return F;
  };
  /** kind: 'straight' | 'turnL' | 'turnR' | 'uL' | 'uR'; role: 'mid' | 'floor' | 'top' */
  const addLanding = (kind, depth, role, story, steel = true) => {
    const v = left(u);
    let pts, nextP = P, nextU = u, travel = depth;
    if (kind === 'straight') {
      pts = [add(P, v, -Wo / 2), add(P, v, Wo / 2), add(add(P, u, depth), v, -Wo / 2), add(add(P, u, depth), v, Wo / 2)];
      nextP = add(P, u, depth);
    } else if (kind === 'turnL' || kind === 'turnR') {
      const sgn = kind === 'turnL' ? 1 : -1, Dp = Math.max(depth, Wo);
      pts = [add(P, v, -Wo / 2), add(P, v, Wo / 2), add(add(P, u, Dp), v, -Wo / 2), add(add(P, u, Dp), v, Wo / 2)];
      nextP = add(add(P, u, Dp - Wo / 2), v, sgn * Wo / 2);
      nextU = sgn > 0 ? v : neg(v);
      travel = Dp;
    } else {
      const sgn = kind === 'uL' ? 1 : -1, span = Wo + gap;
      pts = [add(P, v, -sgn * Wo / 2), add(P, v, sgn * (span + Wo / 2)), add(add(P, u, depth), v, -sgn * Wo / 2), add(add(P, u, depth), v, sgn * (span + Wo / 2))];
      nextP = add(P, v, sgn * span);
      nextU = neg(u);
    }
    const Ld = { id: `L${landings.length + 1}`, idx: landings.length, kind, role, story, z, steel, depth: travel, rect: rectOf(pts), uIn: P2(u), edges: [] };
    Ld.width = (Ld.rect.x1 - Ld.rect.x0) * Math.abs(u[1]) + (Ld.rect.y1 - Ld.rect.y0) * Math.abs(u[0]);
    Ld.name = role === 'floor' ? `Floor ${story + 1} landing` : role === 'top' ? 'Top landing' : `Landing ${landings.filter((x) => x.role === 'mid').length + 1}`;
    landings.push(Ld);
    P = nextP; u = nextU;
    return Ld;
  };
  const link = (F, Ld, end) => { if (F && Ld) { if (end === 'top') F.endOn = Ld.id; else F.startOn = Ld.id; } };

  // ---------------- build the chain ----------------
  const uKind = turnSign > 0 ? 'uL' : 'uR';
  for (let k = 0; k < stories; k++) {
    // towers alternate an odd split story to story so the mid landings stack
    const sp = config === 'tower' && k % 2 === 1 ? [split[1], split[0]] : split;
    const f1 = addFlight(sp[0], k, config === 'straight' ? 'Flight' : stories > 1 ? `Story ${k + 1} · flight A` : 'Flight 1');
    if (k > 0) link(f1, landings[landings.length - 1], 'bottom');
    if (config === 'straight') break;
    const midKind = config === 'landing' ? 'straight' : config === 'l' ? (turnSign > 0 ? 'turnL' : 'turnR') : uKind;
    const mid = addLanding(midKind, D, 'mid', k);
    link(f1, mid, 'top');
    const f2 = addFlight(sp[1], k, stories > 1 ? `Story ${k + 1} · flight B` : 'Flight 2');
    link(f2, mid, 'bottom');
    if (config === 'tower' && k < stories - 1) {
      // keep the shaft's near end square: the landing absorbs the odd-tread offset
      const Dfl = Math.max(12, +L.floorLandingDepth || 48) + Math.max(0, dot(sub(P, flights[0].O), neg(u)));
      const fl = addLanding(uKind, Dfl, 'floor', k + 1, L.floorLandings !== 'slab');
      link(f2, fl, 'top');
    }
  }
  const last = flights[flights.length - 1];
  let top = null;
  if (L.topArrival === 'landing') { top = addLanding('straight', Math.max(12, +L.topLandingDepth || 48), 'top', stories - 1); link(last, top, 'top'); }
  const topCondition = ['opening', 'edge', 'none'].includes(L.topCondition) ? L.topCondition : 'opening';
  const topOpen = top ? 'platform' : topCondition;
  const totalRise = H * stories;

  // ---------------- footprint ----------------
  const allPts = [];
  for (const F of flights) for (const s of [-F.np, F.run]) for (const lat of [-Wo / 2, Wo / 2]) allPts.push(fpt(F, s, lat));
  for (const Ld of landings) allPts.push([Ld.rect.x0, Ld.rect.y0], [Ld.rect.x1, Ld.rect.y1]);
  const foot = rectOf(allPts);

  // ---------------- walls ----------------
  const walls = [];
  const zTopWall = totalRise + 108;
  const WALL_OFF = 1; // wall face this far outside the stringer / landing edge
  const inLine = config === 'straight' || config === 'landing';
  const enc = L.enclosure || 'none';
  if (inLine && ['left', 'right', 'both'].includes(enc)) {
    const x0 = foot.x0 - 24, x1 = foot.x1 + (top ? 0 : 36);
    if (enc === 'left' || enc === 'both') walls.push({ a: [x0, Wo / 2 + WALL_OFF], b: [x1, Wo / 2 + WALL_OFF], n: [0, 1], z0: 0, z1: zTopWall });
    if (enc === 'right' || enc === 'both') walls.push({ a: [x0, -Wo / 2 - WALL_OFF], b: [x1, -Wo / 2 - WALL_OFF], n: [0, -1], z0: 0, z1: zTopWall });
  } else if (!inLine && enc === 'outer') {
    if (config === 'l') {
      const os = -turnSign, F2 = flights[1], mid = landings[0];
      const yw = os * (Wo / 2 + WALL_OFF), farX = mid.rect.x1 + WALL_OFF;
      const yEnd = fpt(F2, F2.run, 0)[1] + turnSign * 36;
      walls.push({ a: [foot.x0 - 24, yw], b: [farX, yw], n: [0, os], z0: 0, z1: zTopWall });
      walls.push({ a: [farX, yw], b: [farX, yEnd], n: [1, 0], z0: 0, z1: zTopWall });
    } else {
      const x0 = foot.x0 - WALL_OFF, x1 = foot.x1 + WALL_OFF, y0 = foot.y0 - WALL_OFF, y1 = foot.y1 + WALL_OFF;
      walls.push({ a: [x0, y0], b: [x1, y0], n: [0, -1], z0: 0, z1: zTopWall });
      walls.push({ a: [x0, y1], b: [x1, y1], n: [0, 1], z0: 0, z1: zTopWall });
      walls.push({ a: [x1, y0], b: [x1, y1], n: [1, 0], z0: 0, z1: zTopWall });
      if (config === 'tower' && stories > 1) walls.push({ a: [x0, y0], b: [x0, y1], n: [-1, 0], z0: H - 0, z1: zTopWall, door: true });
    }
  }
  const wallNear = (a, b, outN) => walls.find((w) => {
    const wd = sub(w.b, w.a), len = Math.hypot(...wd); if (len < 1e-6) return false;
    const wu = [wd[0] / len, wd[1] / len];
    const sd = sub(b, a), sl = Math.hypot(...sd); if (sl < 1e-6) return false;
    if (Math.abs(Math.abs(dot(wu, [sd[0] / sl, sd[1] / sl])) - 1) > 1e-3) return false;
    const off = dot(sub(a, w.a), left(wu));
    if (Math.abs(off) > WALL_OFF + 3) return false;
    if (outN && dot(sub(w.a, a), outN) < -0.5 && Math.abs(off) > 0.5) return false;
    const t0 = dot(sub(a, w.a), wu), t1 = dot(sub(b, w.a), wu);
    return Math.max(t0, t1) > 1 && Math.min(t0, t1) < len - 1;
  });

  // ---------------- flight sides ----------------
  for (const F of flights) {
    for (const side of ['left', 'right']) {
      const sg = side === 'left' ? 1 : -1;
      const a = fpt(F, -F.np, sg * Wo / 2), b = fpt(F, F.run, sg * Wo / 2);
      const outN = side === 'left' ? F.v : neg(F.v);
      if (wallNear(a, b, outN)) { F.sides[side] = 'wall'; continue; }
      const inner = flights.find((G) => G !== F && Math.abs(Math.abs(dot(G.u, F.u)) - 1) < 1e-3 && (() => {
        const lat = dot(sub(G.O, F.O), F.v) * sg; // G's centre, toward this side
        if (lat < Wo - 0.5 || lat > Wo + gap + 1) return false;
        const g0 = dot(sub(G.O, F.O), F.u), g1 = g0 + dot(G.u, F.u) * G.run;
        return Math.max(g0, g1) > 0 && Math.min(g0, g1) < F.run;
      })());
      F.sides[side] = inner ? 'inner' : 'open';
    }
  }

  // ---------------- landing edges ----------------
  for (const Ld of landings) {
    const R = Ld.rect;
    const corners = [[R.x0, R.y0], [R.x1, R.y0], [R.x1, R.y1], [R.x0, R.y1]];
    const outs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let e = 0; e < 4; e++) {
      const a = corners[e], b = corners[(e + 1) % 4], len = Math.hypot(...sub(b, a)), eu = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out = outs[e];
      const marks = [];
      // flights attached along this edge (their bottom or top riser line lies on it)
      for (const F of flights) {
        for (const [s, end] of [[0, 'bottom'], [F.run, 'top']]) {
          if (end === 'bottom' && F.startOn !== Ld.id) continue;
          if (end === 'top' && F.endOn !== Ld.id) continue;
          const c = fpt(F, s, 0);
          if (Math.abs(dot(sub(c, a), out)) > 0.5) continue;
          const t = dot(sub(c, a), eu);
          marks.push([t - Wo / 2, t + Wo / 2, 'flight', F.id]);
        }
      }
      // floor access side of a floor landing (the door to the building floor)
      if (Ld.role === 'floor' && Math.abs(dot(out, Ld.uIn)) > 0.99 && dot(out, Ld.uIn) > 0) marks.push([0, len, 'floor']);
      const w = wallNear(a, b, out);
      if (w) {
        const wd = sub(w.b, w.a), wl = Math.hypot(...wd), wu = [wd[0] / wl, wd[1] / wl];
        const t0 = dot(sub(w.a, a), eu), t1 = t0 + dot(wu, eu) * wl;
        marks.push([Math.min(t0, t1), Math.max(t0, t1), 'wall']);
      }
      // sweep into typed segments: flight > floor > wall > open
      const cuts = new Set([0, len]);
      for (const m of marks) { cuts.add(Math.max(0, Math.min(len, m[0]))); cuts.add(Math.max(0, Math.min(len, m[1]))); }
      const ts = [...cuts].sort((p, q) => p - q);
      const segs = [];
      for (let i = 0; i < ts.length - 1; i++) {
        const t0 = ts[i], t1 = ts[i + 1]; if (t1 - t0 < 0.25) continue;
        const mid = (t0 + t1) / 2;
        const hit = (type) => marks.find((m) => m[2] === type && mid > m[0] && mid < m[1]);
        const fm = hit('flight');
        const type = fm ? 'flight' : hit('floor') ? 'floor' : hit('wall') ? 'wall' : 'open';
        const prev = segs[segs.length - 1];
        if (prev && prev.type === type && (type !== 'flight' || prev.flight === fm?.[3])) { prev.t1 = t1; prev.b = add(a, eu, t1); continue; }
        segs.push({ t0, t1, type, flight: fm?.[3], a: add(a, eu, t0), b: add(a, eu, t1), out, eu, edge: e, cornerA: t0 < 0.01, cornerB: t1 > len - 0.01 });
      }
      Ld.edges.push(...segs);
    }
  }

  // ---------------- floor opening & upper floors ----------------
  const slabT = Math.max(0, +L.slab || 0);
  let opening = null, reqOpening = null;
  const arrival = last;
  if (inLine && !top && topOpen === 'opening') {
    // walking surface along +x: flights' nosing lines and landing tops
    const zw = (x) => {
      let best = 0;
      for (const F of flights) { const s = x - F.O[0]; if (s >= -F.np && s <= F.run) best = Math.max(best, s < 0 ? F.z0 : nosingZ(F, s)); }
      for (const Ld of landings) if (x >= Ld.rect.x0 && x <= Ld.rect.x1) best = Math.max(best, Ld.z);
      return best;
    };
    const xArr = arrival.O[0] + arrival.run, soffit = totalRise - slabT;
    let xFail = xArr;
    // the first x (from the bottom) where clearance under the upper floor fails
    for (let x = foot.x0; x <= xArr; x += 0.5) { if (soffit - zw(x) < C.headroom) { xFail = x; break; } }
    reqOpening = Math.max(0, xArr - xFail);
    const len = L.openingMode === 'auto' ? Math.ceil(reqOpening) : Math.max(0, +L.openingLen || 0);
    const Lop = Math.min(len, xArr - foot.x0);
    opening = { x0: xArr - Lop, y0: foot.y0 - 0.5, x1: xArr, y1: foot.y1 + 0.5, len: Lop };
    if (Lop < 1) opening = null;
  } else if (stories > 1 || (!top && topOpen === 'opening')) {
    opening = { x0: foot.x0 - 0.5, y0: foot.y0 - 0.5, x1: foot.x1 + 0.5, y1: foot.y1 + 0.5, len: null };
  }

  // ---------------- site context (boxes, inches) ----------------
  const ctx = [];
  const M = 72;
  const ext = { x0: foot.x0 - M, y0: foot.y0 - M, x1: foot.x1 + M + (inLine ? 48 : 0), y1: foot.y1 + M };
  ctx.push({ type: 'box', mat: 'concrete', x0: ext.x0, y0: ext.y0, x1: ext.x1, y1: ext.y1, z0: -6, z1: 0, support: true, level: 0 });
  const floorsAbove = [];
  if (!top) {
    const count = topOpen === 'none' ? stories - 1 : stories;
    for (let k = 1; k <= count; k++) floorsAbove.push(k * H);
  } else for (let k = 1; k < stories; k++) floorsAbove.push(k * H);
  const M2 = 36; // upper floors: just a band around the opening, so they don't hide the stair
  const ext2 = { x0: foot.x0 - M2, y0: foot.y0 - M2, x1: foot.x1 + M2 + (inLine ? 36 : 0), y1: foot.y1 + M2 };
  for (const zf of floorsAbove) {
    const z0 = zf - slabT, z1 = zf, ext = ext2;
    const isTop = !top && Math.abs(zf - totalRise) < 1e-6;
    if (isTop && topOpen === 'edge') {
      // floor edge at the top: a solid slab beyond the last riser, no opening around the stair
      const a = fpt(arrival, arrival.run, -arrival.Wo / 2), b = fpt(arrival, arrival.run, arrival.Wo / 2);
      const c = fpt(arrival, arrival.run + 72, -arrival.Wo / 2), d = fpt(arrival, arrival.run + 72, arrival.Wo / 2);
      const xs = [a[0], b[0], c[0], d[0]], ys = [a[1], b[1], c[1], d[1]];
      const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
      if (x1 - x0 > 0.5 && y1 - y0 > 0.5) ctx.push({ type: 'box', mat: 'concrete', ghost: true, x0, y0, x1, y1, z0, z1, level: zf, topEdge: true });
      continue;
    }
    if (isTop && topOpen === 'none') continue;
    if (!opening) { ctx.push({ type: 'box', mat: 'concrete', ghost: true, x0: ext.x0, y0: ext.y0, x1: ext.x1, y1: ext.y1, z0, z1, level: zf }); continue; }
    const O = opening;
    const parts = [
      [ext.x0, ext.y0, O.x0, ext.y1], [O.x1, ext.y0, ext.x1, ext.y1],
      [O.x0, ext.y0, O.x1, O.y0], [O.x0, O.y1, O.x1, ext.y1],
    ];
    for (const [x0, y0, x1, y1] of parts) if (x1 - x0 > 0.5 && y1 - y0 > 0.5) ctx.push({ type: 'box', mat: 'concrete', ghost: true, x0, y0, x1, y1, z0, z1, level: zf });
  }
  for (const w of walls) {
    const T = 6, nx = w.n[0], ny = w.n[1];
    const xs = [w.a[0], w.b[0], w.a[0] + nx * T, w.b[0] + nx * T], ys = [w.a[1], w.b[1], w.a[1] + ny * T, w.b[1] + ny * T];
    ctx.push({ type: 'box', mat: 'wall', ghost: true, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), z0: w.z0, z1: w.z1 });
  }

  // ---------------- path for the unfolded elevation ----------------
  const path = [];
  for (const F of flights) {
    const below = landings.find((x) => x.id === F.startOn);
    if (below && !path.some((p) => p.ref === below)) path.push({ kind: 'landing', ref: below, len: below.depth });
    path.push({ kind: 'flight', ref: F, len: F.run });
  }
  if (top) path.push({ kind: 'landing', ref: top, len: top.depth });

  // ---------------- info ----------------
  const angle = Math.atan2(r, g) * 180 / Math.PI;
  info.push(`${n} risers per story at ${r.toFixed(4)}" (${split.join(' + ')})`);
  info.push(`${flights.reduce((a, F) => a + F.t, 0)} treads at ${g}" going · ${angle.toFixed(1)}° · 2R+T ${(2 * r + g).toFixed(2)}"`);
  if (stories > 1) info.push(`${stories} stories at ${H}" floor to floor`);
  for (const F of flights) if (C.flightRiseMax && F.n * r > C.flightRiseMax + 1e-6) warnings.push(`${F.name}: ${(F.n * r / 12).toFixed(2)} ft of rise in one flight — over the ${C.flightRiseMax / 12} ft limit; add a landing.`);

  return { config, stories, H, totalRise, n, r, g, np, W, Wo, bf, split, gap, flights, landings, walls, opening, reqOpening, foot, context: ctx, path, info, warnings, slabT, angle, basis: C, top, topOpen, topCondition, turn: turnSign > 0 ? 'left' : 'right' };
}
