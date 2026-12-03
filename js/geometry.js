// filename: js/geometry.js
// The fabrication line: resolved stair layout + project choices -> 3D members,
// a bill of materials, a cut list, labor drivers, and the numbers the code check needs.
// Inches; plan coordinates [x, y, z] (z = elevation). Pure functions, no DOM.

import { PLATES, SHEET, FLOOR_PLATE, STAIR_PLATE, GRATING, gratingPsf, isRound, weightPerFt, STEEL_LB_PER_IN3 } from './data/sections.js';
import { fpt, nosingZ } from './stair.js';

const add2 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const len2 = (a) => Math.hypot(a[0], a[1]);
const unit2 = (a) => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const neg2 = (a) => [-a[0], -a[1]];
const left2 = (u) => [-u[1], u[0]];

/** Thickness of the walking surface build-up (top of tread down to the underside of the tread). */
export function treadThickness(project) {
  const T = project.treads;
  switch (T.type) {
    case 'pan': return (+T.fill || 1.5) + (SHEET[T.gauge]?.t || 0.1046);
    case 'grating': return GRATING[T.grating]?.h || 1.25;
    case 'checker': return FLOOR_PLATE[T.checker]?.t || 0.25;
    case 'plate': return STAIR_PLATE[T.plate]?.t || 0.375;
    default: return 1;
  }
}

/** Stringer profile in the flight's (s, z) plane, counter-clockwise. */
export function stringerProfile(F, sec, project, { mono = false } = {}) {
  const m = F.r / F.g, cos = Math.cos(F.theta), sec_ = 1 / cos;
  const d = sec.d, dV = d * sec_;
  let zt;
  if (mono) { const tT = treadThickness(project); zt = (s) => F.z0 + s * m - tT - 2; }
  else { const aV = (+project.stringer.above || 0) * sec_; zt = (s) => nosingZ(F, s) + aV; }
  const zb = (s) => zt(s) - dV;
  const pts = [];
  const onFloorBottom = !F.startOn;
  let sStart;
  if (mono) {
    // tube sits on a base plate: level cut at the floor / landing top
    const sF = (F.z0 - zt(0)) / m, sB = sF + dV / m;
    pts.push([sF, F.z0], [Math.min(sB, F.run), Math.max(F.z0, zb(Math.min(sB, F.run)))]);
    sStart = sF;
  } else if (onFloorBottom) {
    const sToe = -F.np - 1;
    const sB = (F.z0 - zb(0)) / m;
    if (sB > sToe + 0.5) pts.push([sToe, F.z0], [Math.min(sB, F.run), F.z0]);
    else pts.push([sToe, zb(sToe)]);
    sStart = sToe;
  } else {
    pts.push([0, zb(0)]);
    sStart = 0;
  }
  // bottom edge to the top end, plumb cut at the top riser line
  pts.push([F.run, zb(F.run)]);
  const ztTop = zt(F.run);
  if (!mono && ztTop > F.z1 + 0.01) {
    const sC = F.run - (ztTop - F.z1) / m;
    pts.push([F.run, F.z1], [Math.max(sC, sStart), F.z1]);
  } else pts.push([F.run, ztTop]);
  // top edge back down to the start
  if (mono) { /* closes on [sF, z0] */ } else if (onFloorBottom) pts.push([sStart, zt(sStart)]);
  else pts.push([0, zt(0)]);
  // length of the piece along the member axis
  const sin = Math.sin(F.theta);
  const ax = pts.map(([s, z]) => s * cos + (z - F.z0) * sin);
  const len = Math.max(...ax) - Math.min(...ax);
  return { pts, zt, zb, len, sStart, dV };
}

