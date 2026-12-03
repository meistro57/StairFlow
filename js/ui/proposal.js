// filename: js/ui/proposal.js
// Customer proposal: title block, 3D view, plan / elevation, scope, price, clarifications, signatures.

import { openDialog, copyText, toast } from './dialogs.js';
import { CONFIGS, TREADS, GUARD_STYLES, FINISH_COLORS } from '../state.js';
import { SHEET, GRATING, FLOOR_PLATE, STAIR_PLATE } from '../data/sections.js';
import { resolvePart } from '../estimate.js';
import { ftIn, inch, money, esc } from '../util.js';
import { icon } from './icons.js';

const MARK = '<svg viewBox="0 0 32 32" width="34" height="34"><rect width="32" height="32" rx="7" fill="#1b1e22"/><path d="M5 26h6v-6h6v-6h6V8h5" fill="none" stroke="#e0592a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function scopeLines(app) {
  const p = app.store.project, lib = app.store.lib, Lo = app.layout, m = app.model, e = app.est;
  const S = (k) => lib.sections.find((s) => s.key === k);
  const T = p.treads, RL = p.rails, LD = p.landing, out = [];
  const nF = Lo.flights.length, nL = Lo.landings.filter((x) => x.steel).length;
  const cfg = { straight: 'straight-run steel stair', landing: 'steel stair with an intermediate landing', l: 'L-shaped steel stair', u: 'switchback (U) steel stair', tower: 'switchback steel stair tower' }[Lo.config] || CONFIGS[Lo.config]?.name;
  out.push(`Furnish and install ${Lo.stories > 1 ? `a ${Lo.stories}-story ${cfg}` : `one ${cfg}`}: ${nF} flight${nF > 1 ? 's' : ''}, ${e.risers} risers at ${inch(Lo.r)}, treads ${inch(Lo.g)}, ${inch(Lo.W)} wide, ${ftIn(Lo.totalRise)} total rise${nL ? `, with ${nL} steel landing${nL > 1 ? 's' : ''}` : ''}.`);
  const st = S(p.stringer.section);
  out.push(`${{ channel: 'Channel', plate: 'Plate', mono: 'Center monostringer' }[p.stringer.type]} stringers ${st?.name || ''}${p.stringer.type === 'mono' ? ' with welded tread arms' : ''}.`);
  const tread = {
    pan: () => `${SHEET[T.gauge]?.name.split(' (')[0]} formed pan treads and risers${T.concrete === 'us' ? ' with concrete fill' : ', concrete fill by others'}${T.nosing === 'abrasive' ? ', cast abrasive nosings' : ''}.`,
    grating: () => `Galvanized bar grating treads (${GRATING[T.grating]?.name}) with nosings and end plates, bolted${T.risers === 'closed' ? '; 10 ga closed risers' : '; open risers'}.`,
    checker: () => `${FLOOR_PLATE[T.checker]?.name} treads with bent nosings${T.risers === 'closed' ? ' and closed risers' : ', open risers'}.`,
    plate: () => `${STAIR_PLATE[T.plate]?.name} treads${T.risers === 'closed' ? ' and closed risers' : ', open risers'}, ready for finish treads by others.`,
  }[T.type];
  out.push(`Treads: ${tread()}`);
  if (nL) out.push(`Landings framed with ${S(LD.frame)?.name} perimeter and ${S(LD.joist)?.name} joists, ${{ pan: 'concrete-filled pan deck', grating: 'galvanized bar grating deck', checker: 'diamond plate deck' }[LD.deck]}; ${{ posts: `supported on ${S(LD.post)?.name} posts`, hangers: 'hung on rods from structure above (structure by others)', wall: `clipped to walls with ${S(LD.post)?.name} posts at open corners`, structure: 'bolted to building steel by others' }[LD.support]}.`);
  const guardLF = m.lf.guardStair + m.lf.guardLevel;
  if (guardLF > 0) {
    const fill = { picket: `${S(RL.picket)?.name} pickets at ${inch(+RL.gap)} max clear`, horizontal: `${S(RL.hbar)?.name} rake-parallel bars at ${inch(+RL.gap)} max clear`, cable: 'stainless cable infill with tensioners', mesh: 'framed welded wire mesh infill', rails: 'top and mid rails' }[RL.style];
    out.push(`${ftIn(Math.round(guardLF))} of guard, ${inch(+RL.stairGuardHeight)} high on stairs and ${inch(+RL.guardHeight)} at landings: ${S(RL.post)?.name} posts ${RL.mount === 'side' ? 'side-mounted' : 'mounted on treads'} at ${ftIn(+RL.postSpacing)} max, ${S(RL.top)?.name} top rail, ${fill}.`);
  }
  const hrLF = m.lf.handrail + m.lf.wallRail;
  if (hrLF > 0) out.push(`${ftIn(Math.round(hrLF))} of ${S(RL.handrail)?.name} handrail at ${inch(+RL.hrHeight)} above nosings${m.lf.wallRail ? ', including wall rail on brackets' : ''}${Lo.basis.hrExtensions && RL.extensions !== false ? ', with code extensions' : ''}.`);
  const conn = { clip: 'clip angles and anchors', shoe: 'shoe plates and anchors', embed: 'welded to embeds', beam: 'bolted to supporting steel' };
  out.push(`Stringers attached at the base with ${conn[p.conn.base]} and at the top with ${conn[p.conn.top]}${nL ? `; ${p.conn.landingEdge === 'weld' ? 'welded' : 'bolted'} to landings` : ''}.`);
  out.push(`Finish: ${lib.rates.finish[p.finish]?.name || p.finish}${p.finish !== 'galv' ? `, ${FINISH_COLORS[p.color]?.name.toLowerCase() || p.color}` : ''}.`);
  const anchor = m.bom.parts.anchor ? resolvePart(p, lib, 'anchor') : null;
  if (anchor) out.push(`Anchors: ${anchor.name.replace(/, zinc$/, '')}.`);
  const wallAnchor = m.bom.parts.wallAnchor ? resolvePart(p, lib, 'wallAnchor') : null;
  if (wallAnchor) out.push(`Wall bracket fasteners: ${wallAnchor.name}.`);
  if (p.scopeNotes?.trim()) out.push(...p.scopeNotes.trim().split('\n').filter(Boolean));
  return out;
}

