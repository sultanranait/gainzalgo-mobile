import * as Notifications from 'expo-notifications';
import { tfById } from '../data/timeframes';
import { STRATEGY, type Signal } from './signals';
import type { AlertRule, Destinations } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensurePushPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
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
    tp: +signal.tp.toFixed(2),
    sl: +signal.sl.toFixed(2),
    strategy: STRATEGY.label,
    strategy_id: rule.strategyId,
    time: formatTime(signal.timestamp),
    time_iso: new Date(signal.timestamp).toISOString(),
    created_at: new Date().toISOString(),
  };
}

const title = (rule: AlertRule, s: Signal) => `${s.side.toUpperCase()} ${rule.instrument} ${tfById(rule.timeframe).label}`;
const body = (s: Signal) =>
  `${STRATEGY.label} at ${s.price.toFixed(2)} · TP ${s.tp.toFixed(2)} · SL ${s.sl.toFixed(2)} · ${formatTime(s.timestamp)}`;

async function post(url: string, json: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export const sendPush = (rule: AlertRule, s: Signal) =>
  Notifications.scheduleNotificationAsync({ content: { title: title(rule, s), body: body(s) }, trigger: null });

export const sendDiscord = (url: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  post(url, {
    username: 'GainzAlgo',
    content: `${event === 'test' ? '[Test] ' : ''}**${title(rule, s)}** · ${body(s)}`,
  });

export const sendWebhook = (url: string, rule: AlertRule, s: Signal, event: Event = 'signal.created') =>
  post(url, payload(rule, s, event));

// Fan a signal out to every destination the rule has turned on. Failures are reported, not thrown.
export async function deliver(rule: AlertRule, s: Signal, dest: Destinations): Promise<string[]> {
  const jobs: Promise<unknown>[] = [];
  const names: string[] = [];
  if (rule.pushEnabled) (jobs.push(sendPush(rule, s)), names.push('Push'));
  if (rule.discordEnabled && dest.discordUrl) (jobs.push(sendDiscord(dest.discordUrl, rule, s)), names.push('Discord'));
  if (rule.webhookEnabled && dest.webhookUrl) (jobs.push(sendWebhook(dest.webhookUrl, rule, s)), names.push('Webhook'));
  const results = await Promise.allSettled(jobs);
  return results.flatMap((r, i) => (r.status === 'rejected' ? [`${names[i]}: ${String(r.reason?.message ?? r.reason)}`] : []));
}