export function buildModel(project, lib, layout) {
  const secMap = Object.fromEntries(lib.sections.map((s) => [s.key, s]));
  const missing = [];
  const need = (k, role, fallback) => {
    if (k && secMap[k]) return secMap[k];
    const fb = secMap[fallback] || null;
    if (k && k !== 'none') missing.push({ role, key: k, used: fb ? fb.name : null });
    return fb;
  };
  const T = project.treads, LD = project.landing, RL = project.rails, CN = project.conn;
  const stType = project.stringer.type;
  const mono = stType === 'mono';
  const strSec = need(project.stringer.section, 'Stringer', mono ? 'HSS12x6x3/8' : stType === 'plate' ? 'PL1/2x12' : 'MC12x10.6');
  const frameSec = need(LD.frame, 'Landing frame', 'C10x15.3');
  const joistSec = need(LD.joist, 'Landing joist', 'C6x8.2');
  const lpostSec = need(LD.post, 'Landing post', 'HSS4x4x1/4');
  const rpost = need(RL.post, 'Rail post', 'P1.5STD');
  const topSec = need(RL.top, 'Top rail', 'P1.5STD');
  const botSec = ['picket', 'mesh'].includes(RL.style) ? need(RL.bottom, 'Bottom rail', 'FB3/8x2') : null;
  const picketSec = RL.style === 'picket' ? need(RL.picket, 'Picket', 'SQ1/2') : null;
  const hbarSec = RL.style === 'horizontal' ? need(RL.hbar, 'Horizontal bar', 'RD1/2') : null;
  const midSec = RL.style === 'rails' ? topSec : null;
  const hrSec = need(RL.handrail, 'Handrail', 'P1.5STD');
  const clipL = secMap['L4x4x3/8'], carrierL = secMap['L1.5x1.5x3/16'], carrier2 = secMap['L2x2x3/16'];
  const C = layout.basis;
  const W = layout.W, Wo = layout.Wo, bf = layout.bf;
  const tT = treadThickness(project);

  const out = {
    members: [], solids: [], panels: [], dims: [], posts: [], railSegs: [], hrSegs: [],
    flights: layout.flights, landings: layout.landings, context: layout.context, walls: layout.walls,
    warnings: [...layout.warnings], missing, cut: [],
    bom: { linear: {}, plates: {}, sheet: {}, parts: {} },
    counts: { flights: layout.flights.length, stories: layout.stories, stringers: 0, stringerEnds: 0, treads: 0, risers: 0, landings: 0, landingArea: 0, landingPosts: 0, anchors: 0, bolts: 0, monoArms: 0, railPosts: 0, pickets: 0, wallBrackets: 0, postBrackets: 0, extensions: 0, hangers: 0 },
    lf: { guardStair: 0, guardLevel: 0, handrail: 0, wallRail: 0 },
    concreteCF: 0, gratingLb: 0,
    flightData: {}, landingData: {}, hr: {},
  };
  const addLin = (sec, inches, role) => {
    if (!sec || !(inches > 0)) return;
    const r = out.bom.linear[sec.key] || (out.bom.linear[sec.key] = { inches: 0, roles: new Set() });
    r.inches += inches; r.roles.add(role);
  };
  const addPlate = (key, qty, custom) => {
    if (!(qty > 0)) return;
    const base = custom || PLATES.find((p) => p.key === key); if (!base) return;
    const r = out.bom.plates[key] || (out.bom.plates[key] = { ...base, key, qty: 0 });
    r.qty += qty;
  };
  const addSheet = (key, spec, sqin, role, priceKey) => {
    if (!(sqin > 0)) return;
    const r = out.bom.sheet[key] || (out.bom.sheet[key] = { key, name: spec.name, psf: spec.psf, sqin: 0, roles: new Set(), priceKey });
    r.sqin += sqin; r.roles.add(role);
  };
  const addPart = (role, q) => { if (q > 0) out.bom.parts[role] = (out.bom.parts[role] || 0) + q; };
  const anchors = (q) => { addPart('anchor', q); out.counts.anchors += q; };
  const wallAnchors = (q) => { addPart('wallAnchor', q); out.counts.anchors += q; };
  const bolts = (q) => { addPart('bolt', q); out.counts.bolts += q; };

  const box = (a, b, w, d, mat, tag, side) => out.members.push({ g: 'box', mat, a, b, w, d, side, tag });
  const cyl = (a, b, dia, mat, tag) => out.members.push({ g: 'cyl', mat, a, b, w: dia, d: dia, tag });
  const bar = (sec, a, b, tag, side, mat = 'metal') => { if (!sec) return; if (isRound(sec)) cyl(a, b, sec.d, mat, tag); else box(a, b, sec.w, sec.d, mat, tag, side); };
  const P3 = (F, s, lat, z) => { const p = fpt(F, s, lat); return [p[0], p[1], z]; };

  // =============================================================== FLIGHTS
  for (const F of layout.flights) {
    const tag = { el: F.id, kind: 'stringer' };
    const tagTread = { el: F.id, kind: 'tread' };
    const fd = out.flightData[F.id] = { treadLb: 0, concreteLb: 0 };
    const m = F.r / F.g, sec_ = 1 / Math.cos(F.theta);

    // ---------------- stringers ----------------
    const prof = stringerProfile(F, strSec, project, { mono });
    F.stringer = { sec: strSec, len: prof.len, prof };
    const nStr = mono ? 1 : 2;
    out.counts.stringers += nStr;
    addLin(strSec, prof.len * nStr, 'stringer');
    out.cut.push({ mark: `${F.id}-S`, el: F.id, desc: `${strSec.name} stringer`, qty: nStr, len: prof.len, note: `${(F.theta * 180 / Math.PI).toFixed(1)}° · ${F.n}R / ${F.t}T` });
    if (mono) {
      out.solids.push({ pts: prof.pts, O: F.O, u: F.u, n: F.v, off0: -strSec.w / 2, th: strSec.w, mat: 'metal', tag });
    } else {
      for (const sg of [1, -1]) {
        const n = sg > 0 ? F.v : neg2(F.v);
        const th = stType === 'plate' ? strSec.w : strSec.tw;
        out.solids.push({ pts: prof.pts, O: F.O, u: F.u, n, off0: W / 2, th, mat: 'metal', tag });
        if (stType === 'channel') {
          // flanges along the sloped top and bottom edges (toes out)
          const lat = sg * (W / 2 + strSec.w / 2), tf = strSec.tf;
          const sTop1 = prof.pts.find((p, i) => i > 0 && Math.abs(p[1] - F.z1) < 0.01 && p[0] < F.run - 0.01)?.[0] ?? F.run;
          const sTop0 = Math.max(prof.sStart, F.startOn ? 0 : prof.sStart);
          box(P3(F, sTop0, lat, prof.zt(sTop0) - tf / 2 * sec_), P3(F, sTop1, lat, prof.zt(sTop1) - tf / 2 * sec_), strSec.w, tf, 'metal', tag);
          if (sTop1 < F.run - 0.01) box(P3(F, sTop1, lat, F.z1 - tf / 2), P3(F, F.run, lat, F.z1 - tf / 2), strSec.w, tf, 'metal', tag);
          const sB0 = Math.max(prof.sStart, F.startOn ? 0 : Math.min(F.run, (F.z0 - prof.zb(0)) / m));
          box(P3(F, sB0, lat, prof.zb(sB0) + tf / 2 * sec_), P3(F, F.run, lat, prof.zb(F.run) + tf / 2 * sec_), strSec.w, tf, 'metal', tag);
        }
      }
    }

    // ---------------- stringer end connections ----------------
    const ends = [['bottom', F.startOn], ['top', F.endOn]];
    for (const [end, on] of ends) {
      out.counts.stringerEnds += nStr;
      if (on) { // framed into a steel landing
        if (CN.landingEdge === 'weld') continue;
        addLin(clipL, 8 * nStr, 'clip'); bolts(4 * nStr); continue;
      }
      if (mono) { addPlate(end === 'bottom' ? 'PL10x10x5/8' : 'PL6x10x1/2', 1); if (end === 'bottom' || CN.top === 'clip') anchors(4); continue; }
      const kind = end === 'bottom' ? CN.base : CN.top;
      if (kind === 'clip') { addLin(clipL, (end === 'bottom' ? 6 : 8) * nStr, 'clip'); anchors(2 * nStr); bolts(2 * nStr); }
      else if (kind === 'shoe') { addPlate('PL6x8x1/2', nStr); anchors(2 * nStr); }
      else if (kind === 'embed') { addPlate('PL6x10x1/2', nStr); }
      else if (kind === 'beam') { addLin(clipL, 8 * nStr, 'clip'); bolts(4 * nStr); }
    }

    // ---------------- treads & risers ----------------
    const tw0 = mono ? -W / 2 : -W / 2, tw1 = W / 2;
    const closed = T.type === 'pan' || T.risers === 'closed';
    for (let k = 1; k <= F.t; k++) {
      const s0 = (k - 1) * F.g - F.np, s1 = k * F.g, zTop = F.z0 + k * F.r, depth = s1 - s0, sc = (s0 + s1) / 2;
      const A = (lat, z) => P3(F, sc, lat, z);
      out.counts.treads++;
      if (T.type === 'pan') {
        const sh = SHEET[T.gauge] || SHEET['12ga'], fill = +T.fill || 1.5;
        box(A(tw0, zTop - fill / 2), A(tw1, zTop - fill / 2), depth, fill, 'concrete', tagTread);
        box(A(tw0, zTop - fill - sh.t / 2), A(tw1, zTop - fill - sh.t / 2), depth, sh.t, 'metal', tagTread);
        box(P3(F, s0 + 0.1, tw0, zTop - fill / 2), P3(F, s0 + 0.1, tw1, zTop - fill / 2), sh.t * 2, fill + sh.t, 'metal', tagTread);
        if (T.nosing === 'abrasive') box(P3(F, s0 + 1.6, tw0, zTop + 0.04), P3(F, s0 + 1.6, tw1, zTop + 0.04), 3, 0.08, 'abrasive', tagTread);
        addSheet(`sheet-${T.gauge}`, sh, W * (depth + fill + 0.5), 'pan tread', 'sheet');
        const cf = W * depth * fill / 1728; out.concreteCF += cf; fd.concreteLb += cf * 150; fd.treadLb += W * (depth + fill) / 144 * sh.psf;
        if (!mono) addLin(carrierL, 2 * (depth - 1), 'tread carrier');
        if (T.nosing === 'abrasive') addPart('abrasiveNosing', W / 12);
      } else if (T.type === 'grating') {
        const gr = GRATING[T.grating] || GRATING['19W4-1.25x3/16'];
        const nb = Math.max(2, Math.floor((depth - 1.25) / 1.1875) + 1);
        for (let b = 0; b < nb; b++) {
          const s = s0 + 1.25 + b * 1.1875 + 0.1; if (s > s1 - 0.1) break;
          box(P3(F, s, tw0 + 0.3, zTop - gr.h / 2), P3(F, s, tw1 - 0.3, zTop - gr.h / 2), gr.t, gr.h, 'grating', tagTread);
        }
        box(P3(F, s0 + 0.625, tw0 + 0.3, zTop - gr.h / 2), P3(F, s0 + 0.625, tw1 - 0.3, zTop - gr.h / 2), 1.25, gr.h, 'checker', tagTread);
        for (const lat of [tw0 + 0.15, tw1 - 0.15]) box(P3(F, s0, lat, zTop - gr.h / 2 - 0.5), P3(F, s1, lat, zTop - gr.h / 2 - 0.5), 0.25, gr.h + 1, 'grating', tagTread, F.v);
        addPart('gratingTread', W / 12); addPart('treadBolt', mono ? 0 : 4);
        const lb = W * depth / 144 * gratingPsf(T.grating); out.gratingLb += lb; fd.treadLb += lb;
      } else if (T.type === 'checker' || T.type === 'plate') {
        const spec = T.type === 'checker' ? (FLOOR_PLATE[T.checker] || FLOOR_PLATE['1/4']) : (STAIR_PLATE[T.plate] || STAIR_PLATE['3/8']);
        box(A(tw0, zTop - spec.t / 2), A(tw1, zTop - spec.t / 2), depth, spec.t, T.type === 'checker' ? 'checker' : 'metal', tagTread);
        if (T.type === 'checker') box(P3(F, s0 + spec.t / 2, tw0, zTop - 0.75), P3(F, s0 + spec.t / 2, tw1, zTop - 0.75), spec.t, 1.5, 'checker', tagTread);
        addSheet(`${T.type}-${T.type === 'checker' ? T.checker : T.plate}`, spec, W * (depth + (T.type === 'checker' ? 1.5 : 0)), 'tread', T.type === 'checker' ? 'floorPlate' : 'plate');
        if (!mono) addLin(carrier2, 2 * (depth - 1), 'tread carrier');
        if (T.type === 'checker') addLin(carrierL, W, 'nosing stiffener');
        fd.treadLb += W * depth / 144 * spec.psf;
      }
      if (mono) {
        // tread arm: plate under each tread, welded to the tube
        const armL = Math.max(12, W - 6);
        box(P3(F, sc, -armL / 2, zTop - tT - 1), P3(F, sc, armL / 2, zTop - tT - 1), 0.5, 2, 'metal', tagTread);
        addPlate('ARM', 1, { name: `Tread arm PL 1/2 x 3 x ${Math.round(armL)}"`, w: 3, l: armL, t: 0.5 });
        out.counts.monoArms++;
      }
    }
    if (closed) {
      const sh = T.type === 'pan' ? (SHEET[T.gauge] || SHEET['12ga']) : SHEET['10ga'];
      for (let k = 0; k < F.n; k++) {
        if (k === F.n - 1 && !F.endOn) continue; // top riser at a slab edge: by others
        const s = k * F.g, zLo = F.z0 + k * F.r, zHi = F.z0 + (k + 1) * F.r - tT;
        box(P3(F, s + sh.t / 2, tw0, (zLo + zHi) / 2), P3(F, s + sh.t / 2, tw1, (zLo + zHi) / 2), sh.t, Math.max(0.5, zHi - zLo), 'metal', tagTread);
        out.counts.risers++;
        if (T.type !== 'pan') addSheet('sheet-10ga', SHEET['10ga'], W * F.r, 'riser', 'sheet');
        else addSheet(`sheet-${T.gauge}`, sh, W * F.r, 'pan riser', 'sheet');
      }
    }
    fd.planSqft = W * (F.run + F.np) / 144;

    // flight label for the 3D view
    out.dims.push({ mid: P3(F, F.run / 2, 0, nosingZ(F, F.run / 2) + 54), text: `${F.n}R @ ${frac(F.r)}` , el: F.id });
  }

  // =============================================================== LANDINGS
  const steelLandings = layout.landings.filter((x) => x.steel);
  const deckT = (deck) => (deck === 'pan' ? (+T.fill || 1.5) + (SHEET['14ga'].t) : deck === 'grating' ? (GRATING[T.grating]?.h || 1.25) : (FLOOR_PLATE['1/4'].t));
  for (const Ld of steelLandings) {
    const tag = { el: Ld.id, kind: 'landing' };
    const R = Ld.rect, dx = R.x1 - R.x0, dy = R.y1 - R.y0;
    const dT = deckT(LD.deck), fTop = Ld.z - dT;
    out.counts.landings++; out.counts.landingArea += dx * dy / 144;
    const ldd = out.landingData[Ld.id] = { frameTop: fTop, deckLb: 0, concreteLb: 0, area: dx * dy / 144 };
    // perimeter frame (channel toes in)
    const per = [[[R.x0, R.y0], [R.x1, R.y0], [0, 1]], [[R.x1, R.y0], [R.x1, R.y1], [-1, 0]], [[R.x1, R.y1], [R.x0, R.y1], [0, -1]], [[R.x0, R.y1], [R.x0, R.y0], [1, 0]]];
    for (const [a, b, nIn] of per) channelEdge(out, a, b, nIn, fTop, frameSec, tag);
    addLin(frameSec, 2 * (dx + dy), 'landing frame');
    out.cut.push({ mark: `${Ld.id}-F`, el: Ld.id, desc: `${frameSec.name} landing frame`, qty: 2, len: dx, note: 'perimeter' }, { mark: `${Ld.id}-F`, el: Ld.id, desc: `${frameSec.name} landing frame`, qty: 2, len: dy - 2 * (frameSec.w || 0), note: 'perimeter' });
    // joists across the short way
    const spanX = dx <= dy; const span = spanX ? dx : dy, along = spanX ? dy : dx;
    const nJ = Math.max(0, Math.ceil(along / Math.max(12, +LD.joistSpacing || 24)) - 1);
    for (let j = 1; j <= nJ; j++) {
      const t = j / (nJ + 1);
      const a = spanX ? [R.x0 + frameSec.w, R.y0 + dy * t] : [R.x0 + dx * t, R.y0 + frameSec.w];
      const b = spanX ? [R.x1 - frameSec.w, R.y0 + dy * t] : [R.x0 + dx * t, R.y1 - frameSec.w];
      bar(joistSec, [a[0], a[1], fTop - joistSec.d / 2], [b[0], b[1], fTop - joistSec.d / 2], tag);
    }
    if (nJ) { addLin(joistSec, nJ * (span - 2 * frameSec.w), 'landing joist'); out.cut.push({ mark: `${Ld.id}-J`, el: Ld.id, desc: `${joistSec.name} landing joist`, qty: nJ, len: span - 2 * frameSec.w, note: `@ ${frac(along / (nJ + 1))} o.c.` }); }
    // deck
    const mid = (z) => [[(R.x0 + R.x1) / 2, R.y0, z], [(R.x0 + R.x1) / 2, R.y1, z]];
    if (LD.deck === 'pan') {
      const fill = +T.fill || 1.5;
      const [a, b] = mid(Ld.z - fill / 2); box(a, b, dx, fill, 'concrete', tag, null);
      const [a2, b2] = mid(fTop + SHEET['14ga'].t / 2); box(a2, b2, dx, SHEET['14ga'].t, 'metal', tag);
      addSheet('sheet-14ga', SHEET['14ga'], (dx + 2 * fill) * (dy + 2 * fill), 'landing pan', 'sheet');
      const cf = dx * dy * fill / 1728; out.concreteCF += cf; ldd.concreteLb = cf * 150; ldd.deckLb = dx * dy / 144 * SHEET['14ga'].psf;
    } else if (LD.deck === 'grating') {
      const gr = GRATING[T.grating] || GRATING['19W4-1.25x3/16'];
      const nb = Math.floor(dx / 1.1875);
      for (let b = 0; b <= nb; b += 1) box([R.x0 + 0.6 + b * 1.1875, R.y0 + 0.5, Ld.z - gr.h / 2], [R.x0 + 0.6 + b * 1.1875, R.y1 - 0.5, Ld.z - gr.h / 2], gr.t, gr.h, 'grating', tag);
      addPart('gratingPanel', dx * dy / 144);
      ldd.deckLb = dx * dy / 144 * gratingPsf(T.grating); out.gratingLb += ldd.deckLb;
    } else {
      const fp = FLOOR_PLATE['1/4'];
      const [a, b] = mid(Ld.z - fp.t / 2); box(a, b, dx, fp.t, 'checker', tag);
      addSheet('checker-1/4', fp, dx * dy, 'landing deck', 'floorPlate');
      ldd.deckLb = dx * dy / 144 * fp.psf;
    }
    if (T.nosing === 'abrasive' && T.type === 'pan' && LD.deck === 'pan') {
      const arrivals = layout.flights.filter((F) => F.endOn === Ld.id).length;
      addPart('abrasiveNosing', arrivals * W / 12);
    }
    out.dims.push({ mid: [(R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, Ld.z + 60], text: `${Ld.name} · ${frac(Ld.depth)}`, el: Ld.id });

    // ---------------- support ----------------
    const corners = [[R.x0, R.y0], [R.x1, R.y0], [R.x1, R.y1], [R.x0, R.y1]];
    const nearWall = (c) => (layout.walls || []).some((w) => {
      const wd = sub2(w.b, w.a), L = len2(wd), wu = unit2(wd), t = dot2(sub2(c, w.a), wu);
      return t > -2 && t < L + 2 && Math.abs(dot2(sub2(c, w.a), left2(wu))) < 4;
    });
    const sup = LD.support;
    if (sup === 'posts' || sup === 'wall') {
      for (const c of corners) {
        if (sup === 'wall' && nearWall(c)) { addLin(clipL, 8, 'clip'); anchors(2); continue; }
        const inset = (lpostSec.w || 4) / 2 + (frameSec.w || 2);
        const px = c[0] + (c[0] === R.x0 ? inset : -inset), py = c[1] + (c[1] === R.y0 ? inset : -inset);
        // land on the steel landing below this corner, else on the ground
        const below = steelLandings.filter((o) => o !== Ld && o.z < Ld.z - 1 && px >= o.rect.x0 && px <= o.rect.x1 && py >= o.rect.y0 && py <= o.rect.y1).sort((p, q) => q.z - p.z)[0];
        const zBase = below ? below.z : 0;
        const zTop = fTop - frameSec.d;
        if (zTop - zBase < 6) continue;
        bar(lpostSec, [px, py, zBase], [px, py, zTop], tag, [1, 0]);
        addLin(lpostSec, zTop - zBase, 'landing post');
        out.counts.landingPosts++;
        out.cut.push({ mark: `${Ld.id}-P`, el: Ld.id, desc: `${lpostSec.name} landing post`, qty: 1, len: zTop - zBase, note: below ? `on ${below.name}` : 'base plate on slab' });
        if (below) { addPlate('PL6x6x1/2', 1); bolts(4); } else { addPlate('PL8x8x1/2', 1); anchors(4); }
        addPlate('PLcap', 1);
      }
    } else if (sup === 'hangers') {
      addPart('hangerRod', 2); out.counts.hangers += 2;
      const far = Ld.role === 'top' ? corners : corners.filter((c) => dot2(sub2(c, [(R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2]), Ld.uIn) > 0);
      for (const c of far.slice(0, 2)) {
        const p = [c[0] + (c[0] === R.x0 ? 3 : -3), c[1] + (c[1] === R.y0 ? 3 : -3)];
        cyl([p[0], p[1], fTop - frameSec.d], [p[0], p[1], Ld.z + 120], 0.75, 'metal', tag);
      }
    } else { // building structure: clip angles on two edges
      addLin(clipL, 4 * 8, 'clip'); bolts(8);
    }
  }

  // =============================================================== RAILS
  buildRails(out, project, layout, { rpost, topSec, botSec, picketSec, hbarSec, midSec, hrSec, strSec, frameSec, tT, C, W, Wo, bf, mono, deckT: deckT(LD.deck) }, { box, cyl, bar, addLin, addPlate, addPart, anchors, wallAnchors, bolts, P3 });

  // weights for the structure screen
  for (const F of layout.flights) {
    const fd = out.flightData[F.id];
    fd.stringerPlf = weightPerFt(strSec) * (mono ? 1 : 2);
  }
  out.treadThickness = tT;
  void STEEL_LB_PER_IN3;
  return out;
}

/** A horizontal channel along a landing edge: web on the outer face, toes pointing in. */
function channelEdge(out, a, b, nIn, top, S, tag) {
  if (!S) return;
  if (S.shape !== 'chan') {
    const off = (S.w || 2) / 2;
    out.members.push({ g: 'box', mat: 'metal', a: [a[0] + nIn[0] * off, a[1] + nIn[1] * off, top - S.d / 2], b: [b[0] + nIn[0] * off, b[1] + nIn[1] * off, top - S.d / 2], w: S.w, d: S.d, tag });
    return;
  }
  const at = (off, z) => [[a[0] + nIn[0] * off, a[1] + nIn[1] * off, z], [b[0] + nIn[0] * off, b[1] + nIn[1] * off, z]];
  let [p, q] = at(S.tw / 2, top - S.d / 2); out.members.push({ g: 'box', mat: 'metal', a: p, b: q, w: S.tw, d: S.d, tag });
  [p, q] = at(S.w / 2, top - S.tf / 2); out.members.push({ g: 'box', mat: 'metal', a: p, b: q, w: S.w, d: S.tf, tag });
  [p, q] = at(S.w / 2, top - S.d + S.tf / 2); out.members.push({ g: 'box', mat: 'metal', a: p, b: q, w: S.w, d: S.tf, tag });
}

function frac(v) {
  const sixteenths = Math.round(v * 16), w = Math.floor(sixteenths / 16); let f = sixteenths - w * 16;
  if (!f) return `${w}"`;
  let d = 16; while (f % 2 === 0) { f /= 2; d /= 2; }
  return `${w ? `${w} ` : ''}${f}/${d}"`;
}

// =================================================================== RAILS
/**
 * Guards and handrails.
 *  - Guard segments run along open / inner flight sides (raked) and open landing edges
 *    (level), plus the unguarded edges of the floor opening at each upper floor.
 *  - Posts are placed per segment (ends + spacing) and merged where segments meet.
 *  - Handrails follow the code basis: both sides (IBC), one side (IRC), by width (OSHA),
 *    with IBC extensions; wall sides get a wall rail on brackets.
 */
function buildRails(out, project, layout, S, h) {
  const RL = project.rails, C = S.C, W = S.W, Wo = S.Wo;
  const style = RL.style;
  const postW = S.rpost ? S.rpost.w : 1.9, postD = S.rpost ? S.rpost.d : 1.9;
  const Hs = +RL.stairGuardHeight || 42, Hl = +RL.guardHeight || 42, hrH = +RL.hrHeight || 36;
  const hrOD = S.hrSec ? S.hrSec.d : 1.9;
  const topD = S.topSec ? S.topSec.d : 1.9;
  const bottomGap = Math.max(0, +RL.bottomGap || 2);
  const gap = +layout.gap || 0;
  const sideMount = RL.mount === 'side' && !S.mono;
  const innerSide = sideMount && gap >= 2 * postW + 2;
  const posts = []; // { p:[x,y], z0, z1, el, mount }
  const segs = out.railSegs;

  const addPost = (p, z0, z1, el, mount) => {
    const hit = posts.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 2.5 && z0 <= q.z1 + 12 && z1 >= q.z0 - 12);
    if (hit) { hit.z0 = Math.min(hit.z0, z0); hit.z1 = Math.max(hit.z1, z1); return hit; }
    const q = { p, z0, z1, el, mount }; posts.push(q); return q;
  };

  // ---------------- guard segments on flights ----------------
  for (const F of layout.flights) {
    const prof = F.stringer.prof, sec_ = 1 / Math.cos(F.theta);
    for (const side of ['left', 'right']) {
      const type = F.sides[side];
      F.guard = F.guard || {};
      if (type === 'wall') continue;
      if (F.n * F.r <= C.guardTrigger && type === 'open') { F.guard[side] = false; continue; }
      F.guard[side] = true;
      const sg = side === 'left' ? 1 : -1;
      const sm = type === 'inner' ? innerSide : sideMount;
      const lat = sg * (sm ? Wo / 2 + postD / 2 + 0.25 : W / 2 - 2);
      const s0 = 0, s1 = F.run;
      const zBase = (s) => nosingZ(F, s);
      const seg = { el: F.id, kind: 'stair', F, side, lat, s0, s1, H: Hs, mount: sm ? 'side' : 'top',
        a: fpt(F, s0, lat), b: fpt(F, s1, lat), za: zBase(s0), zb: zBase(s1), slope: F.r / F.g,
        bottomAbove: sm && !S.mono ? Math.max(0, (+project.stringer.above || 0) * sec_) + bottomGap : bottomGap };
      segs.push(seg);
      // posts
      const nb = Math.max(1, Math.ceil((s1 - s0) / Math.max(24, +RL.postSpacing || 60) - 1e-9));
      seg.posts = [];
      for (let i = 0; i <= nb; i++) {
        const s = s0 + (s1 - s0) * i / nb;
        const zTopP = zBase(s) + Hs - (S.topSec ? topD / 2 : 0);
        const zBot = sm ? Math.max(F.z0, prof.zt(s) - Math.min(8, prof.dV * 0.7))
          : s >= F.run - 0.01 ? F.z1 : F.z0 + Math.max(1, Math.min(F.t, Math.floor(s / F.g + 1e-6) + 1)) * F.r;
        seg.posts.push(addPost(fpt(F, s, lat), zBot, zTopP, F.id, sm ? 'side' : 'tread'));
      }
    }
  }

  // ---------------- guard segments on landings ----------------
  for (const Ld of layout.landings) {
    if (!Ld.steel && Ld.role === 'floor') continue;
    const fTop = (out.landingData[Ld.id]?.frameTop) ?? Ld.z;
    const all = Ld.edges;
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      if (e.type !== 'open') continue;
      if (e.t1 - e.t0 <= (C.sphere || 4) && !(e.cornerA && e.cornerB)) continue; // a sliver a 4" sphere can't pass
      // the well between switchback flights: guard only if a 4" sphere passes
      const inWell = !e.cornerA && !e.cornerB && all[(i + all.length - 1) % all.length].type === 'flight' && all[(i + 1) % all.length].type === 'flight';
      if (inWell && e.t1 - e.t0 <= (C.sphere || 4)) continue;
      const sm = inWell ? innerSide : sideMount;
      const off = sm ? postD / 2 + 0.25 : -(2 + (S.frameSec?.w || 2));
      const prev = all[(i + all.length - 1) % all.length], next = all[(i + 1) % all.length];
      const extA = e.cornerA && ['open', 'wall'].includes(prev.type) ? off : 0;
      const extB = e.cornerB && ['open', 'wall'].includes(next.type) ? off : 0;
      const a = add2(add2(e.a, e.out, off), e.eu, -extA), b = add2(add2(e.b, e.out, off), e.eu, extB);
      const L = len2(sub2(b, a)); if (L < 1) continue;
      const seg = { el: Ld.id, kind: 'level', a, b, za: Ld.z, zb: Ld.z, H: Hl, mount: sm ? 'side' : 'top', slope: 0, bottomAbove: bottomGap };
      segs.push(seg);
      const nb = Math.max(1, Math.ceil(L / Math.max(24, +RL.postSpacing || 60) - 1e-9));
      seg.posts = [];
      for (let k = 0; k <= nb; k++) {
        const p = add2(a, unit2(sub2(b, a)), L * k / nb);
        seg.posts.push(addPost(p, sm ? fTop - 6 : Ld.z, Ld.z + Hl - topD / 2, Ld.id, sm ? 'side' : 'deck'));
      }
    }
  }

  // ---------------- guards at the floor opening ----------------
  const O = layout.opening;
  if (O && RL.openingGuard !== false) {
    const levels = layout.context.filter((c) => c.ghost && c.mat === 'concrete').map((c) => c.level);
    const floors = [...new Set(levels)].filter((z) => z > 0 && (layout.topOpen === 'opening' || Math.abs(z - layout.totalRise) > 1));
    const corners = [[O.x0, O.y0], [O.x1, O.y0], [O.x1, O.y1], [O.x0, O.y1]];
    const outs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const zf of floors) {
      for (let e = 0; e < 4; e++) {
        const a = corners[e], b = corners[(e + 1) % 4], eu = unit2(sub2(b, a)), L = len2(sub2(b, a)), out_ = outs[e];
        const covered = [];
        const cover = (p, q) => {
          const d = unit2(sub2(q, p)); if (Math.abs(Math.abs(dot2(d, eu)) - 1) > 1e-3) return;
          if (Math.abs(dot2(sub2(p, a), out_)) > 9) return;
          const t0 = dot2(sub2(p, a), eu), t1 = dot2(sub2(q, a), eu);
          covered.push([Math.min(t0, t1) - 1, Math.max(t0, t1) + 1]);
        };
        for (const F of layout.flights) {
          if (!(F.z1 > zf - layout.H - 0.5 && F.z0 < zf + layout.H - 0.5)) continue;
          for (const sg of [1, -1]) cover(fpt(F, -F.np, sg * Wo / 2), fpt(F, F.run, sg * Wo / 2));
          if (Math.abs(F.z1 - zf) < 1) cover(fpt(F, F.run, -Wo / 2), fpt(F, F.run, Wo / 2));
          if (Math.abs(F.z0 - zf) < 1) cover(fpt(F, 0, -Wo / 2), fpt(F, 0, Wo / 2));
        }
        for (const Ld of layout.landings) {
          if (Math.abs(Ld.z - zf) > layout.H * 0.75) continue;
          const R = Ld.rect;
          cover([R.x0, R.y0], [R.x1, R.y0]); cover([R.x1, R.y0], [R.x1, R.y1]); cover([R.x1, R.y1], [R.x0, R.y1]); cover([R.x0, R.y1], [R.x0, R.y0]);
        }
        for (const w of layout.walls || []) cover(w.a, w.b);
        // free intervals
        covered.sort((p, q) => p[0] - q[0]);
        let t = 0; const free = [];
        for (const [c0, c1] of covered) { if (c0 > t + 6) free.push([t, c0]); t = Math.max(t, c1); }
        if (L - t > 6) free.push([t, L]);
        for (const [t0, t1] of free) {
          const inset = 3; // posts set back on the floor
          const p0 = add2(add2(a, eu, t0), out_, inset), p1 = add2(add2(a, eu, t1), out_, inset);
          const seg = { el: 'opening', kind: 'level', a: p0, b: p1, za: zf, zb: zf, H: Hl, mount: 'slab', slope: 0, bottomAbove: bottomGap, opening: true };
          segs.push(seg);
          const Ls = len2(sub2(p1, p0)), nb = Math.max(1, Math.ceil(Ls / Math.max(24, +RL.postSpacing || 60) - 1e-9));
          seg.posts = [];
          for (let k = 0; k <= nb; k++) seg.posts.push(addPost(add2(p0, unit2(sub2(p1, p0)), Ls * k / nb), zf, zf + Hl - topD / 2, 'opening', 'slab'));
        }
      }
    }
  }

  // ---------------- draw + count guards ----------------
  const zOn = (seg, t) => seg.za + (seg.zb - seg.za) * t; // base line (nosing / deck) at fraction t
  for (const seg of segs) {
    const tag = { el: seg.el, kind: 'rail' };
    const L = len2(sub2(seg.b, seg.a)), slopeLen = Math.hypot(L, seg.zb - seg.za), dir = unit2(sub2(seg.b, seg.a));
    const at = (t, dz) => [seg.a[0] + (seg.b[0] - seg.a[0]) * t, seg.a[1] + (seg.b[1] - seg.a[1]) * t, zOn(seg, t) + dz];
    if (seg.kind === 'stair') out.lf.guardStair += slopeLen; else out.lf.guardLevel += slopeLen;
    // rails
    if (S.topSec) { h.bar(S.topSec, at(0, seg.H - topD / 2), at(1, seg.H - topD / 2), tag); h.addLin(S.topSec, slopeLen, 'top rail'); }
    const botZ = seg.bottomAbove + (S.botSec ? S.botSec.d / 2 : 0);
    if (S.botSec) { h.bar(S.botSec, at(0, botZ), at(1, botZ), tag); h.addLin(S.botSec, slopeLen, 'bottom rail'); }
    if (S.midSec) { h.bar(S.midSec, at(0, seg.H / 2), at(1, seg.H / 2), tag); h.addLin(S.midSec, slopeLen, 'mid rail'); }
    const infBot = seg.bottomAbove + (S.botSec ? S.botSec.d : 0), infTop = seg.H - topD;
    seg.openings = {};
    // infill per bay
    const ps = seg.posts;
    for (let i = 0; i < ps.length - 1; i++) {
      const t0 = i / (ps.length - 1), t1 = (i + 1) / (ps.length - 1);
      const bayL = L * (t1 - t0), clear = bayL - postW;
      if (style === 'picket' && S.picketSec && clear > 0) {
        const pw = S.picketSec.w, g = Math.max(1, +RL.gap || 3.875);
        const k = Math.max(0, Math.ceil((clear - g) / (g + pw) - 1e-9));
        const realGap = (clear - k * pw) / (k + 1);
        seg.openings.picket = Math.max(seg.openings.picket || 0, realGap);
        const len = infTop - infBot;
        for (let j = 1; j <= k; j++) {
          const t = t0 + (t1 - t0) * (postW / 2 + j * realGap + (j - 0.5) * pw) / bayL;
          h.bar(S.picketSec, at(t, infBot), at(t, infTop), tag, dir);
        }
        out.counts.pickets += k; h.addLin(S.picketSec, k * len, 'picket');
      } else if (style === 'horizontal' && S.hbarSec) {
        const g = Math.max(1, +RL.gap || 3.875), bd = S.hbarSec.d;
        const span = (infTop - infBot) * Math.cos(Math.atan(seg.slope)); // perpendicular clear
        const k = Math.max(0, Math.ceil((span - g) / (g + bd) - 1e-9));
        const realGap = (span - k * bd) / (k + 1);
        seg.openings.hbar = realGap;
        const vstep = (infTop - infBot) / (k + 1);
        seg.lowest = infBot + vstep - bd / 2;
        for (let j = 1; j <= k; j++) h.bar(S.hbarSec, at(t0 + 0.002, infBot + vstep * j), at(t1 - 0.002, infBot + vstep * j), tag);
        h.addLin(S.hbarSec, k * (slopeLen * (t1 - t0) - postW), 'horizontal bar');
      } else if (style === 'cable') {
        const g = 3, k = Math.max(1, Math.ceil((infTop - infBot - g) / g));
        seg.openings.cable = (infTop - infBot) / (k + 1);
        seg.lowest = infBot + seg.openings.cable;
        for (let j = 1; j <= k; j++) out.members.push({ g: 'cyl', mat: 'cable', a: at(t0, infBot + (infTop - infBot) * j / (k + 1)), b: at(t1, infBot + (infTop - infBot) * j / (k + 1)), w: 0.18, d: 0.18, tag });
        if (i === 0) { h.addPart('cable', k * slopeLen / 12); h.addPart('cableEnd', k); }
      } else if (style === 'mesh') {
        const zb0 = infBot, zt0 = infTop;
        out.panels.push({ pts: [at(t0 + postW / 2 / L, zb0), at(t1 - postW / 2 / L, zb0), at(t1 - postW / 2 / L, zt0), at(t0 + postW / 2 / L, zt0)], th: 0.25, mat: 'mesh', tag });
        h.addPart('meshPanel', clear * (zt0 - zb0) / 144 * Math.hypot(1, seg.slope));
        seg.openings.mesh = 2;
      } else if (style === 'rails') {
        seg.openings.rails = (seg.H / 2 - (S.midSec ? S.midSec.d / 2 : 0)) * Math.cos(Math.atan(seg.slope));
      }
    }
    seg.bottomOpening = seg.lowest ?? seg.bottomAbove; // clear from walking line (or stringer top) to the lowest guard element
  }

  // ---------------- posts ----------------
  for (const q of posts) {
    h.bar(S.rpost, [q.p[0], q.p[1], q.z0], [q.p[0], q.p[1], q.z1], { el: q.el, kind: 'rail' }, [1, 0]);
    h.addLin(S.rpost, q.z1 - q.z0, 'rail post');
    out.counts.railPosts++;
    if (q.mount === 'side') { h.addPlate('PL4x8x3/8', 1); h.bolts(2); }
    else if (q.mount === 'slab') { h.addPlate('PL4x4x3/8', 1); h.anchors(4); }
    // tread / deck mounted posts are welded
  }
  out.posts = posts;

  // ---------------- handrails ----------------
  const rule = RL.hrSides === 'code' ? C.hrRule : RL.hrSides; // both | one | osha | none
  const roundOK = (s) => s && isRound(s) && s.d >= C.hrGripMin - 1e-6 && s.d <= C.hrGripMax + 1e-6;
  const topServes = roundOK(S.topSec) && Hs >= C.hrMin && Hs <= C.hrMax;
  for (const F of layout.flights) {
    const need = F.n >= (C.short === 'IRC' ? 4 : 2) || C.short !== 'IRC';
    let sides = [];
    if (rule === 'none' || !need) sides = [];
    else if (rule === 'both') sides = ['left', 'right'];
    else if (rule === 'osha') sides = W >= 44 ? ['left', 'right'] : [F.sides.right === 'wall' ? 'right' : F.sides.left === 'wall' ? 'left' : 'right'];
    else sides = [F.sides.left === 'wall' ? 'left' : F.sides.right === 'wall' ? 'right' : 'right'];
    out.hr[F.id] = {};
    for (const side of sides) {
      const sg = side === 'left' ? 1 : -1, type = F.sides[side];
      const rec = { side, type };
      if (type === 'wall') {
        if (!RL.wallRails) { rec.kind = 'missing'; out.hr[F.id][side] = rec; continue; }
        const wallLat = Wo / 2 + 1;
        rec.lat = sg * (wallLat - C.hrWallClear - hrOD / 2);
        rec.kind = 'wall';
      } else if (F.guard?.[side] && topServes) { rec.kind = 'guardTop'; rec.lat = null; out.hr[F.id][side] = rec; continue; }
      else {
        const guardLat = F.guard?.[side] ? (sideMount || (type === 'inner' && innerSide) ? Wo / 2 + postD / 2 + 0.25 : W / 2 - 2) : Wo / 2 + postD / 2 + 0.25;
        rec.lat = sg * (guardLat - postD / 2 - 2.25 - hrOD / 2);
        rec.kind = F.guard?.[side] ? 'onGuard' : 'onPosts';
      }
      rec.projection = W / 2 - (Math.abs(rec.lat) - hrOD / 2); // into the clear width from the stringer face
      const ext = C.hrExtensions && RL.extensions !== false && type !== 'inner';
      const s0 = ext ? -F.g : 0, s1 = F.run;
      const tag = { el: F.id, kind: 'rail' };
      const zc = (s) => nosingZ(F, s) + hrH - hrOD / 2;
      h.bar(S.hrSec, h.P3(F, s0, rec.lat, zc(s0)), h.P3(F, s1, rec.lat, zc(s1)), tag);
      let len = Math.hypot(s1 - s0, zc(s1) - zc(s0));
      if (ext) { h.bar(S.hrSec, h.P3(F, s1, rec.lat, zc(s1)), h.P3(F, s1 + 12, rec.lat, zc(s1)), tag); len += 12; out.counts.extensions += 2; }
      if (type === 'inner' && F.endOn) { // continuous across the switchback well
        const G = layout.flights.find((x) => x.startOn === F.endOn && x !== F);
        if (G) {
          const p = h.P3(F, s1, rec.lat, zc(s1)), latG = (G.sides.left === 'inner' ? 1 : -1) * Math.abs(rec.lat), q = h.P3(G, 0, latG, 0);
          h.bar(S.hrSec, p, [q[0], q[1], p[2]], tag); len += Math.hypot(q[0] - p[0], q[1] - p[1]);
        }
      }
      rec.len = len;
      h.addLin(S.hrSec, len, rec.kind === 'wall' ? 'wall rail' : 'handrail');
      if (rec.kind === 'wall') {
        out.lf.wallRail += len;
        const nbk = Math.max(2, Math.ceil(len / Math.max(24, +RL.bracketSpacing || 48)) + 1);
        h.addPart('wallBracket', nbk); out.counts.wallBrackets += nbk; h.wallAnchors(nbk * 2);
        for (let b = 0; b < nbk; b++) { const s = s0 + 3 + (s1 - s0 - 6) * b / (nbk - 1); const p = h.P3(F, s, rec.lat, zc(s) - hrOD / 2 - 1.5); const q = h.P3(F, s, sg * (Wo / 2 + 1), zc(s) - hrOD / 2 - 1.5); h.box(p, q, 0.4, 0.75, 'metal', tag); }
        h.addPart('railReturn', 2);
      } else {
        out.lf.handrail += len;
        const nbk = Math.max(2, Math.ceil((s1 - s0) / Math.max(24, +RL.postSpacing || 60)) + 1);
        h.addPart('postBracket', nbk); out.counts.postBrackets += nbk;
        h.addPart(type === 'inner' ? 'railEndCap' : 'railReturn', 2);
      }
      out.hr[F.id][side] = rec;
    }
  }
}
