// feet-inch parsing + formatting round-trips (same util as RailFlow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLen, ftIn, inch } from '../js/util.js';

test('parseLen accepts the documented shop input forms', () => {
  const cases = [
    [`12'6`, 150],
    [`12-6`, 150],
    [`12' 6 1/2`, 150.5],
    [`150"`, 150],
    [`12.5'`, 150],
    [`6 1/2`, 6.5],
    [`3/4`, 0.75],
    [`12ft 6in`, 150],
    [`0`, 0],
  ];
  for (const [input, want] of cases) {
    assert.ok(Math.abs(parseLen(input) - want) < 1e-9, `parseLen("${input}") = ${parseLen(input)} != ${want}`);
  }
});

test('parseLen returns NaN for garbage', () => {
  for (const bad of ['', 'abc', '1-1/'] ) {
    assert.ok(Number.isNaN(parseLen(bad)), `parseLen("${bad}") should be NaN`);
  }
});

test('ftIn formats to feet-inches with fractions', () => {
  assert.equal(ftIn(150), `12'-6"`);
  assert.equal(ftIn(150.5), `12'-6 1/2"`);
  assert.equal(ftIn(3.875, { forceFeet: false }), `3 7/8"`);
  assert.equal(ftIn(-12), `-1'-0"`);
});

test('inch uses forceFeet=false', () => {
  assert.equal(inch(3.875), `3 7/8"`);
});

test('parseLen ↔ ftIn round trip within a sixteenth', () => {
  for (const v of [1.5, 12, 150.5, 240.25, 8.0625]) {
    const back = parseLen(ftIn(v));
    assert.ok(Math.abs(back - v) <= 1 / 16, `round trip ${v} -> "${ftIn(v)}" -> ${back}`);
  }
});