// filename: js/data/catalog.js
// Purchased-parts catalog, grouped by ROLE so the geometry engine can ask
// "how many anchors?" and the Rails / Connections steps pick WHICH anchor.
//
// IMPORTANT: part numbers are blank and every price is a PLACEHOLDER so the
// estimate runs end to end. Load real numbers from your supplier sheets
// (Libraries › Parts › Import CSV). Maker names describe each company's general
// product families; verify every item against the current catalog before bidding.

export const MANUFACTURERS = [
  'McNichols',
  'IKG / Harsco',
  'Ohio Gratings',
  'Wooster Products',
  'American Safety Tread',
  'Hilti',
  'Simpson Strong-Tie',
  'R&B Wagner',
  'Julius Blum',
  'King Architectural',
  'Shop / generic',
];

// role -> unit + label
export const ROLES = {
  gratingTread:   { label: 'Grating stair tread (per ft of tread length)', unit: 'ft' },
  gratingPanel:   { label: 'Grating landing panel',             unit: 'sqft' },
  abrasiveNosing: { label: 'Abrasive nosing (pan stairs)',      unit: 'ft' },
  anchor:         { label: 'Concrete anchor (per hole)',        unit: 'ea' },
  wallAnchor:     { label: 'Wall bracket fastener (per hole)',  unit: 'ea' },
  bolt:           { label: 'Structural bolt set (bolt, nut, washer)', unit: 'ea' },
  treadBolt:      { label: 'Tread bolt set (grating treads)',   unit: 'ea' },
  hangerRod:      { label: 'Hanger rod set (rod, clevis, nuts)', unit: 'set' },
  wallBracket:    { label: 'Handrail wall bracket',             unit: 'ea' },
  postBracket:    { label: 'Handrail bracket on guard post',    unit: 'ea' },
  railReturn:     { label: 'Handrail return / end',             unit: 'ea' },
  railEndCap:     { label: 'Rail end cap',                      unit: 'ea' },
  postCap:        { label: 'Post cap',                          unit: 'ea' },
  cable:          { label: 'Cable infill',                      unit: 'ft' },
  cableEnd:       { label: 'Cable tensioner + end fitting set', unit: 'set' },
  meshPanel:      { label: 'Welded wire mesh infill',           unit: 'sqft' },
};

let n = 0;
const P = (role, mfr, name, price, extra = {}) => ({ id: `p${String(++n).padStart(3, '0')}`, role, mfr, name, partNo: '', unit: ROLES[role].unit, price, placeholder: true, ...extra });

