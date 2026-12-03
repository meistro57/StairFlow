// filename: js/data/sections.js
// Steel section library for stairs: stringers, landing framing, posts, rails,
// pickets, clip angles. Channel weights are the AISC nominal weight (it is in the
// designation); everything else is COMPUTED from geometry with the same nominal-wall
// method RailFlow uses (corner radius 2t outside / t inside), which matches AISC
// weights for HSS, pipe and angle.
//
// Dimension convention (every shape):
//   d  = depth  — vertical when the member is a beam / stringer / rail
//   w  = width  — horizontal, across the member (flange width, wall-to-wall)
//   t  = wall / plate / leg thickness;  tw / tf for channels
// Round shapes: d = w = OD.

export const STEEL_LB_PER_IN3 = 0.2836;
export const E_KSI = 29000;

// shape: chan | rect | round | plate | angle | sqbar | rdbar
// family: chan (C) | mc (MC) | hss | pipe | rtube | plate | angle | bar
// uses:  stringer | frame | joist | post | rpost | rail | handrail | picket | hbar | clip
const C = (key, name, d, w, tw, tf, wt, uses, family = 'chan') => ({ key, name, shape: 'chan', d, w, tw, tf, t: tw, wtPerFt: wt, uses, family, fy: 36 });
const HSS = (key, name, d, w, t, uses) => ({ key, name, shape: 'rect', d, w, t, uses, family: 'hss', fy: 50 });
const PIPE = (key, name, od, t, uses, family = 'pipe') => ({ key, name, shape: 'round', d: od, w: od, t, uses, family, fy: 35 });
const PL = (key, name, d, t, uses) => ({ key, name, shape: 'plate', d, w: t, t, uses, family: 'plate', fy: 36 });
const L = (key, name, a, b, t, uses) => ({ key, name, shape: 'angle', d: a, w: b, t, uses, family: 'angle', fy: 36 });
const SQ = (key, name, s, uses) => ({ key, name, shape: 'sqbar', d: s, w: s, t: 0, uses, family: 'bar', fy: 36 });
const RD = (key, name, s, uses) => ({ key, name, shape: 'rdbar', d: s, w: s, t: 0, uses, family: 'bar', fy: 36 });
const FB = (key, name, d, t, uses) => ({ key, name, shape: 'plate', d, w: t, t, uses, family: 'bar', fy: 36 });

