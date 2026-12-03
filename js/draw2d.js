// filename: js/draw2d.js
// 2D views drawn like a shop drawing (SVG, pan / zoom, dimension strings):
//   plan       — flights with tread lines and UP arrows, landings, guards, walls, opening
//   elevation  — the stair unfolded along the walking line: treads, stringer profiles,
//                guard / handrail lines, landings, floors and the riser / tread dims.
// Click a flight or landing to select it.

import { ftIn, inch, esc } from './util.js';
import { fpt, nosingZ } from './stair.js';

const NS = 'http://www.w3.org/2000/svg';

export class View2D {
  constructor(el, { onPick } = {}) {
    this.el = el; this.onPick = onPick; this.mode = 'plan';
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('role', 'img'); this.svg.setAttribute('aria-label', 'Plan or elevation of the stair');
    el.appendChild(this.svg);
    this.vb = { x: -60, y: -60, w: 400, h: 300 };
    this.userMoved = false; this.sel = null; this.showDims = true;
    const style = document.createElement('style');
    style.textContent = `
      #${el.id} svg { --pl-concrete: light-dark(#e6e4e0,#2a2c2f); --pl-deck: light-dark(#f1ece4,#2f2a24); --pl-wall: light-dark(#bfc4ca,#3d434b);
        --pl-ink: light-dark(#15181c,#e8eaed); --pl-ink2: light-dark(#6b737d,#8d959f); --pl-blue: light-dark(#2b6cb0,#6aa6e6); --pl-grid: light-dark(#e7eaed,#1f2328); --pl-grid2: light-dark(#d6dade,#2a2f35); background: light-dark(#fbfbfc,#131518); }
      #${el.id} .ln { fill: none; stroke: var(--pl-ink); stroke-linecap: round; stroke-linejoin: round; }
      #${el.id} .ln2 { fill: none; stroke: var(--pl-ink2); }
      #${el.id} .str { fill: light-dark(#d9dde2,#2c3138); stroke: var(--pl-ink); }
      #${el.id} .land { fill: var(--pl-deck); stroke: var(--pl-ink); }
      #${el.id} .sel .ln, #${el.id} .sel .str, #${el.id} .sel .land, #${el.id} .sel.ln { stroke: #e0592a; }
      #${el.id} .guard { fill: none; stroke: #e0592a; stroke-opacity: .85; }
      #${el.id} .hr { fill: none; stroke: var(--pl-blue); stroke-dasharray: 6 4; }
      #${el.id} .post { fill: var(--pl-ink); }
      #${el.id} .wall { fill: var(--pl-wall); }
      #${el.id} .dim { stroke: var(--pl-blue); fill: none; }
      #${el.id} .dimt { fill: var(--pl-blue); font-family: 'Barlow SC', 'Barlow', sans-serif; font-weight: 600; }
      #${el.id} .lbl { fill: var(--pl-ink2); font-family: 'Barlow SC', 'Barlow', sans-serif; font-weight: 600; }
      #${el.id} .ttl { fill: var(--pl-ink); font-family: 'Barlow SC', 'Barlow', sans-serif; font-weight: 700; }
      #${el.id} .hit { fill: transparent; stroke: none; cursor: pointer; }
      #${el.id} .warnln { stroke: #c42b2b; fill: none; stroke-dasharray: 5 4; }`;
    el.appendChild(style);

    let drag = null;
    this.svg.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vb: { ...this.vb }, moved: false }; this.svg.setPointerCapture(e.pointerId); });
    this.svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = this.vb.w / this.cw();
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      if (drag.moved) { this.vb.x = drag.vb.x - dx * k; this.vb.y = drag.vb.y - dy * k; this.userMoved = true; this.applyVB(); }
    });
    this.svg.addEventListener('pointerup', (e) => {
      if (drag && !drag.moved) { const t = e.target.closest?.('[data-el]'); this.onPick?.(t ? { el: t.dataset.el } : null); }
      drag = null;
    });
    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.svg.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      const z = Math.exp(e.deltaY * 0.0015);
      const nw = Math.min(40000, Math.max(24, this.vb.w * z)), nh = nw * (this.vb.h / this.vb.w);
      this.vb.x += (this.vb.w - nw) * fx; this.vb.y += (this.vb.h - nh) * fy; this.vb.w = nw; this.vb.h = nh;
      this.userMoved = true; this.redraw();
    }, { passive: false });
    this.svg.addEventListener('dblclick', () => { this.userMoved = false; this.fit(); this.redraw(); });
    this.ro = new ResizeObserver(() => { this.fit(!this.userMoved); this.redraw(); }); this.ro.observe(el);
  }

  update(layout, model, project, { refit = false } = {}) {
    this.layout = layout; this.model = model; this.project = project;
    if (refit) this.userMoved = false;
    this.fit(!this.userMoved); this.redraw();
  }
  setMode(m) { if (m !== this.mode) { this.mode = m; this.userMoved = false; this.fit(); this.redraw(); } }
  setSelection(sel) { this.sel = sel; this.redraw(); }

  // ------------------------------------------------------------------ framing
  bounds() {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const add = (x, y) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
    const Lo = this.layout; if (!Lo) return { x0: -60, y0: -60, x1: 120, y1: 120 };
    if (this.mode === 'plan') { const f = Lo.foot; add(f.x0, -f.y1); add(f.x1, -f.y0); }
    else { const W = this.walkLen(), top = Lo.stories > 1 ? Lo.H : Lo.totalRise; add(-110, -top - 70); add(W + 80, 30); }
    const pad = this._export ? 24 : this.mode === 'plan' ? 72 : 40;
    return { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
  }
  fit(apply = true) {
    if (!apply || !this.layout) return;
    const b = this.bounds(), cw = this.cw(), ch = this.ch();
    let w = b.x1 - b.x0, h = b.y1 - b.y0;
    const ar = cw / ch;
    if (w / h > ar) h = w / ar; else w = h * ar;
    this.vb = { x: (b.x0 + b.x1) / 2 - w / 2, y: (b.y0 + b.y1) / 2 - h / 2, w, h };
  }
  applyVB() { this.svg.setAttribute('viewBox', `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`); }
  cw() { return this._size?.w ?? (this.el.clientWidth || 600); }
  ch() { return this._size?.h ?? (this.el.clientHeight || 400); }
  /** The walking path to unfold. Towers repeat a typical story, so only story 1 is drawn. */
  elevPath() {
    const Lo = this.layout; if (!Lo) return [];
    if (Lo.stories <= 1) return Lo.path;
    return Lo.path.filter((p) => (p.kind === 'flight' ? p.ref.story === 0 : p.ref.story <= 1 && !(p.ref.role === 'floor' && p.ref.story === 0)));
  }
  walkLen() { return this.elevPath().reduce((a, p) => a + p.len, 0); }

  redraw() {
    if (!this.layout) return;
    const k = this.vb.w / this.cw();
    const parts = this.mode === 'plan' ? this.drawPlan(k) : this.drawElev(k);
    this.svg.innerHTML = parts.join('');
    this.applyVB();
  }

  // ------------------------------------------------------------------ shared bits
  dimLine(a, b, off, text, k, { side = 1 } = {}) {
    // a, b in drawing coords; dimension offset perpendicular by off (drawing units)
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.5) return '';
    const ux = dx / L, uy = dy / L, nx = -uy * side, ny = ux * side;
    const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off];
    const t = 4 * k, ang = Math.atan2(dy, dx);
    const tick = (p) => `M${p[0] - Math.cos(ang + Math.PI / 4) * t} ${p[1] - Math.sin(ang + Math.PI / 4) * t}L${p[0] + Math.cos(ang + Math.PI / 4) * t} ${p[1] + Math.sin(ang + Math.PI / 4) * t}`;
    let deg = ang * 180 / Math.PI; if (deg > 90.5 || deg < -89.5) deg += 180;
    const tx = (A[0] + B[0]) / 2 + nx * 9 * k, ty = (A[1] + B[1]) / 2 + ny * 9 * k;
    return `<path d="M${a[0] + nx * 3 * k} ${a[1] + ny * 3 * k}L${A[0] + nx * 3 * k} ${A[1] + ny * 3 * k}M${b[0] + nx * 3 * k} ${b[1] + ny * 3 * k}L${B[0] + nx * 3 * k} ${B[1] + ny * 3 * k}M${A[0]} ${A[1]}L${B[0]} ${B[1]}${tick(A)}${tick(B)}" class="dim" stroke-width="${k}"/>`
      + `<text x="${tx}" y="${ty}" class="dimt" font-size="${11.5 * k}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${deg} ${tx} ${ty})" paint-order="stroke" style="stroke:light-dark(#fbfbfc,#131518)" stroke-width="${3.5 * k}">${esc(text)}</text>`;
  }
  grid(parts, k) {
    if (k > 2.5 || this._export) return;
    let d = '', D = '';
    const g0x = Math.floor(this.vb.x / 12) * 12, g0y = Math.floor(this.vb.y / 12) * 12;
    for (let x = g0x; x < this.vb.x + this.vb.w; x += 12) (x % 60 === 0 ? (D += `M${x} ${this.vb.y}V${this.vb.y + this.vb.h}`) : (d += `M${x} ${this.vb.y}V${this.vb.y + this.vb.h}`));
    for (let y = g0y; y < this.vb.y + this.vb.h; y += 12) (y % 60 === 0 ? (D += `M${this.vb.x} ${y}H${this.vb.x + this.vb.w}`) : (d += `M${this.vb.x} ${y}H${this.vb.x + this.vb.w}`));
    parts.push(`<path d="${d}" stroke="var(--pl-grid)" stroke-width="${k}"/><path d="${D}" stroke="var(--pl-grid2)" stroke-width="${k}"/>`);
  }
  scaleBar(parts, k) {
    const sx = this.vb.x + 16 * k, sy = this.vb.y + this.vb.h - 18 * k;
    parts.push(`<path d="M${sx} ${sy}h60M${sx} ${sy - 4 * k}v${8 * k}M${sx + 60} ${sy - 4 * k}v${8 * k}" stroke="var(--pl-ink2)" stroke-width="${1.5 * k}"/><text x="${sx + 66}" y="${sy}" class="lbl" font-size="${12 * k}" dominant-baseline="middle">5 ft</text>`);
  }

  // ------------------------------------------------------------------ plan
  drawPlan(k) {
    const Lo = this.layout, M = this.model, P = this.project, parts = [];
    const Y = (y) => -y; // plan +y up the screen
    const pt = (p) => `${p[0]} ${Y(p[1])}`;
    this.grid(parts, k);
    const story0 = Lo.stories > 1 ? 0 : null;
    const flights = Lo.flights.filter((F) => story0 == null || F.story === 0);
    const landings = Lo.landings.filter((L) => story0 == null || L.story <= 1);
    // walls
    for (const w of Lo.walls) {
      const T = 6, a = w.a, b = w.b, n = w.n;
      parts.push(`<path d="M${pt(a)}L${pt(b)}L${pt([b[0] + n[0] * T, b[1] + n[1] * T])}L${pt([a[0] + n[0] * T, a[1] + n[1] * T])}Z" class="wall"/>`);
    }
    // floor opening above
    const O = Lo.opening;
    if (O) {
      parts.push(`<rect x="${O.x0}" y="${Y(O.y1)}" width="${O.x1 - O.x0}" height="${O.y1 - O.y0}" class="ln2" stroke-dasharray="${10 * k} ${5 * k}" stroke-width="${1.2 * k}"/>`);
      parts.push(`<text x="${O.x0 + 6 * k}" y="${Y(O.y1) - 6 * k}" class="lbl" font-size="${11 * k}">FLOOR OPENING ABOVE${O.len ? ` · ${ftIn(O.len)}` : ''}</text>`);
    }
    // landings
    for (const L of landings) {
      const on = this.sel?.el === L.id, R = L.rect;
      parts.push(`<g class="${on ? 'sel' : ''}"><rect x="${R.x0}" y="${Y(R.y1)}" width="${R.x1 - R.x0}" height="${R.y1 - R.y0}" class="land" stroke-width="${(on ? 2.4 : 1.4) * k}" ${L.steel ? '' : `stroke-dasharray="${6 * k} ${4 * k}" style="fill:var(--pl-concrete)"`}/>`
        + `<text x="${(R.x0 + R.x1) / 2}" y="${Y((R.y0 + R.y1) / 2)}" class="ttl" font-size="${12 * k}" text-anchor="middle">${esc(L.name.toUpperCase())}</text>`
        + `<text x="${(R.x0 + R.x1) / 2}" y="${Y((R.y0 + R.y1) / 2) + 14 * k}" class="lbl" font-size="${11 * k}" text-anchor="middle">EL ${esc(ftIn(L.z))}</text>`
        + `<rect x="${R.x0}" y="${Y(R.y1)}" width="${R.x1 - R.x0}" height="${R.y1 - R.y0}" class="hit" data-el="${L.id}"/></g>`);
    }
    // flights
    for (const F of flights) {
      const on = this.sel?.el === F.id, g = [];
      const W = F.W, Wo = F.Wo;
      const corner = (s, lat) => fpt(F, s, lat);
      // stringers
      if (F.bf > 0) for (const sg of [1, -1]) {
        const a = corner(-F.np - 1, sg * W / 2), b = corner(F.run, sg * W / 2), c = corner(F.run, sg * Wo / 2), d = corner(-F.np - 1, sg * Wo / 2);
        g.push(`<path d="M${pt(a)}L${pt(b)}L${pt(c)}L${pt(d)}Z" class="str" stroke-width="${k}"/>`);
      } else {
        const a = corner(0, 3), b = corner(F.run, 3), c = corner(F.run, -3), d = corner(0, -3);
        g.push(`<path d="M${pt(a)}L${pt(b)}L${pt(c)}L${pt(d)}Z" class="str" stroke-width="${k}" stroke-dasharray="${4 * k} ${3 * k}"/>`);
      }
      // nosing lines
      let d = '';
      for (let t = 1; t <= F.t; t++) { const s = (t - 1) * F.g - F.np; d += `M${pt(corner(s, -W / 2))}L${pt(corner(s, W / 2))}`; }
      d += `M${pt(corner(F.run, -W / 2))}L${pt(corner(F.run, W / 2))}`;
      g.push(`<path d="${d}" class="ln" stroke-width="${1.1 * k}"/>`);
      // walking line + arrow
      const a = corner(F.g * 0.4, 0), b = corner(F.run - F.g * 0.2, 0);
      const ang = Math.atan2(Y(b[1]) - Y(a[1]), b[0] - a[0]), s = 7 * k;
      g.push(`<path d="M${pt(a)}L${pt(b)}M${b[0] - Math.cos(ang - 0.5) * s * 1.6} ${Y(b[1]) - Math.sin(ang - 0.5) * s * 1.6}L${pt(b)}L${b[0] - Math.cos(ang + 0.5) * s * 1.6} ${Y(b[1]) - Math.sin(ang + 0.5) * s * 1.6}" class="ln" stroke-width="${1.3 * k}"/>`);
      g.push(`<circle cx="${a[0]}" cy="${Y(a[1])}" r="${2.6 * k}" class="post"/>`);
      const lp = corner(F.run * 0.5, W / 4);
      let deg = ang * 180 / Math.PI; if (deg > 90.5 || deg < -89.5) deg += 180;
      g.push(`<text x="${lp[0]}" y="${Y(lp[1])}" class="ttl" font-size="${12 * k}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${deg} ${lp[0]} ${Y(lp[1])})" paint-order="stroke" style="stroke:light-dark(#fbfbfc,#131518)" stroke-width="${3 * k}">UP · ${F.n}R ${esc(F.name.replace(/^Story \d+ · /, '').toUpperCase())}</text>`);
      const hit = [corner(-F.np, -Wo / 2), corner(F.run, -Wo / 2), corner(F.run, Wo / 2), corner(-F.np, Wo / 2)];
      g.push(`<path d="M${hit.map(pt).join('L')}Z" class="hit" data-el="${F.id}"/>`);
      parts.push(`<g class="${on ? 'sel' : ''}">${g.join('')}</g>`);
    }
    // guards, posts, handrails
    for (const sgm of M.railSegs || []) {
      if (story0 != null && !flights.some((F) => F.id === sgm.el) && !landings.some((L) => L.id === sgm.el) && !(sgm.opening && sgm.za <= Lo.H + 1)) continue;
      parts.push(`<path d="M${pt(sgm.a)}L${pt(sgm.b)}" class="guard" stroke-width="${2.2 * k}"/>`);
    }
    for (const q of M.posts || []) {
      if (story0 != null && q.z0 > Lo.H * 1.05) continue;
      parts.push(`<circle cx="${q.p[0]}" cy="${Y(q.p[1])}" r="${Math.max(1, 1.2)}" class="post"/>`);
    }
    for (const F of flights) for (const rec of Object.values(M.hr[F.id] || {})) {
      if (rec.lat == null) continue;
      const s0 = rec.len > F.slopeLen ? -F.g : 0;
      parts.push(`<path d="M${pt(fpt(F, s0, rec.lat))}L${pt(fpt(F, F.run + (Lo.basis.hrExtensions && rec.type !== 'inner' && P.rails.extensions !== false ? 12 : 0), rec.lat))}" class="hr" stroke-width="${1.4 * k}"/>`);
    }
    // dimensions
    if (this.showDims) {
      const f = Lo.foot;
      parts.push(this.dimLine([f.x0, Y(f.y0)], [f.x1, Y(f.y0)], 40 * k, ftIn(f.x1 - f.x0), k, { side: 1 }));
      parts.push(this.dimLine([f.x0, Y(f.y1)], [f.x0, Y(f.y0)], 40 * k, ftIn(f.y1 - f.y0), k, { side: 1 }));
      for (const F of flights) {
        const sg = F.sides.right === 'inner' ? 1 : -1;
        const a = fpt(F, 0, sg * F.Wo / 2), b = fpt(F, F.run, sg * F.Wo / 2);
        const off = 16 * k;
        parts.push(this.dimLine([a[0], Y(a[1])], [b[0], Y(b[1])], off, `${F.t} T @ ${inch(F.g)} = ${ftIn(F.run)}`, k, { side: (F.u[0] * -sg + F.u[1] * 0) >= 0 ? 1 : -1, ...{} }));
      }
      const F0 = flights[0];
      if (F0) { const a = fpt(F0, -F0.np - 2, -F0.W / 2), b = fpt(F0, -F0.np - 2, F0.W / 2); parts.push(this.dimLine([a[0], Y(a[1])], [b[0], Y(b[1])], 14 * k, `${inch(F0.W)} clear`, k, { side: -1 })); }
    }
    if (Lo.stories > 1) parts.push(`<text x="${Lo.foot.x0}" y="${Y(Lo.foot.y1) - 40 * k}" class="ttl" font-size="${13 * k}">TYPICAL STORY · ${Lo.stories} STORIES @ ${esc(ftIn(Lo.H))}</text>`);
    this.scaleBar(parts, k);
    return parts;
  }

  // ------------------------------------------------------------------ elevation (unfolded)
  drawElev(k) {
    const Lo = this.layout, M = this.model, P = this.project, parts = [];
    const Z = (z) => -z;
    this.grid(parts, k);
    const total = this.walkLen();
    const inLine = Lo.config === 'straight' || Lo.config === 'landing';
    // floors
    parts.push(`<rect x="${-60}" y="${Z(0)}" width="${60 + (Lo.path[0]?.ref?.np || 0)}" height="6" fill="var(--pl-concrete)" class="ln2" stroke-width="${k}"/>`);
    parts.push(`<text x="${-56}" y="${Z(0) - 6 * k}" class="lbl" font-size="${11 * k}">EL 0'-0"</text>`);
    const topZ = Lo.stories > 1 ? Lo.H : Lo.totalRise;
    if (!Lo.top || Lo.stories > 1) {
      const slab = Lo.slabT || 8;
      parts.push(`<rect x="${total}" y="${Z(topZ)}" width="72" height="${slab}" fill="var(--pl-concrete)" class="ln2" stroke-width="${k}"/>`);
      parts.push(`<text x="${total + 8 * k}" y="${Z(topZ) - 6 * k}" class="lbl" font-size="${11 * k}">EL ${esc(ftIn(topZ))}</text>`);
      if (inLine && Lo.opening) {
        // the upper floor slab back to the opening edge
        const x0 = Lo.opening.x0;
        parts.push(`<rect x="-60" y="${Z(topZ)}" width="${x0 + 60}" height="${slab}" fill="var(--pl-concrete)" class="ln2" stroke-width="${k}"/>`);
        parts.push(`<text x="${x0 - 6 * k}" y="${Z(topZ) + slab + 14 * k}" class="lbl" font-size="${11 * k}" text-anchor="end">OPENING STARTS</text>`);
      }
    }
    let w = 0;
    for (const item of this.elevPath()) {
      if (item.kind === 'landing') {
        const L = item.ref, on = this.sel?.el === L.id;
        const fd = M.landingData[L.id], dz = fd ? L.z - fd.frameTop : 2, fr = 10;
        parts.push(`<g class="${on ? 'sel' : ''}"><rect x="${w}" y="${Z(L.z)}" width="${item.len}" height="${dz + fr}" class="land" stroke-width="${(on ? 2 : 1.2) * k}" ${L.steel ? '' : 'style="fill:var(--pl-concrete)"'}/>`
          + `<text x="${w + item.len / 2}" y="${Z(L.z) + dz + fr + 14 * k}" class="lbl" font-size="${11 * k}" text-anchor="middle">${esc(L.name.toUpperCase())} · EL ${esc(ftIn(L.z))}</text>`
          + `<rect x="${w}" y="${Z(L.z) - 4}" width="${item.len}" height="${dz + fr + 8}" class="hit" data-el="${L.id}"/></g>`);
        if (this.showDims) parts.push(this.dimLine([w, Z(L.z)], [w + item.len, Z(L.z)], 16 * k, ftIn(item.len), k, { side: -1 }));
        w += item.len; continue;
      }
      const F = item.ref, on = this.sel?.el === F.id, g = [];
      const X = (s) => w + s;
      // stringer profile
      const prof = F.stringer?.prof;
      if (prof) g.push(`<path d="M${prof.pts.map(([s, z]) => `${X(s)} ${Z(z)}`).join('L')}Z" class="str" stroke-width="${k}" style="fill-opacity:.55"/>`);
      // treads & risers
      const tT = M.treadThickness || 1.5, closed = P.treads.type === 'pan' || P.treads.risers === 'closed';
      let d = '', f = '';
      for (let t = 1; t <= F.t; t++) {
        const s0 = (t - 1) * F.g - F.np, s1 = t * F.g, z = F.z0 + t * F.r;
        f += `M${X(s0)} ${Z(z)}H${X(s1)}V${Z(z - tT)}H${X(s0)}Z`;
      }
      for (let t = 0; t < F.n; t++) { if (!closed) break; const s = t * F.g, z0 = F.z0 + t * F.r, z1 = F.z0 + (t + 1) * F.r - tT; if (t === F.n - 1 && !F.endOn) continue; d += `M${X(s)} ${Z(z0)}V${Z(z1)}`; }
      g.push(`<path d="${f}" fill="light-dark(#cfd4da,#3a4048)" class="ln" stroke-width="${k}"/><path d="${d}" class="ln" stroke-width="${k}"/>`);
      // nosing line
      g.push(`<path d="M${X(-F.np)} ${Z(nosingZ(F, -F.np))}L${X(F.run)} ${Z(F.z1)}" class="ln2" stroke-dasharray="${3 * k} ${3 * k}" stroke-width="${0.8 * k}"/>`);
      // guard and handrail lines
      if (Object.values(F.guard || {}).some(Boolean)) g.push(`<path d="M${X(0)} ${Z(nosingZ(F, 0) + P.rails.stairGuardHeight)}L${X(F.run)} ${Z(F.z1 + P.rails.stairGuardHeight)}" class="guard" stroke-width="${1.8 * k}"/>`);
      const hrs = Object.values(M.hr[F.id] || {}).filter((r) => r.lat != null);
      if (hrs.length) {
        const ext = Lo.basis.hrExtensions && P.rails.extensions !== false;
        const s0 = ext ? -F.g : 0;
        g.push(`<path d="M${X(s0)} ${Z(nosingZ(F, s0) + P.rails.hrHeight)}L${X(F.run)} ${Z(F.z1 + P.rails.hrHeight)}${ext ? `h12` : ''}" class="hr" stroke-width="${1.4 * k}"/>`);
      }
      // headroom line (80" above the nosing line) where a slab is above
      if (inLine && Lo.opening && !Lo.top) g.push(`<path d="M${X(-F.np)} ${Z(nosingZ(F, -F.np) + Lo.basis.headroom)}L${X(F.run)} ${Z(F.z1 + Lo.basis.headroom)}" class="warnln" stroke-width="${k}"/>`);
      g.push(`<path d="M${prof ? prof.pts.map(([s, z]) => `${X(s)} ${Z(z)}`).join('L') : ''}Z" class="hit" data-el="${F.id}"/>`);
      parts.push(`<g class="${on ? 'sel' : ''}">${g.join('')}</g>`);
      // labels & dims
      const mid = X(F.run / 2), midZ = nosingZ(F, F.run / 2) + (+P.rails.stairGuardHeight || 42) + 10;
      const ang = -Math.atan2(F.r, F.g) * 180 / Math.PI;
      parts.push(`<text x="${mid}" y="${Z(midZ)}" class="ttl" font-size="${12 * k}" text-anchor="middle" transform="rotate(${ang} ${mid} ${Z(midZ)})">${esc(F.name.toUpperCase())} · ${esc(F.stringer?.sec?.name || '')} × ${esc(ftIn(F.stringer?.len || 0))}</text>`);
      if (this.showDims) {
        parts.push(this.dimLine([X(-F.np - 2), Z(F.z0)], [X(-F.np - 2), Z(F.z1)], 16 * k, `${F.n} R @ ${inch(F.r)} = ${ftIn(F.n * F.r)}`, k, { side: 1 }));
        parts.push(this.dimLine([X(0), Z(F.z0)], [X(F.run), Z(F.z0)], (F.z0 > 0 ? 22 : 30) * k, `${F.t} T @ ${inch(F.g)} = ${ftIn(F.run)}`, k, { side: -1 }));
        parts.push(`<text x="${X(F.g * 1.4)}" y="${Z(F.z0 + F.r * 0.4)}" class="dimt" font-size="${11 * k}">${(F.theta * 180 / Math.PI).toFixed(1)}°</text>`);
      }
      w += item.len;
    }
    if (this.showDims) parts.push(this.dimLine([-60, Z(0)], [-60, Z(topZ)], 30 * k, Lo.stories > 1 ? `${ftIn(topZ)} floor to floor · ${Lo.n} R` : `${ftIn(topZ)} total rise · ${Lo.n} R`, k, { side: -1 }));
    parts.push(`<text x="${-60}" y="${Z(topZ) - 60 * k}" class="ttl" font-size="${13 * k}">ELEVATION — UNFOLDED ALONG THE WALKING LINE${Lo.stories > 1 ? ` · TYPICAL STORY OF ${Lo.stories}` : ''}</text>`);
    this.scaleBar(parts, k);
    return parts;
  }

  /** Static SVG string for the proposal sheet (light colours, no selection). */
  exportSVG(mode = 'plan', w = 700, h = 460) {
    const old = { ...this.vb }, oldSel = this.sel, oldMode = this.mode;
    this._size = { w, h }; this.sel = null; this.mode = mode; this._export = true;
    this.fit(true); const k = this.vb.w / w;
    const inner = (mode === 'plan' ? this.drawPlan(k) : this.drawElev(k)).join('');
    const vb = { ...this.vb };
    this._size = null; this._export = false; this.vb = old; this.sel = oldSel; this.mode = oldMode; this.redraw();
    const css = `.ln{fill:none;stroke:#15181c;stroke-linecap:round}.ln2{fill:none;stroke:#6b737d}.str{fill:#d9dde2;stroke:#15181c}.land{fill:#f1ece4;stroke:#15181c}.guard{fill:none;stroke:#e0592a}.hr{fill:none;stroke:#2b6cb0;stroke-dasharray:6 4}.post{fill:#15181c}.wall{fill:#bfc4ca}.dim{stroke:#2b6cb0;fill:none}.dimt{fill:#2b6cb0;font-family:'Barlow SC',sans-serif;font-weight:600}.lbl{fill:#6b737d;font-family:'Barlow SC',sans-serif;font-weight:600}.ttl{fill:#15181c;font-family:'Barlow SC',sans-serif;font-weight:700}.hit{display:none}.warnln{stroke:#c42b2b;fill:none;stroke-dasharray:5 4}`;
    return `<svg xmlns="${NS}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" style="--pl-concrete:#e6e4e0;--pl-deck:#f1ece4;--pl-wall:#bfc4ca;--pl-ink:#15181c;--pl-ink2:#6b737d;--pl-blue:#2b6cb0;--pl-grid:#eceef0;--pl-grid2:#dde0e3;background:#fff"><style>${css}</style>${inner.replace(/light-dark\(([^,]+),[^)]+\)/g, '$1')}</svg>`;
  }
}
