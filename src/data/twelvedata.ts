import type { Bar } from './timeframes';

// Twelve Data: REST for history, WebSocket for live prices. https://twelvedata.com/docs
const REST = 'https://api.twelvedata.com';
const WS = 'wss://ws.twelvedata.com/v1/quotes/price';

export const SYMBOL = 'BTC/USD';
export const EXCHANGE = 'Coinbase Pro'; // same venue gainzalgo.com charts BTC/USD from
export const PRICE_PRECISION = 2;

const apiKey = () => process.env.TWELVE_DATA_API_KEY ?? ''; // inlined from .env by babel.config.js
export const hasApiKey = () => apiKey().length > 0;

type Row = { datetime: string; open: string; high: string; low: string; close: string; volume?: string };

// "2026-12-04 22:02:00" (or "2026-12-04" for daily+) in UTC -> ms
export function parseUtc(datetime: string): number {
  const [d, t = '00:00:00'] = datetime.split(' ');
  return Date.parse(`${d}T${t}Z`);
}

const fmtUtc = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

export async function fetchBars(
  interval: string,
  outputsize: number,
  opts: { startMs?: number; endMs?: number; signal?: AbortSignal } = {},
): Promise<Bar[]> {
  const q = new URLSearchParams({
    symbol: SYMBOL,
    exchange: EXCHANGE,
    interval,
    outputsize: String(Math.min(5000, outputsize)),
    timezone: 'UTC',
    order: 'asc',
    apikey: apiKey(),
  });
  if (opts.startMs !== undefined) q.set('start_date', fmtUtc(opts.startMs));
  if (opts.endMs !== undefined) q.set('end_date', fmtUtc(opts.endMs));
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${REST}/time_series?${q}`, { signal: opts.signal });
    const json = await res.json();
    if (json.status === 'ok')
      return (json.values as Row[]).map((r) => ({
        timestamp: parseUtc(r.datetime),
        open: +r.open,
        high: +r.high,
        low: +r.low,
        close: +r.close,
        ...(r.volume ? { volume: +r.volume } : {}),
      }));
    // The free plan allows 8 requests a minute; wait out the minute instead of failing.
    if (json.code === 429 && attempt < RATE_LIMIT_RETRIES) {
      await wait(RATE_LIMIT_WAIT_MS, opts.signal);
      continue;
    }
    throw new Error(json.message ?? `Twelve Data error ${json.code ?? res.status}`);
  }
}

const RATE_LIMIT_RETRIES = 3;
const RATE_LIMIT_WAIT_MS = 20_000;

// Keep trying until it works or the caller aborts: 3 s, 6 s, 12 s … capped at 30 s between tries.
// Covers starting offline, dropped connections and a provider outage.
export async function withRetry<T>(
  fn: () => Promise<T>,
  signal: AbortSignal,
  onError?: (e: Error) => void,
  baseMs = 3000,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if ((e as Error).name === 'AbortError' || signal.aborted) throw e;
      onError?.(e as Error);
      await wait(Math.min(30_000, baseMs * 2 ** attempt), signal);
    }
  }
}

// A message people can act on, instead of the platform's networking error text.
export function describeError(e: Error): string {
  const raw = String(e.message ?? e);
  if (/network request failed|fetch failed|unknownhost|unable to resolve|timed out|offline/i.test(raw))
    return "Can't reach Twelve Data. Check the connection; retrying…";
  return `${raw} Retrying…`;
}

export function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort);
  });
}

export type PriceStatus = 'connecting' | 'live' | 'offline';

// Live price stream with heartbeat and reconnect. Returns a stop function.
export function streamPrices(
  onPrice: (price: number, tsMs: number) => void,
  onStatus: (s: PriceStatus) => void,
): () => void {
  let ws: WebSocket | null = null;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let stopped = false;

  const connect = () => {
    onStatus('connecting');
    ws = new WebSocket(`${WS}?apikey=${encodeURIComponent(apiKey())}`);
    ws.onopen = () => {
      ws?.send(JSON.stringify({ action: 'subscribe', params: { symbols: [{ symbol: SYMBOL, exchange: EXCHANGE }] } }));
      heartbeat = setInterval(() => ws?.send(JSON.stringify({ action: 'heartbeat' })), 10_000);
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.event === 'price' && typeof m.price === 'number') {
        attempt = 0;
        onStatus('live');
        onPrice(m.price, m.timestamp * 1000);
      }
    };
    ws.onclose = () => {
      clearInterval(heartbeat);
      if (stopped) return;
      onStatus('offline');
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt++));
    };
    ws.onerror = () => ws?.close();
  };

  connect();
  return () => {
    stopped = true;
    clearInterval(heartbeat);
    clearTimeout(retry);
    ws?.close();
  };
}
