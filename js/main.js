// filename: js/main.js
// Boot + the recompute loop: store -> stair solver -> model -> estimate -> checks -> views.

import { createStorage } from './storage.js';
import { defaultLibrary, newProject, normalizeProject, normalizeLibrary, createStore, FINISH_COLORS, CONFIGS, TREADS } from './state.js';
import { resolveStair } from './stair.js';
import { buildModel } from './geometry.js';
import { estimate, compareTreads } from './estimate.js';
import { codeCheck, checkSummary } from './codecheck.js';
import { Viewer3D } from './viewer3d.js';
import { View2D } from './draw2d.js';
import { Wizard, STEPS } from './ui/wizard.js';
import { SummaryPanel } from './ui/summary.js';
import { openLibraries } from './ui/libraries.js';
import { openSettings } from './ui/settings.js';
import { openProposal } from './ui/proposal.js';
import { openDialog, toast, exportBox, pickFile, confirmBox, download } from './ui/dialogs.js';
import { icon } from './ui/icons.js';
import { VERSION } from './version.js';
import { money, ftIn, inch, debounce, esc, deepClone, uid } from './util.js';

const $ = (id) => document.getElementById(id);
const app = { selection: null, refitNext: false, viewMode: '3d', twoD: 'elev' };
window.stairflow = app; // handy in the console

// --------------------------------------------------------------- recompute
function recompute({ refit = false } = {}) {
  const p = app.store.project, lib = app.store.lib;
  app.layout = resolveStair(p, lib);
  app.model = buildModel(p, lib, app.layout);
  app.est = estimate(p, lib, app.model, app.layout);
  app.checks = codeCheck(p, lib, app.layout, app.model);
  app._cmp = null;
  const fc = FINISH_COLORS[p.color] || FINISH_COLORS.primer;
  app.viewer.setFinish(fc.hex, fc.metal, fc.rough);
  const rf = refit || app.refitNext || !app.viewer.userMoved; app.refitNext = false;
  app.viewer.update(app.model, p, { refit: rf });
  app.view2d.update(app.layout, app.model, p, { refit: rf && !app.view2d.userMoved });
  if (app.selection && !elementOf(app.selection.el)) app.select(null);
  else showSel();
  app.summary.render();
  updateTopbar();
  app.wizard.afterModel();
}
app.compareTreads = () => (app._cmp ||= compareTreads(app.store.project, app.store.lib));
const elementOf = (id) => app.layout?.flights.find((f) => f.id === id) || app.layout?.landings.find((l) => l.id === id) || null;

let raf = 0, flags = {};
function schedule(what) {
  flags[what] = true;
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0; const f = flags; flags = {};
    recompute({ refit: !!f.load });
    if (f.load || f.history || f.library) app.wizard.render();
    if (!f.library) autosave();
  });
}

function updateTopbar() {
  const p = app.store.project, e = app.est;
  $('tbTotal').textContent = money(e.total);
  $('tbPerLF').textContent = e.risers ? `${money(e.perRiser)} / riser · ${e.risers} R` : '— / riser';
  if (document.activeElement !== $('projName')) $('projName').value = p.meta.name;
  const cs = checkSummary(app.checks);
  const chip = $('codeChip'); chip.classList.toggle('fail', cs.fail > 0); chip.classList.toggle('warn', !cs.fail && cs.warn > 0);
  $('codeChipTxt').textContent = cs.fail ? `${cs.fail} code issue${cs.fail > 1 ? 's' : ''}` : cs.warn ? `${cs.warn} warning${cs.warn > 1 ? 's' : ''}` : 'Code OK';
  $('btnUndo').disabled = !app.store.canUndo(); $('btnRedo').disabled = !app.store.canRedo();
  document.title = `${p.meta.name} — StairFlow`;
}

