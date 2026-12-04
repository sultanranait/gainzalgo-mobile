/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSignals } from './signals.ts';
import { sideMatches } from './types.ts';

const series = (closes: number[]) =>
  closes.map((c, i) => ({ timestamp: i * 60_000, open: c, high: c + 1, low: c - 1, close: c }));

test('a rally after a decline prints one BUY, a drop after it one SELL', () => {
  const down = Array.from({ length: 40 }, (_, i) => 100 - i);
  const up = Array.from({ length: 30 }, (_, i) => 61 + i * 2);
  const back = Array.from({ length: 30 }, (_, i) => 119 - i * 3);
  const sigs = computeSignals(series([...down, ...up, ...back]));
  assert.deepEqual(sigs.map((s) => s.side), ['buy', 'sell']);
  assert.ok(sigs[0].timestamp > 40 * 60_000 && sigs[0].timestamp < 70 * 60_000);
  assert.ok(sigs[0].tp > sigs[0].price && sigs[0].sl < sigs[0].price, 'BUY: TP above, SL below');
  assert.ok(sigs[1].tp < sigs[1].price && sigs[1].sl > sigs[1].price, 'SELL: TP below, SL above');
});

test('not enough bars, no signals', () => {
  assert.deepEqual(computeSignals(series([1, 2, 3])), []);
});

test('side filter', () => {
  assert.ok(sideMatches('both', 'sell'));
  assert.ok(sideMatches('buy', 'buy'));
  assert.ok(!sideMatches('buy', 'sell'));
});