const RAW = [
  // Grating treads — priced per foot of tread length, galvanized, with end plates
  P('gratingTread', 'McNichols',     'Grating tread 19-W-4, checker-plate nosing, end plates, galv', 30),
  P('gratingTread', 'IKG / Harsco',  'Grating tread 19-W-4, abrasive nosing, end plates, galv', 34),
  P('gratingTread', 'Ohio Gratings', 'Grating tread 19-W-4, checker-plate nosing, end plates, galv', 31),
  P('gratingTread', 'Shop / generic', 'Grating tread, galvanized (generic)', 30),
  // Grating landing panels
  P('gratingPanel', 'McNichols',     'Bar grating panel 19-W-4, banded, galv', 18),
  P('gratingPanel', 'Ohio Gratings', 'Bar grating panel 19-W-4, banded, galv', 17),
  P('gratingPanel', 'Shop / generic', 'Bar grating panel, galvanized (generic)', 17),
  // Abrasive nosings for concrete-filled pans
  P('abrasiveNosing', 'Wooster Products',      'Cast abrasive nosing, 3" wide, anchored into fill', 24),
  P('abrasiveNosing', 'American Safety Tread', 'Cast abrasive nosing, 3" wide', 22),
  P('abrasiveNosing', 'Shop / generic',        'Abrasive strip nosing (generic)', 9),
  // Anchors & bolts
  P('anchor', 'Hilti',              'Wedge anchor 1/2" x 4-1/2", zinc', 3.5),
  P('anchor', 'Simpson Strong-Tie', 'Wedge anchor 1/2" x 4-1/2", zinc', 3.2),
  P('anchor', 'Hilti',              'Adhesive anchor 5/8" rod + adhesive, per hole', 14),
  P('anchor', 'Shop / generic',     'Wedge anchor 1/2" x 4-1/2" (generic)', 2.75),
  // Wall bracket fasteners, filtered by the wall material selected on the stair
  P('wallAnchor', 'Hilti',              'Wedge anchor 1/2" x 4-1/2", zinc (concrete)', 3.5, { wallMat: 'concrete' }),
  P('wallAnchor', 'Simpson Strong-Tie', 'Wedge anchor 1/2" x 4-1/2", zinc (concrete)', 3.2, { wallMat: 'concrete' }),
  P('wallAnchor', 'Shop / generic',     'Wedge anchor 1/2" x 4-1/2" (concrete, generic)', 2.75, { wallMat: 'concrete' }),
  P('wallAnchor', 'Hilti',              'Sleeve anchor 3/8" x 3", zinc (masonry)', 2.2, { wallMat: 'masonry' }),
  P('wallAnchor', 'Simpson Strong-Tie', 'Sleeve anchor 3/8" x 3" (masonry)', 1.9, { wallMat: 'masonry' }),
  P('wallAnchor', 'Shop / generic',     'Sleeve anchor 3/8" x 3" (masonry, generic)', 1.75, { wallMat: 'masonry' }),
  P('wallAnchor', 'Shop / generic',     'Self-drilling screw 1/4" x 2" (steel)', 0.6, { wallMat: 'steel' }),
  P('wallAnchor', 'Shop / generic',     'Lag screw 5/16" x 2-1/2" (wood)', 0.55, { wallMat: 'wood' }),
  P('bolt', 'Shop / generic',           'A325 3/4" x 2" bolt, nut, washer', 3.5),
  P('bolt', 'Shop / generic',       'A307 5/8" x 1-3/4" bolt, nut, washer', 1.6),
  P('treadBolt', 'Shop / generic',  'A307 3/8" x 1-1/4" tread bolt set, galv', 0.9),
  P('hangerRod', 'Shop / generic',  '3/4" hanger rod set (rod, clevis, nuts), 10 ft', 65),
  // Handrail hardware
  P('wallBracket', 'R&B Wagner',         'Wall bracket, cast, for 1-1/2" pipe', 22),
  P('wallBracket', 'Julius Blum',        'Wall bracket, steel, 3" projection', 19),
  P('wallBracket', 'King Architectural', 'Wall bracket, steel, for 1-1/2" rail', 11),
  P('wallBracket', 'Shop / generic',     'Shop bracket: saddle + bent flat bar', 6),
  P('postBracket', 'R&B Wagner',         'Post-mount handrail bracket', 18),
  P('postBracket', 'Julius Blum',        'Post-mount handrail bracket, steel', 16),
  P('postBracket', 'Shop / generic',     'Shop bracket: saddle + bent flat bar', 6),
  P('railReturn', 'R&B Wagner',          'Wall return / end fitting', 14),
  P('railReturn', 'Shop / generic',      'Shop-formed return (mitred pipe + cap)', 4),
  P('railEndCap', 'King Architectural',  'Steel end cap', 3),
  P('railEndCap', 'Shop / generic',      'End cap, welded & ground', 2),
  P('postCap', 'King Architectural',     'Flat post cap', 3),
  P('postCap', 'Shop / generic',         'Post cap plate, welded', 2),
  // Infill
  P('cable', 'Shop / generic',     '1/8" 1x19 stainless cable', 1.4),
  P('cableEnd', 'Shop / generic',  'Swage tensioner + receiver set', 38),
  P('meshPanel', 'Shop / generic', 'Welded wire mesh 2" x 2" x 10 ga, framed', 7.5),
];

export function defaultCatalog() { return RAW.map((p) => ({ ...p })); }

/** Pick the default part for a role from the preferred maker, falling back sensibly. */
export function pickPart(catalog, role, mfr) {
  const list = catalog.filter((p) => p.role === role);
  return list.find((p) => p.mfr === mfr) || list.find((p) => p.mfr === 'Shop / generic') || list[0] || null;
}

// ---- CSV import / export (id, mfr, role, partNo, name, unit, price) ----
const CSV_COLS = ['id', 'mfr', 'role', 'partNo', 'name', 'unit', 'price'];
function esc(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
export function catalogToCSV(catalog) {
  return [CSV_COLS.join(','), ...catalog.map((p) => CSV_COLS.map((c) => esc(p[c])).join(','))].join('\n');
}
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === '"') cell += c;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
/** Merge CSV rows into the catalog: rows with a known id update it, others are added. */
export function mergeCatalogCSV(catalog, text) {
  const rows = parseCSV(text);
  if (!rows.length) return { catalog, added: 0, updated: 0, skipped: 0 };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (k) => head.indexOf(k.toLowerCase());
  const out = catalog.map((p) => ({ ...p }));
  let added = 0, updated = 0, skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (k) => (idx(k) >= 0 ? (r[idx(k)] ?? '').trim() : '');
    const role = get('role');
    if (!ROLES[role]) { skipped++; continue; }
    const rec = { mfr: get('mfr') || 'Shop / generic', role, partNo: get('partNo'), name: get('name') || ROLES[role].label, unit: get('unit') || ROLES[role].unit, price: parseFloat(get('price').replace(/[$,]/g, '')) || 0, placeholder: false };
    const id = get('id');
    const hit = id && out.find((p) => p.id === id);
    if (hit) { Object.assign(hit, rec); updated++; } else { out.push({ id: `u${Date.now().toString(36)}${(added++).toString(36)}`, ...rec }); }
  }
  return { catalog: out, added, updated, skipped };
}