// AISC channel dimensions (d, bf, tw, tf average) and nominal weights.
const RAW = [
  // ---- MC channels — the usual pan-stair stringer (narrow flange) ----
  C('MC8x8.5',   'MC8 x 8.5',    8,  1.87, 0.179, 0.311, 8.5,  ['stringer', 'frame', 'joist'], 'mc'),
  C('MC10x6.5',  'MC10 x 6.5',   10, 1.17, 0.152, 0.202, 6.5,  ['stringer', 'frame'], 'mc'),
  C('MC10x8.4',  'MC10 x 8.4',   10, 1.50, 0.170, 0.280, 8.4,  ['stringer', 'frame', 'joist'], 'mc'),
  C('MC12x10.6', 'MC12 x 10.6',  12, 1.50, 0.190, 0.309, 10.6, ['stringer', 'frame'], 'mc'),
  C('MC12x14.3', 'MC12 x 14.3',  12, 2.12, 0.250, 0.313, 14.3, ['stringer', 'frame'], 'mc'),
  C('MC12x31',   'MC12 x 31',    12, 3.67, 0.370, 0.700, 31,   ['stringer', 'frame'], 'mc'),
  // ---- American standard channels ----
  C('C6x8.2',    'C6 x 8.2',     6,  1.92, 0.200, 0.343, 8.2,  ['joist', 'frame']),
  C('C7x9.8',    'C7 x 9.8',     7,  2.09, 0.210, 0.366, 9.8,  ['joist', 'frame']),
  C('C8x11.5',   'C8 x 11.5',    8,  2.26, 0.220, 0.390, 11.5, ['stringer', 'frame', 'joist']),
  C('C9x13.4',   'C9 x 13.4',    9,  2.43, 0.233, 0.413, 13.4, ['stringer', 'frame', 'joist']),
  C('C10x15.3',  'C10 x 15.3',   10, 2.60, 0.240, 0.436, 15.3, ['stringer', 'frame', 'joist']),
  C('C10x20',    'C10 x 20',     10, 2.74, 0.379, 0.436, 20,   ['stringer', 'frame']),
  C('C12x20.7',  'C12 x 20.7',   12, 2.94, 0.282, 0.501, 20.7, ['stringer', 'frame']),
  C('C12x25',    'C12 x 25',     12, 3.05, 0.387, 0.501, 25,   ['stringer', 'frame']),
  C('C15x33.9',  'C15 x 33.9',   15, 3.40, 0.400, 0.650, 33.9, ['stringer', 'frame']),
  // ---- Plate stringers (feature / open-riser stairs) ----
  PL('PL1/2x10',  'PL 1/2 x 10',  10, 0.5,   ['stringer']),
  PL('PL1/2x12',  'PL 1/2 x 12',  12, 0.5,   ['stringer']),
  PL('PL5/8x12',  'PL 5/8 x 12',  12, 0.625, ['stringer']),
  PL('PL3/4x12',  'PL 3/4 x 12',  12, 0.75,  ['stringer']),
  PL('PL3/4x14',  'PL 3/4 x 14',  14, 0.75,  ['stringer']),
  // ---- HSS: monostringers, landing posts, tube stringers ----
  HSS('HSS10x4x1/4',  'HSS 10 x 4 x 1/4',  10, 4, 0.25,  ['stringer', 'frame']),
  HSS('HSS10x6x3/8',  'HSS 10 x 6 x 3/8',  10, 6, 0.375, ['stringer']),
  HSS('HSS12x6x3/8',  'HSS 12 x 6 x 3/8',  12, 6, 0.375, ['stringer']),
  HSS('HSS12x8x3/8',  'HSS 12 x 8 x 3/8',  12, 8, 0.375, ['stringer']),
  HSS('HSS8x8x3/8',   'HSS 8 x 8 x 3/8',   8,  8, 0.375, ['stringer', 'post']),
  HSS('HSS3x3x1/4',   'HSS 3 x 3 x 1/4',   3,  3, 0.25,  ['post']),
  HSS('HSS4x4x1/4',   'HSS 4 x 4 x 1/4',   4,  4, 0.25,  ['post']),
  HSS('HSS4x4x3/8',   'HSS 4 x 4 x 3/8',   4,  4, 0.375, ['post']),
  HSS('HSS5x5x1/4',   'HSS 5 x 5 x 1/4',   5,  5, 0.25,  ['post']),
  HSS('HSS6x6x1/4',   'HSS 6 x 6 x 1/4',   6,  6, 0.25,  ['post']),
  HSS('HSS1.5x1.5x3/16', 'HSS 1-1/2 x 1-1/2 x 3/16', 1.5, 1.5, 0.1875, ['rpost', 'rail']),
  HSS('HSS2x2x3/16',  'HSS 2 x 2 x 3/16',  2,  2, 0.1875, ['rpost']),
  HSS('HSS2x2x1/4',   'HSS 2 x 2 x 1/4',   2,  2, 0.25,  ['rpost']),
  HSS('HSS2x1x1/8F',  'HSS 2 x 1 x 1/8 (flat)', 1, 2, 0.125, ['rail']),
  // ---- Pipe & round tube ----
  PIPE('P1.25STD', 'Pipe 1-1/4" Std (1.660 OD)', 1.660, 0.140, ['handrail', 'rail', 'rpost']),
  PIPE('P1.5STD',  'Pipe 1-1/2" Std (1.900 OD)', 1.900, 0.145, ['handrail', 'rail', 'rpost']),
  PIPE('P1.5XS',   'Pipe 1-1/2" XS (1.900 OD)',  1.900, 0.200, ['handrail', 'rail', 'rpost']),
  PIPE('P2STD',    'Pipe 2" Std (2.375 OD)',     2.375, 0.154, ['rpost', 'rail']),
  PIPE('P3STD',    'Pipe 3" Std (3.500 OD)',     3.500, 0.216, ['post']),
  PIPE('P4STD',    'Pipe 4" Std (4.500 OD)',     4.500, 0.237, ['post']),
  PIPE('T1.5x120', 'Tube 1-1/2" OD x .120',      1.5,   0.120, ['handrail', 'rail'], 'rtube'),
  // ---- Angles: tread carriers, clips, light framing ----
  L('L1.5x1.5x3/16', 'L 1-1/2 x 1-1/2 x 3/16', 1.5, 1.5, 0.1875, ['clip']),
  L('L2x2x3/16',     'L 2 x 2 x 3/16',         2,   2,   0.1875, ['clip']),
  L('L2x2x1/4',      'L 2 x 2 x 1/4',          2,   2,   0.25,   ['clip', 'joist']),
  L('L3x3x1/4',      'L 3 x 3 x 1/4',          3,   3,   0.25,   ['clip', 'joist', 'frame']),
  L('L4x4x1/4',      'L 4 x 4 x 1/4',          4,   4,   0.25,   ['clip', 'joist', 'frame']),
  L('L4x4x3/8',      'L 4 x 4 x 3/8',          4,   4,   0.375,  ['clip']),
  // ---- Bars: pickets, horizontal infill ----
  SQ('SQ1/2', '1/2" square bar', 0.5,   ['picket']),
  SQ('SQ5/8', '5/8" square bar', 0.625, ['picket']),
  SQ('SQ3/4', '3/4" square bar', 0.75,  ['picket']),
  RD('RD1/2', '1/2" round bar',  0.5,   ['picket', 'hbar']),
  RD('RD5/8', '5/8" round bar',  0.625, ['picket', 'hbar']),
  FB('FB1/4x1.5', 'Flat bar 1/4 x 1-1/2', 1.5, 0.25, ['picket', 'hbar']),
  FB('FB3/8x2',   'Flat bar 3/8 x 2',     2,   0.375, ['rpost', 'hbar']),
  PIPE('P1STD', 'Pipe 1" Std (1.315 OD)', 1.315, 0.133, ['hbar', 'rail']),
];

