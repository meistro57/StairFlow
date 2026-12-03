// filename: js/codecheck.js
// Screening checks against the selected code basis. This is an estimator's sanity
// pass, NOT an engineering design: connections, anchorage, supporting structure,
// vibration and torsion are not checked. Confirm with the AHJ and the engineer of record.

import { codeBasis, fpt, nosingZ } from './stair.js';
import { Sx, IxOf, screenable, isRound, weightPerFt, E_KSI } from './data/sections.js';
import { inch, ftIn } from './util.js';

export { codeBasis };

export function codeCheck(project, lib, layout, model) {
  const C = codeBasis(project), L = project.layout, RL = project.rails, T = project.treads;
  const out = [];
  const add = (level, title, detail = '', group = 'Risers & treads') => out.push({ level, title, detail, group });
  const F0 = layout.flights[0];
  if (!F0) { add('info', 'No flights yet', 'Set the floor-to-floor height to start.'); return out; }
  const r = layout.r, g = layout.g, np = layout.np, W = layout.W;
  const angle = Math.atan2(r, g) * 180 / Math.PI;
  const notPublic = !!project.code.notPublic;

  // ---------------- risers & treads ----------------
  if (r > C.riserMax + 1e-6) add('fail', `Riser over ${inch(C.riserMax)}`, `${layout.n} risers at ${inch(r)} — add a riser.`);
  else if (C.riserMin && r < C.riserMin - 1e-6) add('fail', `Riser under ${inch(C.riserMin)}`, `${layout.n} risers at ${inch(r)} — remove a riser.`);
  else add('ok', 'Riser height', `${layout.n} risers at ${inch(r)} (${C.riserMin ? `${inch(C.riserMin)}–` : 'max '}${inch(C.riserMax)}). Uniform in every flight.`);
  if (g < C.treadMin - 1e-6) add('fail', `Tread under ${inch(C.treadMin)}`, `${inch(g)} nosing to nosing.`);
  else add('ok', 'Tread depth', `${inch(g)} nosing to nosing (min ${inch(C.treadMin)}).`);
  const closed = T.type === 'pan' || T.risers === 'closed';
  if (np > C.nosingMax + 1e-6) add('fail', 'Nosing projection too long', `${inch(np)} — max ${inch(C.nosingMax)}.`);
  else if (C.short === 'IRC' && closed && g < 11 && np < C.nosingMin - 1e-6) add('fail', 'Nosing projection required', `Treads under 11" with solid risers need a ${inch(C.nosingMin)}–${inch(C.nosingMax)} nosing.`);
  else if (np > 0) add('ok', 'Nosing projection', `${inch(np)}${C.nosingMax < 90 ? ` (max ${inch(C.nosingMax)})` : ''}.`);
  if (!closed) {
    const open = r - (model.treadThickness || 1);
    const lim = C.openRiserSphere;
    if (!lim) add('ok', 'Open risers', `${inch(open)} between treads — permitted for industrial stairs.`);
    else if (open > lim + 1e-6 && !(C.short === 'IRC' && layout.totalRise <= 30)) {
      if (C.short === 'IBC' && notPublic) add('warn', 'Open risers', `${inch(open)} between treads. Allowed only where the stair is not part of an accessible means of egress (IBC 1011.5.5.3); otherwise add riser bars or close the risers.`);
      else add('fail', 'Open risers pass a 4" sphere', `${inch(open)} between treads. Add riser bars / kick plates, close the risers, or mark the stair as not open to the public.`);
    } else add('ok', 'Open risers', `${inch(open)} between treads (≤ ${inch(lim)}).`);
  }
  if (C.angleMin || C.angleMax < 90) {
    if (angle < C.angleMin - 1e-6 || angle > C.angleMax + 1e-6) add('fail', `Stair angle ${angle.toFixed(1)}°`, `Standard stairs ${C.angleMin}°–${C.angleMax}°.`);
    else add('ok', 'Stair angle', `${angle.toFixed(1)}° (${C.angleMin}°–${C.angleMax}°).`);
  }
  const rule = 2 * r + g;
  add(rule >= 24 && rule <= 25.5 ? 'info' : 'warn', `Comfort: 2R + T = ${rule.toFixed(2)}"`, `Rule of thumb 24"–25". Angle ${angle.toFixed(1)}°. Not a code requirement.`);

  // ---------------- width, headroom, flights ----------------
  const grpW = 'Width & headroom';
  const wReq = C.short === 'IBC' && project.code.smallOcc ? C.widthMinSmall : C.widthMin;
  // handrails may project up to 4-1/2" into the required width
  let lost = 0;
  for (const F of layout.flights) for (const rec of Object.values(model.hr[F.id] || {})) if (rec.projection != null) lost = Math.max(lost, Math.max(0, rec.projection - 4.5));
  const clear = W - 2 * lost;
  if (clear < wReq - 1e-6) add('fail', `Stair width under ${inch(wReq)}`, `${inch(W)} between stringers${lost ? `, ${inch(clear)} clear after handrail projection` : ''}.`, grpW);
  else add('ok', 'Stair width', `${inch(W)} between stringers (min ${inch(wReq)}${C.short === 'IBC' ? project.code.smallOcc ? ', occupant load under 50' : ', 50+ occupants' : ''}).`, grpW);
  for (const F of layout.flights) {
    if (C.flightRiseMax && F.n * r > C.flightRiseMax + 1e-6) add('fail', 'Flight rise too high', `${F.name}: ${ftIn(F.n * r)} of rise — max ${ftIn(C.flightRiseMax)} between landings. Use a landing layout.`, grpW);
  }
  if (C.flightRiseMax && !layout.flights.some((F) => F.n * r > C.flightRiseMax + 1e-6)) add('ok', 'Rise per flight', `Max ${ftIn(Math.max(...layout.flights.map((F) => F.n * r)))} (limit ${ftIn(C.flightRiseMax)}).`, grpW);
  const hd = headroom(layout, model);
  if (hd.min == null) add('info', 'Headroom', 'Nothing overhead.', grpW);
  else if (hd.min < C.headroom - 0.01) add('fail', `Headroom ${inch(hd.min)}`, `${hd.where}: under ${hd.what}. Need ${ftIn(C.headroom)} from the nosing line.${layout.reqOpening != null ? ` Floor opening must be at least ${ftIn(Math.ceil(layout.reqOpening))} long.` : ''}`, grpW);
  else add('ok', 'Headroom', `Least clear ${ftIn(hd.min)} (${hd.where}, under ${hd.what}); min ${ftIn(C.headroom)}.`, grpW);
  if (layout.reqOpening != null && layout.opening) add('info', 'Floor opening', `${ftIn(layout.opening.len)} long measured back from the top riser; at least ${ftIn(Math.ceil(layout.reqOpening))} for headroom with a ${inch(layout.slabT)} slab.`, grpW);

  // ---------------- landings ----------------
  const grpL = 'Landings';
  for (const Ld of layout.landings) {
    if (Ld.role === 'top') continue;
    const straight = Ld.kind === 'straight';
    let need = Math.max(C.landingDepthMin || 0, C.landingDepthToWidth ? W : 0);
    if (straight && C.landingDepthStraightCap) need = Math.min(need, C.landingDepthStraightCap);
    if (C.short === 'OSHA') need = Math.max(30, W);
    const have = Ld.kind.startsWith('u') ? Ld.depth : Ld.depth;
    if (have < need - 1e-6) add('fail', `${Ld.name} too shallow`, `${inch(have)} in the direction of travel; need ${inch(need)}.`, grpL);
    else add('ok', Ld.name, `${ftIn(have)} deep × ${ftIn(Ld.width)} wide (min depth ${inch(need)}).`, grpL);
  }
  if (!layout.landings.length) add('info', 'No intermediate landings', layout.flights.length === 1 ? 'Single flight, floor to floor.' : '', grpL);

  // ---------------- handrails ----------------
  const grpH = 'Handrails';
  const hrSec = lib.sections.find((s) => s.key === RL.handrail);
  const ruleTxt = { both: 'both sides (IBC 1011.11)', one: 'at least one side, 4+ risers (IRC R311.7.8)', osha: W >= 44 ? 'both sides, 44"+ wide (OSHA 1910.28)' : 'at least one side (OSHA 1910.28)' }[C.hrRule];
  let missing = [];
  for (const F of layout.flights) {
    const recs = model.hr[F.id] || {};
    const need = C.hrRule === 'both' || (C.hrRule === 'osha' && W >= 44) ? 2 : (C.short === 'IRC' && F.n < 4 ? 0 : 1);
    const have = Object.values(recs).filter((x) => x.kind !== 'missing').length;
    if (have < need) missing.push(`${F.name} (${have} of ${need})`);
  }
  if (RL.hrSides === 'none' && missing.length) add('fail', 'Handrails turned off', `Code needs handrails on ${ruleTxt}.`, grpH);
  else if (missing.length) add('fail', 'Handrail missing', `${missing.join('; ')} — required on ${ruleTxt}. Turn wall rails on or change the handrail sides.`, grpH);
  else add('ok', 'Handrails provided', `On ${ruleTxt}.`, grpH);
  if (C.short === 'OSHA' && W > 88) add('warn', 'Intermediate handrail', 'Stairs over 88" wide need an intermediate handrail (OSHA 1910.28). Not modeled.', grpH);
  const hrH = +RL.hrHeight;
  if (hrH < C.hrMin || hrH > C.hrMax) add('fail', 'Handrail height out of range', `${inch(hrH)} — must be ${inch(C.hrMin)}–${inch(C.hrMax)} above the nosings.`, grpH);
  else add('ok', 'Handrail height', `${inch(hrH)} above nosings (${inch(C.hrMin)}–${inch(C.hrMax)}).`, grpH);
  if (hrSec) {
    if (isRound(hrSec) && (hrSec.d < C.hrGripMin - 1e-6 || hrSec.d > C.hrGripMax + 1e-6)) add('fail', 'Handrail grip size', `${hrSec.name}: ${hrSec.d}" OD; circular rails ${C.hrGripMin}"–${C.hrGripMax}".`, grpH);
    else if (!isRound(hrSec)) add('warn', 'Non-circular handrail', 'Check perimeter 4"–6-1/4" and cross-section ≤ 2-1/4".', grpH);
    else add('ok', 'Handrail grip', `${hrSec.name}.`, grpH);
  }
  if (C.hrExtensions) {
    if (RL.extensions === false) add('fail', 'Handrail extensions off', '12" level at the top, one tread depth beyond the bottom riser (IBC 1014.6). Inside rails of switchbacks run continuous instead.', grpH);
    else add('ok', 'Handrail extensions', '12" at the top, one tread at the bottom; inside switchback rail continuous.', grpH);
  }
  if (lost > 0) add('warn', 'Handrail projection', `Handrails project ${inch(lost + 4.5)} into the stair — over 4-1/2"; clear width reduced to ${inch(clear)}.`, grpH);

  // ---------------- guards ----------------
  const grpG = 'Guards';
  const segs = model.railSegs || [];
  if (!segs.length) add('info', 'No guards', layout.flights.every((F) => Object.values(F.sides).every((s) => s === 'wall')) ? 'Both sides are walls.' : 'Open sides are under 30" high.', grpG);
  else {
    const Hs = +RL.stairGuardHeight, Hl = +RL.guardHeight;
    const lowS = segs.some((s) => s.kind === 'stair') && Hs < C.stairGuardHeight - 0.01, lowL = segs.some((s) => s.kind === 'level') && Hl < C.guardHeight - 0.01;
    if (lowS || lowL) add('fail', 'Guard height too low', `${lowS ? `Stairs ${inch(Hs)} (min ${inch(C.stairGuardHeight)})` : ''}${lowS && lowL ? '; ' : ''}${lowL ? `landings ${inch(Hl)} (min ${inch(C.guardHeight)})` : ''}.`, grpG);
    else add('ok', 'Guard height', `Stairs ${inch(Hs)} from nosings, landings ${inch(Hl)}.`, grpG);
    // openings
    const style = RL.style;
    const lim = notPublic || C.short === 'OSHA' ? C.industrialSphere : (C.short === 'IRC' ? (C.stairSphere || 4.375) : C.sphere);
    let worst = 0;
    for (const s of segs) for (const v of Object.values(s.openings || {})) worst = Math.max(worst, v);
    const name = { picket: 'picket clear space', horizontal: 'bar clear space', cable: 'cable spacing (deflects under load)', mesh: 'mesh opening', rails: 'opening between rails' }[style];
    if (style === 'rails' && C.short === 'OSHA') add('ok', 'Top + mid rail', `Midrail midway between the top rail and the walking surface (OSHA 1910.29); ${inch(worst)} openings.`, grpG);
    else if (style === 'rails' && !notPublic) add('fail', 'Top + mid rail guard in a public stair', `${inch(worst)} openings. Allowed only where not open to the public (IBC 1015.4 exc. 4: Group F, H, S, I-3). Tick "not open to the public" in Project, or pick pickets.`, grpG);
    else if (worst > lim + 1e-6) add('fail', 'Guard openings too wide', `${name}: ${inch(worst)} vs ${inch(lim)} sphere.`, grpG);
    else if (worst) add(style === 'cable' ? 'warn' : 'ok', 'Guard openings', `${name}: ${inch(worst)} (≤ ${inch(lim)}).${style === 'cable' ? ' Cable deflects under load — confirm the spacing and tension with the cable maker.' : ''}`, grpG);
    if (style !== 'rails' && C.short !== 'OSHA') {
      const bot = Math.max(...segs.map((s) => s.bottomOpening || 0));
      const sm = RL.mount === 'side' && project.stringer.type !== 'mono';
      if (sm) {
        const sec_ = 1 / Math.cos(Math.atan2(r, g));
        const gapStr = Math.max(...segs.filter((s) => s.kind === 'stair').map((s) => (s.bottomOpening || 0) - Math.max(0, +project.stringer.above || 0) * sec_), 0);
        if (gapStr > C.sphere + 1e-6) add('fail', 'Gap above the stringer', `${inch(gapStr)} between stringer top and the bottom rail.`, grpG);
        else add('ok', 'Bottom of guard', `Side-mounted; stringer top closes the riser / tread triangle, ${inch(gapStr)} gap to the bottom rail.`, grpG);
      } else {
        const tri = (g + r - Math.hypot(g, r)) * (1 + bot / r);
        if (tri > C.triangle + 1e-6) add('fail', 'Riser / tread / bottom rail triangle', `${inch(tri)} sphere passes; limit ${inch(C.triangle)}. Lower the bottom rail.`, grpG);
        else add('ok', 'Riser / tread / bottom rail triangle', `${inch(tri)} (≤ ${inch(C.triangle)}).`, grpG);
      }
    }
  }

  // ---------------- structure (screening) ----------------
  const grpS = 'Structure (screening)';
  const st = project.stringer, sec = lib.sections.find((s) => s.key === st.section);
  const LL = C.liveLoadPsf;
  if (sec && screenable(sec)) {
    let worstU = 0, worstD = 0, wF = null;
    for (const F of layout.flights) {
      const fd = model.flightData[F.id] || {};
      const spanFt = (F.run + 8) / 12; // horizontal projection + bearing
      const areaSf = W * (F.run + F.np) / 144;
      const dlPsf = ((fd.treadLb || 0) + (fd.concreteLb || 0)) / Math.max(1, areaSf);
      const nStr = st.type === 'mono' ? 1 : 2;
      const trib = W / 12 / nStr; // ft of width per stringer
      const selfPlf = weightPerFt(sec) / Math.cos(F.theta);
      const w = (LL + dlPsf) * trib + selfPlf + 15 / nStr; // + rails allowance
      const M = w * spanFt * spanFt / 8; // ft-lb
      const fb = M * 12 / 1000 / Sx(sec); // ksi
      const Fb = 0.6 * (sec.fy || 36);
      const u = fb / Fb;
      const I = IxOf(sec);
      const wLL = LL * trib / 12; // lb/in
      const Lin = spanFt * 12;
      const defl = I > 0 ? 5 * wLL * Lin ** 4 / (384 * E_KSI * 1000 * I) : Infinity;
      const dRatio = defl / (Lin / 360);
      if (u > worstU || dRatio > worstD) wF = { F, u, fb, Fb, defl, Lin, spanFt };
      worstU = Math.max(worstU, u); worstD = Math.max(worstD, dRatio);
    }
    if (wF) {
      const lvl = worstU > 1 || worstD > 1 ? 'fail' : worstU > 0.85 ? 'warn' : 'ok';
      add(lvl, `Stringer ${sec.name}`, `${wF.F.name}: ${ftIn(wF.spanFt * 12)} horizontal span, ${LL} psf live + dead. Bending ${(worstU * 100).toFixed(0)}% of 0.6Fy; live-load deflection ${(worstD * 100).toFixed(0)}% of L/360.${st.type === 'mono' ? ' Torsion from one-sided loading is NOT checked.' : ''}`, grpS);
    }
  } else if (sec) add('info', `Stringer ${sec.name}`, 'Not screened (no reliable section modulus).', grpS);
  // stringer depth vs tread build-up (channel / plate)
  if (sec && st.type !== 'mono') {
    const cos = Math.cos(Math.atan2(r, g));
    const need = (r + (model.treadThickness || 1)) * cos + (+st.above || 0) + 1;
    if (sec.d < need - 1e-6) add('warn', 'Stringer depth', `${sec.name} is ${inch(sec.d)} deep; the tread at its back corner needs about ${inch(need)} (riser + tread + ${inch(+st.above || 0)} above nosings + 1" below).`, grpS);
    else add('ok', 'Stringer depth', `${inch(sec.d)} deep; about ${inch(need)} needed to hold the treads.`, grpS);
  }
  // landing frame edge beam
  const fr = lib.sections.find((s) => s.key === project.landing.frame);
  const steelL = layout.landings.filter((x) => x.steel);
  if (fr && screenable(fr) && steelL.length) {
    let worst = 0, who = null;
    for (const Ld of steelL) {
      const R = Ld.rect, span = Math.max(R.x1 - R.x0, R.y1 - R.y0) / 12, trib = Math.min(R.x1 - R.x0, R.y1 - R.y0) / 12 / 2;
      const d = model.landingData[Ld.id] || {};
      const dl = ((d.deckLb || 0) + (d.concreteLb || 0)) / Math.max(1, d.area || 1);
      const w = (LL + dl) * trib + weightPerFt(fr);
      const fb = w * span * span / 8 * 12 / 1000 / Sx(fr), u = fb / (0.6 * (fr.fy || 36));
      if (u > worst) { worst = u; who = { Ld, span }; }
    }
    if (who) add(worst > 1 ? 'fail' : worst > 0.85 ? 'warn' : 'ok', `Landing frame ${fr.name}`, `${who.Ld.name}: long edge ${ftIn(who.span * 12)}, uniform load only — ${(worst * 100).toFixed(0)}% of 0.6Fy. Stringer reactions on the header are NOT included.`, grpS);
  }
  add('info', 'Not an engineered design', `Screening only: ${LL} psf live load on the horizontal projection, simple spans. Connections, anchorage, supports, vibration and concentrated loads (${C.concLb} lb) are not checked. Confirm with the engineer of record / delegated design.`, grpS);

  // ---------------- model notes ----------------
  for (const m of model.missing || []) add('warn', `Missing ${m.role.toLowerCase()} size`, `"${m.key}" is not in the library${m.used ? `; priced as ${m.used}` : ''}.`, 'Model');
  return out;
}

