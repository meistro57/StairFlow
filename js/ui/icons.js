// filename: js/ui/icons.js
// Inline SVG: UI icons and small line drawings for the layout, tread, stringer
// and guard cards.

const P = {
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
  open: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18l-2 9H5z"/>',
  save: '<path d="M5 3h11l3 3v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  down: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  up: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5L13 18l-3 3-4-4 3-3 6.7-6.7"/><path d="M6 14l4 4"/>',
  cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  gate: '<path d="M4 20V5M20 20V5M7 7h10v11H7zM10 7v11M14 7v11"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  stairs: '<path d="M3 20h5v-5h5v-5h5V5h3"/>',
};
export const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// isometric helper: plan (x, y, z) -> svg
const C30 = Math.cos(Math.PI / 6);
const iso = (x, y, z) => [(x - y) * C30 * 0.9 + 80, (x + y) * 0.45 - z * 0.9 + 48];
const P2 = (...p) => p.map((q) => iso(...q).map((v) => v.toFixed(1)).join(',')).join(' ');

/** a flight of n steps in iso: start (x,y,z), direction d = [dx,dy], width w, going g, riser r */
function flightIso(x, y, z, d, n, w, g = 6, r = 5) {
  const out = [];
  const lat = [-d[1], d[0]];
  for (let i = 0; i < n; i++) {
    const s0 = i * g, s1 = (i + 1) * g, zz = z + (i + 1) * r;
    const a = [x + d[0] * s0, y + d[1] * s0], b = [x + d[0] * s1, y + d[1] * s1];
    const A = [a[0] + lat[0] * w, a[1] + lat[1] * w], B = [b[0] + lat[0] * w, b[1] + lat[1] * w];
    out.push(`<polygon points="${P2([a[0], a[1], zz], [b[0], b[1], zz], [B[0], B[1], zz], [A[0], A[1], zz])}" fill="#d4d8dc" stroke="#5b636d" stroke-width=".8"/>`);
    out.push(`<polygon points="${P2([a[0], a[1], zz - r], [a[0], a[1], zz], [A[0], A[1], zz], [A[0], A[1], zz - r])}" fill="#aab0b6" stroke="#5b636d" stroke-width=".6"/>`);
  }
  // stringer line
  const e = [x + d[0] * n * g, y + d[1] * n * g];
  out.push(`<polyline points="${P2([x, y, z], [e[0], e[1], z + n * r])}" fill="none" stroke="#e0592a" stroke-width="2"/>`);
  return out.join('');
}
function landIso(x0, y0, x1, y1, z) {
  return `<polygon points="${P2([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z])}" fill="#c9c2b6" stroke="#5b636d" stroke-width=".8"/>`;
}
export function configThumb(key) {
  const g = [];
  if (key === 'straight') g.push(flightIso(-40, -8, 0, [1, 0], 11, 18, 7, 6));
  if (key === 'landing') { g.push(flightIso(-52, -8, 0, [1, 0], 5, 18, 7, 6)); g.push(landIso(-17, -8, 1, 10, 30)); g.push(flightIso(1, -8, 30, [1, 0], 5, 18, 7, 6)); }
  if (key === 'l') { g.push(flightIso(-44, -16, 0, [1, 0], 6, 18, 7, 6)); g.push(landIso(-2, -16, 16, 2, 36)); g.push(flightIso(16, 2, 36, [0, 1], 5, 18, 7, 6)); }
  if (key === 'u') { g.push(landIso(4, -22, 22, 20, 36)); g.push(flightIso(4, 20, 36, [-1, 0], 6, 18, 7, 6)); g.push(flightIso(-38, -22, 0, [1, 0], 6, 18, 7, 6)); }
  if (key === 'tower') {
    for (let k = 2; k >= 0; k--) { const z = k * 24; g.push(landIso(6, -20, 18, 18, z + 12)); g.push(flightIso(6, 18, z + 12, [-1, 0], 4, 17, 6, 3)); g.push(flightIso(-18, -20, z, [1, 0], 4, 17, 6, 3)); }
  }
  return `<svg viewBox="0 0 160 90" aria-hidden="true">${g.join('')}</svg>`;
}

