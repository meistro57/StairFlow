// Fuzz: random stairs across every option must never throw or produce NaN / negative money.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, defaultLibrary } from '../js/state.js';
import { runAll } from '../js/estimate.js';
import { codeCheck } from '../js/codecheck.js';

const lib = defaultLibrary();
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const range = (a, b) => a + rnd() * (b - a);

test('1,000 random stairs', () => {
  const stringerFor = { channel: ['MC12x10.6', 'C12x20.7', 'MC10x8.4', 'C15x33.9'], plate: ['PL1/2x12', 'PL3/4x14'], mono: ['HSS12x6x3/8', 'HSS10x6x3/8'] };
  for (let i = 0; i < 1000; i++) {
    const p = newProject(lib, pick(['straight', 'landing', 'l', 'u', 'tower']));
    const L = p.layout;
    L.turn = pick(['left', 'right']); L.ftf = Math.round(range(18, 240)); L.stories = 1 + Math.floor(rnd() * 5);
    L.width = Math.round(range(24, 96)); L.tread = range(9, 13); L.nosing = pick([0, 0.75, 1, 1.25]);
    L.riserMode = pick(['auto', 'count']); L.risers = 2 + Math.floor(rnd() * 30); L.targetRiser = range(5, 8);
    L.landingDepth = range(24, 96); L.gap = range(0, 24); L.firstFlight = pick([0, 0, 1, 3, 9]);
    L.enclosure = pick(['none', 'left', 'right', 'both', 'outer']); L.topArrival = pick(['slab', 'landing']);
    L.topCondition = pick(['opening', 'edge', 'none']); L.wallMaterial = pick(['concrete', 'masonry', 'steel', 'wood']);
    L.openingMode = pick(['auto', 'set']); L.openingLen = range(0, 300); L.floorLandings = pick(['steel', 'slab']);
    p.code.basis = pick(['IBC2021', 'IRC2021', 'OSHA', 'CUSTOM']); p.code.notPublic = rnd() > 0.5;
    p.stringer.type = pick(['channel', 'plate', 'mono']); p.stringer.section = pick(stringerFor[p.stringer.type]); p.stringer.above = range(-1, 4);
    p.treads.type = pick(['pan', 'grating', 'checker', 'plate']); p.treads.risers = pick(['open', 'closed']); p.treads.concrete = pick(['us', 'others']);
    p.landing.deck = pick(['pan', 'grating', 'checker']); p.landing.support = pick(['posts', 'hangers', 'wall', 'structure']);
    p.rails.style = pick(['picket', 'horizontal', 'cable', 'mesh', 'rails']); p.rails.mount = pick(['side', 'top']); p.rails.hrSides = pick(['code', 'both', 'one', 'none']);
    p.rails.extensions = rnd() > 0.3; p.rails.wallRails = rnd() > 0.2; p.rails.postSpacing = range(30, 90);
    p.conn.base = pick(['clip', 'shoe', 'embed']); p.conn.top = pick(['clip', 'embed', 'beam']); p.conn.landingEdge = pick(['clip', 'weld']);
    p.finish = pick(['none', 'primer', 'powder', 'galv', 'duplex']);
    let out;
    try { out = runAll(p, lib); } catch (err) { assert.fail(`case ${i} threw: ${err.stack}\n${JSON.stringify(p.layout)}`); }
    const { layout, model, est } = out;
    assert.ok(Number.isFinite(est.total) && est.total > 0, `case ${i}: total ${est.total}`);
    assert.ok(Number.isFinite(est.weight) && est.weight >= 0, `case ${i}: weight`);
    for (const m of model.members) for (const v of [...m.a, ...m.b, m.w, m.d]) assert.ok(Number.isFinite(v), `case ${i}: member NaN (${m.mat})`);
    for (const s of model.solids) for (const [x, z] of s.pts) assert.ok(Number.isFinite(x) && Number.isFinite(z), `case ${i}: solid NaN`);
    const cc = codeCheck(p, lib, layout, model);
    assert.ok(Array.isArray(cc) && cc.length > 3, `case ${i}: checks`);
  }
});
