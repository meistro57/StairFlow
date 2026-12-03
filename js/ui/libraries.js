// filename: js/ui/libraries.js
// Libraries dialog: purchased-parts catalog (CSV import / export), steel sections,
// labor & production rates, finishes and default markups, backup. Edits a working
// copy; nothing changes until Save.

import { openDialog, exportBox, pickFile, confirmBox, toast } from './dialogs.js';
import { MANUFACTURERS, ROLES, catalogToCSV, mergeCatalogCSV } from '../data/catalog.js';
import { weightPerFt, Sx, screenable, isVerified, FAMILIES, area } from '../data/sections.js';
import { defaultLibrary, TREADS, GUARD_STYLES } from '../state.js';
import { esc, setPath, deepClone, uid } from '../util.js';
import { icon } from './icons.js';

const TABS = [['parts', 'Parts catalog'], ['sections', 'Sections'], ['labor', 'Labor & rates'], ['finish', 'Finishes & markups'], ['data', 'Backup']];
const USES = ['stringer', 'frame', 'joist', 'post', 'rpost', 'rail', 'handrail', 'picket', 'hbar', 'clip'];
const SHAPES = [['chan', 'Channel (C / MC)'], ['rect', 'Rect / square HSS'], ['round', 'Pipe / round tube'], ['plate', 'Plate / flat bar'], ['angle', 'Angle'], ['sqbar', 'Square bar'], ['rdbar', 'Round bar']];
const FAM_OF = { chan: 'chan', rect: 'hss', round: 'pipe', plate: 'plate', angle: 'angle', sqbar: 'bar', rdbar: 'bar' };

