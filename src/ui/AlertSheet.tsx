import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, ChevronLeft, Trash2 } from 'lucide-react-native';
import * as Notifications from 'expo-notifications';
import { tfById, type Timeframe } from '../data/timeframes';
import { SYMBOL } from '../data/twelvedata';
import { STRATEGY, type Signal } from '../alerts/signals';
import { ensurePushPermission, sendDiscord, sendWebhook } from '../alerts/deliver';
import { SIDE_OPTIONS, hasDestination, type AlertRule, type AlertState, type SideFilter } from '../alerts/types';
import { alpha, colors, font } from '../theme';
import { Button, Confirm, Segmented, Toggle, field } from './controls';
import { SectionLabel, Sheet } from './Sheet';
import { Toast } from './Toast';

type Props = {
  open: boolean;
  onClose: () => void;
  tf: Timeframe;
  state: AlertState;
  save: (next: AlertState) => Promise<void>;
  toast: (msg: string) => void;
  lastPrice: number | null;
  toastMsg: string | null;
};

type Tab = 'chart' | 'all';
const TABS: { value: Tab; label: string }[] = [
  { value: 'chart', label: 'This chart' },
  { value: 'all', label: 'All alerts' },
];

const newRule = (tf: Timeframe): AlertRule => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  instrument: SYMBOL,
  timeframe: tf.id,
  strategyId: STRATEGY.id,
  side: 'both',
  pushEnabled: true,
  discordEnabled: false,
  webhookEnabled: false,
});

const isHttps = (u: string) => /^https:\/\/\S+$/i.test(u.trim());

