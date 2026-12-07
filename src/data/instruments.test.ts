// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, instrumentFor } from './instruments.ts';

test('prices use the decimals of their instrument', () => {
  assert.equal(formatPrice('BTC/USD', 47000.456), '47000.46');
  assert.equal(formatPrice('EUR/USD', 1.086851), '1.08685');
});

test('an unknown symbol falls back to BTC/USD', () => {
  assert.equal(instrumentFor('NOPE').symbol, 'BTC/USD');
});