export function treadThumb(key) {
  const base = '<path d="M14 66h40v-14h40v-14h40v-14h14" fill="none" stroke="#9aa2ac" stroke-width="2"/>';
  const t = {
    pan: '<path d="M14 66h40v-14h40v-14h40v-14h14" fill="none" stroke="#5b636d" stroke-width="3"/><path d="M18 62h34M58 48h34M98 34h34" stroke="#b9b4aa" stroke-width="6"/><path d="M18 59h4M58 45h4M98 31h4" stroke="#2c2e31" stroke-width="3"/>',
    grating: `${base}${[0, 1, 2].map((i) => Array.from({ length: 8 }, (_, j) => `<path d="M${18 + i * 40 + j * 4.6} ${64 - i * 14}v-5" stroke="#5b636d" stroke-width="1.6"/>`).join('')).join('')}`,
    checker: `${base}<path d="M14 66h40M54 52h40M94 38h40" stroke="#5b636d" stroke-width="3"/>${[0, 1, 2].map((i) => Array.from({ length: 6 }, (_, j) => `<path d="M${20 + i * 40 + j * 5.5} ${64 - i * 14}l3 -3" stroke="#8a929b" stroke-width="1"/>`).join('')).join('')}<path d="M54 52v4M94 38v4M134 24v4" stroke="#5b636d" stroke-width="3"/>`,
    plate: `<path d="M14 66h40M54 52h40M94 38h40" stroke="#5b636d" stroke-width="3.5"/><path d="M18 62h34M58 48h34M98 34h34" stroke="#b08a5f" stroke-width="5"/>`,
  }[key] || base;
  return `<svg viewBox="0 0 160 90" aria-hidden="true"><path d="M8 76 152 14" stroke="#e0592a" stroke-width="2" opacity=".5"/>${t}</svg>`;
}

export function stringerThumb(key) {
  const steps = '<path d="M20 70h24v-12h24v-12h24v-12h24v-12h24" fill="none" stroke="#5b636d" stroke-width="2.2"/>';
  const s = {
    channel: '<path d="M12 80 148 18M12 66 148 4" stroke="#e0592a" stroke-width="3"/><path d="M12 80V66M148 18V4" stroke="#e0592a" stroke-width="2"/>',
    plate: '<path d="M12 74 148 12" stroke="#e0592a" stroke-width="10" opacity=".85"/>',
    mono: '<path d="M30 84 150 30" stroke="#e0592a" stroke-width="12" opacity=".85"/><path d="M44 72v-4M68 61v-4M92 50v-4M116 39v-4" stroke="#e0592a" stroke-width="3"/>',
  }[key] || '';
  return `<svg viewBox="0 0 160 90" aria-hidden="true">${steps}${s}</svg>`;
}

export function guardThumb(key) {
  const frame = '<path d="M20 76 140 26M20 30 140 -20" fill="none" stroke="#5b636d" stroke-width="2.6"/><path d="M20 76V30M80 51V5M140 26V-20" stroke="#5b636d" stroke-width="2.6"/>';
  const inf = {
    picket: Array.from({ length: 13 }, (_, i) => { const x = 26 + i * 9; const y0 = 73 - (x - 20) * 50 / 120; return `<path d="M${x} ${y0}v-44" stroke="#5b636d" stroke-width="1.4"/>`; }).join('') + '<path d="M20 72 140 22" stroke="#5b636d" stroke-width="1.8"/>',
    horizontal: [0, 1, 2, 3, 4].map((i) => `<path d="M20 ${68 - i * 8} 140 ${18 - i * 8}" stroke="#5b636d" stroke-width="1.4"/>`).join(''),
    cable: [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M20 ${70 - i * 5.6} 140 ${20 - i * 5.6}" stroke="#8a929b" stroke-width=".9"/>`).join(''),
    mesh: '<path d="M22 72 138 24V-16L22 32Z" fill="url(#mh)" stroke="#5b636d" stroke-width="1"/>',
    rails: '<path d="M20 53 140 3" stroke="#5b636d" stroke-width="2.6"/>',
  }[key] || '';
  return `<svg viewBox="0 -24 160 104" aria-hidden="true"><defs><pattern id="mh" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0h5M0 0v5" stroke="#8a929b" stroke-width=".7"/></pattern></defs>${frame}${inf}</svg>`;
}
