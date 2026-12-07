// The pairs the chart can switch between. Twelve Data's free plan streams live prices for a few trial
// symbols only (its WebSocket rejects ETH/USD, SOL/USD and other crypto pairs), so the picker offers
// those: one per market GainzAlgo covers.
export type Instrument = {
  symbol: string;
  name: string;
  type: 'crypto' | 'forex' | 'commodity' | 'stock';
  exchange?: string; // Twelve Data venue; without one the provider's default feed is used
  precision: number; // decimals shown for prices
  color: string; // logo badge
  glyph: string;
};

export const INSTRUMENTS: Instrument[] = [
  // Coinbase Pro: the venue gainzalgo.com charts BTC/USD from
  { symbol: 'BTC/USD', name: 'Bitcoin', type: 'crypto', exchange: 'Coinbase Pro', precision: 2, color: '#F7931A', glyph: '₿' },
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', type: 'forex', precision: 5, color: '#2F6FED', glyph: '€' },
  { symbol: 'XAU/USD', name: 'Gold', type: 'commodity', precision: 2, color: '#C9A227', glyph: 'Au' },
  { symbol: 'AAPL', name: 'Apple Inc.', type: 'stock', precision: 2, color: '#52525B', glyph: 'A' },
];

export const DEFAULT_SYMBOL = INSTRUMENTS[0].symbol;

export const instrumentFor = (symbol: string) => INSTRUMENTS.find((i) => i.symbol === symbol) ?? INSTRUMENTS[0];

export const formatPrice = (symbol: string, n: number) => n.toFixed(instrumentFor(symbol).precision);