// ---------- geometry ----------
export function area(s) {
  const t = s.t;
  switch (s.shape) {
    case 'chan': return 2 * s.w * s.tf + (s.d - 2 * s.tf) * s.tw;
    case 'rect': return 2 * t * (s.d + s.w - 2 * t) - (4 - Math.PI) * 3 * t * t;
    case 'round': return Math.PI * (s.d - t) * t;
    case 'plate': return s.d * s.w;
    case 'angle': return t * (s.d + s.w - t);
    case 'sqbar': return s.d * s.d;
    case 'rdbar': return Math.PI * s.d * s.d / 4;
    default: return 0;
  }
}
/** outside perimeter (in) -> paint / powder area per inch of length */
export function perimeter(s) {
  switch (s.shape) {
    case 'chan': return 2 * s.d + 4 * s.w - 2 * s.tw;
    case 'round': case 'rdbar': return Math.PI * s.d;
    case 'angle': return 2 * (s.d + s.w);
    default: return 2 * (s.d + s.w);
  }
}
/** strong-axis moment of inertia (in^4), depth vertical */
export function Ix(s) {
  const t = s.t;
  switch (s.shape) {
    case 'chan': return (s.w * s.d ** 3 - (s.w - s.tw) * (s.d - 2 * s.tf) ** 3) / 12;
    case 'rect': return (s.w * s.d ** 3 - (s.w - 2 * t) * (s.d - 2 * t) ** 3) / 12;
    case 'round': { const di = s.d - 2 * t; return Math.PI * (s.d ** 4 - di ** 4) / 64; }
    case 'plate': return s.w * s.d ** 3 / 12;
    case 'sqbar': return s.d ** 4 / 12;
    case 'rdbar': return Math.PI * s.d ** 4 / 64;
    default: return 0; // angles: not screened
  }
}
/** strong-axis elastic section modulus (in^3) — verified value wins */
export function Sx(s) {
  if (isVerified(s, 'Sx')) return +s.Sx;
  const I = isVerified(s, 'Ix') ? +s.Ix : Ix(s);
  return I > 0 ? I / (s.d / 2) : 0;
}
export function IxOf(s) { return isVerified(s, 'Ix') ? +s.Ix : Ix(s); }
export function screenable(s) { return !!s && s.shape !== 'angle' && Sx(s) > 0; }

export function isVerified(s, prop = 'wtPerFt') { return s && s[prop] != null && s[prop] !== '' && +s[prop] > 0; }
/** lb per foot (carbon steel) */
export function weightPerFt(s) {
  if (!s) return 0;
  if (isVerified(s, 'wtPerFt')) return +s.wtPerFt;
  return area(s) * 12 * STEEL_LB_PER_IN3;
}
export function isRound(s) { return s && (s.shape === 'round' || s.shape === 'rdbar'); }
/** Pricing key for per-family $/lb: tube & pipe vs hot-rolled shapes. */
export function rateKey(s) {
  if (s?.rate) return s.rate;
  return ['hss', 'pipe', 'rtube'].includes(s?.family) ? 'tube' : 'structural';
}

