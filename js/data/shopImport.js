// filename: js/data/shopImport.js
// Private shop data in, without it ever living in the repo.
//
// Recognised inputs (pure functions — no DOM — so they're tested):
//  1. A shop pack — { "stairflow": "shop-pack", ... } — company, branding, rate overrides,
//     sections and parts. A RailFlow pack ({ "railflow": "shop-pack" }) also works: its
//     company, branding, labor, finish and markup carry over, its $/lb is mapped, and its
//     railing-only sections are skipped. See templates/shop-pack.example.json.
//  2. A steel shapes database — rows of { id, fam, mat, desig, grade, size1, size2, thick,
//     plf, std, src } (the same export RailFlow reads). Stair-sized rows become sections
//     with the supplier's lb/ft as a verified weight. Channels are matched to the AISC table.
//  3. A StairFlow library backup.
// Imports land in the shop library (browser storage or data/library.json on the shop
// server), both outside git. Nothing here ships any shop's numbers.

import { area, defaultSections } from './sections.js';
import { ROLES } from './catalog.js';

export function detectImport(json) {
  if (json && !Array.isArray(json) && (json.stairflow === 'shop-pack' || json.railflow === 'shop-pack')) return 'shop-pack';
  if (Array.isArray(json) && json.length && json.every((r) => r && typeof r === 'object' && 'fam' in r && 'plf' in r && ('size1' in r || 'desig' in r))) return 'steel-db';
  if (json && !Array.isArray(json) && Array.isArray(json.sections) && json.rates && Array.isArray(json.catalog)) return 'library';
  return null;
}

// ---------------------------------------------------------------- steel database
export const DB_FAMILIES = {
  channel: 'Channels (C, MC)', recttube: 'Rect tube', sqtube: 'Square tube', pipe: 'Pipe', rdtube: 'Round tube',
  flat: 'Flat bar / plate', angle: 'Angle', sqbar: 'Square bar', round: 'Round bar',
};
export const DB_DEFAULTS = { fams: Object.keys(DB_FAMILIES), maxIn: 16, dedupe: true };

const AISC_CH = Object.fromEntries(defaultSections().filter((s) => s.shape === 'chan').map((s) => [s.key.toUpperCase(), s]));
const n = (v) => (v == null || v === '' ? null : Number(v));
const r4 = (v) => Math.round(v * 10000) / 10000;

function famOf(row) {
  const f = String(row.fam || '').toLowerCase(), d = String(row.desig || '').toUpperCase().replace(/\s+/g, '');
  if (/^M?C\d/.test(d) && (/chan|^c$|^mc$|^ms$/.test(f) || !DB_FAMILIES[f])) return 'channel';
  if (/chan/.test(f)) return 'channel';
  return f;
}
function pickStock(std, want) {
  const list = String(std ?? '').split(/[,\s]+/).map(Number).filter((x) => x > 0);
  if (!list.length) return want;
  return list.includes(want) ? want : Math.max(...list);
}

function usesFor(s) {
  const u = new Set(), big = Math.max(s.d, s.w), small = Math.min(s.d, s.w), t = s.t || 0;
  if (s.shape === 'rect') {
    if (big >= 8 && t >= 0.25) { u.add('stringer'); u.add('frame'); }
    if (small >= 3 && big <= 8) u.add('post');
    if (big <= 2.5 && small >= 1.25) { u.add('rpost'); u.add('rail'); }
  } else if (s.shape === 'round') {
    if (s.d >= 1.25 && s.d <= 2.0) { u.add('handrail'); u.add('rail'); u.add('rpost'); }
    else if (s.d > 2.0 && s.d < 3) { u.add('rpost'); u.add('rail'); }
    else if (s.d >= 3) u.add('post');
    else u.add('hbar');
  } else if (s.shape === 'plate') {
    if (s.d >= 10 && s.w >= 0.375) u.add('stringer');
    if (s.d <= 2 && s.w <= 0.5) { u.add('picket'); u.add('hbar'); }
  } else if (s.shape === 'sqbar') { if (s.d <= 0.75) u.add('picket'); }
  else if (s.shape === 'rdbar') { if (s.d <= 0.75) { u.add('picket'); u.add('hbar'); } }
  else if (s.shape === 'angle') {
    if (big <= 2) u.add('clip');
    else if (big <= 4) { u.add('clip'); u.add('joist'); u.add('frame'); } else u.add('frame');
  } else if (s.shape === 'chan') { u.add('frame'); if (s.d >= 8) u.add('stringer'); if (s.d <= 10) u.add('joist'); }
  return [...u];
}

