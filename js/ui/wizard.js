// filename: js/ui/wizard.js
// The questionnaire: eight short steps that drive the model live.

import { CONFIGS, TREADS, STRINGERS, GUARD_STYLES, FINISH_COLORS, applyCodeBasis } from '../state.js';
import { weightPerFt, SHEET, FLOOR_PLATE, STAIR_PLATE, GRATING, FAMILIES } from '../data/sections.js';
import { MANUFACTURERS, ROLES } from '../data/catalog.js';
import { CODE_BASES } from '../data/rates.js';
import { resolvePart, compareTreads } from '../estimate.js';
import { fLen, fNum, fText, fArea, fSelect, fSeg, fToggle, cards, useProject, bindForm } from './forms.js';
import { configThumb, treadThumb, stringerThumb, guardThumb, icon } from './icons.js';
import { ftIn, inch, money, esc } from '../util.js';

export const STEPS = [
  { id: 'project', title: 'Project', h: 'Job info & code', p: 'Shows up on the proposal header. The code basis drives every check.' },
  { id: 'layout', title: 'Layout', h: 'What kind of stair?', p: 'Pick the closest match. Everything else adjusts to it.' },
  { id: 'rise', title: 'Rise & run', h: 'Floor to floor, risers & treads', p: 'Type feet-inches any way: 12\'0, 12-0, 144". Risers solve themselves to the code.' },
  { id: 'build', title: 'Stringers', h: 'Stringers & treads', p: 'Prices on the tread cards are this exact stair with that tread.' },
  { id: 'landings', title: 'Landings', h: 'Landing framing & support', p: 'Steel landings: frame, deck, and what holds them up.' },
  { id: 'rails', title: 'Rails', h: 'Guards & handrails', p: 'Open sides get guards, walls get wall rails. The checks update as you go.' },
  { id: 'finish', title: 'Connect', h: 'Connections, hardware & finish', p: 'How the stair attaches, whose parts, and the finish.' },
  { id: 'review', title: 'Review', h: 'Review & price', p: 'Markups for this bid, alternates, and the proposal.' },
];