// --------------------------------------------------------------- save / load
let saveSeq = 0;
const autosave = debounce(() => app.save(false), 900);
app.save = async (loud) => {
  const p = app.store.project, e = app.est, seq = ++saveSeq;
  $('saveState').textContent = 'Saving…';
  try {
    const ok = await app.storage.saveProject(p, { total: e.total, risers: e.risers, config: p.layout.config, treads: p.treads.type });
    app.storage.prefs.set('sf.last', p.id);
    if (seq === saveSeq) $('saveState').textContent = ok === false ? 'Not saved — browser storage blocked' : `Saved ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${app.storage.mode === 'server' ? ' · shop server' : ''}`;
    if (loud) toast(ok === false ? 'Could not save — use File → Export bid' : 'Saved');
  } catch (err) { $('saveState').textContent = 'Save failed'; if (loud) toast(`Save failed: ${err.message}`); }
};
app.setLibrary = async (lib) => {
  app.store.setLib(normalizeLibrary(deepClone(lib)));
  try { await app.storage.saveLibrary(app.store.lib); } catch (err) { toast(`Library not saved: ${err.message}`); }
};
function loadProject(p, { step } = {}) {
  app.store.replace(normalizeProject(p, app.store.lib));
  app.selection = null;
  if (step != null) app.wizard.step = step;
}

// --------------------------------------------------------------- selection
app.select = (sel) => {
  app.selection = sel && elementOf(sel.el) ? sel : null;
  app.viewer.setSelection(app.selection); app.view2d.setSelection(app.selection);
  showSel();
};
function showSel() {
  const box = $('selInfo'), sel = app.selection;
  const el = sel && elementOf(sel.el);
  if (!el) { box.hidden = true; return; }
  box.hidden = false;
  if (el.n) {
    const F = el, st = F.stringer;
    const sides = Object.entries(F.sides).map(([k, v]) => `${k} ${v}`).join(', ');
    box.innerHTML = `<b>${esc(F.name)}</b> — ${F.n} R @ ${inch(F.r)}, ${F.t} T @ ${inch(F.g)} = ${ftIn(F.run)} run · ${(F.theta * 180 / Math.PI).toFixed(1)}°<br>Stringer ${esc(st?.sec?.name || '')} × ${ftIn(st?.len || 0)} · EL ${ftIn(F.z0)} → ${ftIn(F.z1)} · ${esc(sides)}
      <div style="margin-top:6px;display:flex;gap:6px"><button class="btn small" data-sel="rise">Edit rise & run</button><button class="btn small" data-sel="build">Stringers & treads</button><button class="btn small ghost" data-sel="clear">Clear</button></div>`;
  } else {
    const L = el, R = L.rect;
    box.innerHTML = `<b>${esc(L.name)}</b> — ${ftIn(R.x1 - R.x0)} × ${ftIn(R.y1 - R.y0)} at EL ${ftIn(L.z)}${L.steel ? '' : ' · building slab'} · edges: ${esc([...new Set(L.edges.map((e) => e.type))].join(', '))}
      <div style="margin-top:6px;display:flex;gap:6px"><button class="btn small" data-sel="landings">Landing framing</button><button class="btn small" data-sel="rise">Depth</button><button class="btn small ghost" data-sel="clear">Clear</button></div>`;
  }
}
$('selInfo').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sel]'); if (!b) return;
  if (b.dataset.sel === 'clear') return app.select(null);
  app.wizard.go(STEPS.findIndex((s) => s.id === b.dataset.sel));
});
app.editMember = (sel) => {
  if (!sel) return;
  const el = elementOf(sel.el);
  app.select(el ? sel : null);
  const step = { stringer: 'build', tread: 'build', rail: 'rails', landing: 'landings' }[sel.kind] || (el?.n ? 'rise' : 'landings');
  const i = STEPS.findIndex((s) => s.id === step);
  if (i >= 0) app.wizard.go(i);
};

