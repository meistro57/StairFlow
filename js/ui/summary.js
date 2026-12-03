// filename: js/ui/summary.js
// Right-hand estimate panel: the number, where it comes from, materials, cut list, code check.

import { money, num, esc, ftIn } from '../util.js';

const COLORS = { material: '#2b6cb0', finish: '#7aa7d8', labor: '#e0592a', other: '#9aa2ac', markup: 'var(--ink)' };

export class SummaryPanel {
  constructor(app) {
    this.app = app; this.el = document.getElementById('summary'); this.tab = 'breakdown';
    this.el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]'); if (t) { this.tab = t.dataset.tab; this.render(); return; }
      const a = e.target.closest('[data-act]'); if (a) { e.preventDefault(); this.app.wizard.onAction(a.dataset.act, a.dataset.arg, a); }
    });
  }
  render() {
    const e = this.app.est, checks = this.app.checks || [];
    if (!e) return;
    const s = e.sums;
    const markup = s.materialMarkup + s.tax + s.overhead + s.contingency + s.profit;
    const parts = [['material', 'Material', s.materialRaw], ['finish', 'Finish', s.finishCost], ['labor', 'Labor', s.laborCost], ['other', 'Delivery & other', s.other], ['markup', 'Markup, OH & profit', markup]];
    const tot = parts.reduce((a, p) => a + p[2], 0) || 1;
    const fails = checks.filter((c) => c.level === 'fail').length;
    this.el.innerHTML = `
      <div class="sum-top">
        <div class="lbl">Estimated sell price</div>
        <div class="total">${money(e.total)}</div>
        <div class="kpis">
          <div class="kpi"><b>${e.risers ? money(e.perRiser) : '—'}</b><span>per riser</span></div>
          <div class="kpi"><b>${num(e.weight / 2000, 2)}</b><span>tons</span></div>
          <div class="kpi"><b>${num(e.hours, 0)}</b><span>hours</span></div>
        </div>
        <div class="stack" aria-hidden="true">${parts.map(([k, , v]) => `<i style="width:${(v / tot * 100).toFixed(2)}%;background:${COLORS[k]}"></i>`).join('')}</div>
        <div class="legend">${parts.map(([k, l, v]) => `<span><i class="sw" style="background:${COLORS[k]}"></i>${l}</span><span class="n">${money(v)}</span>`).join('')}</div>
        ${e.placeholders ? `<div class="banner" style="margin:12px 0 0">${e.placeholders} purchased part${e.placeholders > 1 ? 's use' : ' uses'} placeholder pricing. <a href="#" data-act="libraries" data-arg="parts">Load real prices</a></div>` : ''}
      </div>
      <div class="tabs" role="tablist">
        <button data-tab="breakdown" role="tab" aria-selected="${this.tab === 'breakdown'}">Breakdown</button>
        <button data-tab="materials" role="tab" aria-selected="${this.tab === 'materials'}">Materials</button>
        <button data-tab="cut" role="tab" aria-selected="${this.tab === 'cut'}">Cut list</button>
        <button data-tab="code" role="tab" aria-selected="${this.tab === 'code'}">Code${fails ? `<span class="cnt">${fails}</span>` : ''}</button>
      </div>
      <div class="sum-body">${this[`t_${this.tab}`](e, checks)}</div>`;
  }

  t_breakdown(e) {
    const L = e.labor, s = e.sums, R = this.app.store.lib.rates, mk = this.app.store.project.markup;
    const row = (l, v, sub = '') => `<tr><td>${l}${sub ? `<br><span style="color:var(--ink-3);font-size:12.5px">${sub}</span>` : ''}</td><td class="n num">${money(v)}</td></tr>`;
    const hrs = (o) => Object.entries(o).filter(([, v]) => v > 0.05).map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()} ${v.toFixed(1)}`).join(' · ');
    return `<table><tbody>
      <tr class="sub"><td colspan="2"><h4 style="margin:10px 0 0">Material</h4></td></tr>
      ${row('Structural & rail steel', s.stockCost, `${Math.round(e.stock.reduce((a, l) => a + l.buyWeight, 0)).toLocaleString()} lb bought, ${R.material.wastePct}% waste`)}
      ${s.sheetCost ? row('Pans, plate & floor plate', s.sheetCost, `${Math.round(e.sheets.reduce((a, l) => a + l.weight, 0)).toLocaleString()} lb`) : ''}
      ${s.plateCost ? row('Connection plates', s.plateCost) : ''}
      ${row('Purchased parts', s.partsCost)}
      ${row(`Finish — ${esc(e.finish.name)}`, s.finishCost, `${Math.round(e.steelWeight).toLocaleString()} lb · ${Math.round(e.area).toLocaleString()} sq ft`)}
      <tr class="sub"><td colspan="2"><h4 style="margin:10px 0 0">Labor</h4></td></tr>
      ${row('Shop fabrication', L.fabCost, `${L.fabHrs.toFixed(1)} hr @ ${money(R.labor.shopRate)} — ${hrs(L.fab)}`)}
      ${row('Field install', L.installCost, `${L.installHrs.toFixed(1)} hr @ ${money(R.labor.fieldRate)} · ~${Math.max(0.5, Math.ceil(L.crewDays * 2) / 2)} crew-days (${R.labor.crewSize}-person)`)}
      ${row('Shop drawings', L.draftCost, `${L.draftHrs.toFixed(1)} hr`)}
      ${row('Field measure', L.measureCost, `${L.measureHrs.toFixed(1)} hr`)}
      <tr class="sub"><td colspan="2"><h4 style="margin:10px 0 0">Other</h4></td></tr>
      ${row('Shop consumables', e.other.consumables)}
      ${row('Delivery & trips', e.other.delivery + e.other.mobilization)}
      ${e.other.equipment ? row('Equipment', e.other.equipment) : ''}
      ${e.other.concrete ? row('Concrete fill', e.other.concrete, `${e.concrete.cy.toFixed(2)} cy`) : ''}
      ${e.other.permit ? row('Permit allowance', e.other.permit) : ''}${e.other.engineering ? row('Engineering allowance', e.other.engineering) : ''}
      <tr class="sub"><td colspan="2"><h4 style="margin:10px 0 0">Markups</h4></td></tr>
      ${row(`Material markup ${mk.materialPct}%`, s.materialMarkup)}
      ${s.tax ? row(`Sales tax ${mk.taxOnMaterialPct}%`, s.tax) : ''}
      ${row(`Labor overhead ${mk.overheadPct}%`, s.overhead)}
      ${row(`Contingency ${mk.contingencyPct}%`, s.contingency)}
      ${row(`Profit ${mk.profitPct}%`, s.profit)}
      </tbody><tfoot><tr><td>Total</td><td class="n num">${money(e.total)}</td></tr></tfoot></table>`;
  }

  t_materials(e) {
    const m = this.app.model, c = m.counts;
    return `<h4>Stock <span>${e.stock.reduce((a, l) => a + l.sticks, 0)} pieces</span></h4>
      <table><thead><tr><th>Section</th><th class="n">Net</th><th class="n">Buy</th><th class="n">$</th></tr></thead><tbody>
      ${e.stock.map((l) => `<tr><td>${esc(l.name)}<br><span style="color:var(--ink-3);font-size:12.5px">${esc(l.roles.join(', '))}</span></td><td class="n num">${num(l.netFt, 1)}′</td><td class="n num">${l.sticks ? `${l.sticks}×${l.stockFt}′` : `${num(l.buyFt, 1)}′`}</td><td class="n num">${money(l.cost)}</td></tr>`).join('')}
      </tbody></table>
      ${e.sheets.length ? `<h4>Sheet & plate</h4><table><tbody>${e.sheets.map((p) => `<tr><td>${esc(p.name)}<br><span style="color:var(--ink-3);font-size:12.5px">${esc(p.roles.join(', '))}</span></td><td class="n num">${num(p.sqft, 1)} sf</td><td class="n num">${num(p.weight, 0)} lb</td><td class="n num">${money(p.cost)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${e.plates.length ? `<h4>Plates</h4><table><tbody>${e.plates.map((p) => `<tr><td>${esc(p.name)}</td><td class="n num">${p.qty} ea</td><td class="n num">${num(p.weight, 1)} lb</td><td class="n num">${money(p.cost)}</td></tr>`).join('')}</tbody></table>` : ''}
      <h4>Purchased parts</h4>
      <table><tbody>${e.parts.map((p) => `<tr><td>${esc(p.part ? p.part.name : p.label)}<br><span style="color:var(--ink-3);font-size:12.5px">${esc(p.part?.mfr || '')}${p.placeholder ? ' · <span class="tag ph">placeholder</span>' : ''}</span></td><td class="n num">${p.qty} ${p.unit}</td><td class="n num">${money(p.cost)}</td></tr>`).join('') || '<tr><td>None</td></tr>'}</tbody></table>
      <h4>Counts</h4>
      <table><tbody>
        <tr><td>Flights / stringers / treads</td><td class="n num">${c.flights} / ${c.stringers} / ${c.treads}</td></tr>
        <tr><td>Closed risers</td><td class="n num">${c.risers}</td></tr>
        <tr><td>Landings / posts</td><td class="n num">${c.landings} (${Math.round(c.landingArea)} sf) / ${c.landingPosts}</td></tr>
        <tr><td>Guard raked / level</td><td class="n num">${ftIn(m.lf.guardStair)} / ${ftIn(m.lf.guardLevel)}</td></tr>
        <tr><td>Handrail / wall rail</td><td class="n num">${ftIn(m.lf.handrail)} / ${ftIn(m.lf.wallRail)}</td></tr>
        <tr><td>Rail posts / pickets</td><td class="n num">${c.railPosts} / ${c.pickets}</td></tr>
        <tr><td>Anchors / bolts</td><td class="n num">${c.anchors} / ${c.bolts}</td></tr>
        ${e.concrete.cy ? `<tr><td>Concrete fill</td><td class="n num">${e.concrete.cy.toFixed(2)} cy</td></tr>` : ''}
      </tbody></table>
      <button class="btn small" style="margin-top:12px" data-act="exportBOM">Export BOM (CSV)</button>`;
  }

  t_cut(e) {
    void e;
    const m = this.app.model;
    return `<p style="margin:6px 0 10px;color:var(--ink-3);font-size:13px">Overall lengths for ordering and nesting — final cuts come off the shop drawings.</p>
      <table><thead><tr><th>Mark</th><th>Piece</th><th class="n">Qty</th><th class="n">Length</th></tr></thead><tbody>
      ${m.cut.map((c) => `<tr><td><a href="#" data-act="select" data-arg="${esc(c.el)}">${esc(c.mark)}</a></td><td>${esc(c.desc)}<br><span style="color:var(--ink-3);font-size:12.5px">${esc(c.note || '')}</span></td><td class="n num">${c.qty}</td><td class="n num">${ftIn(c.len)}</td></tr>`).join('')}
      </tbody></table>
      <button class="btn small" style="margin-top:12px" data-act="cutList">Open cut list</button>`;
  }

  t_code(e, checks) {
    let grp = '';
    return `<ul class="checks">${checks.map((c) => {
      const head = c.group !== grp ? `<li class="grp">${esc(c.group)}</li>` : ''; grp = c.group;
      return `${head}<li class="${c.level}"><i class="ic">${c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : c.level === 'fail' ? '×' : 'i'}</i><div><b>${esc(c.title)}</b><span>${esc(c.detail)}</span></div></li>`;
    }).join('')}</ul>`;
  }
}