export class Wizard {
  constructor(app) {
    this.app = app; this.step = 0; this.pending = false;
    this.stepsEl = document.getElementById('steps');
    this.head = document.getElementById('stepHead');
    this.body = document.getElementById('stepBody');
    this.back = document.getElementById('btnBack');
    this.next = document.getElementById('btnNext');
    this.stepsEl.innerHTML = STEPS.map((s, i) => `<button class="step-dot" role="tab" data-i="${i}" title="${s.title}" aria-label="Step ${i + 1}: ${s.title}">${i + 1}</button>`).join('');
    this.stepsEl.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) this.go(+b.dataset.i); };
    this.back.onclick = () => this.go(this.step - 1);
    this.next.onclick = () => (this.step === STEPS.length - 1 ? app.openProposal() : this.go(this.step + 1));
    bindForm(this.body, app.store, { onCommit: (p, v, k) => this.onCommit(p, v, k), onAction: (a, arg, el) => this.onAction(a, arg, el) });
  }

  get p() { return this.app.store.project; }
  get lib() { return this.app.store.lib; }

  go(i) {
    this.step = Math.max(0, Math.min(STEPS.length - 1, i));
    this.body.scrollTop = 0;
    this.render();
  }

  render() {
    const s = STEPS[this.step];
    useProject(this.p);
    this.stepsEl.querySelectorAll('.step-dot').forEach((b, i) => { b.classList.toggle('on', i === this.step); b.classList.toggle('done', i < this.step); b.setAttribute('aria-selected', String(i === this.step)); });
    this.head.innerHTML = `<div class="kicker">Step ${this.step + 1} of ${STEPS.length}</div><h2>${s.h}</h2><p>${s.p}</p>`;
    const y = this.body.scrollTop;
    this._prevBasis = this.p.code.basis;
    this.body.innerHTML = this[`r_${s.id}`]();
    this.body.scrollTop = y;
    this.back.disabled = this.step === 0;
    this.next.textContent = this.step === STEPS.length - 1 ? 'Open proposal' : `Next: ${STEPS[this.step + 1].title}`;
    this.pending = false;
  }
  afterModel() { if (this.pending) this.render(); else this.refreshLive(); }
  refreshLive() {
    const info = this.body.querySelector('[data-live="info"]'); if (info) info.innerHTML = this.infoHTML();
    const scr = this.body.querySelector('[data-live="screen"]'); if (scr) scr.innerHTML = this.screenHTML(scr.dataset.groups);
  }

  // ---------------------------------------------------------------- commits
  onCommit(path, v, kind) {
    const p = this.p;
    if (path === 'code.basis') {
      applyCodeBasis(p, v, this._prevBasis || 'IBC2021');
      this._prevBasis = v;
      if (v === 'CUSTOM' && !p.code.custom) p.code.custom = { ...CODE_BASES.IBC2021, name: 'Custom / local amendments', short: 'Custom' };
    }
    if (path === 'stringer.type') {
      const want = { channel: ['chan', 'mc'], plate: ['plate'], mono: ['hss'] }[v];
      const cur = this.lib.sections.find((s) => s.key === p.stringer.section);
      if (!cur || !want.includes(cur.family)) p.stringer.section = { channel: 'MC12x10.6', plate: 'PL1/2x12', mono: 'HSS12x6x3/8' }[v];
      if (v === 'mono') p.rails.mount = 'top';
    }
    if (path === 'treads.type') {
      if (v === 'grating') { p.treads.risers = 'open'; if (p.landing.deck === 'pan') p.landing.deck = 'grating'; if (p.finish === 'primer') { p.finish = 'galv'; p.color = 'galv'; } }
      if (v === 'pan') { p.treads.risers = 'closed'; if (p.landing.deck === 'grating') p.landing.deck = 'pan'; }
      if (v === 'checker' && p.landing.deck !== 'checker') p.landing.deck = 'checker';
    }
    if (path === 'finish') { if (v === 'galv') p.color = 'galv'; else if (p.color === 'galv') p.color = v === 'primer' ? 'primer' : 'gray'; if (v === 'primer' && !['primer', 'gray'].includes(p.color)) p.color = 'primer'; }
    if (path === 'fittingsMfr') p.parts = {};
    if (path === 'layout.wallMaterial') delete p.parts.wallAnchor;
    if (path === 'layout.config') this.app.refitNext = true;
    this.app.store.emit('project');
    if (kind !== 'text' && kind !== 'range') this.pending = true;
  }

  onAction(a, arg) {
    const st = this.app.store;
    const run = (fn) => { st.mutate(fn); this.pending = true; };
    switch (a) {
      case 'tread': run((p) => { p.treads.type = arg; this.onCommit('treads.type', arg, 'seg'); }); break;
      case 'resetParts': run((p) => { p.parts = {}; }); break;
      case 'libraries': this.app.openLibraries(arg); break;
      case 'proposal': this.app.openProposal(); break;
      case 'save': this.app.save(true); break;
      case 'exportBOM': this.app.exportBOM(); break;
      case 'cutList': this.app.showCutList(); break;
      case 'goStep': this.go(+arg); break;
      case 'select': this.app.select({ el: arg }); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- helpers
  secOptions(uses, families) {
    const picked = new Set([this.p.stringer.section, this.p.landing.frame, this.p.landing.joist, this.p.landing.post, ...Object.values(this.p.rails).filter((v) => typeof v === 'string')]);
    const famOrder = ['mc', 'chan', 'plate', 'hss', 'pipe', 'rtube', 'angle', 'bar'];
    return this.lib.sections.filter((s) => (s.uses || []).some((u) => uses.includes(u)) && (!families || families.includes(s.family)) && (!s.hidden || picked.has(s.key)))
      .sort((x, y) => (famOrder.indexOf(x.family) - famOrder.indexOf(y.family)) || (x.d - y.d) || (weightPerFt(x) - weightPerFt(y)))
      .map((s) => [s.key, `${s.name}  ·  ${weightPerFt(s).toFixed(2)} lb/ft${FAMILIES[s.family] && !families ? `  ·  ${FAMILIES[s.family]}` : ''}`]);
  }
  infoHTML() {
    const L = this.app.layout; if (!L) return '';
    const lines = [...L.info];
    for (const F of L.flights.slice(0, 6)) lines.push(`${F.name}: ${F.n}R / ${F.t}T, run ${ftIn(F.run)}, stringer ${ftIn(F.stringer?.len || 0)}`);
    if (L.flights.length > 6) lines.push(`…${L.flights.length - 6} more flights`);
    lines.push(`Footprint ${ftIn(L.foot.x1 - L.foot.x0)} × ${ftIn(L.foot.y1 - L.foot.y0)}`);
    const warn = (L.warnings || []).map((w) => `<li style="color:var(--fail)">${esc(w)}</li>`).join('');
    return `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}${warn}</ul>`;
  }
  screenHTML(groups = '') {
    const want = groups.split(',').filter(Boolean);
    const list = (this.app.checks || []).filter((c) => !want.length || want.includes(c.group));
    return `<ul class="checks">${list.map((c) => `<li class="${c.level}"><i class="ic">${c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : c.level === 'fail' ? '×' : 'i'}</i><div><b>${esc(c.title)}</b><span>${esc(c.detail)}</span></div></li>`).join('')}</ul>`;
  }
  liveChecks(groups) { return `<div class="group"><h3>Checks</h3><div data-live="screen" data-groups="${esc(groups.join(','))}">${this.screenHTML(groups.join(','))}</div></div>`; }

  // ---------------------------------------------------------------- steps
  r_project() {
    const basis = this.p.code.basis, C = CODE_BASES[basis] || CODE_BASES.IBC2021;
    return `<div class="group"><h3>Proposal header</h3>
      ${fText('meta.name', 'Project name', { placeholder: 'Midtown office — Stair 2' })}
      <div class="grid2">${fText('meta.client', 'Client / GC')}${fText('meta.bidNo', 'Bid #')}</div>
      ${fText('meta.address', 'Site address')}
      <div class="grid2">${fText('meta.estimator', 'Estimator')}${fText('meta.date', 'Date')}</div></div>
    <div class="group"><h3>Code basis <span class="sub">for screening checks</span></h3>
      ${fSeg('code.basis', '', [['IBC2021', 'IBC 2021'], ['IRC2021', 'IRC 2021'], ['OSHA', 'OSHA 1910'], ['CUSTOM', 'Custom']])}
      <div class="help">${esc(C.name)}: risers ${C.riserMin ? `${inch(C.riserMin)}–` : '≤ '}${inch(C.riserMax)}, treads ≥ ${inch(C.treadMin)}, width ≥ ${inch(C.widthMin)}, headroom ${ftIn(C.headroom)}. Many cities amend these — Chicago writes its own building code. The AHJ has the final word.</div>
      ${basis === 'IBC2021' || basis === 'CUSTOM' ? `${fToggle('code.smallOcc', 'Occupant load under 50', { help: 'Allows a 36" stair instead of 44".' })}${fToggle('code.notPublic', 'Not open to the public (Group F, H, S, I-3)', { help: 'Allows top + mid rail guards and open risers off the accessible route.' })}` : ''}
      ${basis === 'CUSTOM' ? `<div class="grid2">${fLen('code.custom.riserMax', 'Max riser', { min: 5, max: 9, step: 0.125 })}${fLen('code.custom.treadMin', 'Min tread', { min: 8, max: 14, step: 0.125 })}${fLen('code.custom.widthMin', 'Min width', { min: 22, max: 60 })}${fLen('code.custom.headroom', 'Headroom', { min: 72, max: 96 })}${fLen('code.custom.guardHeight', 'Guard height', { min: 30, max: 48 })}${fLen('code.custom.flightRiseMax', 'Max rise per flight', { min: 60, max: 240 })}</div>` : ''}
    </div>
    <div class="group"><h3>Notes</h3>${fArea('meta.notes', 'Internal notes (not on the proposal)', { rows: 3 })}</div>`;
  }

  r_layout() {
    const L = this.p.layout, cfg = L.config;
    const encOpts = cfg === 'straight' || cfg === 'landing' ? [['none', 'Open both sides'], ['left', 'Wall on left'], ['right', 'Wall on right'], ['both', 'Walls both sides']] : [['none', 'Open'], ['outer', cfg === 'l' ? 'Walls on the outside' : 'Shaft walls']];
    return `${cards('layout.config', Object.entries(CONFIGS).map(([k, c]) => ({ v: k, title: c.name, blurb: c.blurb, thumb: configThumb(k) })), { cls: 'cards' })}
      ${['l', 'u', 'tower'].includes(cfg) ? `<div class="group" style="margin-top:14px"><h3>Turn</h3>${fSeg('layout.turn', 'Walking up, the stair turns', [['left', '↰ Left'], ['right', '↱ Right']])}</div>` : ''}
      <div class="group"><h3>Walls</h3>${fSeg('layout.enclosure', '', encOpts)}<div class="help">Wall sides get a wall-mounted handrail instead of a guard. Left / right are as you walk up the first flight.</div></div>
      <div class="group"><h3>Top of the stair</h3>${fSeg('layout.topArrival', 'Arrives at', [['slab', 'A floor (slab edge)'], ['landing', 'A steel platform']])}
        ${L.topArrival === 'landing' ? fLen('layout.topLandingDepth', 'Platform depth', { min: 24, max: 240 }) : `${fSeg('layout.topCondition', 'Above the top floor', [['opening', 'A floor opening'], ['edge', 'Floor edge, no opening'], ['none', 'Nothing above']])}<div class="help">Pick how the stair passes the top floor. Use a floor opening only when the stair really rises through one.</div>`}</div>
      <div class="group"><h3>Stair</h3><div data-live="info" class="info">${this.infoHTML()}</div></div>`;
  }

  r_rise() {
    const L = this.p.layout, cfg = L.config, Lo = this.app.layout;
    const turns = cfg !== 'straight';
    return `<div class="group"><h3>Heights</h3><div class="grid2">
        ${fLen('layout.ftf', cfg === 'tower' ? 'Floor to floor (typical)' : 'Floor to floor', { min: 12, max: 480, help: 'Finish floor to finish floor.' })}
        ${cfg === 'tower' ? fNum('layout.stories', 'Stories', { int: true, min: 1, max: 20, suffix: 'floors' }) : fLen('layout.slab', 'Upper slab thickness', { min: 0, max: 24, step: 0.5 })}</div></div>
      <div class="group"><h3>Risers</h3>
        ${fSeg('layout.riserMode', '', [['auto', 'Solve for me'], ['count', 'Set the count']])}
        <div class="grid2">${L.riserMode === 'count' ? fNum('layout.risers', 'Risers per story', { int: true, min: 2, max: 60 }) : fLen('layout.targetRiser', 'Target riser', { min: 4, max: 9, step: 0.125, help: 'Closest riser count without going over the code max.' })}
        <div class="q"><div class="ql">Result</div><div class="bigfig">${Lo ? `${Lo.n} R @ ${inch(Lo.r)}` : '—'}</div></div></div></div>
      <div class="group"><h3>Treads & width</h3><div class="grid2">
        ${fLen('layout.tread', 'Tread (nosing to nosing)', { min: 6, max: 16, step: 0.125 })}
        ${fLen('layout.nosing', 'Nosing projection', { min: 0, max: 2, step: 0.125 })}
        ${fLen('layout.width', 'Stair width (between stringers)', { min: 18, max: 120 })}
        ${cfg === 'u' || cfg === 'tower' ? fLen('layout.gap', 'Well gap between flights', { min: 0, max: 48, step: 0.5 }) : '<div></div>'}</div></div>
      ${turns ? `<div class="group"><h3>Landings</h3><div class="grid2">
        ${fLen('layout.landingDepth', 'Landing depth (direction of travel)', { min: 12, max: 240 })}
        ${fNum('layout.firstFlight', 'Risers in the first flight', { int: true, min: 0, max: 60, help: '0 = split evenly' })}
        ${cfg === 'tower' ? `${fLen('layout.floorLandingDepth', 'Floor landing depth', { min: 12, max: 240 })}<div>${fSeg('layout.floorLandings', 'Floor landings', [['steel', 'Steel'], ['slab', 'Building slab']])}</div>` : ''}</div></div>` : ''}
      ${(cfg === 'straight' || cfg === 'landing') && L.topArrival !== 'landing' && L.topCondition === 'opening' ? `<div class="group"><h3>Floor opening above</h3>${fSeg('layout.openingMode', '', [['auto', 'Size it for headroom'], ['set', 'Use the drawings']])}${L.openingMode === 'set' ? fLen('layout.openingLen', 'Opening length (back from top riser)', { min: 0, max: 600 }) : `<div class="help">Needs ${Lo?.reqOpening != null ? ftIn(Math.ceil(Lo.reqOpening)) : '—'} back from the top riser for ${ftIn(Lo?.basis.headroom || 80)} headroom.</div>`}</div>` : ''}
      <div class="group"><h3>Solver</h3><div data-live="info" class="info">${this.infoHTML()}</div></div>
      ${this.liveChecks(['Risers & treads', 'Width & headroom', 'Landings'])}`;
  }

  r_build() {
    const p = this.p, T = p.treads, st = p.stringer.type;
    const cmp = this.app.compareTreads();
    const fam = { channel: ['chan', 'mc'], plate: ['plate'], mono: ['hss'] }[st];
    return `<div class="group"><h3>Stringers</h3>
        ${cards('stringer.type', Object.entries(STRINGERS).map(([k, s]) => ({ v: k, title: s.name, blurb: s.blurb, thumb: stringerThumb(k) })), { cls: 'cards three' })}
        <div class="grid2" style="margin-top:10px">${fSelect('stringer.section', 'Stringer size', this.secOptions(['stringer'], fam))}
        ${st !== 'mono' ? fLen('stringer.above', 'Top of stringer above nosings', { min: -6, max: 8, step: 0.125, help: 'Measured square to the slope.' }) : '<div class="help">Tread arms welded on top of the tube; guards top-mounted on the treads.</div>'}</div></div>
      <div class="group"><h3>Treads</h3>
        <div class="cards">${Object.entries(TREADS).map(([k, t]) => { const row = cmp.find((r) => r.type === k); return `<button type="button" class="card" data-act="tread" data-arg="${k}" aria-pressed="${T.type === k}"><div class="thumb">${treadThumb(k)}</div>${row ? `<em class="price">${money(row.total)}</em>` : ''}<b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></button>`; }).join('')}</div>
        <div class="grid2" style="margin-top:10px">
        ${T.type === 'pan' ? `${fSelect('treads.gauge', 'Pan gauge', Object.entries(SHEET).filter(([k]) => ['10ga', '12ga', '14ga'].includes(k)).map(([k, s]) => [k, s.name]))}${fLen('treads.fill', 'Concrete fill depth', { min: 0.75, max: 3, step: 0.25 })}
          <div>${fSeg('treads.concrete', 'Concrete fill', [['others', 'By others'], ['us', 'By us']])}</div><div>${fSeg('treads.nosing', 'Nosing', [['abrasive', 'Cast abrasive'], ['none', 'Plain pan lip']])}</div>` : ''}
        ${T.type === 'grating' ? `${fSelect('treads.grating', 'Grating', Object.entries(GRATING).map(([k, g]) => [k, g.name]))}` : ''}
        ${T.type === 'checker' ? fSelect('treads.checker', 'Floor plate', Object.entries(FLOOR_PLATE).map(([k, s]) => [k, s.name])) : ''}
        ${T.type === 'plate' ? fSelect('treads.plate', 'Tread plate', Object.entries(STAIR_PLATE).map(([k, s]) => [k, s.name])) : ''}
        ${T.type !== 'pan' ? `<div>${fSeg('treads.risers', 'Risers', [['open', 'Open'], ['closed', 'Closed (10 ga)']])}</div>` : ''}
        </div>
        ${T.type === 'grating' ? '<div class="help">Grating treads come in fixed depths by bearing-bar count — confirm the nearest stock depth with the supplier.</div>' : ''}</div>
      ${this.liveChecks(['Structure (screening)'])}`;
  }

  r_landings() {
    const Lo = this.app.layout, steel = (Lo?.landings || []).filter((x) => x.steel);
    if (!steel.length) return `<div class="empty">This layout has no steel landings. Pick “Straight + landing”, L, U or a tower in Layout, or a steel platform at the top.</div>`;
    const LD = this.p.landing;
    return `<div class="group"><h3>${steel.length} steel landing${steel.length > 1 ? 's' : ''}</h3><ul class="info">${steel.map((x) => `<li><a href="#" data-act="select" data-arg="${x.id}">${esc(x.name)}</a> — ${ftIn(x.rect.x1 - x.rect.x0)} × ${ftIn(x.rect.y1 - x.rect.y0)} at EL ${ftIn(x.z)}</li>`).join('')}</ul></div>
      <div class="group"><h3>Framing</h3><div class="grid2">
        ${fSelect('landing.frame', 'Perimeter frame', this.secOptions(['frame']))}
        ${fSelect('landing.joist', 'Intermediate joists', this.secOptions(['joist']))}
        ${fLen('landing.joistSpacing', 'Joist spacing (max)', { min: 12, max: 48 })}</div></div>
      <div class="group"><h3>Deck</h3>${fSeg('landing.deck', '', [['pan', 'Concrete-filled pan'], ['grating', 'Bar grating'], ['checker', 'Diamond plate']])}</div>
      <div class="group"><h3>Support</h3>${fSeg('landing.support', '', [['posts', 'Posts to the level below'], ['hangers', 'Hanger rods'], ['wall', 'Wall clips + posts'], ['structure', 'Bolt to building steel']])}
        ${['posts', 'wall'].includes(LD.support) ? `<div class="grid2">${fSelect('landing.post', 'Post size', this.secOptions(['post']))}</div>` : ''}
        <div class="help">Posts land on the steel landing below when one is there, otherwise on a base plate at the slab. Hanger rods and building steel connections need the structure above / beside — by others.</div></div>
      ${this.liveChecks(['Landings', 'Structure (screening)'])}`;
  }

  r_rails() {
    const RL = this.p.rails, C = this.app.layout?.basis || CODE_BASES.IBC2021;
    return `${cards('rails.style', Object.entries(GUARD_STYLES).map(([k, s]) => ({ v: k, title: s.name, blurb: s.blurb, thumb: guardThumb(k) })), { cls: 'cards' })}
      <div class="group" style="margin-top:14px"><h3>Heights</h3><div class="grid2">
        ${fLen('rails.stairGuardHeight', 'Guard on stairs (from nosings)', { min: 30, max: 48 })}
        ${fLen('rails.guardHeight', 'Guard on landings', { min: 30, max: 48 })}
        ${fLen('rails.hrHeight', 'Handrail (from nosings)', { min: 28, max: 42, help: `${inch(C.hrMin)}–${inch(C.hrMax)} for ${esc(C.short)}.` })}</div></div>
      <div class="group"><h3>Guard members</h3>
        ${fSeg('rails.mount', 'Posts', [['side', 'Side-mounted on stringers'], ['top', 'On the treads']])}
        <div class="grid2">${fSelect('rails.post', 'Post', this.secOptions(['rpost']))}${fLen('rails.postSpacing', 'Post spacing (max)', { min: 24, max: 96 })}
        ${fSelect('rails.top', 'Top rail', this.secOptions(['rail', 'handrail']))}
        ${['picket', 'mesh'].includes(RL.style) ? fSelect('rails.bottom', 'Bottom rail', this.secOptions(['rail', 'hbar', 'rpost'])) : ''}
        ${RL.style === 'picket' ? `${fSelect('rails.picket', 'Pickets', this.secOptions(['picket']))}${fLen('rails.gap', 'Max clear between pickets', { min: 2, max: 6, step: 0.0625 })}` : ''}
        ${RL.style === 'horizontal' ? `${fSelect('rails.hbar', 'Bars', this.secOptions(['hbar']))}${fLen('rails.gap', 'Max clear between bars', { min: 2, max: 6, step: 0.0625 })}` : ''}
        ${RL.style !== 'rails' ? fLen('rails.bottomGap', 'Gap under the bottom rail', { min: 0, max: 6, step: 0.25 }) : ''}</div></div>
      <div class="group"><h3>Handrails</h3>
        ${fSeg('rails.hrSides', 'Handrail sides', [['code', 'As code requires'], ['both', 'Both sides'], ['one', 'One side'], ['none', 'None']])}
        <div class="grid2">${fSelect('rails.handrail', 'Handrail', this.secOptions(['handrail']))}${fLen('rails.bracketSpacing', 'Wall bracket spacing', { min: 24, max: 72 })}
          ${RL.wallRails ? fSelect('layout.wallMaterial', 'Wall material for wall brackets', [['concrete', 'Concrete / grout'], ['masonry', 'CMU / brick'], ['steel', 'Steel / building frame'], ['wood', 'Wood / blocking']]) : ''}</div>
        ${fToggle('rails.wallRails', 'Wall rails on wall sides')}${fToggle('rails.extensions', 'Handrail extensions', { help: 'IBC: 12" level at top, one tread at the bottom.' })}${this.app.layout?.opening ? fToggle('rails.openingGuard', 'Guard the floor opening at the top', { help: 'Level guard on the upper floor around the stair opening where the stair’s own guards don’t cover it.' }) : ''}</div>
      ${this.liveChecks(['Guards', 'Handrails'])}`;
  }

  r_finish() {
    const p = this.p, est = this.app.est, model = this.app.model;
    const roles = Object.keys(model?.bom.parts || {});
    const rows = roles.map((role) => {
      const line = est.parts.find((x) => x.role === role);
      const cur = resolvePart(p, this.lib, role);
      const wallMat = p.layout.wallMaterial || 'concrete';
      const opts = this.lib.catalog.filter((x) => x.role === role && (role !== 'wallAnchor' || !x.wallMat || x.wallMat === wallMat));
      return `<tr><td><b style="font-weight:600">${esc(ROLES[role]?.label || role)}</b><br><select class="inp" style="height:34px;font-size:14px;margin-top:4px" data-bind="parts.${role}" data-kind="select" aria-label="${esc(ROLES[role]?.label || role)}">${opts.map((o) => `<option value="${o.id}" ${cur && o.id === cur.id ? 'selected' : ''}>${esc(o.mfr)} — ${esc(o.name)} (${money(o.price, 2)}/${o.unit})</option>`).join('')}</select></td>
        <td class="n">${line ? `${line.qty} ${line.unit}` : ''}<br><b class="num">${line ? money(line.cost) : ''}</b>${line?.placeholder ? '<br><span class="tag ph">placeholder</span>' : ''}</td></tr>`;
    }).join('');
    const fin = this.lib.rates.finish;
    return `<div class="group"><h3>Connections</h3>
        ${fSeg('conn.base', 'Stringer base at the floor', [['clip', 'Clip angle + anchors'], ['shoe', 'Shoe plate + anchors'], ['embed', 'Weld to embed']])}
        ${fSeg('conn.top', 'Stringer top at the floor', [['clip', 'Clip angle to slab edge'], ['embed', 'Weld to embed'], ['beam', 'Bolt to steel']])}
        ${fSeg('conn.landingEdge', 'Stringers to landings', [['clip', 'Bolted clip angles'], ['weld', 'Shop / field weld']])}</div>
      <div class="group"><h3>Finish</h3><div class="grid2">
        ${fSelect('finish', 'Finish', Object.entries(fin).map(([k, f]) => [k, f.name]))}
        ${fSelect('color', 'Color', Object.entries(FINISH_COLORS).map(([k, c]) => [k, c.name]))}</div>
        <div class="help">Grating treads and panels are bought galvanized; they aren't in the finish weight.</div></div>
      <div class="group"><h3>Purchased parts</h3>
        ${fSelect('fittingsMfr', 'Preferred maker', MANUFACTURERS.map((m) => [m, m]))}
        <div class="banner" style="margin-top:8px">${icon('book')}<div>Part numbers are blank and prices are placeholders until you load your supplier sheets. <a href="#" data-act="libraries" data-arg="parts">Edit prices / import CSV</a></div></div>
        ${roles.length ? `<div class="tbl-wrap"><table><thead><tr><th>Part for this job</th><th class="n">Qty / cost</th></tr></thead><tbody>${rows}</tbody></table></div>
        <button class="btn small ghost" style="margin-top:8px" data-act="resetParts">Reset overrides to preferred maker</button>` : '<div class="empty">No purchased parts on this stair yet.</div>'}</div>`;
  }

  r_review() {
    const e = this.app.est, m = this.app.model, Lo = this.app.layout, cmp = this.app.compareTreads();
    const fails = (this.app.checks || []).filter((c) => c.level === 'fail');
    const cur = this.p.treads.type;
    return `${fails.length ? `<div class="banner" style="background:light-dark(#fdecec,#2d1515)"><div><b>${fails.length} code issue${fails.length > 1 ? 's' : ''}</b> — ${fails.map((f) => esc(f.title)).join('; ')}. See the Code tab.</div></div>` : ''}
      <div class="group"><h3>This bid</h3><table><tbody>
        <tr><td>Stair</td><td class="n">${Lo.flights.length} flight${Lo.flights.length > 1 ? 's' : ''}, ${e.risers} risers, ${ftIn(Lo.totalRise)} rise</td></tr>
        <tr><td>Landings · steel</td><td class="n">${m.counts.landings} · ${Math.round(m.counts.landingArea)} sq ft</td></tr>
        <tr><td>Guard / handrail</td><td class="n">${ftIn(m.lf.guardStair + m.lf.guardLevel)} / ${ftIn(m.lf.handrail + m.lf.wallRail)}</td></tr>
        <tr><td>Weight</td><td class="n">${Math.round(e.weight).toLocaleString()} lb</td></tr>
        <tr><td>Concrete fill</td><td class="n">${e.concrete.cy ? `${e.concrete.cy.toFixed(2)} cy ${e.concrete.byUs ? '(by us)' : '(by others)'}` : '—'}</td></tr>
        <tr><td>Shop / field / drawing hours</td><td class="n">${e.labor.fabHrs.toFixed(1)} / ${e.labor.installHrs.toFixed(1)} / ${e.labor.draftHrs.toFixed(1)}</td></tr>
        <tr><td><b>Sell price</b></td><td class="n"><b class="num" style="font-size:18px">${money(e.total)}</b><br><span style="color:var(--ink-3);font-size:13px">${money(e.perRiser)} / riser · ${money(e.perVF)} / vertical ft</span></td></tr></tbody></table></div>
      <div class="group"><h3>Alternates <span class="sub">same stair, other treads</span></h3><table><thead><tr><th>Treads</th><th class="n">Price</th><th class="n">vs. base</th><th></th></tr></thead><tbody>
        ${cmp.map((r) => `<tr${r.type === cur ? ' style="background:var(--accent-soft)"' : ''}><td>${esc(TREADS[r.type].name)}</td><td class="n num">${money(r.total)}</td><td class="n num">${r.type === cur ? '' : `${r.total >= e.total ? '+' : '−'}${money(Math.abs(r.total - e.total))}`}</td><td class="n">${r.type === cur ? '<span class="tag">current</span>' : `<button class="btn small ghost" data-act="tread" data-arg="${r.type}">Use</button>`}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="group"><h3>Markups for this bid</h3><div class="grid2">
        ${fNum('markup.materialPct', 'Material markup', { suffix: '%', min: 0, max: 200, step: 0.5 })}
        ${fNum('markup.overheadPct', 'Labor overhead', { suffix: '%', min: 0, max: 200, step: 0.5 })}
        ${fNum('markup.contingencyPct', 'Contingency', { suffix: '%', min: 0, max: 100, step: 0.5 })}
        ${fNum('markup.profitPct', 'Profit', { suffix: '%', min: 0, max: 100, step: 0.5 })}
        ${fNum('markup.taxOnMaterialPct', 'Sales tax on material', { suffix: '%', min: 0, max: 20, step: 0.025 })}
      </div><div class="help">Rates, production hours and allowances (engineering, equipment) live in Libraries → Labor & rates.</div></div>
      <div class="group"><h3>Proposal text</h3>
        ${fArea('scopeNotes', 'Extra scope notes', { rows: 3, placeholder: 'e.g. Includes (2) roof hatch ladders by others.' })}
        ${fArea('clarifications', 'Clarifications & exclusions (one per line)', { rows: 7 })}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <button class="btn primary" data-act="proposal">${icon('file')}Open proposal</button>
        <button class="btn" data-act="save">${icon('save')}Save</button>
        <button class="btn" data-act="cutList">${icon('table')}Cut list</button>
        <button class="btn" data-act="exportBOM">${icon('down')}Export BOM</button>
      </div>`;
  }
}
