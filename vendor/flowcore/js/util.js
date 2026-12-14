// filename: web/js/util.js  (FlowCore)
// Small shared helpers: feet-inch formatting/parsing, money, ids, escaping.

/** Format inches as feet-inches with 1/16 fractions: 150.5 -> 12'-6 1/2" */
export function ftIn(inches, { forceFeet = true } = {}) {
  if (!isFinite(inches)) return '—';
  const neg = inches < 0; let v = Math.abs(inches);
  let sixteenths = Math.round(v * 16);
  let ft = Math.floor(sixteenths / 192); sixteenths -= ft * 192;
  let whole = Math.floor(sixteenths / 16); let frac = sixteenths - whole * 16;
  let fs = '';
  if (frac) { let n = frac, d = 16; while (n % 2 === 0) { n /= 2; d /= 2; } fs = ` ${n}/${d}`; }
  const showFeet = ft || forceFeet;
  const inch = !showFeet && !whole && fs ? `${fs.trim()}"` : `${whole}${fs}"`;
  const s = showFeet ? `${ft}'-${inch}` : inch;
  return neg ? `-${s}` : s;
}
/** Inches only with fractions: 3.875 -> 3 7/8" */
export function inch(v) { return ftIn(v, { forceFeet: false }); }

/**
 * Parse loose feet/inch input into inches. Accepts:
 * 12'-6"  12' 6  12'6-1/2"  12.5'  150  150"  6 1/2  3/4  12ft 6in
 * Bare numbers are inches.
 */
export function parseLen(str) {
  if (typeof str === 'number') return str;
  let s = String(str ?? '').trim().toLowerCase().replace(/ft|feet|foot/g, "'").replace(/in(ch(es)?)?/g, '"').replace(/[″”]/g, '"').replace(/[′’]/g, "'");
  if (!s) return NaN;
  const neg = s.startsWith('-'); if (neg) s = s.slice(1);
  let feet = 0, rest = s;
  const fi = s.indexOf("'");
  if (fi >= 0) { feet = parseFloat(s.slice(0, fi)); rest = s.slice(fi + 1); if (isNaN(feet)) return NaN; }
  // Documented '12-6' feet-inch form (README): 12-6 = 12' 6"; also 12-6", 12-6 1/2
  // and the shop-drawing 12-6-1/2. Only applies when there was NO ' marker (so
  // 12'-6 isn't double-counted) and the dash separates whole feet from inches.
  // '6-1/2' (whole inches + fraction, no feet) must keep parsing as inches below.
  if (fi < 0) {
    const fi2 = rest.replace(/"\s*$/, '').match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?$/);
    if (fi2) {
      feet = parseFloat(fi2[1]);
      const whole = +fi2[2] + (fi2[3] ? +fi2[3] / +fi2[4] : 0);
      const total2 = feet * 12 + whole;
      return neg ? -total2 : total2;
    }
  }
  rest = rest.replace(/"/g, '').replace(/^\s*-\s*/, '').trim();
  let inches = 0;
  if (rest) {
    // whole + fraction: "6 1/2" or "6-1/2"
    const m = rest.match(/^(\d+(?:\.\d+)?)?(?:[\s-]+)?(?:(\d+)\/(\d+))?$/);
    if (!m) return NaN;
    if (m[1] && !m[2] && rest.includes('/')) {
      const f = rest.match(/^(\d+)\/(\d+)$/); if (f) inches = +f[1] / +f[2]; else return NaN;
    } else {
      inches = (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? +m[2] / +m[3] : 0);
    }
  }
  const total = feet * 12 + inches;
  return neg ? -total : total;
}

export const money = (v, dec = 0) => (isFinite(v) ? v : 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: dec, maximumFractionDigits: dec });
export const num = (v, dec = 1) => (isFinite(v) ? v : 0).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const deg = (r) => r * 180 / Math.PI;
export const rad = (d) => d * Math.PI / 180;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const deepClone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
export function setPath(obj, path, value) {
  const keys = path.split('.'); let o = obj;
  for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = value;
}
export function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