// The site's alert manager: rules per chart (strategy, side, where to send), plus destinations.
export function AlertSheet({ open, onClose, tf, state, save, toast, lastPrice, toastMsg }: Props) {
  const [draft, setDraft] = useState(state);
  const [tab, setTab] = useState<Tab>('chart');
  const [view, setView] = useState<'rules' | 'destinations'>('rules');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AlertRule | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(state);
      setView('rules');
      setError(null);
    }
  }, [open]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(state);
  const close = () => (dirty ? setConfirmDiscard(true) : onClose());
  const update = (id: string, patch: Partial<AlertRule>) =>
    setDraft((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const onSave = async () => {
    if (draft.rules.some((r) => !hasDestination(r))) return setError('Turn on at least one destination first.');
    if (draft.rules.some((r) => r.pushEnabled) && !(await ensurePushPermission()))
      return setError('Allow notifications for this app to use Push.');
    setError(null);
    try {
      await save(draft);
      toast('Alert saved.');
    } catch (e) {
      setError(`Could not save: ${String((e as Error).message ?? e)}.`);
    }
  };

  const remove = async (rule: AlertRule) => {
    setConfirmDelete(null);
    const next = { ...state, rules: state.rules.filter((r) => r.id !== rule.id) };
    setDraft((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== rule.id) }));
    await save(next);
    toast('Alert deleted.');
  };

  const visible = tab === 'chart' ? draft.rules.filter((r) => r.instrument === SYMBOL && r.timeframe === tf.id) : draft.rules;

  const footer =
    view === 'rules' ? (
      <View style={s.footer}>
        {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        <View style={s.footerRow}>
          <Button label="Discard" variant="secondary" onPress={() => setDraft(state)} disabled={!dirty} style={{ flex: 1 }} />
          <Button label="Save" onPress={onSave} disabled={!dirty} style={{ flex: 1 }} />
        </View>
      </View>
    ) : null;

  return (
    <Sheet open={open} onClose={close} title={`Alert: ${STRATEGY.label} on ${SYMBOL}`} footer={footer} overlay={<Toast msg={toastMsg} />}>
      {view === 'destinations' ? (
        <DestinationsView
          draft={draft}
          setDraft={setDraft}
          onBack={() => setView('rules')}
          state={state}
          save={save}
          toast={toast}
          lastPrice={lastPrice}
          tf={tf}
        />
      ) : (
        <View style={{ gap: 12 }}>
          <Segmented value={tab} options={TABS} onChange={setTab} label="Alerts scope" />
          <Text style={s.manager}>Alert manager</Text>
          {visible.length === 0 ? (
            <Text style={field.help}>
              {tab === 'chart'
                ? `No alerts yet for ${SYMBOL} ${tf.label}. Create one below, then save.`
                : 'No alerts yet. Create one on a chart, then save.'}
            </Text>
          ) : (
            visible.map((r) => (
              <RuleCard
                key={r.id}
                rule={r}
                saved={state.rules.some((x) => x.id === r.id)}
                destinations={draft.destinations}
                onChange={(p) => update(r.id, p)}
                onDelete={() =>
                  state.rules.some((x) => x.id === r.id)
                    ? setConfirmDelete(r)
                    : setDraft((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }))
                }
                onSetup={() => setView('destinations')}
              />
            ))
          )}
          {tab === 'chart' ? (
            <Button
              label="Create alert"
              variant={visible.length ? 'secondary' : 'primary'}
              onPress={() => setDraft((d) => ({ ...d, rules: [...d.rules, newRule(tf)] }))}
            />
          ) : null}
          <Pressable onPress={() => setView('destinations')} accessibilityRole="link" style={s.linkRow}>
            <Text style={s.link}>Set up where alerts go</Text>
          </Pressable>
          <Text style={field.help}>
            Alerts fire when {STRATEGY.label} prints a BUY or SELL on a closed candle. They run while this app is open.
          </Text>
        </View>
      )}
      <Confirm
        open={!!confirmDelete}
        title="Delete this alert?"
        body={
          confirmDelete
            ? `This removes the alert for ${confirmDelete.instrument} ${tfById(confirmDelete.timeframe).label}. Your other alerts stay on.`
            : undefined
        }
        confirmLabel="Delete"
        danger
        onConfirm={() => confirmDelete && remove(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />
      <Confirm
        open={confirmDiscard}
        title="Discard unsaved changes?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          setConfirmDiscard(false);
          setDraft(state);
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </Sheet>
  );
}

function RuleCard({ rule, saved, destinations, onChange, onDelete, onSetup }: {
  rule: AlertRule; saved: boolean; destinations: AlertState['destinations'];
  onChange: (p: Partial<AlertRule>) => void; onDelete: () => void; onSetup: () => void;
}) {
  const needs = (url: string, key: 'discordEnabled' | 'webhookEnabled') => () =>
    url ? onChange({ [key]: !rule[key] }) : onSetup();
  return (
    <View style={field.card}>
      <View style={s.ruleHead}>
        <Text style={s.ruleTitle}>{rule.instrument}</Text>
        <View style={s.chip}>
          <Text style={s.chipText}>{tfById(rule.timeframe).label}</Text>
        </View>
        {!saved ? <Text style={s.unsaved}>Unsaved</Text> : null}
        <View style={{ flex: 1 }} />
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete alert ${rule.instrument} ${tfById(rule.timeframe).label}`} style={s.iconBtn}>
          <Trash2 size={16} color={colors.muted} />
        </Pressable>
      </View>
      <View>
        <Text style={field.label}>Strategy</Text>
        <View style={[field.input, s.select]} accessibilityLabel={`Strategy: ${STRATEGY.label}`}>
          <Text style={s.selectText}>{STRATEGY.label}</Text>
          <ChevronDown size={16} color={colors.muted} />
        </View>
      </View>
      <View>
        <Text style={field.label}>Side</Text>
        <Segmented<SideFilter> value={rule.side} options={SIDE_OPTIONS} onChange={(side) => onChange({ side })} label="Side" />
      </View>
      <View>
        <Text style={field.label}>Send to</Text>
        <View style={s.toggles}>
          <Toggle label="Push" on={rule.pushEnabled} onPress={() => onChange({ pushEnabled: !rule.pushEnabled })} />
          <Toggle label="Discord" on={rule.discordEnabled} onPress={needs(destinations.discordUrl, 'discordEnabled')} disabled={!destinations.discordUrl} />
          <Toggle label="Webhook" on={rule.webhookEnabled} onPress={needs(destinations.webhookUrl, 'webhookEnabled')} disabled={!destinations.webhookUrl} />
        </View>
      </View>
    </View>
  );
}

function DestinationsView({ draft, setDraft, onBack, state, save, toast, lastPrice, tf }: {
  draft: AlertState; setDraft: (f: (d: AlertState) => AlertState) => void; onBack: () => void;
  state: AlertState; save: (s: AlertState) => Promise<void>; toast: (m: string) => void; lastPrice: number | null; tf: Timeframe;
}) {
  const [push, setPush] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [discord, setDiscord] = useState(draft.destinations.discordUrl);
  const [hook, setHook] = useState(draft.destinations.webhookUrl);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    Notifications.getPermissionsAsync().then((p) => setPush(p.status as typeof push));
  }, []);

  const store = async (key: 'discordUrl' | 'webhookUrl', value: string) => {
    if (value && !isHttps(value)) return setMsg('Use an https:// URL.');
    const destinations = { ...draft.destinations, [key]: value.trim() };
    const off = key === 'discordUrl' ? { discordEnabled: false } : { webhookEnabled: false };
    const fix = (rules: AlertRule[]) => (value ? rules : rules.map((r) => ({ ...r, ...off })));
    setDraft((d) => ({ ...d, destinations, rules: fix(d.rules) }));
    await save({ ...state, destinations, rules: fix(state.rules) });
    setMsg(null);
    toast(value ? 'Destination saved.' : 'Destination removed.');
  };

  const test = async (kind: 'discord' | 'webhook') => {
    const url = kind === 'discord' ? discord : hook;
    if (!isHttps(url)) return setMsg('Use an https:// URL.');
    const rule = { ...newRule(tf), id: 'test' };
    const sig: Signal = { timestamp: Date.now(), side: 'buy', price: lastPrice ?? 0 };
    setBusy(kind);
    try {
      await (kind === 'discord' ? sendDiscord(url, rule, sig, 'test') : sendWebhook(url, rule, sig, 'test'));
      setMsg('Test sent. Check your channel.');
    } catch (e) {
      setMsg(`Test failed: ${String((e as Error).message ?? e)}.`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={onBack} accessibilityRole="button" style={s.back}>
        <ChevronLeft size={16} color={colors.muted2} />
        <Text style={s.backText}>Alert manager</Text>
      </Pressable>

      <SectionLabel first>Push notifications</SectionLabel>
      <View style={field.card}>
        <Text style={field.help}>
          {push === 'granted' ? 'Alerts show on this phone, confirmed.' : 'Alerts show on this phone once you allow notifications.'}
        </Text>
        {push !== 'granted' ? (
          <Button
            label="Allow notifications"
            onPress={async () => setPush((await ensurePushPermission()) ? 'granted' : 'denied')}
          />
        ) : null}
      </View>

      <SectionLabel>Destinations</SectionLabel>
      <Text style={field.help}>
        Every matching signal posts here with no daily cap. Add a destination below, then turn on Discord or Webhook per rule.
      </Text>

      <View style={field.card}>
        <Text style={field.label}>Discord webhook URL</Text>
        <TextInput
          value={discord}
          onChangeText={setDiscord}
          placeholder="https://discord.com/api/webhooks/…"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={field.input}
        />
        <Text style={field.help}>
          Open channel settings, then Integrations. Choose Webhooks, then New Webhook. Pick the channel, then Copy Webhook URL.
          Paste it here and save, then use Send test.
        </Text>
        <View style={s.footerRow}>
          <Button label="Send test" variant="secondary" onPress={() => test('discord')} disabled={!discord || busy !== null} style={{ flex: 1 }} />
          <Button label={discord ? 'Save' : 'Remove'} onPress={() => store('discordUrl', discord)} disabled={discord === state.destinations.discordUrl} style={{ flex: 1 }} />
        </View>
      </View>

      <View style={field.card}>
        <Text style={field.label}>HTTPS webhook URL</Text>
        <TextInput
          value={hook}
          onChangeText={setHook}
          placeholder="https://example.com/hooks/gainzalgo"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={field.input}
        />
        <Text style={field.help}>Each signal is POSTed as JSON: event, instrument, timeframe, side, price, tp, sl, time, created_at.</Text>
        <View style={s.footerRow}>
          <Button label="Send test" variant="secondary" onPress={() => test('webhook')} disabled={!hook || busy !== null} style={{ flex: 1 }} />
          <Button label={hook ? 'Save' : 'Remove'} onPress={() => store('webhookUrl', hook)} disabled={hook === state.destinations.webhookUrl} style={{ flex: 1 }} />
        </View>
      </View>
      {msg ? <Text style={s.info} accessibilityLiveRegion="polite">{msg}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  manager: { color: colors.text, fontFamily: font.semibold, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  ruleHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 15, letterSpacing: -0.2 },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: alpha(colors.accent, 0.15) },
  chipText: { color: colors.accent, fontFamily: font.medium, fontSize: 12 },
  unsaved: { color: colors.muted, fontFamily: font.regular, fontSize: 11 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { color: colors.text, fontFamily: font.regular, fontSize: 14 },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  linkRow: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
  link: { color: colors.accent, fontFamily: font.medium, fontSize: 14, textDecorationLine: 'underline' },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 8, borderTopWidth: 1, borderTopColor: colors.border },
  footerRow: { flexDirection: 'row', gap: 8 },
  error: { color: colors.down, fontFamily: font.medium, fontSize: 12 },
  info: { color: colors.muted2, fontFamily: font.medium, fontSize: 12, paddingHorizontal: 4 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, alignSelf: 'flex-start' },
  backText: { color: colors.muted2, fontFamily: font.medium, fontSize: 13 },
});
