// Private shop data: steel shapes DB rows, RailFlow / StairFlow shop packs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultLibrary } from '../js/state.js';
import { detectImport, steelRowToSection, steelDbToRecords, planSteelDb, applySectionPlan, applyShopPack, libraryToShopPack } from '../js/data/shopImport.js';

test('channels match the AISC table and keep the supplier lb/ft', () => {
  const r = steelRowToSection({ id: 7, fam: 'channel', mat: 'STEEL', desig: 'C12X20.7', grade: 'A36', size1: 12, plf: 20.7, std: '20,40' });
  assert.ok(r.section, r.skip);
  assert.equal(r.section.shape, 'chan'); assert.equal(r.section.d, 12); assert.equal(r.section.wtPerFt, 20.7); assert.equal(r.section.stockFt, 40);
  assert.ok(r.section.uses.includes('stringer'));
  assert.ok(steelRowToSection({ fam: 'mc', mat: 'STEEL', desig: 'MC12x10.6', plf: 10.6 }).section);
  assert.match(steelRowToSection({ fam: 'channel', mat: 'STEEL', desig: 'C5X6.7', plf: 6.7 }).skip, /AISC/);
});

test('tube, pipe, plate and angle rows get stair uses', () => {
  const hss = steelRowToSection({ id: 1, fam: 'recttube', mat: 'STEEL', desig: 'HSS12X6X3/8', grade: 'A500', size1: 12, size2: 6, thick: 0.349, plf: 42.05 }).section;
  assert.ok(hss.uses.includes('stringer')); assert.equal(hss.d, 12); assert.equal(hss.w, 6);
  const pipe = steelRowToSection({ id: 2, fam: 'pipe', mat: 'STEEL', desig: 'Pipe1-1/2STD', size1: 1.9, thick: 0.145, plf: 2.72, cat: 'PIPE' }).section;
  assert.ok(pipe.uses.includes('handrail'));
  const pl = steelRowToSection({ id: 3, fam: 'flat', mat: 'STEEL', desig: 'PL 1/2 x 12', size1: 12, thick: 0.5, plf: 20.4 }).section;
  assert.ok(pl.uses.includes('stringer'));
  assert.match(steelRowToSection({ id: 4, fam: 'wbeam', mat: 'STEEL', desig: 'W8X10', plf: 10 }).skip, /not used/);
  assert.match(steelRowToSection({ id: 5, fam: 'sqtube', mat: 'ALUMINUM', desig: 'x', size1: 2, thick: 0.125, plf: 1 }).skip, /material/);
});

test('a DB import plans adds, dedupes and never deletes', () => {
  const lib = defaultLibrary();
  const rows = [
    { id: 10, fam: 'channel', mat: 'STEEL', desig: 'MC12X10.6', plf: 10.6 },
    { id: 11, fam: 'channel', mat: 'STEEL', desig: 'MC12X10.6', plf: 10.6 },
    { id: 12, fam: 'angle', mat: 'STEEL', desig: 'L3X3X1/4', size1: 3, size2: 3, thick: 0.25, plf: 4.9 },
  ];
  assert.equal(detectImport(rows), 'steel-db');
  const conv = steelDbToRecords(rows);
  assert.equal(conv.records.length, 2);
  const plan = planSteelDb(lib.sections, rows);
  const res = applySectionPlan(lib.sections, plan, { hidden: true });
  assert.equal(res.added, 2); assert.equal(res.sections.length, lib.sections.length + 2);
  assert.ok(res.sections.filter((s) => s.key.startsWith('DB_')).every((s) => s.hidden));
});

test('a RailFlow shop pack maps its rates and skips railing-only parts', () => {
  const lib = defaultLibrary();
  const pack = {
    railflow: 'shop-pack', name: 'Adams', company: { name: 'Example Iron' }, report: { title: 'Railing proposal', accent: '#123456', showRailFlowMark: false },
    rates: { labor: { shopRate: 95 }, material: { perLb: { steel: 1.5, stainless: 6 }, perLbByFamily: { tube: 1.6, anglebar: 1.3, dom: 6 }, platePerLb: 1.4 }, finish: { galv: { perLb: 0.6, weightFactor: 1.06, minCharge: 400 } }, production: { fabPerPost: 9 } },
    catalog: [{ id: 'a1', role: 'wallBracket', mfr: 'R&B Wagner', name: 'Bracket', price: 20 }, { id: 'a2', role: 'gateHinge', name: 'Hinge', price: 30 }],
  };
  assert.equal(detectImport(pack), 'shop-pack');
  const { lib: out, summary } = applyShopPack(lib, pack);
  assert.equal(summary.from, 'RailFlow');
  assert.equal(out.rates.material.perLb, 1.5);
  assert.equal(out.rates.material.perLbByFamily.tube, 1.6);
  assert.equal(out.rates.material.perLbByFamily.structural, 1.3);
  assert.equal(out.rates.labor.shopRate, 95);
  assert.equal(out.rates.finish.galv.minCharge, 400);
  assert.equal(out.report.title, 'Steel stair proposal'); // a railing title is not carried over
  assert.equal(out.report.showMark, false);
  assert.equal(out.company.name, 'Example Iron');
  assert.equal(summary.catalog.added, 1); assert.equal(summary.catalog.skipped, 1);
  assert.equal(out.rates.production.fabPerStringer, lib.rates.production.fabPerStringer); // production hours untouched
  // re-importing does not duplicate parts
  const again = applyShopPack(out, pack);
  assert.equal(again.summary.catalog.added, 0); assert.equal(again.summary.catalog.updated, 1);
});

test('a StairFlow pack round-trips', () => {
  const lib = defaultLibrary();
  lib.company.name = 'Shop'; lib.rates.labor.shopRate = 101; lib.catalog[0].price = 99; lib.catalog[0].placeholder = false;
  const pack = libraryToShopPack(lib, defaultLibrary());
  assert.equal(pack.stairflow, 'shop-pack');
  assert.deepEqual(pack.rates, { labor: { shopRate: 101 } });
  const { lib: out } = applyShopPack(defaultLibrary(), pack);
  assert.equal(out.rates.labor.shopRate, 101); assert.equal(out.company.name, 'Shop');
});
