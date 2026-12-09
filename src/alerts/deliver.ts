// .ts extensions so `npm test` can load this file in Node.
import Notifications from '../../specs/NativeLocalNotifications.ts';
import { formatPrice } from '../data/instruments.ts';
import { tfById } from '../data/timeframes.ts';
import { STRATEGY, type Signal } from './signals.ts';
import type { AlertRule, Destinations } from './types.ts';

export async function ensurePushPermission(): Promise<boolean> {
  if ((await Notifications.getStatus()) === 'granted') return true;
  return Notifications.requestPermission(); // resolves false at once if the user already said no
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
// "9 Nov 2026, 14:30 UTC", the site's {{time}} format
export function formatTime(ms: number) {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

type Event = 'signal.created' | 'test';

// Same field names as the site's default webhook JSON.
export function payload(rule: AlertRule, signal: Signal, event: Event = 'signal.created') {
  return {
    event,
    signal_id: `${rule.instrument}-${rule.timeframe}-${signal.timestamp}`,
    instrument: rule.instrument,
    symbol: rule.instrument.replace('/', ''),
    timeframe: tfById(rule.timeframe).label,
    side: signal.side,
    price: signal.price,
    tp: +formatPrice(rule.instrument, signal.tp),
    sl: +formatPrice(rule.instrument, signal.sl),
    strategy: STRATEGY.label,
    strategy_id: rule.strategyId,
    time: formatTime(signal.timestamp),
    time_iso: new Date(signal.timestamp).toISOString(),
    created_at: new Date().toISOString(),
  };
}

const title = (rule: AlertRule, s: Signal) => `${s.side.toUpperCase()} ${rule.instrument} ${tfById(rule.timeframe).label}`;
const body = (rule: AlertRule, s: Signal) => {
  const f = (n: number) => formatPrice(rule.instrument, n);
  return `${STRATEGY.label} at ${f(s.price)} · TP ${f(s.tp)} · SL ${f(s.sl)} · ${formatTime(s.timestamp)}`;
};

const TIMEOUT_MS = 15_000;

async function post(url: string, json: unknown) {
  // React Native's fetch never gives up on its own, and a stuck request would hold up the email queue.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(json),
      signal: ctrl.signal,
    });
    if (res.ok) return;
    // Keep the service's reason, e.g. Discord's "Unknown Webhook" or EmailJS's "The Public Key is invalid".
    const reason = (await res.text().catch(() => '')).trim().slice(0, 160);
    throw new Error(reason ? `HTTP ${res.status}: ${reason}` : `HTTP ${res.status}`);
  } catch (e) {
    throw ctrl.signal.aborted ? new Error(`no answer within ${TIMEOUT_MS / 1000} s`) : e;
  } finally {
    clearTimeout(timer);
  }
}

// Email goes through EmailJS (https://www.emailjs.com) with the template in docs/email-template.html.
// The ids come from .env and are inlined by babel.config.js; see README "Email alerts".
const EMAILJS_SEND = 'https://api.emailjs.com/api/v1.0/email/send';
const emailjs = () => ({
  service_id: process.env.EMAILJS_SERVICE_ID ?? '',
  template_id: process.env.EMAILJS_TEMPLATE_ID ?? '',
  user_id: process.env.EMAILJS_PUBLIC_KEY ?? '', // the public key
});
export const hasEmailSender = () => Object.values(emailjs()).every(Boolean);

export function emailParams(to: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') {
  const f = (n: number) => formatPrice(rule.instrument, n);
  const test = event === 'test';
  return {
    to_email: to.trim(),
    // Price and time make each subject unique, so Gmail does not fold alerts into one thread.
    subject: `${test ? '[Test] ' : ''}${title(rule, s)} at ${f(s.price)} · ${formatTime(s.timestamp)}`,
    heading: test ? 'GainzAlgo test alert' : 'GainzAlgo alert',
    side: s.side.toUpperCase(),
    side_color: s.side === 'buy' ? '#1bff29' : '#ff0000', // the chart's BUY / SELL callouts
    instrument: rule.instrument,
    timeframe: tfById(rule.timeframe).label,
    strategy: STRATEGY.label,
    price: f(s.price),
    tp: f(s.tp),
    sl: f(s.sl),
    time: formatTime(s.timestamp),
  };
}

// EmailJS takes one request a second, and alerts on several pairs can close on the same minute.
const EMAIL_GAP_MS = 1100;
let emailQueue: Promise<unknown> = Promise.resolve();
const pause = () => new Promise((r) => setTimeout(r, EMAIL_GAP_MS));
function queueEmail(send: () => Promise<void>) {
  const sent = emailQueue.then(send);
  emailQueue = sent.then(pause, pause);
  return sent;
}

export const sendEmail = (to: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  queueEmail(() => post(EMAILJS_SEND, { ...emailjs(), template_params: emailParams(to, rule, s, event) }));

export const sendPush = async (rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  Notifications.show(`${event === 'test' ? '[Test] ' : ''}${title(rule, s)}`, body(rule, s));

export const sendDiscord = (url: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  post(url, {
    username: 'GainzAlgo',
    content: `${event === 'test' ? '[Test] ' : ''}**${title(rule, s)}** · ${body(rule, s)}`,
  });

export const sendWebhook = (url: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  post(url, payload(rule, s, event));

// Fan a signal out to every destination the rule has turned on. Failures are reported, not thrown.
export async function deliver(rule: AlertRule, s: Signal, dest: Destinations): Promise<string[]> {
  const jobs: Promise<unknown>[] = [];
  const names: string[] = [];
  if (rule.emailEnabled && dest.email) (jobs.push(sendEmail(dest.email, rule, s)), names.push('Email'));
  if (rule.discordEnabled && dest.discordUrl) (jobs.push(sendDiscord(dest.discordUrl, rule, s)), names.push('Discord'));
  if (rule.webhookEnabled && dest.webhookUrl) (jobs.push(sendWebhook(dest.webhookUrl, rule, s)), names.push('Webhook'));
  if (rule.pushEnabled) (jobs.push(sendPush(rule, s)), names.push('Push'));
  const results = await Promise.allSettled(jobs);
  return results.flatMap((r, i) => (r.status === 'rejected' ? [`${names[i]}: ${String(r.reason?.message ?? r.reason)}`] : []));
}