/** Default section library (plain objects, JSON-safe, user-editable). */
export function defaultSections() {
  return RAW.map((s) => ({
    ...s,
    stockFt: ['chan', 'mc'].includes(s.family) ? 40 : s.family === 'plate' ? 20 : s.family === 'pipe' ? 21 : s.family === 'hss' ? (s.d >= 6 ? 40 : 24) : 20,
    costPerFt: null,
  }));
}
export const FAMILIES = { mc: 'MC channel', chan: 'C channel', hss: 'HSS (tube)', pipe: 'Pipe', rtube: 'Round tube', plate: 'Plate', angle: 'Angle', bar: 'Bar' };

// ---------- plates (connections, bases, caps) ----------
export const PLATES = [
  { key: 'PL6x6x1/2',   name: 'PL 1/2 x 6 x 6 base, (4) holes',      w: 6,  l: 6,  t: 0.5,   anchors: 4 },
  { key: 'PL8x8x1/2',   name: 'PL 1/2 x 8 x 8 base, (4) holes',      w: 8,  l: 8,  t: 0.5,   anchors: 4 },
  { key: 'PL10x10x5/8', name: 'PL 5/8 x 10 x 10 base, (4) holes',    w: 10, l: 10, t: 0.625, anchors: 4 },
  { key: 'PL4x4x3/8',   name: 'PL 3/8 x 4 x 4 rail post base, (4)',  w: 4,  l: 4,  t: 0.375, anchors: 4 },
  { key: 'PL4x8x3/8',   name: 'PL 3/8 x 4 x 8 side-mount post plate', w: 4, l: 8, t: 0.375, anchors: 0 },
  { key: 'PL6x8x1/2',   name: 'PL 1/2 x 6 x 8 stringer shoe, (2) holes', w: 6, l: 8, t: 0.5, anchors: 2 },
  { key: 'PL3x10x3/8',  name: 'PL 3/8 x 3 x 10 tread arm (mono)',    w: 3,  l: 10, t: 0.375, anchors: 0 },
  { key: 'PL6x10x1/2',  name: 'PL 1/2 x 6 x 10 embed w/ studs',      w: 6,  l: 10, t: 0.5,   anchors: 0 },
  { key: 'PLcap',       name: 'Cap plate 1/4 (post / HSS end)',      w: 5,  l: 5,  t: 0.25,  anchors: 0 },
];
export function plateWeight(p) { return p.w * p.l * p.t * STEEL_LB_PER_IN3; }

// ---------- sheet & floor plate (lb / sq ft) ----------
export const SHEET = {
  '10ga': { name: '10 ga sheet (0.1345")', t: 0.1345, psf: 5.625 },
  '11ga': { name: '11 ga sheet (0.1196")', t: 0.1196, psf: 5.0 },
  '12ga': { name: '12 ga sheet (0.1046")', t: 0.1046, psf: 4.375 },
  '14ga': { name: '14 ga sheet (0.0747")', t: 0.0747, psf: 3.125 },
  '16ga': { name: '16 ga sheet (0.0598")', t: 0.0598, psf: 2.5 },
};
export const FLOOR_PLATE = {
  '1/8':  { name: '1/8" diamond floor plate',  t: 0.125,  psf: 6.16 },
  '3/16': { name: '3/16" diamond floor plate', t: 0.1875, psf: 8.71 },
  '1/4':  { name: '1/4" diamond floor plate',  t: 0.25,   psf: 11.25 },
  '5/16': { name: '5/16" diamond floor plate', t: 0.3125, psf: 13.8 },
};
export const STAIR_PLATE = {
  '1/4': { name: '1/4" plate', t: 0.25,  psf: 10.21 },
  '3/8': { name: '3/8" plate', t: 0.375, psf: 15.32 },
  '1/2': { name: '1/2" plate', t: 0.5,   psf: 20.42 },
};
// Welded bar grating, 19-W-4 (1-3/16" bearing-bar centers, cross bars at 4").
// psf ≈ bearing bars + ~0.5 psf of cross rods. Treads are bought finished (galvanized).
export const GRATING = {
  '19W4-1x3/16':    { name: '19-W-4, 1 x 3/16 bearing bars',     h: 1,    t: 0.1875 },
  '19W4-1.25x3/16': { name: '19-W-4, 1-1/4 x 3/16 bearing bars', h: 1.25, t: 0.1875 },
  '19W4-1.5x3/16':  { name: '19-W-4, 1-1/2 x 3/16 bearing bars', h: 1.5,  t: 0.1875 },
};
export function gratingPsf(gk) { const g = GRATING[gk] || GRATING['19W4-1.25x3/16']; return g.h * g.t * 12 * STEEL_LB_PER_IN3 * (12 / 1.1875) + 0.5; }