export function openProposal(app) {
  const opts = { breakdown: false, alternates: false, view: true, plan: true, elev: true };
  const snap = app.viewer.snapshot(1400, 900);
  const plan = app.view2d.exportSVG('plan', 640, 440), elev = app.view2d.exportSVG('elev', 640, 440);
  const api = openDialog({
    title: 'Proposal',
    body: '<div id="propWrap"></div>',
    foot: `<label style="display:flex;align-items:center;gap:6px;margin-right:auto;flex-wrap:wrap">
        <input type="checkbox" data-o="view" checked> 3D view <input type="checkbox" data-o="plan" checked style="margin-left:10px"> Plan <input type="checkbox" data-o="elev" checked style="margin-left:10px"> Elevation
        <input type="checkbox" data-o="breakdown" style="margin-left:10px"> Price breakdown <input type="checkbox" data-o="alternates" style="margin-left:10px"> Alternates</label>
      <button class="btn" data-copy>${icon('dup')}Copy as text</button><button class="btn primary" data-print>${icon('print')}Print / PDF</button>`,
  });
  const draw = () => { api.root.querySelector('#propWrap').innerHTML = sheetHTML(app, opts, snap, plan, elev); };
  draw();
  api.root.querySelectorAll('[data-o]').forEach((c) => { c.onchange = () => { opts[c.dataset.o] = c.checked; draw(); }; });
  api.root.querySelector('[data-print]').onclick = () => {
    const pr = document.getElementById('printRoot'); pr.innerHTML = sheetHTML(app, opts, snap, plan, elev);
    try { window.print(); } catch { /* sandboxed */ }
    setTimeout(() => toast('If no print dialog opened, run StairFlow locally — hosted previews block printing.'), 600);
  };
  api.root.querySelector('[data-copy]').onclick = () => copyText(textVersion(app, opts));
}

