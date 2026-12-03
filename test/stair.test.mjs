// The solver and layout: risers to code, flights and landings in plan, the floor opening.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, defaultLibrary } from '../js/state.js';
import { solveRisers, splitRisers, resolveStair, nosingZ } from '../js/stair.js';
import { CODE_BASES } from '../js/data/rates.js';

const lib = defaultLibrary();
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test('auto risers: closest to target without going over the code max', () => {
  const L = { riserMode: 'auto', targetRiser: 7 };
  let s = solveRisers(144, L, CODE_BASES.IBC2021);
  assert.equal(s.n, 21); assert.ok(near(s.r, 144 / 21));
  s = solveRisers(144, { riserMode: 'auto', targetRiser: 7.75 }, CODE_BASES.IRC2021);
  assert.equal(s.n, 19); assert.ok(s.r <= 7.75);
  s = solveRisers(145, { riserMode: 'auto', targetRiser: 9 }, CODE_BASES.IBC2021); // target over max is capped
  assert.ok(s.r <= 7 + 1e-9, `${s.r}`);
  s = solveRisers(30, { riserMode: 'auto', targetRiser: 6 }, CODE_BASES.OSHA); // OSHA 6"-7.5"
  assert.ok(s.r >= 6 && s.r <= 7.5, `${s.r}`);
});

test('count mode uses the given risers', () => {
  const s = solveRisers(144, { riserMode: 'count', risers: 22 }, CODE_BASES.IBC2021);
  assert.equal(s.n, 22);
});

test('split puts the odd riser in the first flight and honours an override', () => {
  assert.deepEqual(splitRisers(21, 'u', { firstFlight: 0 }), [11, 10]);
  assert.deepEqual(splitRisers(21, 'u', { firstFlight: 8 }), [8, 13]);
  assert.deepEqual(splitRisers(21, 'straight', {}), [21]);
});

test('flights end exactly at the next floor; nosing line passes through the top riser line', () => {
  for (const cfg of ['straight', 'landing', 'l', 'u', 'tower']) {
    const p = newProject(lib, cfg); if (cfg === 'straight') p.layout.ftf = 120;
    const L = resolveStair(p, lib);
    const top = L.flights[L.flights.length - 1];
    assert.ok(near(top.z1, L.totalRise, 1e-6), `${cfg}: top ${top.z1} vs ${L.totalRise}`);
    for (const F of L.flights) {
      assert.equal(F.t, F.n - 1);
      assert.ok(near(F.run, F.t * F.g));
      assert.ok(near(nosingZ(F, F.run), F.z1, 1e-9), `${cfg} ${F.id} nosing line at the top riser`);
    }
  }
});

test('U landing spans both flights plus the well', () => {
  const p = newProject(lib, 'u');
  const L = resolveStair(p, lib);
  const Ld = L.landings[0];
  assert.ok(near(Ld.rect.y1 - Ld.rect.y0, 2 * L.Wo + L.gap, 1e-6));
  assert.equal(L.flights[0].sides.left, 'inner');
  assert.equal(L.flights[1].sides.left, 'inner');
  assert.equal(L.flights[0].sides.right, 'open');
  const types = Ld.edges.map((e) => e.type);
  assert.equal(types.filter((t) => t === 'flight').length, 2);
});

test('tower: mid landings stack story to story; floor landings share a near edge', () => {
  const p = newProject(lib, 'tower'); p.layout.stories = 4;
  const L = resolveStair(p, lib);
  const mids = L.landings.filter((x) => x.role === 'mid'), floors = L.landings.filter((x) => x.role === 'floor');
  assert.equal(mids.length, 4); assert.equal(floors.length, 3);
  for (const m of mids) assert.deepEqual([m.rect.x0, m.rect.x1, m.rect.y0, m.rect.y1], [mids[0].rect.x0, mids[0].rect.x1, mids[0].rect.y0, mids[0].rect.y1]);
  for (const f of floors) assert.ok(near(f.rect.x0, floors[0].rect.x0, 1e-6));
  assert.equal(L.flights.length, 8);
});

test('L turn left puts flight 2 heading +y; right heads -y', () => {
  const p = newProject(lib, 'l');
  assert.deepEqual(resolveStair(p, lib).flights[1].u, [0, 1]);
  p.layout.turn = 'right';
  assert.deepEqual(resolveStair(p, lib).flights[1].u, [0, -1]);
});

test('walls make wall sides; outer shaft walls on a U leave inner sides inner', () => {
  const p = newProject(lib, 'straight'); p.layout.enclosure = 'left';
  let L = resolveStair(p, lib);
  assert.equal(L.flights[0].sides.left, 'wall'); assert.equal(L.flights[0].sides.right, 'open');
  p.layout.config = 'u'; p.layout.enclosure = 'outer';
  L = resolveStair(p, lib);
  assert.equal(L.flights[0].sides.right, 'wall'); assert.equal(L.flights[0].sides.left, 'inner');
});

test('straight stair: auto floor opening is the headroom requirement', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 120; p.layout.slab = 8;
  const L = resolveStair(p, lib);
  // nosing line clears the slab soffit by 80": s <= (120 - 8 - 80 - r) / m
  const F = L.flights[0], m = F.r / F.g, sOk = (120 - 8 - 80 - F.r) / m;
  assert.ok(Math.abs(L.reqOpening - (F.run - sOk)) < 1, `${L.reqOpening} vs ${F.run - sOk}`);
  assert.ok(L.opening.len >= L.reqOpening - 1e-6);
});

test('top condition controls the floor opening and upper floor', () => {
  const p = newProject(lib, 'straight'); p.layout.ftf = 120;
  let L = resolveStair(p, lib);
  assert.equal(L.topOpen, 'opening');
  assert.ok(L.opening);

  p.layout.topCondition = 'none';
  L = resolveStair(p, lib);
  assert.equal(L.topOpen, 'none');
  assert.equal(L.opening, null);
  assert.ok(!L.context.some((c) => c.ghost && c.mat === 'concrete'));

  p.layout.topCondition = 'edge';
  L = resolveStair(p, lib);
  assert.equal(L.topOpen, 'edge');
  assert.equal(L.opening, null);
  assert.ok(L.context.some((c) => c.topEdge));
});
