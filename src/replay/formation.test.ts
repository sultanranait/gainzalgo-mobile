/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  barIntervalMs,
  frameAt,
  intervalOptions,
  planFormation,
  realDurationMs,
  realFrames,
  syntheticFrames,
} from './formation.ts';
import { TIMEFRAMES, applyTick, barStart, resample, tfById } from '../data/timeframes.ts';
import { alertTfLabel } from '../alerts/types.ts';

const bar = { timestamp: Date.UTC(2026, 11, 4, 10), open: 100, high: 110, low: 95, close: 105 };

test('bars reveal every 700ms at 1x', () => {
  assert.equal(barIntervalMs(1), 700);
  assert.equal(barIntervalMs(10), 70);
  assert.equal(barIntervalMs(0.1), 7000);
});

test('synthetic frames start flat, stay inside the bar, end on the real OHLC', () => {
  const f = syntheticFrames(bar);
  assert.equal(f.length, 4);
  assert.deepEqual(f[0], { ...bar, high: 100, low: 100, close: 100 });
  assert.deepEqual(f[f.length - 1], bar);
  for (const x of f) assert.ok(x.low >= bar.low && x.high <= bar.high && x.low <= x.close && x.close <= x.high);
  assert.deepEqual(syntheticFrames(bar), f, 'same candle animates the same way');
});

test('real frames accumulate sub-bars', () => {
  const sub = [
    { timestamp: 0, open: 100, high: 104, low: 99, close: 103 },
    { timestamp: 1, open: 103, high: 110, low: 95, close: 105 },
  ];
  const f = realFrames(bar, sub);
  assert.deepEqual(f.map((x) => [x.high, x.low, x.close]), [[100, 100, 100], [104, 99, 103], [110, 95, 105], [110, 95, 105]]);
});

test('formation plan picks preset, real, or fallback', () => {
  assert.equal(planFormation(bar, '350ms', null).durationMs, 350);
  assert.equal(planFormation(bar, 'tick', null).durationMs, 1100);
  assert.equal(planFormation(bar, '1', [bar]).kind, 'fallback');
  const real = planFormation(bar, '1', [bar, bar, bar]);
  assert.equal(real.kind, 'real');
  assert.equal(real.durationMs, realDurationMs(3));
  assert.equal(realDurationMs(2), 1100);
  assert.equal(realDurationMs(99), 9000);
  assert.equal(frameAt(real, 0), 0);
  assert.equal(frameAt(real, real.durationMs), real.frames.length - 1);
});

test('update-interval options run up to the chart timeframe', () => {
  const opts = intervalOptions(tfById('15'), TIMEFRAMES).map((o) => o.short);
  assert.deepEqual(opts, ['150', '350', '650', 'Tick', '1m', '2m', '3m', '5m', '10m', '15m']);
});

test('timeframe math: bar starts, resampling, live ticks', () => {
  const t = Date.UTC(2026, 11, 4, 10, 17, 30);
  assert.equal(barStart(t, tfById('15')), Date.UTC(2026, 11, 4, 10, 15));
  assert.equal(barStart(t, tfById('1W')), Date.UTC(2026, 10, 30)); // Monday
  assert.equal(barStart(t, tfById('3M')), Date.UTC(2026, 9, 1));
  const ones = [0, 1, 2, 3].map((i) => ({ timestamp: Date.UTC(2026, 0, 1, 0, i), open: i, high: i + 1, low: i - 1, close: i + 0.5 }));
  assert.deepEqual(resample(ones, tfById('2')), [
    { timestamp: Date.UTC(2026, 0, 1, 0, 0), open: 0, high: 2, low: -1, close: 1.5 },
    { timestamp: Date.UTC(2026, 0, 1, 0, 2), open: 2, high: 4, low: 1, close: 3.5 },
  ]);
  const bars = [{ timestamp: Date.UTC(2026, 11, 4, 10, 15), open: 1, high: 2, low: 1, close: 2 }];
  assert.equal(applyTick(bars, 3, t, tfById('15'))?.high, 3);
  assert.equal(applyTick(bars, 5, Date.UTC(2026, 11, 4, 10, 30, 1), tfById('15'))?.open, 5);
  assert.equal(bars.length, 2);
  assert.equal(applyTick(bars, 9, t, tfById('15')), null, 'late tick for a closed bar is ignored');
});

test('alert manager timeframe labels', () => {
  assert.deepEqual(['1', '60', '1D', '1W', '1M', '12M'].map((id) => alertTfLabel(tfById(id))), ['1m', '1h', '1d', '1w', '1mo', '12mo']);
});