function sheetHTML(app, o, snap, plan, elev) {
  const p = app.store.project, e = app.est, lib = app.store.lib, c = lib.company || {}, rep = lib.report || {};
  const accent = /^#[0-9a-f]{3,8}$/i.test(rep.accent || '') ? rep.accent : '#e0592a';
  const lines = scopeLines(app);
  const alts = o.alternates ? (app.compareTreads() || []).filter((r) => r.type !== p.treads.type) : [];
  const s = e.sums;
  const brk = [['Materials & purchased parts', s.materialRaw + s.materialMarkup + s.tax], ['Finish', s.finishCost], ['Fabrication, drawings & installation', s.laborCost + s.overhead + s.other], ['Contingency & profit', s.contingency + s.profit]];
  const clar = (p.clarifications || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const mark = rep.showLogo !== false && c.logo ? `<img class="logo" src="${esc(c.logo)}" alt="${esc(c.name || 'Company')} logo">` : rep.showMark !== false ? MARK : '';
  const tax = s.tax || 0;
  const priceBlock = rep.priceFormat === 'tax'
    ? `<table class="pricebox"><tbody><tr><td>Subtotal</td><td class="n num">${money(e.total - tax)}</td></tr><tr><td>Sales tax (material)</td><td class="n num">${money(tax)}</td></tr></tbody></table><div class="grand"><span>Total, furnished & installed</span><span>${money(e.total)}</span></div>`
    : `<div class="grand"><span>Lump sum, furnished & installed</span><span>${money(e.total)}</span></div>`;
  const figs = [o.view && `<img src="${snap}" alt="3D view of the proposed stair">`, o.plan && plan, o.elev && elev].filter(Boolean);
  return `<div class="sheet" style="--rep-accent:${accent}">
    <div class="tb">
      <div class="brandcell">${mark}
        <div><b style="font:700 15px var(--font-c)">${esc(c.name || 'Your company')}</b><small>${esc([c.address, c.phone, c.email, c.website].filter(Boolean).join(' · ') || 'Set company info in File → Settings & branding')}${c.license ? ` · Lic. ${esc(c.license)}` : ''}</small></div></div>
      <div><small>Project / client</small><b>${esc(p.meta.name)}</b><br>${esc(p.meta.client || '')}${p.meta.address ? `<br>${esc(p.meta.address)}` : ''}</div>
      <div><small>Bid # · date · estimator</small>${esc(p.meta.bidNo || '—')}<br>${esc(p.meta.date || '')}<br>${esc(p.meta.estimator || '')}</div>
    </div>
    <h1>${esc(rep.title || 'Steel stair proposal')}</h1>
    ${figs.length ? `<div class="figs" style="margin-top:12px;${figs.length === 1 ? 'grid-template-columns:1fr' : ''}">${figs.join('')}</div>` : ''}
    <h3>Scope of work</h3><ul style="margin:0;padding-left:18px">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <h3>Price</h3>
    ${o.breakdown ? `<table><tbody>${brk.map(([l, v]) => `<tr><td>${l}</td><td class="n num">${money(v)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${priceBlock}
    ${alts.length ? `<h3>Alternates (same stair)</h3><table><tbody>${alts.map((r) => `<tr><td>${esc(TREADS[r.type].name)} treads in lieu of ${esc(TREADS[p.treads.type].name.toLowerCase())}</td><td class="n num">${money(r.total)}</td><td class="n num">${r.total >= e.total ? 'add ' : 'deduct '}${money(Math.abs(r.total - e.total))}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Clarifications & exclusions</h3><ul style="margin:0;padding-left:18px">${clar.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <div class="sig"><div>${esc(rep.signatureLabel || 'Accepted by (customer) / date')}</div><div>${esc(c.name || 'Contractor')} / date</div></div>
    ${rep.footer ? `<div class="foot">${esc(rep.footer).replace(/\n/g, '<br>')}</div>` : ''}
  </div>`;
}

function textVersion(app, o) {
  const p = app.store.project, e = app.est, rep = app.store.lib.report || {}, tax = e.sums.tax || 0;
  const alts = o.alternates ? (app.compareTreads() || []).filter((r) => r.type !== p.treads.type) : [];
  return [
    `${(rep.title || 'Steel stair proposal').toUpperCase()} — ${p.meta.name}`, [p.meta.client, p.meta.address].filter(Boolean).join(', '), `Bid ${p.meta.bidNo || '—'} · ${p.meta.date}`, '',
    'SCOPE', ...scopeLines(app).map((l) => `- ${l}`), '',
    ...(rep.priceFormat === 'tax' ? [`SUBTOTAL: ${money(e.total - tax)}`, `SALES TAX (material): ${money(tax)}`, `TOTAL: ${money(e.total)} furnished & installed`] : [`PRICE: ${money(e.total)} lump sum, furnished & installed`]),
    ...(alts.length ? ['', 'ALTERNATES', ...alts.map((r) => `- ${TREADS[r.type].name} treads: ${money(r.total)}`)] : []), '',
    'CLARIFICATIONS', ...(p.clarifications || '').split('\n').filter(Boolean).map((l) => `- ${l.trim()}`),
    ...(rep.footer ? ['', rep.footer] : []),
  ].join('\n');
}
void GUARD_STYLES;
