// filename: js/ui/settings.js
// Settings: company & branding (logo, colors, report wording), the shop's pricing method,
// and private shop data (shop packs, a steel shapes database). Edits a working copy of the
// library; nothing changes until Save. Everything saved here lives in this browser or the
// shop server's data folder — never in the StairFlow repo.

import { openDialog, toast, download, pickFile } from './dialogs.js';
import { defaultLibrary } from '../state.js';
import { detectImport, planSteelDb, applyShopPack, libraryToShopPack, applySectionPlan, DB_FAMILIES, DB_DEFAULTS } from '../data/shopImport.js';
import { esc, getPath, setPath, deepClone } from '../util.js';
import { icon } from './icons.js';

const TABS = [['brand', 'Company & branding'], ['pricing', 'Pricing method'], ['data', 'Private shop data']];
const LOGO_MAX_W = 720, LOGO_MAX_H = 240;

/** Read an image file and downscale it to a PNG data URL small enough for browser storage. */
function readLogo(file) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type)) return rej(new Error('Pick a PNG, JPG, SVG or WebP image'));
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Could not read the file'));
    fr.onload = () => {
      const url = String(fr.result);
      if (file.type === 'image/svg+xml' && url.length < 150_000) return res(url); // vector stays vector
      const img = new Image();
      img.onerror = () => rej(new Error('Not a readable image'));
      img.onload = () => {
        const k = Math.min(1, LOGO_MAX_W / img.naturalWidth, LOGO_MAX_H / img.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png'));
      };
      img.src = url;
    };
    fr.readAsDataURL(file);
  });
}