/** One DB row → a section (or { skip: reason }). Carbon steel only — stairs are steel. */
export function steelRowToSection(row) {
  const fam = famOf(row);
  if (!DB_FAMILIES[fam]) return { skip: `family ${row.fam || '?'} not used for stairs` };
  if (String(row.mat || 'STEEL').toUpperCase() !== 'STEEL') return { skip: `material ${row.mat}` };
  const s1 = n(row.size1), s2 = n(row.size2), t = n(row.thick), plf = n(row.plf);
  const desig = String(row.desig || '').trim(), grade = row.grade ? String(row.grade) : null;
  let rec;
  if (fam === 'channel') {
    const key = desig.toUpperCase().replace(/\s+/g, '').replace(/X/g, 'x').replace(/^(M?C)(\d+)x/i, (m, a, b) => `${a.toUpperCase()}${b}x`);
    const hit = AISC_CH[key.toUpperCase()];
    if (!hit) return { skip: 'channel not in the AISC table' };
    rec = { shape: 'chan', d: hit.d, w: hit.w, tw: hit.tw, tf: hit.tf, t: hit.tw, family: hit.family, fy: 36 };
  } else {
    if (!(s1 > 0)) return { skip: 'no size' };
    switch (fam) {
      case 'sqtube': rec = { shape: 'rect', d: s1, w: s1, t, family: 'hss', fy: 50 }; break;
      case 'recttube': rec = { shape: 'rect', d: Math.max(s1, s2 || s1), w: Math.min(s1, s2 || s1), t, family: 'hss', fy: 50 }; break;
      case 'pipe': rec = { shape: 'round', d: s1, w: s1, t, family: /^PIPE/i.test(row.cat || desig) ? 'pipe' : 'rtube', fy: 35 }; break;
      case 'rdtube': rec = { shape: 'round', d: s1, w: s1, t, family: 'rtube', fy: 35 }; break;
      case 'flat': rec = { shape: 'plate', d: s1, w: t, t, family: s1 >= 8 ? 'plate' : 'bar', fy: 36 }; break;
      case 'sqbar': rec = { shape: 'sqbar', d: s1, w: s1, t: 0, family: 'bar', fy: 36 }; break;
      case 'round': rec = { shape: 'rdbar', d: s1, w: s1, t: 0, family: 'bar', fy: 36 }; break;
      case 'angle': rec = { shape: 'angle', d: s1, w: s2 || s1, t, family: 'angle', fy: 36 }; break;
      default: return { skip: 'unsupported' };
    }
    if (['rect', 'round', 'angle', 'plate'].includes(rec.shape) && !(rec.t > 0)) return { skip: 'no wall / thickness' };
  }
  for (const k of ['d', 'w', 't', 'tw', 'tf']) if (rec[k] != null) rec[k] = r4(rec[k]);
  const uses = usesFor(rec);
  if (!uses.length) return { skip: 'no stair use at this size' };
  const want = rec.shape === 'chan' ? 40 : rec.family === 'hss' ? (rec.d >= 6 ? 40 : 24) : rec.family === 'pipe' ? 21 : 20;
  const out = {
    key: `DB_${row.id ?? desig.replace(/[^A-Za-z0-9./-]+/g, '_')}`,
    name: `${desig}${grade ? ` · ${grade}` : ''}`, ...rec, uses,
    stockFt: pickStock(row.std, want), costPerFt: null, wtPerFt: plf > 0 ? plf : null,
    source: [row.src, row.cat].filter(Boolean).join(' · '), grade,
  };
  if (!(area(out) > 0)) return { skip: 'zero area' };
  return { section: out };
}

