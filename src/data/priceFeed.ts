import { streamPrices, type PriceStatus } from './twelvedata';

// One WebSocket for the whole app (the free plan allows few connections); the chart and the
// alert engine both listen to it.
type PriceListener = (price: number, ts: number) => void;
type StatusListener = (s: PriceStatus) => void;

const prices = new Set<PriceListener>();
const statuses = new Set<StatusListener>();
let status: PriceStatus = 'connecting';
let stop: (() => void) | null = null;

function ensureStarted() {
  if (stop) return;
  stop = streamPrices(
    (p, t) => prices.forEach((l) => l(p, t)),
    (s) => {
      if (s === status) return; // the socket reports 'live' on every tick; listeners only need changes
      status = s;
      statuses.forEach((l) => l(s));
    },
  );
}

export function onPrice(l: PriceListener) {
  ensureStarted();
  prices.add(l);
  return () => void prices.delete(l);
}

export function onStatus(l: StatusListener) {
  ensureStarted();
  statuses.add(l);
  l(status);
  return () => void statuses.delete(l);
}
