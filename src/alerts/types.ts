import type { Timeframe } from '../data/timeframes.ts';

export type SideFilter = 'both' | 'buy' | 'sell';

export const SIDE_OPTIONS: { value: SideFilter; label: string }[] = [
  { value: 'both', label: 'Buy and Sell' },
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
];

export type AlertRule = {
  id: string;
  instrument: string; // e.g. BTC/USD
  timeframe: string; // timeframe id, e.g. '15'
  strategyId: string;
  side: SideFilter;
  pushEnabled: boolean;
  discordEnabled: boolean;
  webhookEnabled: boolean;
};

export type Destinations = { discordUrl: string; webhookUrl: string };

export type AlertState = { rules: AlertRule[]; destinations: Destinations };

export const EMPTY_STATE: AlertState = { rules: [], destinations: { discordUrl: '', webhookUrl: '' } };

export const hasDestination = (r: AlertRule) => r.pushEnabled || r.discordEnabled || r.webhookEnabled;

export const sideMatches = (filter: SideFilter, side: 'buy' | 'sell') => filter === 'both' || filter === side;

// The alert manager writes timeframes in lower case: 1m … 4h, 1d, 1w, 1mo … 12mo.
export const alertTfLabel = (tf: Timeframe) =>
  tf.period.type === 'month' ? `${tf.period.span}mo` : tf.label.toLowerCase();