// --------------------------------------------------------------- exports
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const slug = (s) => String(s || 'stair').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'stair';
app.exportBOM = () => {
  const e = app.est, p = app.store.project;
  const rows = [['Type', 'Item', 'Maker', 'Part #', 'Qty', 'Unit', 'Net', 'Buy', 'Weight lb', 'Cost']];
  for (const l of e.stock) rows.push(['Stock', l.name, '', '', l.sticks || l.buyFt.toFixed(1), l.sticks ? `${l.stockFt}' pcs` : 'ft', `${l.netFt.toFixed(2)} ft`, `${l.buyFt.toFixed(1)} ft`, l.buyWeight.toFixed(1), l.cost.toFixed(2)]);
  for (const s of e.sheets) rows.push(['Sheet', s.name, '', '', s.sqft.toFixed(1), 'sq ft', '', '', s.weight.toFixed(1), s.cost.toFixed(2)]);
  for (const pl of e.plates) rows.push(['Plate', pl.name, '', '', pl.qty, 'ea', '', '', pl.weight.toFixed(1), pl.cost.toFixed(2)]);
  for (const pt of e.parts) rows.push(['Part', pt.part?.name || pt.label, pt.part?.mfr || '', pt.part?.partNo || '', pt.qty, pt.unit, '', '', '', pt.cost.toFixed(2)]);
  if (e.concrete.cy) rows.push(['Concrete', e.concrete.byUs ? 'Concrete fill (by us)' : 'Concrete fill (by others)', '', '', e.concrete.cy.toFixed(2), 'cy', '', '', '', e.concrete.cost.toFixed(2)]);
  rows.push([], ['Labor', 'Shop fabrication', '', '', e.labor.fabHrs.toFixed(2), 'hr', '', '', '', e.labor.fabCost.toFixed(2)], ['Labor', 'Field install', '', '', e.labor.installHrs.toFixed(2), 'hr', '', '', '', e.labor.installCost.toFixed(2)], ['Labor', 'Shop drawings', '', '', e.labor.draftHrs.toFixed(2), 'hr', '', '', '', e.labor.draftCost.toFixed(2)], ['Labor', 'Field measure', '', '', e.labor.measureHrs.toFixed(2), 'hr', '', '', '', e.labor.measureCost.toFixed(2)]);
  rows.push([], ['Total', 'Sell price', '', '', e.risers, 'risers', '', '', e.weight.toFixed(0), e.total.toFixed(2)]);
  exportBox('Bill of materials (CSV)', `${slug(p.meta.name)}-bom.csv`, rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv');
};
app.showCutList = () => {
  const m = app.model, p = app.store.project;
  const csv = [['Mark', 'Piece', 'Qty', 'Length (ft-in)', 'Length (in)', 'Note'], ...m.cut.map((c) => [c.mark, c.desc, c.qty, ftIn(c.len), c.len.toFixed(3), c.note || ''])].map((r) => r.map(q).join(',')).join('\n');
  const api = openDialog({
    title: 'Cut list',
    body: `<p style="margin-top:0;color:var(--ink-2)">Overall lengths for ordering and nesting. Final cuts, holes and copes come off the shop drawings.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Mark</th><th>Piece</th><th class="n">Qty</th><th class="n">Length</th><th>Note</th></tr></thead><tbody>
      ${m.cut.map((c) => `<tr><td>${esc(c.mark)}</td><td>${esc(c.desc)}</td><td class="n num">${c.qty}</td><td class="n num">${ftIn(c.len)}</td><td style="color:var(--ink-3)">${esc(c.note || '')}</td></tr>`).join('')}</tbody></table></div>`,
    foot: `<button class="btn primary" data-dl>${icon('down')}Download CSV</button>`,
  });
  api.root.querySelector('[data-dl]').onclick = () => { download(`${slug(p.meta.name)}-cutlist.csv`, csv, 'text/csv'); toast('Downloading cut list'); };
};
function exportProject() { const p = app.store.project; exportBox('Bid file (JSON)', `${slug(p.meta.name)}.stairflow.json`, JSON.stringify(p, null, 1), 'application/json'); }
async function importProject() {
  const f = await pickFile('.json,application/json'); if (!f) return;
  try { const j = JSON.parse(f.text); if (!j.layout || !j.treads || !j.stringer) throw new Error('not a StairFlow bid'); j.id = j.id || uid('prj'); loadProject(j); toast(`Opened ${j.meta?.name || f.name}`); }
  catch (err) { toast(`Import failed: ${err.message}`); }
}
function snapshotPNG() {
  const url = app.viewer.snapshot(1800, 1100);
  const api = openDialog({ title: '3D image', body: `<img src="${url}" alt="3D view" style="width:100%;border-radius:8px;border:1px solid var(--line)"><p style="color:var(--ink-3);font-size:13px">Right-click the image to copy or save it if the download button is blocked.</p>`, foot: `<button class="btn primary" data-dl>${icon('down')}Download PNG</button>` });
  api.root.querySelector('[data-dl]').onclick = async () => { const b = await (await fetch(url)).blob(); download(`${slug(app.store.project.meta.name)}-3d.png`, b); };
}

async function openProjects() {
  const list = await app.storage.listProjects();
  const cur = app.store.project.id;
  const row = (x) => `<div class="projrow"><div><b>${esc(x.name || 'Untitled')}</b><span>${esc(x.client || '')}${x.client ? ' · ' : ''}${x.config ? esc(CONFIGS[x.config]?.name || x.config) : ''}${x.treads ? ` · ${esc(TREADS[x.treads]?.name || x.treads)}` : ''}${x.risers ? ` · ${x.risers} R` : ''} · ${x.total != null ? money(x.total) : ''} · ${x.updatedAt ? new Date(x.updatedAt).toLocaleString() : ''}</span></div>
    ${x.id === cur ? '<span class="tag">open</span>' : `<button class="btn small" data-open="${esc(x.id)}">Open</button>`}<button class="x-btn" data-delp="${esc(x.id)}" title="Delete" aria-label="Delete bid">${icon('trash')}</button></div>`;
  const api = openDialog({
    title: 'Bids', narrow: false,
    body: `<p style="margin-top:0;color:var(--ink-2)">Saved in: <b>${esc(app.storage.label)}</b>${app.storage.mode === 'local' ? ' (run the StairFlow server to share bids across the shop)' : ''}.</p><div class="projlist">${list.map(row).join('') || '<div class="empty">No saved bids yet.</div>'}</div>`,
    foot: `<button class="btn" data-import>${icon('up')}Import bid JSON</button><button class="btn primary" data-new>${icon('plus')}New bid</button>`,
  });
  api.root.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]');
    if (o) { const p = await app.storage.loadProject(o.dataset.open); if (p) { loadProject(p); api.close(); toast(`Opened ${p.meta.name}`); } else toast('Could not load that bid'); }
    const d = e.target.closest('[data-delp]');
    if (d && await confirmBox('Delete this bid? This cannot be undone.', { ok: 'Delete', danger: true })) { await app.storage.deleteProject(d.dataset.delp); if (d.dataset.delp === cur) newBid(); toast('Deleted'); openProjects(); }
    if (e.target.closest('[data-new]')) { api.close(); newBid(); }
    if (e.target.closest('[data-import]')) { api.close(); importProject(); }
  });
}
function newBid() { loadProject(newProject(app.store.lib), { step: 1 }); toast('New bid started'); }
function duplicateBid() { const p = deepClone(app.store.project); p.id = uid('prj'); p.meta.name = `${p.meta.name} (copy)`; p.createdAt = p.updatedAt = Date.now(); loadProject(p); toast('Duplicated'); }

