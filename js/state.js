// filename: js/state.js
// Project model, defaults, undo/redo. The store is the one bin everything reads from.

import { defaultSections } from './data/sections.js';
import { defaultCatalog } from './data/catalog.js';
import { defaultRates, CODE_BASES } from './data/rates.js';
import { uid, todayISO, deepClone, setPath, getPath } from './util.js';

export const CONFIGS = {
  straight: { name: 'Straight run',        blurb: 'One flight, floor to floor' },
  landing:  { name: 'Straight + landing',  blurb: 'Two flights in line' },
  l:        { name: 'L-shaped',            blurb: 'Quarter turn at a landing' },
  u:        { name: 'U / switchback',      blurb: 'Half turn, flights side by side' },
  tower:    { name: 'Stair tower',         blurb: 'Switchback through several floors' },
};

export const TREADS = {
  pan:     { name: 'Concrete-filled pan', blurb: 'Formed sheet pans, closed risers' },
  grating: { name: 'Bar grating',         blurb: 'Bolted 19-W-4 treads, open risers' },
  checker: { name: 'Diamond plate',       blurb: 'Floor plate, bent nosing' },
  plate:   { name: 'Steel plate',         blurb: 'For wood / stone by others' },
};

export const STRINGERS = {
  channel: { name: 'Channel stringers', blurb: 'C or MC, toes out' },
  plate:   { name: 'Plate stringers',   blurb: 'Flat plate, open look' },
  mono:    { name: 'Monostringer',      blurb: 'One center tube, tread arms' },
};

export const GUARD_STYLES = {
  picket:     { name: 'Pickets',          blurb: 'Vertical bars at 4" max clear' },
  horizontal: { name: 'Horizontal bars',  blurb: 'Rake-parallel bars' },
  cable:      { name: 'Cable',            blurb: 'Stainless cable, tensioned' },
  mesh:       { name: 'Mesh panels',      blurb: 'Framed welded wire mesh' },
  rails:      { name: 'Top + mid rail',   blurb: 'Industrial, not open to public' },
};

export const FINISH_COLORS = {
  primer:   { name: 'Red oxide primer', hex: '#7a3124', metal: 0.1,  rough: 0.75 },
  gray:     { name: 'Gray primer',      hex: '#7d8186', metal: 0.15, rough: 0.7 },
  black:    { name: 'Black',            hex: '#1d1f22', metal: 0.35, rough: 0.55 },
  bronze:   { name: 'Dark bronze',      hex: '#3d3128', metal: 0.4,  rough: 0.5 },
  white:    { name: 'White',            hex: '#e9e8e3', metal: 0.1,  rough: 0.6 },
  yellow:   { name: 'Safety yellow',    hex: '#e5b31b', metal: 0.1,  rough: 0.6 },
  galv:     { name: 'Galvanized',       hex: '#a5aaae', metal: 0.85, rough: 0.42 },
};

export function defaultLibrary() {
  return { version: 1, company: defaultCompany(), report: defaultReport(), sections: defaultSections(), catalog: defaultCatalog(), rates: defaultRates() };
}
export function defaultCompany() { return { name: '', address: '', phone: '', email: '', website: '', license: '', logo: '' }; }
/** Proposal / report look. priceFormat: 'lump' = one lump sum; 'tax' = subtotal, sales tax, total. */
export function defaultReport() {
  return { title: 'Steel stair proposal', accent: '#e0592a', footer: '', priceFormat: 'lump', showLogo: true, showMark: true, signatureLabel: 'Accepted by (customer) / date' };
}

export function defaultLayout() {
  return {
    config: 'u', turn: 'left',
    ftf: 144, stories: 3, width: 44,
    riserMode: 'auto', targetRiser: 7, risers: 21,
    tread: 11, nosing: 1,
    firstFlight: 0,                 // 0 = split evenly
    landingDepth: 48, gap: 4,
    topArrival: 'slab', topCondition: 'opening', topLandingDepth: 48,
    floorLandings: 'steel', floorLandingDepth: 48,
    enclosure: 'none', wallMaterial: 'concrete',
    slab: 8, openingMode: 'auto', openingLen: 144,
  };
}

