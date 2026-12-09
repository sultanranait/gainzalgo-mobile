/// <reference types="node" />
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AlertRule } from './types.ts';
import type { Signal } from './signals.ts';

// deliver.ts loads the native notifications module, which only exists inside the app.
const shown: string[] = [];
mock.module('../../specs/NativeLocalNotifications.ts', {
  defaultExport: { show: (title: string) => void shown.push(title) },
});

process.env.EMAILJS_SERVICE_ID = 'service_test';
process.env.EMAILJS_TEMPLATE_ID = 'template_test';
process.env.EMAILJS_PUBLIC_KEY = 'public_test';

type Call = { url: string; body: any; at: number };
const calls: Call[] = [];
let reply = (_url: string, _init: RequestInit): Response | Promise<Response> => new Response('OK', { status: 200 });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url, body: JSON.parse(String(init.body)), at: Date.now() });
  return reply(url, init);
}) as typeof fetch;

const { deliver, sendEmail, sendWebhook } = await import('./deliver.ts');

const EMAILJS = 'https://api.emailjs.com/api/v1.0/email/send';
const DISCORD = 'https://discord.com/api/webhooks/1/abc';
const HOOK = 'https://example.com/hooks/gainzalgo';
const dest = { email: 'ejay@example.com', discordUrl: DISCORD, webhookUrl: HOOK };
const rule: AlertRule = {
  id: 'r1', instrument: 'BTC/USD', timeframe: '1', strategyId: 'ema-cross', side: 'both',
  emailEnabled: true, discordEnabled: true, webhookEnabled: true, pushEnabled: true,
};
const sig: Signal = { timestamp: Date.UTC(2026, 11, 9, 14, 30), side: 'buy', price: 50000.123, tp: 50750.5, sl: 49500.25 };
const reset = () => {
  calls.length = 0;
  shown.length = 0;
  reply = () => new Response('OK', { status: 200 });
};

test('a signal goes to every destination the rule turns on', async () => {
  reset();
  assert.deepEqual(await deliver(rule, sig, dest), []);
  assert.deepEqual(calls.map((c) => c.url).sort(), [DISCORD, EMAILJS, HOOK].sort());

  const email = calls.find((c) => c.url === EMAILJS)!.body;
  assert.equal(email.service_id, 'service_test');
  assert.equal(email.template_id, 'template_test');
  assert.equal(email.user_id, 'public_test');
  assert.equal(email.template_params.to_email, 'ejay@example.com');
  assert.equal(email.template_params.subject, 'BUY BTC/USD 1m at 50000.12 · 9 Dec 2026, 14:30 UTC');
  assert.equal(email.template_params.price, '50000.12');
  assert.equal(email.template_params.time, '9 Dec 2026, 14:30 UTC');

  const hook = calls.find((c) => c.url === HOOK)!.body;
  assert.equal(hook.event, 'signal.created');
  assert.equal(hook.instrument, 'BTC/USD');
  assert.equal(hook.side, 'buy');
  assert.equal(hook.tp, 50750.5);

  assert.match(calls.find((c) => c.url === DISCORD)!.body.content, /^\*\*BUY BTC\/USD 1m\*\*/);
  assert.deepEqual(shown, ['BUY BTC/USD 1m']);
});

test('destinations that are off or not set up get nothing', async () => {
  reset();
  const errors = await deliver({ ...rule, webhookEnabled: false, pushEnabled: false }, sig, { ...dest, email: '' });
  assert.deepEqual(errors, []);
  assert.deepEqual(calls.map((c) => c.url), [DISCORD]);
  assert.deepEqual(shown, []);
});

test('a failing destination is reported with the service reason and the others still send', async () => {
  reset();
  reply = (url) => (url === DISCORD ? new Response('{"message": "Unknown Webhook"}', { status: 404 }) : new Response('OK'));
  const errors = await deliver(rule, sig, dest);
  assert.deepEqual(errors, ['Discord: HTTP 404: {"message": "Unknown Webhook"}']);
  assert.deepEqual(calls.map((c) => c.url).sort(), [DISCORD, EMAILJS, HOOK].sort());
  assert.equal(shown.length, 1);
});

test('emails are spaced a second apart for the EmailJS rate limit', async () => {
  reset();
  await Promise.all([sendEmail('a@example.com', rule, sig), sendEmail('b@example.com', rule, sig)]);
  assert.deepEqual(calls.map((c) => c.body.template_params.to_email), ['a@example.com', 'b@example.com']);
  assert.ok(calls[1].at - calls[0].at >= 1000, `${calls[1].at - calls[0].at} ms apart`);
});

test('a failed email does not hold up the next one', async () => {
  reset();
  let n = 0;
  reply = (url) => (url === EMAILJS && n++ === 0 ? new Response('Server error', { status: 500 }) : new Response('OK'));
  const [a, b] = await Promise.allSettled([sendEmail('a@example.com', rule, sig), sendEmail('b@example.com', rule, sig)]);
  assert.equal(a.status, 'rejected');
  assert.match(String((a as PromiseRejectedResult).reason), /HTTP 500: Server error/);
  assert.equal(b.status, 'fulfilled');
  assert.deepEqual(calls.map((c) => c.body.template_params.to_email), ['a@example.com', 'b@example.com']);
});

test('a request with no answer gives up after 15 s', async (t) => {
  reset();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // Like a server that never responds: the request ends only when it is aborted.
  reply = (_url, init) =>
    new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('Aborted'))));
  const sent = sendWebhook(HOOK, rule, sig);
  t.mock.timers.tick(15_000);
  await assert.rejects(sent, /no answer within 15 s/);
});
