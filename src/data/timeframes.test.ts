/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skipsBars, tfById } from './timeframes.ts';

const bar = (iso: string) => ({ timestamp: Date.parse(iso), open: 1, high: 1, low: 1, close: 1 });
const at = (iso: string) => Date.parse(iso);

test('a tick in the current or next bar is not a gap', () => {
  const m1 = tfById('1');
  assert.equal(skipsBars(bar('2026-12-05T10:00:00Z'), at('2026-12-05T10:00:40Z'), m1), false);
  assert.equal(skipsBars(bar('2026-12-05T10:00:00Z'), at('2026-12-05T10:01:59Z'), m1), false);
  assert.equal(skipsBars(undefined, at('2026-12-05T10:05:00Z'), m1), false);
});

test('a tick after one or more missing bars is a gap', () => {
  assert.equal(skipsBars(bar('2026-12-05T10:00:00Z'), at('2026-12-05T10:02:00Z'), tfById('1')), true);
  assert.equal(skipsBars(bar('2026-12-05T02:30:00Z'), at('2026-12-05T07:15:00Z'), tfById('15')), true);
});

test('months of different lengths', () => {
  const mo = tfById('1M');
  assert.equal(skipsBars(bar('2026-02-01T00:00:00Z'), at('2026-03-31T23:00:00Z'), mo), false); // next month
  assert.equal(skipsBars(bar('2026-01-01T00:00:00Z'), at('2026-03-02T00:00:00Z'), mo), true); // February missing
});