// --------------------------------------------------------------- view controls
function setMode(m) {
  app.viewMode = m; app.storage.prefs.set('sf.view', m);
  const two = m === 'plan' || m === 'elev' ? m : app.twoD;
  if (m === 'plan' || m === 'elev') app.twoD = m;
  app.view2d.setMode(two);
  $('views').classList.toggle('split', m === 'split');
  $('view3d').classList.toggle('hidden', m === 'plan' || m === 'elev');
  $('view2d').classList.toggle('hidden', m === '3d');
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('camPill').style.display = m === 'plan' || m === 'elev' ? 'none' : '';
  $('canvasPill').style.display = m === 'plan' || m === 'elev' ? 'none' : '';
  $('viewHint').textContent = m === '3d' ? 'Drag to orbit · right-drag to pan · scroll to zoom · click to select · double-click a member to edit' : 'Drag to pan · scroll to zoom · double-click to fit · click a flight or landing';
  requestAnimationFrame(() => { app.viewer.resize(); if (!app.viewer.userMoved) app.viewer.setCam('iso'); app.view2d.fit(!app.view2d.userMoved); app.view2d.redraw(); });
}
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
document.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = () => { app.viewer.setCam(b.dataset.cam); app.viewer.userMoved = b.dataset.cam !== 'iso'; }; });
document.querySelectorAll('[data-show]').forEach((b) => {
  b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
    app.viewer.setShow(b.dataset.show, on);
    if (b.dataset.show === 'dims') { app.view2d.showDims = on; app.view2d.redraw(); }
  };
});

// --------------------------------------------------------------- theme
let viewerTheme = null;
function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}
function applyTheme(pref) {
  app.themePref = pref; app.storage.prefs.set('sf.theme', pref);
  if (pref === 'auto') { if (viewerTheme) document.documentElement.dataset.theme = viewerTheme; else delete document.documentElement.dataset.theme; }
  else document.documentElement.dataset.theme = pref;
  syncViewerTheme();
}
function syncCanvasSwatch() {
  const input = $('canvasColor'); if (input) input.value = app.storage.prefs.get('sf.canvas') || app.viewer.themeCanvasColor();
}
function syncViewerTheme() {
  app.viewer.setTheme(isDark());
  if (!app.storage.prefs.get('sf.canvas')) syncCanvasSwatch();
}

