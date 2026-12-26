import test from 'node:test';
import assert from 'node:assert/strict';
import { print } from '../src/print.js';

test('lists align by field name and keep long values', () => {
  const rows = [{ name: 'A', khz: 0 }, { khz: null, name: 'Long station' }];
  assert.equal(print({ rows }), 'rows:\n  name          khz\n  A             0\n  Long station  -');
  assert.equal(print({ rows: ['x', 'y'] }), 'rows:\n  x\n  y');
  assert.equal(print({ rows: [{ a: 1 }, { b: 2 }] }), 'rows:\n  a 1\n  b 2');
});