export function openSettings(app, tab = 'brand') {
  let work = deepClone(app.store.lib);
  let cur = tab, dirty = false;
  let pending = null; // { kind, name, json, plan|result, opts }
  const tabsHTML = () => `<div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button data-stab="${k}" role="tab" aria-selected="${k === cur}">${l}</button>`).join('')}</div>`;
  const api = openDialog({
    title: 'Settings', tabs: tabsHTML(),
    foot: `<span id="setDirty" style="margin-right:auto;color:var(--ink-3);align-self:center"></span><button class="btn" data-close-set>Close</button><button class="btn primary" data-save-set>${icon('save')}Save settings</button>`,
  });
  const root = api.root;
  const markDirty = () => { dirty = true; root.querySelector('#setDirty').textContent = 'Unsaved changes'; };
  const v = (path, d = '') => getPath(work, path) ?? d;
  const txt = (path, label, ph = '', help = '') => `<div class="q"><label>${label}</label><input class="inp" data-sp="${path}" data-t="text" value="${esc(v(path))}" placeholder="${esc(ph)}">${help ? `<div class="help">${help}</div>` : ''}</div>`;
  const num = (path, label, suffix = '', { blank = false, help = '' } = {}) => `<div class="q"><label>${label}${suffix ? `<span class="val">${suffix}</span>` : ''}</label><input class="inp num" inputmode="decimal" data-sp="${path}" data-t="${blank ? 'nnum' : 'num'}" value="${esc(v(path, '') ?? '')}" ${blank ? 'placeholder="use steel $/lb"' : ''}>${help ? `<div class="help">${help}</div>` : ''}</div>`;
  const tog = (path, label) => `<div style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="sp_${path.replace(/\W/g, '_')}" data-sp="${path}" data-t="bool" ${v(path) ? 'checked' : ''} style="width:16px;height:16px;flex:none"><label for="sp_${path.replace(/\W/g, '_')}" style="font-weight:500;margin:0">${label}</label></div>`;

  const previewHeader = () => {
    const c = work.company || {}, r = work.report || {};
    const mark = r.showLogo && c.logo ? `<img src="${esc(c.logo)}" alt="" style="max-height:46px;max-width:180px;object-fit:contain">`
      : r.showMark !== false ? '<svg viewBox="0 0 32 32" width="34" height="34"><rect width="32" height="32" rx="7" fill="#1b1e22"/><path d="M5 26h6v-6h6v-6h6V8h5" fill="none" stroke="#e0592a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '';
    return `<div class="sheet" style="padding:16px 18px;--rep-accent:${esc(r.accent || '#e0592a')}">
      <div style="display:flex;gap:12px;align-items:center;border-bottom:2px solid var(--rep-accent);padding-bottom:10px">${mark}
        <div><b style="font:700 15px var(--font-c)">${esc(c.name || 'Your company')}</b><br><small style="color:#5b636d">${esc([c.address, c.phone, c.email, c.website].filter(Boolean).join(' · ') || 'Address · phone · email')}${c.license ? ` · Lic. ${esc(c.license)}` : ''}</small></div></div>
      <h1 style="margin-top:10px;color:var(--rep-accent)">${esc(r.title || 'Steel stair proposal')}</h1>
      <div style="display:flex;justify-content:space-between;border-top:2px solid #15181c;margin-top:8px;padding-top:6px;font:700 15px var(--font-c)">${r.priceFormat === 'tax' ? '<span>Subtotal · Sales tax · <span style="color:var(--rep-accent)">Total</span></span><span>$0,000</span>' : '<span>Lump sum, furnished &amp; installed</span><span>$0,000</span>'}</div>
      ${r.footer ? `<p style="margin:10px 0 0;font-size:11.5px;color:#5b636d">${esc(r.footer)}</p>` : ''}</div>`;
  };

  const R = {
    brand() {
      const c = work.company || {};
      return `<div class="grid2" style="gap:18px;align-items:start"><div>
        <div class="group"><h3>Company</h3><div class="formgrid">
          ${txt('company.name', 'Company name')}${txt('company.phone', 'Phone')}${txt('company.address', 'Address')}${txt('company.email', 'Email')}${txt('company.website', 'Website')}${txt('company.license', 'License / registration #')}</div></div>
        <div class="group"><h3>Logo <span class="sub">proposal header</span></h3>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <div style="width:200px;height:70px;border:1px dashed var(--line);border-radius:8px;display:grid;place-items:center;background:#fff">${c.logo ? `<img src="${esc(c.logo)}" alt="Company logo" style="max-width:190px;max-height:62px;object-fit:contain">` : '<span style="color:#8a929b;font-size:13px">No logo</span>'}</div>
            <button class="btn small" data-do="logo">${icon('up')}${c.logo ? 'Replace' : 'Upload'} logo</button>
            ${c.logo ? `<button class="btn small" data-do="unlogo">${icon('trash')}Remove</button>` : ''}</div>
          <div class="help" style="margin-top:6px">PNG, JPG, WebP or SVG. Raster logos are scaled to fit ${LOGO_MAX_W}×${LOGO_MAX_H}px and stored with your settings (this browser or the shop server) — not uploaded anywhere.</div></div>
        <div class="group"><h3>Reports</h3><div class="formgrid">
          ${txt('report.title', 'Proposal title', 'Steel stair proposal')}
          <div class="q"><label>Accent color</label><div style="display:flex;gap:8px;align-items:center"><input type="color" data-sp="report.accent" data-t="text" value="${esc(v('report.accent', '#e0592a'))}" style="width:46px;height:34px;border:0;background:none;padding:0"><span class="num" style="color:var(--ink-3)">${esc(v('report.accent', '#e0592a'))}</span></div></div>
          <div class="q"><label>Price shown to the customer</label><select class="inp" data-sp="report.priceFormat" data-t="text">
            <option value="lump" ${v('report.priceFormat') !== 'tax' ? 'selected' : ''}>Lump sum only</option>
            <option value="tax" ${v('report.priceFormat') === 'tax' ? 'selected' : ''}>Subtotal, sales tax, total</option></select>
            <div class="help">Either way the proposal never shows per-line prices or labor unless you tick "Show breakdown" when printing.</div></div>
          ${txt('report.signatureLabel', 'Customer signature line', 'Accepted by (customer) / date')}
          <div class="q" style="grid-column:1/-1"><label>Footer / terms</label><textarea class="inp" rows="3" data-sp="report.footer" data-t="text" placeholder="Payment terms, warranty, license line…">${esc(v('report.footer'))}</textarea></div>
          <div style="grid-column:1/-1;display:flex;flex-direction:column;gap:8px">${tog('report.showLogo', 'Show my logo')}${tog('report.showMark', 'Show the StairFlow mark when there is no logo')}</div>
        </div></div></div>
        <div style="position:sticky;top:0"><div class="ql" style="margin-bottom:6px">Preview</div>${previewHeader()}</div></div>`;
    },
    pricing() {
      const fin = work.rates.finish;
      return `<div class="banner">${icon('book')}<div>How your shop builds a price. Leave a family rate blank to use the steel $/lb for everything. These are the same numbers as <b>Libraries › Labor & rates</b>, gathered in one place.</div></div>
        <div class="group"><h3>Material $/lb</h3><div class="formgrid">
          ${num('rates.material.perLb', 'Structural & rail steel (default)', '$/lb')}${num('rates.material.platePerLb', 'Plate', '$/lb')}${num('rates.material.sheetPerLb', 'Pan sheet', '$/lb')}${num('rates.material.floorPlatePerLb', 'Diamond floor plate', '$/lb')}</div>
          <h3 style="margin-top:14px">By shape family <span class="sub">optional</span></h3><div class="formgrid">
          ${num('rates.material.perLbByFamily.tube', 'HSS tube & pipe', '$/lb', { blank: true })}${num('rates.material.perLbByFamily.structural', 'Channel, angle, plate & bar', '$/lb', { blank: true })}</div>
          <div class="formgrid" style="margin-top:8px">${num('rates.material.wastePct', 'Waste', '%')}${num('rates.markup.taxOnMaterialPct', 'Sales tax on material', '%', { help: 'Labor is not taxed' })}</div></div>
        <div class="group"><h3>Labor</h3><div class="formgrid">${num('rates.labor.shopRate', 'Shop rate', '$/hr')}${num('rates.labor.draftRate', 'Drawing rate', '$/hr')}${num('rates.labor.fieldRate', 'Field rate', '$/hr')}</div></div>
        <div class="group"><h3>Bid markups <span class="sub">defaults for new bids</span></h3><div class="formgrid">
          ${num('rates.markup.materialPct', 'Material markup', '%', { help: 'e.g. 30 = material at cost × 1.30' })}${num('rates.markup.overheadPct', 'Labor overhead', '%', { help: '0 when labor is already at sell rate' })}${num('rates.markup.contingencyPct', 'Contingency', '%')}${num('rates.markup.profitPct', 'Profit', '%')}</div>
          <div class="help" style="margin-top:6px">Each bid keeps the markups and sales tax it was created with (Review step). ${(() => { const m = app.store.project.markup || {}, w = work.rates.markup; const diff = Object.keys(w).some((k) => +m[k] !== +w[k]); return diff ? '<b>The open bid uses different markups or tax.</b> ' : ''; })()}<a href="#" data-do="applyMarkup">Apply these markups &amp; tax to the open bid</a></div></div>
        <div class="group"><h3>Hot-dip galvanizing</h3><div class="formgrid">
          ${num('rates.finish.galv.perLb', 'Galvanizer rate', '$/lb')}${num('rates.finish.galv.weightFactor', 'Billing weight factor', '×', { help: 'e.g. 1.06 × black weight' })}${num('rates.finish.galv.minCharge', 'Minimum charge', '$')}</div>
          <div class="help" style="margin-top:6px">Galvanize = max(minimum, weight × factor × rate). Duplex uses its own line in Libraries › Finishes${fin.duplex ? ` (now $${fin.duplex.perLb}/lb, ×${fin.duplex.weightFactor ?? 1}, min $${fin.duplex.minCharge})` : ''}.</div>
          <button class="btn small" style="margin-top:8px" data-do="galvToDuplex">Copy galvanizing rate, factor & minimum to duplex</button></div>`;
    },
    data() {
      const imported = work.sections.filter((s) => String(s.key).startsWith('DB_')).length;
      if (pending) return pendingHTML();
      return `<div class="banner">${icon('book')}<div><b>Private data stays private.</b> Imports are saved with your settings — in this browser, or in the shop server's <code>data/</code> folder — and never in the StairFlow repo. Keep the source files somewhere outside the repo (or in its git-ignored <code>private/</code> folder).</div></div>
        <div class="group"><h3>Import</h3>
          <p style="margin-top:0">Pick a JSON file. StairFlow recognises:</p>
          <ul style="margin:0 0 10px;padding-left:18px"><li><b>Shop pack</b> — company, branding, rates, sections and parts in one file (<code>"stairflow": "shop-pack"</code>; see <code>templates/shop-pack.example.json</code>). <b>A RailFlow shop pack works too</b> — company, branding, labor, finishes, markups and $/lb carry over.</li>
          <li><b>Steel shapes database</b> — the same <code>{ fam, mat, desig, grade, size1, size2, thick, plf, std, src }</code> rows RailFlow reads. Stair-size rows (channels, tube, pipe, plate, angle, bar) become sections with the supplier's lb/ft as a verified weight; channels are matched to the AISC table.</li>
          <li><b>StairFlow library backup</b> — same as Libraries › Backup.</li></ul>
          <button class="btn primary small" data-do="import">${icon('up')}Import a file…</button></div>
        <div class="group"><h3>Export</h3>
          <p style="margin-top:0">Your company, branding, changed rates, custom and imported sections, and priced parts as one shop pack — to move to another machine or keep as a backup. Treat it as private.</p>
          <button class="btn small" data-do="exportPack">${icon('down')}Download shop pack</button></div>
        <p style="color:var(--ink-3);font-size:13px">${work.sections.length} sections (${imported} from a steel database) · ${work.catalog.length} parts · ${work.company?.logo ? 'logo set' : 'no logo'} · storage: ${esc(app.storage.label)}</p>`;
    },
  };

  function pendingHTML() {
    const P = pending, plan = P.plan || P.result?.summary.sections;
    const cnt = (a) => (plan ? plan.rows.filter((r) => r.action === a).length : 0);
    let head = '', opts = '';
    if (P.kind === 'steel-db') {
      const o = P.opts;
      head = `<b>${esc(P.name)}</b> — steel shapes database, ${P.json.length} rows. ${plan.converted} stair-size sections after filters.`;
      opts = `<div class="group"><h3>What to bring in</h3><div class="formgrid">
        <div class="q"><label>Largest size (in)</label><input class="inp num" data-dbmax value="${o.maxIn}" inputmode="decimal" style="width:90px"></div>
        <div class="q" style="grid-column:1/-1"><label>Shapes</label><div style="display:flex;flex-wrap:wrap;gap:8px 14px;padding-top:6px">${Object.entries(DB_FAMILIES).map(([k, l]) => `<label style="font-weight:500"><input type="checkbox" data-dbfam="${k}" ${o.fams.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
        <div class="q"><label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" data-dbdedupe ${o.dedupe ? 'checked' : ''}> Skip duplicate sizes</label>
          <label style="display:flex;gap:8px;align-items:center;font-weight:500;margin-top:6px"><input type="checkbox" data-dbhide ${o.hidden ? 'checked' : ''}> Add hidden from the size pickers (show the ones you stock in Libraries › Sections)</label></div>
      </div>${Object.keys(plan.skipped).length ? `<details style="margin-top:8px"><summary style="cursor:pointer;color:var(--ink-3)">Skipped rows</summary><ul style="font-size:13px;color:var(--ink-3)">${Object.entries(plan.skipped).map(([k, n]) => `<li>${n} — ${esc(k)}</li>`).join('')}</ul></details>` : ''}</div>`;
    } else if (P.kind === 'shop-pack') {
      const s = P.result.summary;
      head = `<b>${esc(s.name)}</b> — ${s.from} shop pack. Company: ${s.company.length ? esc(s.company.join(', ')) : 'no change'}. Branding: ${s.report.length ? esc(s.report.join(', ')) : 'no change'}. Rates: ${s.rates.length ? `${s.rates.length} value${s.rates.length > 1 ? 's' : ''}` : 'no change'}. Parts: ${s.catalog.added} added, ${s.catalog.updated} updated${s.catalog.skipped ? `, ${s.catalog.skipped} skipped (no stair role)` : ''}.`;
      if (s.rates.length) opts = `<details class="group"><summary style="cursor:pointer"><b>Rate changes</b></summary><ul style="font-size:13px">${s.rates.map((p) => `<li><code>${esc(p)}</code> → ${esc(JSON.stringify(getPath(P.result.lib.rates, p)))}</li>`).join('')}</ul></details>`;
      if (s.notes.length) opts += `<p style="color:var(--warn);font-size:13px">${s.notes.map(esc).join('<br>')}</p>`;
    } else {
      head = `<b>${esc(P.name)}</b> — full StairFlow library. Applying replaces sections, parts, rates and company with the file's.`;
    }
    return `<div class="banner">${icon('book')}<div>${head}${plan ? ` Sections: <b>${cnt('add')}</b> to add, <b>${cnt('update')}</b> to update, ${cnt('unchanged')} unchanged${plan.errors.length ? `, <b style="color:var(--fail)">${plan.errors.length} rejected</b>` : ''}.` : ''} Nothing is deleted.</div></div>
      ${opts}
      ${plan && plan.errors.length ? `<details class="group" open><summary style="cursor:pointer"><b>Rejected rows</b></summary><table class="lib-table"><tbody>${plan.errors.slice(0, 50).map((e) => `<tr><td>${esc(String(e.line))}</td><td>${esc(e.key)}</td><td style="color:var(--fail)">${esc(e.msg)}</td></tr>`).join('')}</tbody></table>${plan.errors.length > 50 ? `<p>…and ${plan.errors.length - 50} more</p>` : ''}</details>` : ''}
      ${plan && cnt('add') + cnt('update') ? `<details class="group"><summary style="cursor:pointer"><b>Sections</b> (first 60)</summary><table class="lib-table"><tbody>${plan.rows.filter((r) => r.action !== 'unchanged').slice(0, 60).map((r) => `<tr><td><span class="tag">${r.action}</span></td><td>${esc(r.section.name)}</td><td class="num">${(+r.section.wtPerFt || 0) ? `${r.section.wtPerFt} lb/ft` : ''}</td><td style="font-size:12.5px;color:var(--ink-3)">${esc((Array.isArray(r.section.uses) ? r.section.uses : [r.section.uses]).join(', '))}</td></tr>`).join('')}</tbody></table></details>` : ''}
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" data-do="applyImport">Apply import</button><button class="btn" data-do="cancelImport">Cancel</button></div>`;
  }

  const replan = () => { if (pending?.kind === 'steel-db') pending.plan = planSteelDb(work.sections, pending.json, pending.opts); };
  const draw = () => { root.querySelector('.tabs').outerHTML = tabsHTML(); api.setBody(R[cur]()); };
  draw();

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-stab]'); if (t) { cur = t.dataset.stab; draw(); return; }
    if (e.target.closest('[data-close-set]')) {
      if (dirty && !window.confirm('Discard unsaved settings?')) return;
      api.close(); return;
    }
    if (e.target.closest('[data-save-set]')) { await app.setLibrary(work); work = deepClone(app.store.lib); dirty = false; root.querySelector('#setDirty').textContent = 'Saved'; toast('Settings saved'); app.onSettings?.(); return; }
    const d = e.target.closest('[data-do]'); if (!d) return;
    e.preventDefault();
    const act = d.dataset.do;
    if (act === 'logo') {
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/svg+xml,image/webp';
      i.onchange = async () => { const f = i.files[0]; if (!f) return; try { work.company.logo = await readLogo(f); markDirty(); draw(); } catch (err) { toast(err.message); } };
      i.click();
    }
    if (act === 'unlogo') { work.company.logo = ''; markDirty(); draw(); }
    if (act === 'applyMarkup') { app.store.mutate((pr) => { pr.markup = { ...work.rates.markup }; }); toast('Markups and sales tax applied to the open bid'); draw(); return; }
    if (act === 'galvToDuplex') { const g = work.rates.finish.galv, du = work.rates.finish.duplex; du.perLb = g.perLb; du.weightFactor = g.weightFactor; du.minCharge = Math.max(du.minCharge, g.minCharge); markDirty(); draw(); toast('Duplex now uses the galvanizing rate, factor and minimum (its powder $/sq ft is unchanged)', 4000); }
    if (act === 'exportPack') {
      const pack = libraryToShopPack(work, defaultLibrary());
      download(`${(work.company?.name || 'shop').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-shop-pack.private.json`, JSON.stringify(pack, null, 1), 'application/json');
      toast('Downloading — keep it out of the repo');
    }
    if (act === 'import') {
      const f = await pickFile('.json,application/json'); if (!f) return;
      let json; try { json = JSON.parse(f.text); } catch { toast('Not valid JSON'); return; }
      const kind = detectImport(json);
      if (!kind) { toast('Not a shop pack, steel shapes database, or StairFlow library'); return; }
      if (kind === 'library' && !json.sections.some((s) => s.shape === 'chan' || 'd' in s)) { toast('That looks like a RailFlow library — import its shop pack instead'); return; }
      pending = { kind, name: f.name, json };
      if (kind === 'steel-db') { pending.opts = { ...DB_DEFAULTS, hidden: json.length > 400 }; replan(); }
      if (kind === 'shop-pack') pending.result = applyShopPack(work, json);
      if (kind === 'library') pending.plan = null;
      cur = 'data'; draw();
    }
    if (act === 'cancelImport') { pending = null; draw(); }
    if (act === 'applyImport' && pending) {
      if (pending.kind === 'steel-db') {
        const hide = !!pending.opts.hidden;
        const res = applySectionPlan(work.sections, pending.plan, { hidden: hide });
        work.sections = res.sections; const { added, updated } = res;
        toast(`${added} sections added, ${updated} updated${hide ? ' (hidden — choose what to show in Libraries › Sections)' : ''}. Save settings to keep them.`, 5000);
      } else if (pending.kind === 'shop-pack') {
        work = pending.result.lib; toast('Shop pack applied — Save settings to keep it', 4000);
      } else { work = pending.json; toast('Library loaded — Save settings to keep it'); }
      pending = null; markDirty(); draw();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (pending?.kind === 'steel-db') {
      const o = pending.opts;
      if (el.dataset.dbfam) { o.fams = el.checked ? [...new Set([...o.fams, el.dataset.dbfam])] : o.fams.filter((m) => m !== el.dataset.dbfam); replan(); draw(); return; }
      if ('dbmax' in el.dataset) { const x = parseFloat(el.value); if (x > 0) { o.maxIn = x; replan(); draw(); } return; }
      if ('dbdedupe' in el.dataset) { o.dedupe = el.checked; replan(); draw(); return; }
      if ('dbhide' in el.dataset) { o.hidden = el.checked; return; }
    }
    const path = el.dataset.sp; if (!path) return;
    let val = el.type === 'checkbox' ? el.checked : el.value;
    const t = el.dataset.t;
    if (t === 'num') { val = parseFloat(String(val).replace(/[$,]/g, '')); if (!isFinite(val)) { el.classList.add('bad'); return; } }
    if (t === 'nnum') { val = String(val).trim() === '' ? null : parseFloat(String(val).replace(/[$,]/g, '')); if (val !== null && !(val >= 0)) { el.classList.add('bad'); return; } }
    el.classList.remove('bad');
    setPath(work, path, val);
    markDirty();
    if (cur === 'brand') draw();
  });
}