// --------------------------------------------------------------- menus
const MENUS = () => [
  ['File', [
    ['New bid', 'file', 'newBid'], ['Open…', 'open', 'open', 'Ctrl+O'], ['Save now', 'save', 'save', 'Ctrl+S'], ['Duplicate bid', 'dup', 'dup'], '-',
    ['Import bid (JSON)…', 'up', 'import'], ['Export bid (JSON)', 'down', 'export'], ['Export BOM (CSV)', 'table', 'bom'], ['Cut list…', 'table', 'cut'], ['Save 3D image…', 'camera', 'png'], '-',
    ['Proposal…', 'print', 'proposal', 'Ctrl+P'], '-',
    ['Settings & branding…', 'wrench', 'set:brand'],
  ]],
  ['Edit', [['Undo', 'x', 'undo', 'Ctrl+Z'], ['Redo', 'x', 'redo', 'Ctrl+Y'], '-', ['Clear selection', 'x', 'clearSel', 'Esc']]],
  ['View', [
    ['3D', 'cube', 'm3d', '', () => app.viewMode === '3d'], ['Plan', 'table', 'mplan', '', () => app.viewMode === 'plan'], ['Elevation', 'stairs', 'melev', '', () => app.viewMode === 'elev'], ['Split', 'table', 'msplit', '', () => app.viewMode === 'split'], '-',
    ['Fit to view', 'cube', 'fit'], '-',
    ['Theme: auto', 'sun', 'tauto', '', () => app.themePref === 'auto'], ['Theme: light', 'sun', 'tlight', '', () => app.themePref === 'light'], ['Theme: dark', 'sun', 'tdark', '', () => app.themePref === 'dark'], '-',
    ['Estimate panel', 'table', 'summary', '', () => !$('app').classList.contains('no-summary')],
  ]],
  ['Libraries', [
    ['Parts catalog & prices…', 'book', 'lib:parts'], ['Steel sections…', 'book', 'lib:sections'], ['Labor & rates…', 'wrench', 'lib:labor'], ['Finishes & markups…', 'wrench', 'lib:finish'], ['Backup / restore…', 'down', 'lib:data'], '-',
    ['Pricing method…', 'wrench', 'set:pricing'], ['Import private shop data…', 'up', 'set:data'],
  ]],
  ['Help', [['Quick start', 'help', 'help'], ['Keyboard shortcuts', 'help', 'keys'], ['About & limits', 'help', 'about']]],
];
function renderMenus() {
  const item = (it) => (it === '-' ? '<hr>' : `<button data-m="${it[2]}" ${it[4] ? `role="menuitemcheckbox" aria-checked="${it[4]()}"` : 'role="menuitem"'}>${icon(it[1])}<span>${it[0]}</span>${it[3] ? `<kbd>${it[3]}</kbd>` : ''}</button>`);
  const menus = MENUS();
  $('menus').innerHTML = menus.map(([n, items]) => `<div class="menu"><button aria-haspopup="true">${n}</button><div class="drop" role="menu">${items.map(item).join('')}</div></div>`).join('')
    + `<div class="menu compact"><button aria-haspopup="true" aria-label="Menu">☰</button><div class="drop" role="menu" style="max-height:70vh;overflow:auto">${menus.map(([n, items]) => `<div class="hd">${n}</div>${items.filter((i) => i !== '-').map(item).join('')}`).join('')}</div></div>`;
}
$('menus').addEventListener('click', (e) => {
  const head = e.target.closest('.menu > button');
  if (head) { const m = head.parentElement; const was = m.classList.contains('open'); closeMenus(); if (!was) m.classList.add('open'); e.stopPropagation(); return; }
  const it = e.target.closest('[data-m]'); if (it) { closeMenus(); runMenu(it.dataset.m); }
});
$('menus').addEventListener('mouseover', (e) => { const m = e.target.closest('.menu'); const open = $('menus').querySelector('.menu.open'); if (open && m && m !== open) { closeMenus(); m.classList.add('open'); } });
document.addEventListener('click', () => closeMenus());
function closeMenus() { $('menus').querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open')); }

function runMenu(a) {
  if (a.startsWith('lib:')) return app.openLibraries(a.slice(4));
  if (a.startsWith('set:')) return app.openSettings(a.slice(4));
  ({
    newBid, open: openProjects, save: () => app.save(true), dup: duplicateBid, import: importProject, export: exportProject, bom: app.exportBOM, cut: app.showCutList, png: snapshotPNG, proposal: app.openProposal,
    undo: () => app.store.undo(), redo: () => app.store.redo(), clearSel: () => app.select(null),
    m3d: () => setMode('3d'), mplan: () => setMode('plan'), melev: () => setMode('elev'), msplit: () => setMode('split'), fit: () => { app.viewer.setCam('iso'); app.view2d.userMoved = false; app.view2d.fit(true); app.view2d.redraw(); },
    tauto: () => applyTheme('auto'), tlight: () => applyTheme('light'), tdark: () => applyTheme('dark'),
    summary: () => { $('app').classList.toggle('no-summary'); requestAnimationFrame(() => app.viewer.resize()); },
    help: showHelp, keys: showKeys, about: showAbout,
  }[a] || (() => {}))();
  renderMenus();
}

function showHelp() {
  openDialog({ title: 'Quick start', narrow: true, body: `<ol style="padding-left:20px;margin:0;line-height:1.6">
    <li><b>Project</b> — pick the code basis (IBC, IRC, OSHA). Every check follows it.</li>
    <li><b>Layout</b> — straight, in-line landing, L, U / switchback, or a multi-story tower. Mark the wall sides.</li>
    <li><b>Rise & run</b> — type the floor-to-floor height; risers solve to the code max. Set tread, width, landing depth.</li>
    <li><b>Stringers</b> — channel, plate or monostringer; every tread card shows this stair's price with that tread.</li>
    <li><b>Landings / Rails / Connect</b> — defaults are a typical commercial pan stair; change what the job needs.</li>
    <li><b>Review</b> — markups, tread alternates, then open the proposal and print it to PDF.</li></ol>
    <p>In <b>3D</b>, click to select a flight or landing; double-click a stringer, tread, rail or landing to jump to the step that edits it.</p>
    <p>The <b>Elevation</b> view unfolds the stair along the walking line with riser / tread dims and stringer lengths. The <b>Cut list</b> tab gives overall piece lengths.</p>
    <p>Load real prices once in <b>Libraries → Parts catalog</b> (CSV import works) and tune <b>Labor & rates</b> to your shop.</p>` });
}
function showKeys() {
  openDialog({ title: 'Keyboard shortcuts', narrow: true, body: `<table><tbody>${[['Ctrl+Z', 'Undo'], ['Ctrl+Y / Ctrl+Shift+Z', 'Redo'], ['Ctrl+S', 'Save'], ['Ctrl+O', 'Open bids'], ['Ctrl+P', 'Proposal'], ['↑ / ↓ in a length box', 'Nudge'], ['Enter', 'Commit a length'], ['Esc', 'Clear selection']].map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('')}</tbody></table>` });
}
function changelogHTML(md) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  let html = '', list = false;
  const endList = () => { if (list) { html += '</ul>'; list = false; } };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { endList(); continue; }
    if (line.startsWith('### ')) { endList(); html += `<h3>${inline(line.slice(4))}</h3>`; }
    else if (line.startsWith('## ')) { endList(); html += `<h2>${inline(line.slice(3))}</h2>`; }
    else if (line.startsWith('# ')) { endList(); html += `<h1>${inline(line.slice(2))}</h1>`; }
    else if (line.startsWith('- ')) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(line.slice(2))}</li>`; }
    else { endList(); html += `<p>${inline(line)}</p>`; }
  }
  endList();
  return html;
}
async function showChangelog() {
  let md;
  try {
    const r = await fetch('CHANGELOG.md', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    md = await r.text();
  } catch (err) {
    openDialog({ title: `StairFlow ${VERSION}`, narrow: true, body: `<p style="margin:0">Could not load the changelog: ${esc(err.message)}</p>` });
    return;
  }
  openDialog({ title: `StairFlow ${VERSION} — changelog`, body: `<div class="md">${changelogHTML(md)}</div>` });
}
{
  const v = document.getElementById('appVersion');
  if (v) { v.textContent = `v${VERSION}`; v.setAttribute('aria-label', `StairFlow version ${VERSION} — changelog`); v.onclick = showChangelog; }
}
function showAbout() {
  const api = openDialog({ title: 'About StairFlow Estimator', narrow: true, body: `<p style="margin-top:0"><b>Version ${VERSION}</b> · <a href="#" data-changelog>What's new</a></p><p>Steel stair layout and pricing — the sister app to RailFlow. Runs entirely on your machine; no data leaves it.</p>
    <p><b>Limits.</b> Code checks screen the selected basis (IBC 2021 by default) — they are not an engineered design. The stringer and landing screens are simple-span bending and deflection under uniform load; connections, anchorage, supporting structure, torsion, vibration and concentrated loads are not checked. Confirm with the AHJ and the engineer of record.</p>
    <p><b>Prices.</b> Purchased-part prices ship as placeholders with blank part numbers. Maker names describe each company's general product families; verify every item against their current catalogs.</p>
    <p style="color:var(--ink-3);font-size:13px">Storage: ${esc(app.storage.label)} · Three.js (MIT) · Barlow fonts (OFL)</p>` });
  api.root.querySelector('[data-changelog]').onclick = (e) => { e.preventDefault(); showChangelog(); };
}

// --------------------------------------------------------------- boot
async function boot() {
  app.storage = await createStorage();
  const lib = normalizeLibrary(await app.storage.loadLibrary().catch(() => null) || defaultLibrary());
  const lastId = app.storage.prefs.get('sf.last');
  let project = lastId ? await app.storage.loadProject(lastId).catch(() => null) : null;
  project = project ? normalizeProject(project, lib) : newProject(lib);
  app.store = createStore(project, lib);
  viewerTheme = document.documentElement.dataset.theme || null;

  app.viewer = new Viewer3D($('view3d'), { onPick: (s) => app.select(s), onDblPick: (s) => app.editMember(s) });
  app.view2d = new View2D($('view2d'), { onPick: (s) => app.select(s) });
  app.wizard = new Wizard(app);
  app.summary = new SummaryPanel(app);
  app.openLibraries = (tab) => openLibraries(app, tab);
  app.openSettings = (tab) => openSettings(app, tab);
  app.openProposal = () => openProposal(app);

  applyTheme(app.storage.prefs.get('sf.theme') || 'auto');
  const savedCanvas = app.storage.prefs.get('sf.canvas');
  if (savedCanvas) app.viewer.setCanvasColor(savedCanvas);
  syncCanvasSwatch();
  $('canvasColor').addEventListener('input', (e) => {
    app.viewer.setCanvasColor(e.target.value);
    app.storage.prefs.set('sf.canvas', e.target.value);
  });
  $('canvasReset').onclick = () => {
    app.viewer.setCanvasColor(null);
    app.storage.prefs.del('sf.canvas');
    syncCanvasSwatch();
  };
  new MutationObserver(() => { if (app.themePref === 'auto') { viewerTheme = document.documentElement.dataset.theme || null; syncViewerTheme(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => syncViewerTheme());
  renderMenus();

  app.store.on(schedule);
  $('projName').addEventListener('input', (e) => app.store.set('meta.name', e.target.value));
  $('btnUndo').onclick = () => app.store.undo();
  $('btnRedo').onclick = () => app.store.redo();
  $('btnProposal').onclick = () => app.openProposal();
  const drawer = (tab) => { if (tab) app.summary.tab = tab; app.summary.render(); if (matchMedia('(max-width: 1180px)').matches) $('app').classList.toggle('show-summary'); else $('app').classList.remove('no-summary'); };
  $('priceChip').onclick = () => drawer('breakdown');
  $('codeChip').onclick = () => drawer('code');

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey, typing = e.target.matches('input, textarea, select');
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? app.store.redo() : app.store.undo(); }
    else if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); app.store.redo(); }
    else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); app.save(true); }
    else if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openProjects(); }
    else if (mod && e.key.toLowerCase() === 'p' && !$('dlg').open) { e.preventDefault(); app.openProposal(); }
    else if (e.key === 'Escape' && !$('dlg').open) { app.select(null); closeMenus(); $('app').classList.remove('show-summary'); }
  });

  setMode(app.storage.prefs.get('sf.view') || '3d');
  recompute({ refit: true });
  app.wizard.go(lastId && project.id === lastId ? 2 : 1);
  $('saveState').textContent = app.storage.mode === 'server' ? 'Shop server connected' : 'Saved in this browser';
}

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:auto 16px 16px 16px;background:#c42b2b;color:#fff;padding:14px 16px;border-radius:10px;z-index:999;font:14px system-ui">StairFlow failed to start: ${esc(err.message)}</div>`);
});