export function steelDbToRecords(rows, opts = {}) {
  const o = { ...DB_DEFAULTS, ...opts };
  const skipped = {}, records = [], seen = new Set();
  const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  for (const row of rows || []) {
    const r = steelRowToSection(row);
    if (r.skip) { skip(r.skip); continue; }
    const s = r.section, fam = famOf(row);
    if (!o.fams.includes(fam)) { skip(`family not selected (${DB_FAMILIES[fam] || fam})`); continue; }
    if (o.maxIn && Math.max(s.d, s.shape === 'plate' ? 0 : s.w) > o.maxIn + 1e-6) { skip(`larger than ${o.maxIn}"`); continue; }
    if (o.dedupe) {
      const sig = [s.shape, s.family, s.d, s.w, s.t, s.tf || ''].join('|');
      if (seen.has(sig)) { skip('duplicate size (kept the first)'); continue; }
      seen.add(sig);
    }
    records.push(s);
  }
  return { records, skipped, total: (rows || []).length };
}

const EDITABLE = ['name', 'wtPerFt', 'stockFt', 'uses', 'source', 'grade'];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Plan a section import: add / update / unchanged per record. Never deletes. */
export function planSections(sections, records) {
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const rows = [];
  for (const s of records) {
    const cur = byKey.get(s.key);
    if (!cur) { rows.push({ action: 'add', key: s.key, section: s, changes: [] }); continue; }
    const changes = EDITABLE.filter((k) => !same(cur[k], s[k]));
    rows.push({ action: changes.length ? 'update' : 'unchanged', key: s.key, section: s, changes });
  }
  return { rows, errors: [] };
}
export function planSteelDb(sections, rows, opts) {
  const conv = steelDbToRecords(rows, opts);
  return { ...planSections(sections, conv.records), skipped: conv.skipped, total: conv.total, converted: conv.records.length };
}
export function applySectionPlan(sections, plan, { hidden = false } = {}) {
  const out = sections.map((s) => ({ ...s }));
  const idx = new Map(out.map((s, i) => [s.key, i]));
  let added = 0, updated = 0;
  for (const r of plan.rows) {
    if (r.action === 'add') { out.push({ ...r.section, uses: [...r.section.uses], hidden }); added++; }
    else if (r.action === 'update') { const s = out[idx.get(r.key)]; for (const k of r.changes) s[k] = Array.isArray(r.section[k]) ? [...r.section[k]] : r.section[k]; updated++; }
  }
  return { sections: out, added, updated };
}

// ---------------------------------------------------------------- shop pack
const PACK_RATE_PATHS = ['labor', 'material', 'production', 'finish', 'other', 'markup'];
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(into, from, changes, prefix) {
  for (const [k, v] of Object.entries(from || {})) {
    if (k.startsWith('_')) continue;
    const path = prefix ? `${prefix}.${k}` : k;
    if (into[k] !== undefined && into[k] !== null && !!isObj(into[k]) !== !!isObj(v)) continue; // shape mismatch: ignore
    if (isObj(v) && isObj(into[k])) deepMerge(into[k], v, changes, path);
    else if (isObj(v) && into[k] === undefined) continue; // unknown block
    else if (!same(into[k], v)) { into[k] = Array.isArray(v) ? [...v] : v; changes.push(path); }
  }
}

/** Translate a RailFlow pack's rates into StairFlow's shape (only what means the same thing). */
function fromRailFlowRates(r = {}) {
  const out = {};
  if (isObj(r.labor)) out.labor = { ...r.labor };
  if (isObj(r.markup)) out.markup = { ...r.markup };
  if (isObj(r.other)) { out.other = {}; for (const k of ['shopConsumablesPerHr', 'delivery', 'mobilizationPerTrip', 'trips']) if (r.other[k] != null) out.other[k] = r.other[k]; }
  if (isObj(r.finish)) { out.finish = {}; for (const k of ['none', 'primer', 'powder', 'galv', 'duplex']) if (isObj(r.finish[k])) out.finish[k] = { ...r.finish[k] }; }
  if (isObj(r.material)) {
    const m = r.material, mo = {};
    if (isObj(m.perLb) && m.perLb.steel != null) mo.perLb = m.perLb.steel;
    if (isObj(m.perLbByFamily)) mo.perLbByFamily = { tube: m.perLbByFamily.tube ?? null, structural: m.perLbByFamily.anglebar ?? null };
    for (const k of ['platePerLb', 'wastePct', 'buyFullSticks']) if (m[k] != null) mo[k] = m[k];
    out.material = mo;
  }
  if (r.clarifications) out._railClarifications = r.clarifications;
  return out;
}