export function openLibraries(app, tab = 'parts') {
  let work = deepClone(app.store.lib);
  let cur = tab; let dirty = false;
  const filt = { role: '', mfr: '', q: '' };
  const sfilt = { family: '', use: '', q: '' };
  const tabsHTML = () => `<div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button data-ltab="${k}" role="tab" aria-selected="${k === cur}">${l}</button>`).join('')}</div>`;
  const api = openDialog({
    title: 'Libraries', tabs: tabsHTML(),
    foot: `<span id="libDirty" style="margin-right:auto;color:var(--ink-3);align-self:center"></span><button class="btn" data-cancel>Close</button><button class="btn primary" data-save>${icon('save')}Save library</button>`,
  });
  const root = api.root;
  const markDirty = () => { dirty = true; root.querySelector('#libDirty').textContent = 'Unsaved changes'; };
  const isN = (t) => t === 'num' || t === 'nnum' || t === 'pos';
  const inp = (path, v, t = 'num', w = '') => `<input class="inp ${isN(t) ? 'num' : ''}" data-lp="${path}" data-t="${t}" value="${esc(v ?? '')}" ${isN(t) ? 'inputmode="decimal"' : ''} style="${w}">`;
  const fx = (v) => (v == null || v === '' ? '' : +(+v).toFixed(4));
  const matchingSections = () => {
    const q = sfilt.q.toLowerCase().replace(/\s+/g, '');
    return work.sections.filter((s) => (!sfilt.family || s.family === sfilt.family) && (!sfilt.use || (s.uses || []).includes(sfilt.use))
      && (!q || `${s.key}|${s.name}|${s.d}|${s.w}|${s.t}|${s.source || ''}`.toLowerCase().replace(/\s+/g, '').includes(q)));
  };

  const R = {
    parts() {
      const list = work.catalog.filter((p) => (!filt.role || p.role === filt.role) && (!filt.mfr || p.mfr === filt.mfr) && (!filt.q || `${p.name} ${p.partNo} ${p.mfr}`.toLowerCase().includes(filt.q.toLowerCase())));
      return `<div class="banner">${icon('book')}<div>Prices ship as placeholders and part numbers blank. Type over them, or import a CSV with columns <b>mfr, role, partNo, name, unit, price</b> (an <b>id</b> column updates existing rows). Roles: ${Object.keys(ROLES).join(', ')}.</div></div>
        <div class="lib-tools">
          <select class="inp" data-f="role"><option value="">All roles</option>${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${filt.role === k ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
          <select class="inp" data-f="mfr"><option value="">All makers</option>${MANUFACTURERS.map((m) => `<option ${filt.mfr === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
          <input class="inp" data-f="q" placeholder="Search" value="${esc(filt.q)}" style="width:180px">
          <span style="flex:1"></span>
          <button class="btn small" data-do="importCSV">${icon('up')}Import CSV</button>
          <button class="btn small" data-do="exportCSV">${icon('down')}Export CSV</button>
          <button class="btn small primary" data-do="addPart">${icon('plus')}Add part</button>
        </div>
        <div class="tbl-wrap"><table class="lib-table"><thead><tr><th>Role</th><th>Maker</th><th>Part #</th><th>Description</th><th>Unit</th><th class="n">Price</th><th></th></tr></thead><tbody>
        ${list.map((p) => { const i = work.catalog.indexOf(p); return `<tr>
          <td><select class="inp" data-lp="catalog.${i}.role" data-t="text">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === p.role ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></td>
          <td><select class="inp" data-lp="catalog.${i}.mfr" data-t="text">${MANUFACTURERS.map((m) => `<option ${m === p.mfr ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></td>
          <td>${inp(`catalog.${i}.partNo`, p.partNo, 'text', 'width:110px')}</td>
          <td>${inp(`catalog.${i}.name`, p.name, 'text', 'min-width:220px')}</td>
          <td><span class="tag">${esc(p.unit)}</span></td>
          <td class="n">${inp(`catalog.${i}.price`, p.price, 'num', 'width:90px;text-align:right')}${p.placeholder ? '<br><span class="tag ph">placeholder</span>' : ''}</td>
          <td><button class="x-btn" data-del="${esc(p.id)}" title="Delete" aria-label="Delete part">${icon('trash')}</button></td></tr>`; }).join('')}
        </tbody></table></div>
        <p style="color:var(--ink-3);font-size:13px">${list.length} of ${work.catalog.length} parts shown.</p>`;
    },
    sections() {
      const pr = app.store.project, usedBy = new Set([pr.stringer.section, pr.landing.frame, pr.landing.joist, pr.landing.post, ...Object.values(pr.rails).filter((v) => typeof v === 'string')]);
      const list = matchingSections();
      const allShown = list.length > 0 && list.every((s) => !s.hidden);
      const dims = (s) => (s.shape === 'chan' ? `${fx(s.d)} × ${fx(s.w)} · tw ${fx(s.tw)}` : s.shape === 'round' ? `${fx(s.d)} OD × ${fx(s.t)}` : ['sqbar', 'rdbar'].includes(s.shape) ? `${fx(s.d)}` : `${fx(s.d)} × ${fx(s.w)}${s.t && s.shape !== 'plate' ? ` × ${fx(s.t)}` : ''}`);
      return `<div class="banner">${icon('book')}<div>Channel weights are the AISC nominal (it's in the name). Everything else is <b>computed</b> from the dimensions unless you enter a <b>verified</b> lb/ft from a mill or supplier table. Leave $/ft blank to price by weight × $/lb. Bulk-load a supplier shapes database in <a href="#" data-do="openData">Settings › Private shop data</a>.</div></div>
        <div class="lib-tools">
          <select class="inp" data-sf="family"><option value="">All profiles</option>${Object.entries(FAMILIES).map(([k, l]) => `<option value="${k}" ${sfilt.family === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <select class="inp" data-sf="use"><option value="">All uses</option>${USES.map((u) => `<option ${sfilt.use === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
          <input class="inp" data-sf="q" placeholder="Search size, e.g. MC12 or 4x4" value="${esc(sfilt.q)}" style="width:220px">
        </div>
        <div class="tbl-wrap"><table class="lib-table"><thead><tr><th title="Offered in the size pickers"><label class="showall"><input type="checkbox" data-show-all ${allShown ? 'checked' : ''} aria-label="Show all matching sections"> Show</label></th><th>Section</th><th>Profile</th><th>Size (in)</th><th>Uses</th><th class="n">lb/ft</th><th class="n">Verified lb/ft</th><th class="n">S<sub>x</sub> in³</th><th class="n">Stock ft</th><th class="n">$/ft override</th><th></th></tr></thead><tbody>
        ${list.slice(0, 400).map((s) => { const i = work.sections.indexOf(s); return `<tr>
          <td><input type="checkbox" data-lp="sections.${i}.hidden" data-t="notbool" ${s.hidden ? '' : 'checked'} aria-label="Show ${esc(s.name)} in pickers"></td>
          <td>${esc(s.name)}${s.custom ? ' <span class="tag">custom</span>' : ''}${usedBy.has(s.key) ? ' <span class="tag">in this bid</span>' : ''}${s.source ? `<div style="font-size:12px;color:var(--ink-3)">${esc(s.source)}</div>` : ''}</td>
          <td style="font-size:13px">${esc(FAMILIES[s.family] || s.family)}${s.grade ? `<div style="font-size:12px;color:var(--ink-3)">${esc(s.grade)}</div>` : ''}</td>
          <td class="num" style="white-space:nowrap">${esc(dims(s))}</td>
          <td style="color:var(--ink-3);font-size:13px">${esc((s.uses || []).join(', '))}</td>
          <td class="n num">${weightPerFt(s).toFixed(2)} <span class="tag">${isVerified(s, 'wtPerFt') ? 'verified' : 'calc'}</span></td>
          <td class="n">${s.shape === 'chan' && !s.custom ? '' : inp(`sections.${i}.wtPerFt`, s.wtPerFt, 'nnum', 'width:70px;text-align:right')}</td>
          <td class="n num">${screenable(s) ? Sx(s).toFixed(2) : '—'}</td>
          <td class="n">${inp(`sections.${i}.stockFt`, s.stockFt, 'num', 'width:60px;text-align:right')}</td><td class="n">${inp(`sections.${i}.costPerFt`, s.costPerFt, 'nnum', 'width:80px;text-align:right')}</td>
          <td>${s.custom ? `<button class="x-btn" data-delsec="${esc(s.key)}" aria-label="Delete section">${icon('trash')}</button>` : ''}</td></tr>`; }).join('')}
        </tbody></table></div>
        <p style="color:var(--ink-3);font-size:13px">${list.length} of ${work.sections.length} sections match${list.length > 400 ? ' (first 400 listed — narrow the filter)' : ''}. ${work.sections.filter((x) => x.hidden).length} hidden. <a href="#" data-do="showAll">Show all matching</a> · <a href="#" data-do="hideAll">Hide all matching</a>.</p>
        <div class="group"><h3>Add a section</h3><div class="formgrid">
          <div class="q"><label>Name</label><input class="inp" id="ns_name" placeholder="MC12 x 14.3"></div>
          <div class="q"><label>Shape</label><select class="inp" id="ns_shape">${SHAPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
          <div class="q"><label>Depth d (in) — vertical / OD / plate width</label><input class="inp num" id="ns_d" inputmode="decimal"></div>
          <div class="q"><label>Width w (in) — flange / wall-to-wall / plate thickness</label><input class="inp num" id="ns_w" inputmode="decimal"></div>
          <div class="q"><label>Wall / web t (in)</label><input class="inp num" id="ns_t" inputmode="decimal"></div>
          <div class="q"><label>Flange tf (in) — channels</label><input class="inp num" id="ns_tf" inputmode="decimal"></div>
          <div class="q"><label>Verified lb/ft</label><input class="inp num" id="ns_wt" inputmode="decimal" placeholder="required for channels"></div>
          <div class="q"><label>Use as</label><div style="display:flex;flex-wrap:wrap;gap:8px 14px;padding-top:6px">${USES.map((u) => `<label style="font-weight:500"><input type="checkbox" value="${u}" class="ns_use"> ${u}</label>`).join('')}</div></div>
        </div><button class="btn small primary" style="margin-top:12px" data-do="addSection">${icon('plus')}Add section</button></div>`;
    },
    labor() {
      const r = work.rates, pr = r.production;
      const f = (label, path, v, suffix = '') => `<div class="q"><label>${label}${suffix ? `<span class="val">${suffix}</span>` : ''}</label>${inp(path, v)}</div>`;
      return `<div class="group"><h3>Labor rates</h3><div class="formgrid">
          ${f('Shop rate', 'rates.labor.shopRate', r.labor.shopRate, '$/hr')}${f('Field rate', 'rates.labor.fieldRate', r.labor.fieldRate, '$/hr')}${f('Drafting rate', 'rates.labor.draftRate', r.labor.draftRate, '$/hr')}${f('Erection crew size', 'rates.labor.crewSize', r.labor.crewSize, 'people')}</div></div>
        <div class="group"><h3>Material</h3><div class="formgrid">
          ${f('Structural & rail steel', 'rates.material.perLb', r.material.perLb, '$/lb')}${f('Plate', 'rates.material.platePerLb', r.material.platePerLb, '$/lb')}${f('Pan sheet', 'rates.material.sheetPerLb', r.material.sheetPerLb, '$/lb')}${f('Diamond floor plate', 'rates.material.floorPlatePerLb', r.material.floorPlatePerLb, '$/lb')}${f('Concrete fill (when by us)', 'rates.material.concretePerCY', r.material.concretePerCY, '$/cy')}${f('Waste', 'rates.material.wastePct', r.material.wastePct, '%')}
          <div class="q"><label>Buy full stock lengths</label><select class="inp" data-lp="rates.material.buyFullSticks" data-t="bool"><option value="true" ${r.material.buyFullSticks ? 'selected' : ''}>Yes — price whole pieces</option><option value="false" ${!r.material.buyFullSticks ? 'selected' : ''}>No — price net + waste</option></select></div></div></div>
        <div class="group"><h3>Shop fabrication <span class="sub">man-hours</span></h3><div class="formgrid">
          ${f('Per stringer', 'rates.production.fabPerStringer', pr.fabPerStringer)}${f('Per stringer end (clip / shoe)', 'rates.production.fabPerStringerEnd', pr.fabPerStringerEnd)}
          ${Object.keys(pr.fabPerTread).filter((k) => k !== 'none').map((k) => f(`Per tread — ${TREADS[k]?.name || k}`, `rates.production.fabPerTread.${k}`, pr.fabPerTread[k])).join('')}
          ${f('Per separate riser', 'rates.production.fabPerRiser', pr.fabPerRiser)}${f('Per landing', 'rates.production.fabPerLanding', pr.fabPerLanding)}
          ${Object.keys(pr.fabLandingPerSqft).map((k) => f(`Landing deck per sq ft — ${k}`, `rates.production.fabLandingPerSqft.${k}`, pr.fabLandingPerSqft[k])).join('')}
          ${f('Per landing post', 'rates.production.fabPerLandingPost', pr.fabPerLandingPost)}${f('Per monostringer tread arm', 'rates.production.fabMonoArm', pr.fabMonoArm)}
          ${Object.keys(pr.fabGuardPerLF).map((k) => f(`Guard per LF — ${GUARD_STYLES[k]?.name || k}`, `rates.production.fabGuardPerLF.${k}`, pr.fabGuardPerLF[k])).join('')}
          ${f('Raked guard multiplier', 'rates.production.stairFactor', pr.stairFactor, '×')}${f('Per rail post', 'rates.production.fabPerRailPost', pr.fabPerRailPost)}${f('Handrail per LF', 'rates.production.fabHandrailPerLF', pr.fabHandrailPerLF)}${f('Per bracket', 'rates.production.fabPerBracket', pr.fabPerBracket)}${f('Per handrail extension', 'rates.production.fabPerExtension', pr.fabPerExtension)}</div></div>
        <div class="group"><h3>Field erection <span class="sub">man-hours</span></h3><div class="formgrid">
          ${f('Per flight', 'rates.production.installPerFlight', pr.installPerFlight)}${f('Per landing', 'rates.production.installPerLanding', pr.installPerLanding)}
          ${Object.keys(pr.installPerTread).filter((k) => k !== 'none').map((k) => f(`Per loose tread — ${TREADS[k]?.name || k}`, `rates.production.installPerTread.${k}`, pr.installPerTread[k])).join('')}
          ${f('Per landing post', 'rates.production.installPerLandingPost', pr.installPerLandingPost)}${f('Per anchor (drill & set)', 'rates.production.installPerAnchor', pr.installPerAnchor)}${f('Guard per LF', 'rates.production.installGuardPerLF', pr.installGuardPerLF)}${f('Handrail per LF', 'rates.production.installHandrailPerLF', pr.installHandrailPerLF)}${f('Per wall bracket', 'rates.production.installPerBracket', pr.installPerBracket)}${f('Hoisting per story above the first', 'rates.production.hoistPerStory', pr.hoistPerStory)}</div></div>
        <div class="group"><h3>Drafting, measure & other</h3><div class="formgrid">
          ${f('Drafting base', 'rates.production.draftingBase', pr.draftingBase, 'hr')}${f('Drafting per flight', 'rates.production.draftingPerFlight', pr.draftingPerFlight, 'hr')}${f('Drafting per landing', 'rates.production.draftingPerLanding', pr.draftingPerLanding, 'hr')}${f('Drafting per LF of rail', 'rates.production.draftingRailPerLF', pr.draftingRailPerLF, 'hr')}${f('Field measure', 'rates.production.fieldMeasure', pr.fieldMeasure, 'hr')}
          ${f('Shop consumables', 'rates.other.shopConsumablesPerHr', r.other.shopConsumablesPerHr, '$ / shop hr')}${f('Delivery', 'rates.other.delivery', r.other.delivery, '$')}${f('Mobilization per trip', 'rates.other.mobilizationPerTrip', r.other.mobilizationPerTrip, '$')}${f('Trips', 'rates.other.trips', r.other.trips)}
          ${f('Equipment (lift / forklift)', 'rates.other.equipmentPerDay', r.other.equipmentPerDay, '$ / crew-day')}${f('Permit allowance', 'rates.other.permitAllowance', r.other.permitAllowance, '$')}${f('Engineering / delegated design', 'rates.other.engineeringAllowance', r.other.engineeringAllowance, '$')}</div></div>`;
    },
    finish() {
      const r = work.rates;
      return `<div class="group"><h3>Finishes</h3><table class="lib-table"><thead><tr><th>Finish</th><th class="n">$/lb</th><th class="n">Weight ×</th><th class="n">$/sq ft</th><th class="n">Minimum $</th></tr></thead><tbody>
        ${Object.entries(r.finish).map(([k, v]) => `<tr><td>${esc(v.name)}</td><td class="n">${inp(`rates.finish.${k}.perLb`, v.perLb, 'num', 'width:80px;text-align:right')}</td><td class="n">${inp(`rates.finish.${k}.weightFactor`, v.weightFactor ?? 1, 'num', 'width:64px;text-align:right')}</td><td class="n">${inp(`rates.finish.${k}.perSqft`, v.perSqft, 'num', 'width:80px;text-align:right')}</td><td class="n">${inp(`rates.finish.${k}.minCharge`, v.minCharge, 'num', 'width:90px;text-align:right')}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="group"><h3>Default markups <span class="sub">for new bids</span></h3><div class="formgrid">
          ${Object.entries({ materialPct: 'Material markup %', overheadPct: 'Labor overhead %', contingencyPct: 'Contingency %', profitPct: 'Profit %', taxOnMaterialPct: 'Sales tax on material %' }).map(([k, l]) => `<div class="q"><label>${l}</label>${inp(`rates.markup.${k}`, r.markup[k])}</div>`).join('')}</div>
          <div class="help">The open bid keeps its own markups (Review step). <a href="#" data-do="applyMarkup">Apply these to the open bid</a></div></div>
        <div class="group"><h3>Company & branding</h3><p style="margin:0">Company details, logo, colors and report wording are in <a href="#" data-do="openSettings">Settings &amp; branding</a>.</p></div>
        <div class="group"><h3>Default clarifications & exclusions</h3><textarea class="inp" rows="7" data-lp="rates.clarifications" data-t="text">${esc(r.clarifications)}</textarea></div>`;
    },
    data() {
      return `<p style="margin-top:0">The library is shared by every bid${app.storage.mode === 'server' ? ' on the shop server' : ' in this browser'}. Back it up or move it to another machine as JSON.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" data-do="exportLib">${icon('down')}Export library JSON</button>
          <button class="btn" data-do="importLib">${icon('up')}Import library JSON</button>
          <button class="btn danger" data-do="resetLib">Reset everything to defaults</button></div>
        <p style="color:var(--ink-3);font-size:13px;margin-top:16px">${work.catalog.length} parts · ${work.sections.length} sections · storage: ${esc(app.storage.label)}</p>`;
    },
  };

  const syncShowAll = () => {
    const box = root.querySelector('[data-show-all]'); if (!box) return;
    const list = matchingSections(), shown = list.filter((s) => !s.hidden).length;
    box.checked = list.length > 0 && shown === list.length;
    box.indeterminate = shown > 0 && shown < list.length;
  };
  const draw = () => { root.querySelector('.tabs').outerHTML = tabsHTML(); api.setBody(R[cur]()); syncShowAll(); };
  draw();

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-ltab]'); if (t) { cur = t.dataset.ltab; draw(); return; }
    if (e.target.closest('[data-cancel]')) {
      if (dirty && !(await confirmBox('Discard unsaved library changes?', { ok: 'Discard', danger: true }))) return;
      api.close(); return;
    }
    if (e.target.closest('[data-save]')) { await app.setLibrary(work); dirty = false; root.querySelector('#libDirty').textContent = 'Saved'; toast('Library saved'); return; }
    const del = e.target.closest('[data-del]'); if (del) { work.catalog = work.catalog.filter((p) => p.id !== del.dataset.del); markDirty(); draw(); return; }
    const ds = e.target.closest('[data-delsec]'); if (ds) { work.sections = work.sections.filter((s) => s.key !== ds.dataset.delsec); markDirty(); draw(); return; }
    const d = e.target.closest('[data-do]'); if (!d) return;
    e.preventDefault();
    const act = d.dataset.do;
    if (act === 'addPart') { const role = filt.role || 'anchor'; work.catalog.unshift({ id: uid('u'), role, mfr: filt.mfr || 'Shop / generic', name: 'New part', partNo: '', unit: ROLES[role].unit, price: 0, placeholder: false }); markDirty(); draw(); }
    if (act === 'exportCSV') exportBox('Parts catalog CSV', 'stairflow-parts.csv', catalogToCSV(work.catalog), 'text/csv');
    if (act === 'importCSV') {
      const f = await pickFile('.csv,text/csv'); if (!f) return;
      const r = mergeCatalogCSV(work.catalog, f.text); work.catalog = r.catalog; markDirty(); draw();
      toast(`Imported: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (unknown role)` : ''}`, 4000);
    }
    if (act === 'addSection') {
      const v = (id) => root.querySelector(id).value.trim(), nv = (id) => parseFloat(v(id));
      const shape = v('#ns_shape'), uses = [...root.querySelectorAll('.ns_use:checked')].map((x) => x.value);
      const s = { key: `C_${uid('s')}`.replace(/[^A-Za-z0-9_]/g, ''), name: v('#ns_name'), shape, family: FAM_OF[shape], d: nv('#ns_d'), w: nv('#ns_w'), t: nv('#ns_t') || 0, uses, stockFt: shape === 'chan' ? 40 : 20, costPerFt: null, custom: true, fy: shape === 'rect' ? 50 : 36 };
      if (['round', 'sqbar', 'rdbar'].includes(shape)) s.w = s.d;
      if (shape === 'plate') s.t = s.w;
      if (shape === 'chan') { s.tw = s.t; s.tf = nv('#ns_tf'); }
      const wt = nv('#ns_wt'); if (wt > 0) s.wtPerFt = wt;
      const err = !s.name ? 'Give it a name' : !(s.d > 0) || !(s.w > 0) ? 'Depth and width must be positive' : ['rect', 'round', 'angle', 'chan'].includes(shape) && !(s.t > 0) ? 'Wall / web thickness is required' : shape === 'chan' && !(s.tf > 0 && s.wtPerFt > 0) ? 'Channels need tf and a verified lb/ft' : !uses.length ? 'Pick at least one use' : !(area(s) > 0) ? 'Those dimensions give no area' : '';
      if (err) { toast(err, 4000); return; }
      if (work.sections.some((x) => x.name.trim().toLowerCase() === s.name.toLowerCase())) { toast('A section with that name already exists'); return; }
      work.sections.push(s); markDirty(); draw(); toast(`Added ${s.name}`);
    }
    if (act === 'showAll' || act === 'hideAll') {
      const q = sfilt.q.toLowerCase().replace(/\s+/g, '');
      for (const s of work.sections) if ((!sfilt.family || s.family === sfilt.family) && (!sfilt.use || (s.uses || []).includes(sfilt.use)) && (!q || `${s.key}|${s.name}`.toLowerCase().replace(/\s+/g, '').includes(q))) s.hidden = act === 'hideAll';
      markDirty(); draw(); return;
    }
    if (act === 'openSettings' || act === 'openData') { if (dirty && !window.confirm('Leave Libraries without saving?')) return; app.openSettings(act === 'openData' ? 'data' : 'brand'); return; }
    if (act === 'applyMarkup') { app.store.mutate((p) => { p.markup = { ...work.rates.markup }; }); toast('Markups applied to this bid'); }
    if (act === 'exportLib') exportBox('Library JSON', 'stairflow-library.json', JSON.stringify(work, null, 1), 'application/json');
    if (act === 'importLib') {
      const f = await pickFile('.json,application/json'); if (!f) return;
      try { const j = JSON.parse(f.text); if (!j.sections || !j.catalog || !j.rates) throw new Error('not a StairFlow library'); work = j; markDirty(); draw(); toast('Library loaded — Save to keep it'); }
      catch (err) { toast(`Import failed: ${err.message}`); }
    }
    if (act === 'resetLib') { if (await confirmBox('Reset sections, parts, rates and finishes to the factory defaults?', { ok: 'Reset', danger: true })) { work = defaultLibrary(); markDirty(); draw(); } }
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.showAll !== undefined) {
      const on = el.checked;
      for (const s of matchingSections()) s.hidden = !on;
      markDirty(); draw(); return;
    }
    if (el.dataset.f) { filt[el.dataset.f] = el.value; draw(); return; }
    if (el.dataset.sf && el.dataset.sf !== 'q') { sfilt[el.dataset.sf] = el.value; draw(); return; }
    const path = el.dataset.lp; if (!path) return;
    const t = el.dataset.t; let v = el.value;
    if (t === 'num') { v = parseFloat(String(v).replace(/[$,]/g, '')); if (!isFinite(v)) { el.classList.add('bad'); return; } }
    if (t === 'nnum') { v = String(v).trim() === '' ? null : parseFloat(String(v).replace(/[$,]/g, '')); if (v !== null && !(v >= 0)) { el.classList.add('bad'); return; } }
    if (t === 'bool') v = v === 'true';
    if (t === 'notbool') v = !el.checked;
    el.classList.remove('bad');
    setPath(work, path, v);
    const m = path.match(/^catalog\.(\d+)\.(role|price)$/);
    if (m) { const p = work.catalog[+m[1]]; if (m[2] === 'role') p.unit = ROLES[v].unit; p.placeholder = false; }
    markDirty();
    if (m && m[2] === 'role') draw();
  });
  root.addEventListener('input', (e) => {
    const key = e.target.dataset.sf === 'q' ? 'sf' : e.target.dataset.f === 'q' ? 'f' : null; if (!key) return;
    (key === 'sf' ? sfilt : filt).q = e.target.value; const pos = e.target.selectionStart; draw();
    const q = root.querySelector(`[data-${key}="q"]`); q.focus(); q.setSelectionRange(pos, pos);
  });
}
