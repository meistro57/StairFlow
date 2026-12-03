// filename: js/estimate.js
// BOM + rates -> priced estimate. Pure functions; no DOM.

import { weightPerFt, perimeter, plateWeight, rateKey } from './data/sections.js';
import { pickPart, ROLES } from './data/catalog.js';
import { resolveStair } from './stair.js';
import { buildModel } from './geometry.js';
import { TREADS } from './state.js';
import { deepClone } from './util.js';

/** Which catalog part fills each role (override > preferred maker > generic). */
export function resolvePart(project, lib, role) {
  const wallMat = project.layout?.wallMaterial || 'concrete';
  const id = project.parts?.[role];
  if (id) {
    const p = lib.catalog.find((q) => q.id === id);
    if (p && (role !== 'wallAnchor' || !p.wallMat || p.wallMat === wallMat)) return p;
  }
  const pool = role === 'wallAnchor'
    ? lib.catalog.filter((q) => q.role === role && (!q.wallMat || q.wallMat === wallMat))
    : lib.catalog;
  if (role === 'wallAnchor' && !pool.length) return null;
  return pickPart(pool, role, project.fittingsMfr);
}

export function estimate(project, lib, model, layout) {
  const R = lib.rates, mk = project.markup || R.markup, M = R.material;
  const secMap = Object.fromEntries(lib.sections.map((s) => [s.key, s]));
  const waste = (M.wastePct || 0) / 100;

  // ---- stock material (linear) ----
  const stock = [];
  for (const [key, rec] of Object.entries(model.bom.linear)) {
    const sec = secMap[key]; if (!sec) continue;
    const netFt = rec.inches / 12, wantFt = netFt * (1 + waste);
    const sticks = sec.stockFt ? Math.ceil(wantFt / sec.stockFt - 1e-9) : 0;
    const buyFt = M.buyFullSticks && sticks ? sticks * sec.stockFt : wantFt;
    const wpf = weightPerFt(sec);
    const fam = +(M.perLbByFamily || {})[rateKey(sec)];
    const rate = fam > 0 ? fam : M.perLb;
    const cost = sec.costPerFt != null && sec.costPerFt !== '' ? buyFt * +sec.costPerFt : buyFt * wpf * rate;
    stock.push({ key, name: sec.name, roles: [...rec.roles], netFt, buyFt, sticks, stockFt: sec.stockFt, wpf, perLb: rate, netWeight: netFt * wpf, buyWeight: buyFt * wpf, cost, area: netFt * perimeter(sec) / 12 });
  }
  stock.sort((a, b) => b.cost - a.cost);

  // ---- plates ----
  const plates = [];
  for (const p of Object.values(model.bom.plates)) {
    const wt = plateWeight(p) * p.qty;
    plates.push({ key: p.key, name: p.name, qty: p.qty, weight: wt, cost: wt * M.platePerLb * (1 + waste), area: (2 * p.w * p.l) / 144 * p.qty });
  }

  // ---- sheet, floor plate, tread plate ----
  const sheets = [];
  for (const s of Object.values(model.bom.sheet)) {
    const sqft = s.sqin / 144, wt = sqft * s.psf;
    const rate = s.priceKey === 'floorPlate' ? M.floorPlatePerLb : s.priceKey === 'plate' ? M.platePerLb : M.sheetPerLb;
    sheets.push({ key: s.key, name: s.name, roles: [...s.roles], sqft, weight: wt, cost: wt * (1 + waste) * rate, area: sqft * 2 });
  }

  // ---- purchased parts ----
  const parts = [];
  for (const [role, rawQty] of Object.entries(model.bom.parts)) {
    const part = resolvePart(project, lib, role);
    const unit = ROLES[role]?.unit || 'ea';
    const qty = ['ft', 'sqft'].includes(unit) ? Math.ceil(rawQty * 10) / 10 : Math.ceil(rawQty - 1e-9);
    parts.push({ role, label: ROLES[role]?.label || role, unit, qty, part, price: part ? +part.price : 0, cost: part ? qty * +part.price : 0, placeholder: part ? !!part.placeholder : true, missing: !part });
  }
  parts.sort((a, b) => b.cost - a.cost);

  // ---- concrete (only when by us) ----
  const cy = model.concreteCF / 27;
  const concrete = { cy, byUs: project.treads.concrete === 'us', cost: project.treads.concrete === 'us' && cy > 0 ? Math.max(1, Math.ceil(cy * 4) / 4) * M.concretePerCY : 0 };

  // ---- weight / area / finish ----
  const steelWeight = stock.reduce((s, l) => s + l.netWeight, 0) + plates.reduce((s, p) => s + p.weight, 0) + sheets.reduce((s, p) => s + p.weight, 0);
  const area = stock.reduce((s, l) => s + l.area, 0) + plates.reduce((s, p) => s + p.area, 0) + sheets.reduce((s, p) => s + p.area, 0);
  const fin = R.finish[project.finish] || R.finish.none;
  const finishRaw = steelWeight * (fin.weightFactor || 1) * (fin.perLb || 0) + area * (fin.perSqft || 0);
  const finishCost = finishRaw > 0 ? Math.max(fin.minCharge || 0, finishRaw) : 0;
  const weight = steelWeight + model.gratingLb; // grating is bought galvanized

  // ---- labor ----
  const pr = R.production, c = model.counts, lf = model.lf, T = project.treads;
  const ft = (inches) => inches / 12;
  const tt = TREADS[T.type] ? T.type : 'pan';
  const separateRisers = T.type !== 'pan' && T.risers === 'closed' ? c.risers : 0;
  const style = project.rails.style;
  const fab = {
    stringers: c.stringers * pr.fabPerStringer,
    stringerEnds: c.stringerEnds * pr.fabPerStringerEnd,
    treads: c.treads * (pr.fabPerTread[tt] ?? 0.5),
    risers: separateRisers * pr.fabPerRiser,
    monoArms: c.monoArms * pr.fabMonoArm,
    landings: c.landings * pr.fabPerLanding + c.landingArea * (pr.fabLandingPerSqft[project.landing.deck] ?? 0.05),
    landingPosts: c.landingPosts * pr.fabPerLandingPost,
    guards: ft(lf.guardStair) * (pr.fabGuardPerLF[style] ?? 0.5) * pr.stairFactor + ft(lf.guardLevel) * (pr.fabGuardPerLF[style] ?? 0.5),
    railPosts: c.railPosts * pr.fabPerRailPost,
    handrails: ft(lf.handrail + lf.wallRail) * pr.fabHandrailPerLF + (c.wallBrackets + c.postBrackets) * pr.fabPerBracket + c.extensions * pr.fabPerExtension,
  };
  const fabHrs = Object.values(fab).reduce((a, b) => a + b, 0);
  const inst = {
    flights: c.flights * pr.installPerFlight,
    landings: c.landings * pr.installPerLanding,
    treads: c.treads * (pr.installPerTread[tt] ?? 0),
    landingPosts: c.landingPosts * pr.installPerLandingPost,
    anchors: c.anchors * pr.installPerAnchor,
    guards: ft(lf.guardStair + lf.guardLevel) * pr.installGuardPerLF,
    handrails: ft(lf.handrail + lf.wallRail) * pr.installHandrailPerLF + c.wallBrackets * pr.installPerBracket,
    hoisting: Math.max(0, c.stories - 1) * pr.hoistPerStory,
  };
  const installHrs = Object.values(inst).reduce((a, b) => a + b, 0);
  const railLF = ft(lf.guardStair + lf.guardLevel + lf.handrail + lf.wallRail);
  const draftHrs = c.flights ? pr.draftingBase + c.flights * pr.draftingPerFlight + c.landings * pr.draftingPerLanding + railLF * pr.draftingRailPerLF : 0;
  const measureHrs = c.flights ? pr.fieldMeasure : 0;
  const L = R.labor;
  const labor = {
    fabHrs, installHrs, draftHrs, measureHrs, fab, inst,
    fabCost: fabHrs * L.shopRate, installCost: installHrs * L.fieldRate, draftCost: draftHrs * L.draftRate, measureCost: measureHrs * L.fieldRate,
  };
  labor.cost = labor.fabCost + labor.installCost + labor.draftCost + labor.measureCost;
  labor.crewDays = installHrs / Math.max(1, L.crewSize) / 8;

  const o = R.other;
  const other = {
    consumables: fabHrs * o.shopConsumablesPerHr,
    delivery: c.flights ? +o.delivery : 0,
    mobilization: c.flights ? o.mobilizationPerTrip * o.trips : 0,
    equipment: (+o.equipmentPerDay || 0) * Math.max(1, Math.ceil(labor.crewDays)),
    concrete: concrete.cost,
    permit: +o.permitAllowance || 0,
    engineering: +o.engineeringAllowance || 0,
  };
  other.total = Object.values(other).reduce((a, b) => a + b, 0);

  // ---- roll-up ----
  const stockCost = stock.reduce((s, l) => s + l.cost, 0);
  const plateCost = plates.reduce((s, p) => s + p.cost, 0);
  const sheetCost = sheets.reduce((s, p) => s + p.cost, 0);
  const partsCost = parts.reduce((s, p) => s + p.cost, 0);
  const materialRaw = stockCost + plateCost + sheetCost + partsCost;
  const materialMarkup = (materialRaw + finishCost) * (mk.materialPct / 100);
  const tax = materialRaw * (mk.taxOnMaterialPct / 100);
  const overhead = labor.cost * (mk.overheadPct / 100);
  const subtotal = materialRaw + finishCost + materialMarkup + tax + labor.cost + overhead + other.total;
  const contingency = subtotal * (mk.contingencyPct / 100);
  const profit = (subtotal + contingency) * (mk.profitPct / 100);
  const total = subtotal + contingency + profit;

  const risers = layout ? layout.flights.reduce((a, F) => a + F.n, 0) : 0;
  const vf = layout ? layout.totalRise / 12 : 0;
  return {
    stock, plates, sheets, parts, concrete, weight, steelWeight, area, finish: { name: fin.name, cost: finishCost },
    labor, other,
    sums: { stockCost, plateCost, sheetCost, partsCost, materialRaw, finishCost, materialMarkup, tax, laborCost: labor.cost, overhead, other: other.total, subtotal, contingency, profit },
    total, risers, perRiser: risers ? total / risers : 0, vf, perVF: vf ? total / vf : 0, perFlight: c.flights ? total / c.flights : 0,
    hours: fabHrs + installHrs + draftHrs + measureHrs,
    placeholders: parts.filter((p) => p.placeholder && p.qty > 0).length,
  };
}

/** Run the whole pipeline for a project. */
export function runAll(project, lib) {
  const layout = resolveStair(project, lib);
  const model = buildModel(project, lib, layout);
  const est = estimate(project, lib, model, layout);
  return { layout, model, est };
}

/** Same stair, every tread type: quick "what if" pricing for the tread cards and alternates. */
export function compareTreads(project, lib) {
  const rows = [];
  for (const type of Object.keys(TREADS)) {
    const p = deepClone(project);
    p.treads.type = type;
    if (type === 'grating') p.treads.risers = 'open';
    if (type === 'pan') p.treads.risers = 'closed';
    if (type === 'grating' && p.landing.deck === 'pan') p.landing.deck = 'grating';
    if (type !== 'grating' && p.landing.deck === 'grating') p.landing.deck = type === 'pan' ? 'pan' : 'checker';
    const { est } = runAll(p, lib);
    rows.push({ type, total: est.total, hours: est.hours, weight: est.weight });
  }
  return rows;
}