/** Least vertical clearance from the nosing line / landings to anything overhead. */
export function headroom(layout, model) {
  const obst = [];
  for (const G of layout.flights) {
    const tT = model.treadThickness || 1;
    obst.push({ what: G.name, under: (x, y) => {
      const d = [x - G.O[0], y - G.O[1]];
      const s = d[0] * G.u[0] + d[1] * G.u[1], lat = d[0] * G.v[0] + d[1] * G.v[1];
      if (s < -G.np || s > G.run || Math.abs(lat) > G.Wo / 2) return null;
      const prof = G.stringer?.prof;
      const zTread = nosingZ(G, s) - G.r - tT;
      const zStr = prof ? prof.zb(s) : zTread;
      return Math.min(zTread, zStr);
    } });
  }
  for (const Ld of layout.landings) {
    const depth = Ld.steel ? (model.landingData[Ld.id] ? Ld.z - model.landingData[Ld.id].frameTop + 12 : 12) : (layout.slabT || 8);
    obst.push({ what: Ld.name, under: (x, y) => (x >= Ld.rect.x0 && x <= Ld.rect.x1 && y >= Ld.rect.y0 && y <= Ld.rect.y1 ? Ld.z - depth : null) });
  }
  for (const c of layout.context) {
    if (!c.ghost || c.mat !== 'concrete') continue;
    obst.push({ what: 'the floor slab', under: (x, y) => (x > c.x0 + 0.01 && x < c.x1 - 0.01 && y > c.y0 + 0.01 && y < c.y1 - 0.01 ? c.z0 : null) });
  }
  let best = null;
  for (const F of layout.flights) {
    for (let s = 0; s <= F.run + 0.01; s += 3) {
      for (const lat of [0, F.W / 2 - 3, -(F.W / 2 - 3)]) {
        const p = fpt(F, s, lat), z = nosingZ(F, s);
        for (const o of obst) {
          if (o.what === F.name) continue;
          const zu = o.under(p[0], p[1]);
          if (zu == null || zu <= z + 1) continue;
          const c = zu - z;
          if (best == null || c < best.min) best = { min: c, where: `${F.name}, ${ftIn(s)} up the run`, what: o.what };
        }
      }
    }
  }
  for (const Ld of layout.landings) {
    if (!Ld.steel && Ld.role === 'floor') continue;
    const cx = (Ld.rect.x0 + Ld.rect.x1) / 2, cy = (Ld.rect.y0 + Ld.rect.y1) / 2;
    for (const o of obst) {
      if (o.what === Ld.name) continue;
      const zu = o.under(cx, cy); if (zu == null || zu <= Ld.z + 1) continue;
      if (best == null || zu - Ld.z < best.min) best = { min: zu - Ld.z, where: Ld.name, what: o.what };
    }
  }
  return best || { min: null };
}

export function checkSummary(checks) {
  return { fail: checks.filter((c) => c.level === 'fail').length, warn: checks.filter((c) => c.level === 'warn').length };
}