export function newProject(lib, config = 'u') {
  const C = CODE_BASES.IBC2021;
  return {
    version: 1,
    id: uid('prj'),
    createdAt: Date.now(), updatedAt: Date.now(),
    meta: { name: 'New stair bid', client: '', address: '', estimator: '', date: todayISO(), bidNo: '', notes: '' },
    code: { basis: 'IBC2021', smallOcc: false, notPublic: false },
    layout: { ...defaultLayout(), config },
    stringer: { type: 'channel', section: 'MC12x10.6', above: 2 },
    treads: { type: 'pan', gauge: '12ga', fill: 1.5, concrete: 'others', risers: 'closed', grating: '19W4-1.25x3/16', checker: '1/4', plate: '3/8', nosing: 'abrasive' },
    landing: { frame: 'C10x15.3', joist: 'C6x8.2', joistSpacing: 24, deck: 'pan', support: 'posts', post: 'HSS4x4x1/4' },
    rails: {
      style: 'picket', guardHeight: C.guardHeight, stairGuardHeight: C.stairGuardHeight, hrHeight: 36,
      mount: 'side', post: 'P1.5STD', postSpacing: 60, top: 'P1.5STD', bottom: 'FB3/8x2', picket: 'SQ1/2', gap: 3.875, hbar: 'RD1/2', bottomGap: 2,
      handrail: 'P1.5STD', wallRails: true, extensions: true, hrSides: 'code', bracketSpacing: 48,
    },
    conn: { base: 'clip', top: 'clip', landingEdge: 'clip' },
    finish: 'primer', color: 'primer',
    fittingsMfr: 'Shop / generic', parts: {},
    markup: { ...lib.rates.markup },
    clarifications: lib.rates.clarifications,
    scopeNotes: '',
  };
}

/**
 * Switch a project's code basis. Guard heights follow the new basis' defaults
 * unless the user overrode them (any value other than the old basis' default); an
 * override is kept, raised to the new minimum if it falls short.
 */
export function applyCodeBasis(p, newKey, oldKey = 'IBC2021') {
  const basisOf = (k) => (k === 'CUSTOM' ? { ...CODE_BASES.CUSTOM, ...(p.code?.custom || {}) } : CODE_BASES[k]);
  const b = basisOf(newKey), ob = basisOf(oldKey) || CODE_BASES.IBC2021;
  if (!b) return p;
  const r = p.rails;
  for (const k of ['guardHeight', 'stairGuardHeight']) {
    const overridden = Math.abs(r[k] - ob[k]) > 0.01;
    r[k] = overridden ? Math.max(r[k], b[k]) : b[k];
  }
  if (r.hrHeight < b.hrMin || r.hrHeight > b.hrMax) r.hrHeight = Math.min(b.hrMax, Math.max(b.hrMin, 36));
  return p;
}

/** Make sure older / imported projects have every field the UI expects. */
export function normalizeProject(p, lib) {
  const base = newProject(lib, p?.layout?.config || 'u');
  const merge = (a, b) => {
    for (const k of Object.keys(a)) {
      if (b[k] === undefined) b[k] = deepClone(a[k]);
      else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && b[k] && typeof b[k] === 'object') merge(a[k], b[k]);
    }
    return b;
  };
  return merge(base, p || {});
}

// ---------------- store with undo/redo ----------------
export function createStore(project, lib) {
  const listeners = new Set();
  const undo = [], redo = [];
  let lastPush = 0;
  const store = {
    project, lib,
    get(path) { return getPath(store.project, path); },
    /** set a project value; coalesces rapid edits (typing, sliders) into one undo step */
    set(path, value, { coalesce = true } = {}) {
      const now = Date.now();
      if (!coalesce || now - lastPush > 600) { undo.push(JSON.stringify(store.project)); if (undo.length > 120) undo.shift(); redo.length = 0; }
      lastPush = now;
      setPath(store.project, path, value);
      store.project.updatedAt = now;
      store.emit('project');
    },
    /** mutate with a function (one undo step) */
    mutate(fn, what = 'project') {
      undo.push(JSON.stringify(store.project)); if (undo.length > 120) undo.shift(); redo.length = 0; lastPush = 0;
      fn(store.project); store.project.updatedAt = Date.now();
      store.emit(what);
    },
    replace(p) { undo.length = 0; redo.length = 0; store.project = p; store.emit('load'); },
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
    undo() { if (!undo.length) return; redo.push(JSON.stringify(store.project)); store.project = JSON.parse(undo.pop()); lastPush = 0; store.emit('history'); },
    redo() { if (!redo.length) return; undo.push(JSON.stringify(store.project)); store.project = JSON.parse(redo.pop()); lastPush = 0; store.emit('history'); },
    setLib(lib2) { store.lib = lib2; store.emit('library'); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit(what) { for (const fn of listeners) fn(what); },
  };
  return store;
}

/** Fill gaps in a saved / imported library from the current defaults (new sections, new rate keys). */
export function normalizeLibrary(lib) {
  const d = defaultLibrary();
  if (!lib || !Array.isArray(lib.sections) || !Array.isArray(lib.catalog) || !lib.rates) return d;
  const keys = new Set(lib.sections.map((s) => s.key));
  for (const s of d.sections) if (!keys.has(s.key)) lib.sections.push(s);
  const fill = (a, b) => { for (const k of Object.keys(a)) { if (b[k] === undefined) b[k] = deepClone(a[k]); else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && typeof b[k] === 'object' && b[k] !== null) fill(a[k], b[k]); } };
  fill(d.rates, lib.rates);
  lib.company ||= {}; fill(d.company, lib.company);
  lib.report ||= {}; fill(d.report, lib.report);
  if (!lib.catalog.length) lib.catalog = d.catalog;
  return lib;
}
