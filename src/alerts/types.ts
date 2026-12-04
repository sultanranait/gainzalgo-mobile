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