/**
 * Preview + apply a shop pack. Returns { lib, summary } with lib a NEW library object.
 * Unknown keys are ignored; nothing is deleted.
 */
export function applyShopPack(lib, pack, { steelDbOpts } = {}) {
  const out = JSON.parse(JSON.stringify(lib));
  const fromRail = pack.railflow === 'shop-pack' && pack.stairflow !== 'shop-pack';
  const summary = { name: pack.name || 'Shop pack', from: fromRail ? 'RailFlow' : 'StairFlow', company: [], report: [], rates: [], sections: null, catalog: { added: 0, updated: 0, skipped: 0 }, notes: [] };
  if (isObj(pack.company)) { out.company ||= {}; deepMerge(out.company, pack.company, summary.company, ''); }
  if (isObj(pack.report)) {
    const rep = { ...pack.report };
    if (fromRail) { delete rep.title; if ('showRailFlowMark' in rep) { rep.showMark = rep.showRailFlowMark; delete rep.showRailFlowMark; } }
    out.report ||= {}; deepMerge(out.report, rep, summary.report, '');
  }
  const rates = fromRail ? fromRailFlowRates(pack.rates) : pack.rates;
  if (isObj(rates)) {
    for (const k of Object.keys(rates)) {
      if (k.startsWith('_')) continue;
      if (k === 'clarifications') { if (out.rates.clarifications !== rates.clarifications) { out.rates.clarifications = String(rates.clarifications); summary.rates.push('clarifications'); } continue; }
      if (!PACK_RATE_PATHS.includes(k)) { summary.notes.push(`rates.${k} ignored (unknown)`); continue; }
      deepMerge(out.rates[k], rates[k], summary.rates, k);
    }
  }
  if (fromRail) summary.notes.push('RailFlow pack: company, branding, labor, finishes, markups and steel $/lb carried over; railing sections, production hours and clarifications were left alone.');
  let records = [];
  if (!fromRail && Array.isArray(pack.sections)) records = pack.sections.filter((s) => s && s.key && s.shape && s.d > 0).map((s) => ({ ...s, uses: Array.isArray(s.uses) ? s.uses : String(s.uses || '').split(/[;,]/).filter(Boolean) }));
  if (Array.isArray(pack.steelDb)) records = records.concat(steelDbToRecords(pack.steelDb, { ...(pack.steelDbOptions || {}), ...(steelDbOpts || {}) }).records);
  if (records.length) {
    const plan = planSections(out.sections, records);
    summary.sections = plan;
    out.sections = applySectionPlan(out.sections, plan).sections;
  }
  if (Array.isArray(pack.catalog)) {
    for (const p of pack.catalog) {
      if (!p || !ROLES[p.role]) { summary.catalog.skipped++; continue; }
      const id = p.id ? (fromRail ? `rf_${p.id}` : String(p.id)) : `pk_${out.catalog.length.toString(36)}`;
      const hit = out.catalog.find((q) => q.id === id);
      if (hit) { Object.assign(hit, p, { id, placeholder: false }); summary.catalog.updated++; }
      else { out.catalog.push({ mfr: 'Shop / generic', unit: ROLES[p.role].unit, price: 0, partNo: '', ...p, id, placeholder: false }); summary.catalog.added++; }
    }
  }
  return { lib: out, summary };
}

/** Export the shop-specific parts of a library as a pack. */
export function libraryToShopPack(lib, defaults) {
  const diff = (a, b) => {
    if (!isObj(a)) return same(a, b) ? undefined : a;
    const o = {}; for (const k of Object.keys(a)) { const d = diff(a[k], b?.[k]); if (d !== undefined) o[k] = d; }
    return Object.keys(o).length ? o : undefined;
  };
  const builtIn = new Set(defaults.sections.map((s) => s.key));
  return {
    stairflow: 'shop-pack', version: 1, name: `${lib.company?.name || 'Shop'} pack`, exportedAt: new Date().toISOString(),
    company: lib.company, report: lib.report,
    rates: diff(lib.rates, defaults.rates) || {},
    sections: lib.sections.filter((s) => s.custom || !builtIn.has(s.key)),
    catalog: lib.catalog.filter((p) => !p.placeholder),
  };
}
