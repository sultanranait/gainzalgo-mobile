/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeError, parseUtc, withRetry } from './twelvedata.ts';

test('withRetry keeps trying until the call succeeds', async () => {
  let calls = 0;
  const errors: string[] = [];
  const result = await withRetry(
    async () => {
      calls += 1;
      if (calls < 3) throw new Error(`fail ${calls}`);
      return 'ok';
    },
    new AbortController().signal,
    (e) => errors.push(e.message),
    1,
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(errors, ['fail 1', 'fail 2']);
});

test('withRetry stops when aborted', async () => {
  const ctrl = new AbortController();
  const run = withRetry(
    async () => {
      throw new Error('down');
    },
    ctrl.signal,
    () => ctrl.abort(),
    50,
  );
  await assert.rejects(run, (e: Error) => e.name === 'AbortError');
});

test('network failures get a readable message', () => {
  assert.match(describeError(new TypeError('Network request failed')), /Can't reach Twelve Data/);
  assert.match(describeError(new Error('fetch failed: java.net.UnknownHostException')), /Can't reach Twelve Data/);
  assert.equal(describeError(new Error('Invalid API key.')), 'Invalid API key. Retrying…');
});

test('Twelve Data datetimes are UTC', () => {
  assert.equal(parseUtc('2026-12-04 23:25:00'), Date.UTC(2026, 11, 4, 23, 25));
  assert.equal(parseUtc('2026-12-04'), Date.UTC(2026, 11, 4));
});
