import { streamPrices, type PriceStatus } from './twelvedata';

// One WebSocket for the whole app (the free plan allows few connections). The chart and the alert
// engine listen per symbol; a symbol stays subscribed once used, as there are only a few.
type PriceListener = (price: number, ts: number) => void;
type StatusListener = (s: PriceStatus) => void;

const prices = new Map<string, Set<PriceListener>>();
const statuses = new Set<StatusListener>();
let status: PriceStatus = 'connecting';
let feed: ReturnType<typeof streamPrices> | null = null;

function started() {
  feed ??= streamPrices(
    () => [...prices.keys()],
    (symbol, p, t) => prices.get(symbol)?.forEach((l) => l(p, t)),
    (s) => {
      if (s === status) return; // the socket reports 'live' on every tick; listeners only need changes
      status = s;
      statuses.forEach((l) => l(s));
    },
  );
  return feed;
}

export function onPrice(symbol: string, l: PriceListener) {
  const f = started();
  const known = prices.get(symbol);
  const set = known ?? new Set<PriceListener>();
  if (!known) {
    prices.set(symbol, set);
    f.resubscribe(); // an open socket doesn't stream this symbol yet
  }
  set.add(l);
  return () => void set.delete(l);
}

export function onStatus(l: StatusListener) {
  started();
  statuses.add(l);
  l(status);
  return () => void statuses.delete(l);
}
