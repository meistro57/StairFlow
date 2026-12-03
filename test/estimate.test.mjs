// The whole pipeline: model -> estimate -> code check, for every layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, defaultLibrary } from '../js/state.js';
import { runAll, compareTreads, resolvePart } from '../js/estimate.js';
import { codeCheck, checkSummary } from '../js/codecheck.js';

const lib = defaultLibrary();
const CONFIGS = ['straight', 'landing', 'l', 'u', 'tower'];
const fails = (p) => { const { layout, model } = runAll(p, lib); return codeCheck(p, lib, layout, model).filter((c) => c.level === 'fail'); };

test('every layout prices, weighs and counts', () => {
  for (const cfg of CONFIGS) {
    const p = newProject(lib, cfg); if (cfg === 'straight') p.layout.ftf = 120;
    const { layout, model, est } = runAll(p, lib);
    assert.ok(est.total > 1000 && Number.isFinite(est.total), `${cfg}: $${est.total}`);
    assert.ok(est.weight > 200, `${cfg}: ${est.weight} lb`);
    assert.equal(est.risers, layout.flights.reduce((a, F) => a + F.n, 0));
    assert.ok(Math.abs(est.perRiser - est.total / est.risers) < 0.01);
    assert.equal(model.counts.stringers, 2 * layout.flights.length);
    assert.equal(model.counts.treads, layout.flights.reduce((a, F) => a + F.t, 0));
    assert.ok(model.cut.length > 0);
  }
});

test('3D members carry the element and edit kind used by double-click', () => {
  for (const cfg of CONFIGS) {
    const p = newProject(lib, cfg); if (cfg === 'straight') p.layout.ftf = 120;
    const { model } = runAll(p, lib);
    for (const m of [...model.members, ...model.solids]) {
      assert.ok(m.tag?.el, `${cfg}: member without an element tag`);
      assert.ok(['stringer', 'tread', 'landing', 'rail'].includes(m.tag?.kind), `${cfg}: ${m.tag?.kind}`);
    }
  }
  const { model } = runAll(newProject(lib, 'u'), lib);
  assert.deepEqual([...new Set([...model.members, ...model.solids].map((m) => m.tag.kind))].sort(), ['landing', 'rail', 'stringer', 'tread']);
});

test('defaults pass the IBC screen (no failures) for the in-code layouts', () => {
  for (const cfg of ['landing', 'l', 'u', 'tower']) {
    const f = fails(newProject(lib, cfg));
    assert.equal(f.length, 0, `${cfg}: ${f.map((x) => x.title).join('; ')}`);
  }
  const p = newProject(lib, 'straight'); p.layout.ftf = 120;
  assert.equal(fails(p).length, 0);
});

test('a 14 ft straight flight fails the 12 ft IBC flight rise', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 168;
  assert.ok(fails(p).some((c) => /Flight rise/.test(c.title)));
});

test('headroom fails when the floor opening is too short', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 120; p.layout.openingMode = 'set'; p.layout.openingLen = 60;
  assert.ok(fails(p).some((c) => /^Headroom/.test(c.title)));
});

test('open grating risers fail an IBC public stair and pass when not open to the public', () => {
  const p = newProject(lib, 'u'); p.treads.type = 'grating'; p.treads.risers = 'open';
  assert.ok(fails(p).some((c) => /Open risers/.test(c.title)));
  p.code.notPublic = true;
  assert.ok(!fails(p).some((c) => /Open risers/.test(c.title)));
});

test('top + mid rail guards need "not open to the public" under IBC, pass under OSHA', () => {
  const p = newProject(lib, 'landing'); p.rails.style = 'rails';
  assert.ok(fails(p).some((c) => /Top \+ mid rail/.test(c.title)));
  p.code.basis = 'OSHA'; p.layout.targetRiser = 7.5; p.layout.tread = 10;
  assert.ok(!fails(p).some((c) => /rail/i.test(c.title)), fails(p).map((c) => c.title).join('; '));
});

test('wide pickets fail the 4" sphere', () => {
  const p = newProject(lib, 'u'); p.rails.gap = 5;
  assert.ok(fails(p).some((c) => /Guard openings/.test(c.title)));
});

test('a small stringer gets flagged', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 120; p.stringer.section = 'MC8x8.5';
  const { layout, model } = runAll(p, lib);
  const cc = codeCheck(p, lib, layout, model);
  assert.ok(cc.some((c) => /Stringer/.test(c.title) && c.level !== 'ok'));
});

test('IRC one side handrail; IBC both sides', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 100;
  let { model } = runAll(p, lib);
  assert.equal(Object.keys(model.hr.F1).length, 2);
  p.code.basis = 'IRC2021'; p.rails.stairGuardHeight = 34; p.rails.guardHeight = 36;
  ({ model } = runAll(p, lib));
  assert.equal(Object.keys(model.hr.F1).length, 1);
});

test('wall bracket fasteners follow the selected wall material', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 120; p.layout.enclosure = 'both';
  for (const mat of ['concrete', 'masonry', 'steel', 'wood']) {
    p.layout.wallMaterial = mat;
    assert.equal(resolvePart(p, lib, 'wallAnchor').wallMat, mat);
    const { model, est } = runAll(p, lib);
    assert.ok(model.bom.parts.wallAnchor > 0, `${mat}: no wall bracket fasteners`);
    assert.equal(est.parts.find((x) => x.role === 'wallAnchor')?.part?.wallMat, mat);
  }
  p.parts.wallAnchor = lib.catalog.find((x) => x.role === 'wallAnchor' && x.wallMat === 'concrete').id;
  p.layout.wallMaterial = 'masonry';
  assert.equal(resolvePart(p, lib, 'wallAnchor').wallMat, 'masonry');
});

test('tread alternates cover all four tread types', () => {
  const rows = compareTreads(newProject(lib, 'u'), lib);
  assert.deepEqual(rows.map((r) => r.type).sort(), ['checker', 'grating', 'pan', 'plate']);
  for (const r of rows) assert.ok(r.total > 0);
});

test('concrete by us adds cost; by others does not', () => {
  const p = newProject(lib, 'u');
  const a = runAll(p, lib).est; p.treads.concrete = 'us';
  const b = runAll(p, lib).est;
  assert.ok(a.concrete.cy > 0);
  assert.equal(a.other.concrete, 0);
  assert.ok(b.other.concrete > 0 && b.total > a.total);
});

test('checkSummary counts', () => {
  const s = checkSummary([{ level: 'fail' }, { level: 'warn' }, { level: 'ok' }]);
  assert.deepEqual(s, { fail: 1, warn: 1 });
});
