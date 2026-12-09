import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Info, Plug, Search } from 'lucide-react-native';
import Notifications from '../../specs/NativeLocalNotifications';
import { TIMEFRAMES, type Timeframe } from '../data/timeframes';
import { INSTRUMENTS } from '../data/instruments';
import type { Latest } from '../data/useMarket';
import { STRATEGY, type Signal } from '../alerts/signals';
import { ensurePushPermission, hasEmailSender, sendDiscord, sendEmail, sendPush, sendWebhook } from '../alerts/deliver';
import { SIDE_OPTIONS, alertTfLabel, hasDestination, isEmail, type AlertRule, type AlertState, type SideFilter } from '../alerts/types';
import { alpha, colors, font } from '../theme';
import { InstrumentLogo } from './Header';
import { Button, Confirm, Field, Link, Select, Tabs, Toggle } from './controls';
import { Sheet } from './Sheet';
import { Toast } from './Toast';

type Props = {
  open: boolean;
  onClose: () => void;
  tf: Timeframe;
  state: AlertState;
  save: (next: AlertState) => Promise<void>;
  toast: (msg: string) => void;
  toastMsg: string | null;
  latest: Latest;
  symbol: string; // the charted instrument
};

type Tab = 'chart' | 'all' | 'destinations';
type DestKind = 'email' | 'discord' | 'webhook';
type GoTo = (t: Tab, focus?: DestKind) => void;
const TABS: { value: Tab; label: string }[] = [
  { value: 'chart', label: 'This chart' },
  { value: 'all', label: 'All alerts' },
  { value: 'destinations', label: 'Destinations' },
];
const MAX_INSTRUMENTS = 20;
const TF_OPTIONS = TIMEFRAMES.map((t) => ({ value: t.id, label: alertTfLabel(t) }));
const STRATEGY_OPTIONS = [{ value: STRATEGY.id, label: STRATEGY.label }];

const newRule = (instrument: string, timeframe: string): AlertRule => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  instrument,
  timeframe,
  strategyId: STRATEGY.id,
  side: 'both',
  emailEnabled: false,
  discordEnabled: false,
  webhookEnabled: false,
  pushEnabled: false,
});

const isHttps = (u: string) => /^https:\/\/\S+$/i.test(u.trim());
const isDiscordWebhook = (u: string) => /^https:\/\/([\w-]+\.)?discord(app)?\.com\/api\/webhooks\//i.test(u.trim());

// The site's alert manager: "This chart" edits this instrument's rule, "All alerts" lists every
// instrument's rule, "Destinations" holds where alerts go. Edits stay in a draft until Save.
export function AlertSheet({ open, onClose, tf, state, save, toast, toastMsg, latest, symbol }: Props) {
  const [draft, setDraft] = useState(state);
  const [tab, setTab] = useState<Tab>('chart');
  const [destFocus, setDestFocus] = useState<DestKind | undefined>();
  const goTo: GoTo = (t, focus) => {
    setDestFocus(focus);
    setTab(t);
  };
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(state);
      setTab('chart');
      setError(null);
    }
  }, [open]);

  // Destinations save on their own. Keep them current in the draft, and switch a removed one off in
  // the draft's rules too, as remove() did in the saved ones.
  useEffect(() => {
    const dest = state.destinations;
    setDraft((d) => ({
      destinations: dest,
      rules: d.rules.map((r) => ({
        ...r,
        emailEnabled: r.emailEnabled && !!dest.email,
        discordEnabled: r.discordEnabled && !!dest.discordUrl,
        webhookEnabled: r.webhookEnabled && !!dest.webhookUrl,
      })),
    }));
  }, [state.destinations]);

  const dirty = JSON.stringify(draft.rules) !== JSON.stringify(state.rules);
  const close = () => (dirty ? setConfirmDiscard(true) : onClose());

  const upsert = (instrument: string, patch: Partial<AlertRule>) =>
    setDraft((d) => {
      const existing = d.rules.find((r) => r.instrument === instrument);
      const rules = existing
        ? d.rules.map((r) => (r === existing ? { ...r, ...patch } : r))
        : [...d.rules, { ...newRule(instrument, tf.id), ...patch }];
      return { ...d, rules };
    });

  const onSave = async () => {
    if (draft.rules.some((r) => !hasDestination(r, draft.destinations))) return setError('Turn on at least one destination first.');
    if (draft.rules.some((r) => r.pushEnabled) && !(await ensurePushPermission()))
      return setError('Allow notifications for this app to use Push.');
    setError(null);
    try {
      await save(draft);
      toast('Alert saved. It runs while the app is open.');
    } catch (e) {
      setError(`Could not save: ${String((e as Error).message ?? e)}.`);
    }
  };

  const discard = () => {
    setDraft(state);
    setError(null);
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      closeButton
      fullHeight
      title={`Alert: ${STRATEGY.label} on ${symbol}`}
      overlay={<Toast msg={toastMsg} />}
    >
      <View style={s.stack}>
        <Tabs value={tab} options={TABS} onChange={(t) => goTo(t)} label="Alert manager" />
        {tab === 'chart' ? (
          <ThisChart
            rule={draft.rules.find((r) => r.instrument === symbol)}
            tf={tf}
            destinations={draft.destinations}
            onChange={(p) => upsert(symbol, p)}
            goTo={goTo}
          />
        ) : null}
        {tab === 'all' ? (
          <AllAlerts
            rules={draft.rules}
            destinations={draft.destinations}
            onAdd={(instrument) => upsert(instrument, {})}
            onChange={upsert}
            onRemove={(id) => setDraft((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== id) }))}
            onSave={onSave}
            goTo={goTo}
          />
        ) : null}
        {tab === 'destinations' ? (
          <Destinations state={state} save={save} toast={toast} latest={latest} tf={tf} symbol={symbol} focus={destFocus} />
        ) : null}
        {tab === 'chart' && dirty ? (
          <View style={s.saveRow}>
            <Button label="Save" onPress={onSave} />
          </View>
        ) : null}
        {error ? (
          <Text style={s.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {dirty && tab !== 'destinations' ? (
          <View style={s.unsaved}>
            <Text style={s.unsavedText}>You have unsaved changes.</Text>
            <Pressable onPress={discard} accessibilityRole="button" style={s.discard}>
              <Text style={s.discardText}>Discard</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      <Confirm
        open={confirmDiscard}
        title="Discard unsaved changes?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setConfirmDiscard(false);
          discard();
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </Sheet>
  );
}

type Dest = AlertState['destinations'];
const DEST_KEY = { email: 'email', discord: 'discordUrl', webhook: 'webhookUrl' } as const;
const ENABLED = { email: 'emailEnabled', discord: 'discordEnabled', webhook: 'webhookEnabled' } as const;
const LABEL = { email: 'Email', discord: 'Discord', webhook: 'Webhook' };

function SendTo({ rule, destinations, onChange, goTo, small }: {
  rule: AlertRule | undefined; destinations: Dest; onChange: (p: Partial<AlertRule>) => void; goTo: GoTo; small?: boolean;
}) {
  // A destination that isn't set up yet opens its form in Destinations instead of switching on.
  const toggle = (kind: DestKind) => {
    const key = ENABLED[kind];
    const ready = !!destinations[DEST_KEY[kind]];
    return <Toggle label={LABEL[kind]} on={!!rule?.[key]} onPress={() => (ready ? onChange({ [key]: !rule?.[key] }) : goTo('destinations', kind))} disabled={!ready} />;
  };
  const row = (
    <View style={s.toggles}>
      {toggle('email')}
      {toggle('discord')}
      {toggle('webhook')}
      <Toggle label="Push" on={!!rule?.pushEnabled} onPress={() => onChange({ pushEnabled: !rule?.pushEnabled })} />
    </View>
  );
  if (small) return row;
  return (
    <Field label="Send to">
      <View style={{ gap: 10 }}>
        {row}
        {!destinations.email && !destinations.discordUrl && !destinations.webhookUrl ? <Link label="Set up where alerts go" onPress={() => goTo('destinations')} /> : null}
      </View>
    </Field>
  );
}

function ThisChart({ rule, tf, destinations, onChange, goTo }: {
  rule: AlertRule | undefined; tf: Timeframe; destinations: Dest; onChange: (p: Partial<AlertRule>) => void; goTo: GoTo;
}) {
  return (
    <>
      <Field label="Timeframe">
        <Select value={rule?.timeframe ?? tf.id} options={TF_OPTIONS} onChange={(timeframe) => onChange({ timeframe })} label="Timeframe" />
      </Field>
      <Field label="Signals">
        <Tabs<SideFilter> value={rule?.side ?? 'both'} options={SIDE_OPTIONS} onChange={(side) => onChange({ side })} label="Signals" />
      </Field>
      <SendTo rule={rule} destinations={destinations} onChange={onChange} goTo={goTo} />
      <Link label="Manage alerts" onPress={() => goTo('all')} center />
    </>
  );
}

function AllAlerts({ rules, destinations, onAdd, onChange, onRemove, onSave, goTo }: {
  rules: AlertRule[]; destinations: Dest; onAdd: (instrument: string) => void;
  onChange: (instrument: string, p: Partial<AlertRule>) => void; onRemove: (id: string) => void;
  onSave: () => void; goTo: GoTo;
}) {
  const [query, setQuery] = useState('');
  const queryInput = useRef<ComponentRef<typeof TextInput>>(null);
  const q = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const results = q ? INSTRUMENTS.filter((i) => (i.symbol + i.name).toUpperCase().replace(/[^A-Z0-9]/g, '').includes(q)) : [];
  return (
    <>
      <Field label="Add instrument">
        <View style={s.search}>
          <Search size={14} color={colors.muted} />
          <TextInput
            // Uncontrolled: live ticks re-render this sheet, and a controlled input can drop fast keystrokes.
            ref={queryInput}
            onChangeText={setQuery}
            placeholder="Type a symbol, e.g. BTC"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            style={s.searchInput}
            accessibilityLabel="Add instrument"
          />
        </View>
      </Field>
      {results.length ? (
        <View style={s.results}>
          {results.map((i) => (
            <Pressable
              key={i.symbol}
              onPress={() => {
                onAdd(i.symbol);
                setQuery('');
                queryInput.current?.clear();
              }}
              accessibilityRole="button"
              style={s.result}
            >
              <View style={s.logo}>
                <InstrumentLogo symbol={i.symbol} size={24} />
              </View>
              <Text style={s.resultSymbol}>{i.symbol}</Text>
              <Text style={s.resultType}>{i.type}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {rules.length === 0 ? (
        <Text style={s.help}>No alerts yet. Add an instrument above, then save.</Text>
      ) : (
        rules.map((r) => (
          <View key={r.id} style={s.card}>
            <View style={s.cardHead}>
              <View style={s.logo}>
                <InstrumentLogo symbol={r.instrument} size={24} />
              </View>
              <Text style={s.cardSymbol}>{r.instrument}</Text>
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => onRemove(r.id)} accessibilityRole="button" accessibilityLabel={`Remove ${r.instrument}`} style={s.remove}>
                <Text style={s.removeText}>Remove</Text>
              </Pressable>
            </View>
            <Field label="Timeframe" small>
              <Select size="sm" value={r.timeframe} options={TF_OPTIONS} onChange={(timeframe) => onChange(r.instrument, { timeframe })} label="Timeframe" />
            </Field>
            <Field label="Strategy" small>
              <Select size="sm" value={r.strategyId} options={STRATEGY_OPTIONS} onChange={(strategyId) => onChange(r.instrument, { strategyId })} label="Strategy" />
            </Field>
            <Field label="Side" small>
              <Select<SideFilter> size="sm" value={r.side} options={SIDE_OPTIONS} onChange={(side) => onChange(r.instrument, { side })} label="Side" />
            </Field>
            <SendTo rule={r} destinations={destinations} onChange={(p) => onChange(r.instrument, p)} goTo={goTo} small />
          </View>
        ))
      )}
      <View style={s.footRow}>
        <Text style={s.count}>
          {rules.length} / {MAX_INSTRUMENTS} instruments
        </Text>
        {/* Always bright, like the site's; saving with no changes just confirms. */}
        <Button label="Save" onPress={onSave} />
      </View>
    </>
  );
}

function Destinations({ state, save, toast, latest, tf, symbol, focus }: {
  state: AlertState; save: (s: AlertState) => Promise<void>; toast: (m: string) => void; latest: Latest; tf: Timeframe;
  symbol: string; focus?: DestKind;
}) {
  const dest = state.destinations;
  const [push, setPush] = useState<string>('undetermined');
  // Open on the form the user came for, else on the webhook type that isn't set up yet.
  const [type, setType] = useState<'discord' | 'webhook'>(
    focus === 'webhook' || (focus !== 'discord' && dest.discordUrl && !dest.webhookUrl) ? 'webhook' : 'discord',
  );
  const [url, setUrl] = useState('');
  const urlInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  // A result shows under the section it belongs to, so it is on screen next to the button pressed.
  const [msg, setMsgAt] = useState<{ at: DestKind | 'push'; text: string } | null>(null);
  const setMsg = (text: string | null, at: DestKind | 'push' = type) => setMsgAt(text ? { at, text } : null);
  const note = (...at: (DestKind | 'push')[]) =>
    msg && at.includes(msg.at) ? (
      <Text style={s.p} accessibilityLiveRegion="polite">
        {msg.text}
      </Text>
    ) : null;
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    Notifications.getStatus().then(setPush);
  }, []);

  const add = async () => {
    if (!isHttps(url)) return setMsg('Use an https:// URL.');
    if (type === 'discord' && !isDiscordWebhook(url))
      return setMsg('That is not a Discord webhook URL. For any other URL, choose Custom webhook.');
    await save({ ...state, destinations: { ...dest, [DEST_KEY[type]]: url.trim() } });
    setUrl('');
    urlInput.current?.clear();
    setMsg(null);
    toast('Destination added.');
    const other = type === 'discord' ? 'webhook' : 'discord';
    if (!dest[DEST_KEY[other]]) setType(other);
  };

  const saveEmail = async () => {
    if (!isEmail(email)) return setMsg('Enter a valid email address.', 'email');
    await save({ ...state, destinations: { ...dest, email: email.trim() } });
    setEmail('');
    emailInput.current?.clear();
    setMsg(null);
    toast('Alert email saved.');
  };

  const remove = async (t: DestKind) => {
    await save({
      rules: state.rules.map((r) => ({ ...r, [ENABLED[t]]: false })),
      destinations: { ...dest, [DEST_KEY[t]]: '' },
    });
    setMsg(null); // a test result for a removed destination no longer applies
    toast(t === 'email' ? 'Alert email removed.' : 'Destination removed.');
  };

  const test = async (t: DestKind | 'push') => {
    const rule = { ...newRule(symbol, tf.id), id: 'test' };
    const price = latest.get()?.close ?? 0;
    const sig: Signal = { timestamp: Date.now(), side: 'buy', price, tp: price * 1.01, sl: price * 0.99 };
    setBusy(t);
    try {
      if (t === 'push') await sendPush(rule, sig, 'test');
      else if (t === 'email') await sendEmail(dest.email, rule, sig, 'test');
      else if (t === 'discord') await sendDiscord(dest.discordUrl, rule, sig, 'test');
      else await sendWebhook(dest.webhookUrl, rule, sig, 'test');
      setMsg(
        t === 'push' ? 'Test notification sent.'
          : t === 'email' ? `Test email sent to ${dest.email}.`
          : t === 'discord' ? 'Test sent. Check your Discord channel.'
          : 'Test sent. Check your webhook endpoint.',
        t,
      );
    } catch (e) {
      const why = String((e as Error).message ?? e);
      setMsg(`Test failed: ${why}${/[.!?]$/.test(why) ? '' : '.'}`, t);
    } finally {
      setBusy(null);
    }
  };

  const list = (['discord', 'webhook'] as const).filter((t) => dest[DEST_KEY[t]]);

  return (
    <View style={s.destCard}>
      <View style={{ gap: 4 }}>
        <Text style={s.h2} accessibilityRole="header">
          Discord and webhook destinations
        </Text>
        <Text style={s.p}>
          Every matching signal posts here with no daily cap. Add a destination below, then turn on Discord or Webhook per rule above.
        </Text>
      </View>

      <View style={s.inner}>
        <View style={s.innerHead}>
          <Text style={s.innerTitle}>Email</Text>
          <InfoDot />
        </View>
        {!hasEmailSender() ? (
          <Text style={s.p}>Email is not set up in this build: add the EmailJS ids to .env (see README).</Text>
        ) : (
          <>
            {dest.email ? (
              <>
                <View style={s.emailRow}>
                  <Text style={[s.p, { flex: 1 }]} numberOfLines={2}>
                    Alerts go to <Text style={s.emailAddr}>{dest.email}</Text>
                  </Text>
                  <Pressable onPress={() => remove('email')} accessibilityRole="button" accessibilityLabel="Remove alert email" style={s.remove}>
                    <Text style={s.removeText}>Remove</Text>
                  </Pressable>
                </View>
                <Button label={busy === 'email' ? 'Sending…' : 'Send test email'} variant="light" onPress={() => test('email')} disabled={busy !== null} />
              </>
            ) : (
              <Text style={s.p}>Add the address alerts should go to, then turn on Email per rule above.</Text>
            )}
            <Field label={dest.email ? 'Change alert email' : 'Alert email'}>
              <TextInput
                ref={emailInput} // uncontrolled, like the search field
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                autoFocus={focus === 'email'}
                style={s.input}
                accessibilityLabel={dest.email ? 'Change alert email' : 'Alert email'}
              />
            </Field>
            <Button label="Save email" variant="outline" onPress={saveEmail} disabled={!isEmail(email)} />
          </>
        )}
        {note('email')}
      </View>

      <Field label="Type">
        <Select
          size="lg"
          value={type}
          options={[
            { value: 'discord', label: 'Discord webhook' },
            { value: 'webhook', label: 'Custom webhook' },
          ]}
          onChange={setType}
          label="Type"
        />
      </Field>
      <Field label={type === 'discord' ? 'Discord webhook URL' : 'HTTPS webhook URL'} extra={<InfoDot />}>
        <TextInput
          ref={urlInput} // uncontrolled, like the search field
          onChangeText={setUrl}
          placeholder={type === 'discord' ? 'https://discord.com/api/webhooks/...' : 'https://example.com/hooks/gainzalgo'}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          autoFocus={focus === 'discord' || focus === 'webhook'}
          style={s.input}
          accessibilityLabel={type === 'discord' ? 'Discord webhook URL' : 'HTTPS webhook URL'}
        />
      </Field>
      {type === 'webhook' ? (
        <Text style={s.help}>Each signal is sent as a JSON POST: event, instrument, timeframe, side, price, tp, sl, time.</Text>
      ) : null}
      <Button label="Add" icon={Plug} size="lg" onPress={add} disabled={!isHttps(url)} />
      {list.length === 0 ? (
        <Text style={s.help}>No destinations yet. Discord and webhook alerts need one before they can send.</Text>
      ) : (
        list.map((t) => (
          <View key={t} style={s.destRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.destType}>{t === 'discord' ? 'Discord webhook' : 'Custom webhook'}</Text>
              <Text style={s.destUrl} numberOfLines={1}>
                {dest[DEST_KEY[t]]}
              </Text>
            </View>
            <Pressable onPress={() => test(t)} disabled={busy !== null} accessibilityRole="button" style={s.remove}>
              <Text style={s.removeText}>{busy === t ? 'Sending…' : 'Send test'}</Text>
            </Pressable>
            <Pressable onPress={() => remove(t)} accessibilityRole="button" style={s.remove}>
              <Text style={s.removeText}>Remove</Text>
            </Pressable>
          </View>
        ))
      )}
      {note('discord', 'webhook')}

      <View style={s.inner}>
        <View style={s.innerHead}>
          <Text style={s.innerTitle}>Push</Text>
          <InfoDot />
        </View>
        <Text style={s.p}>
          {push === 'granted' ? 'Alerts also arrive as notifications on this phone.' : 'Allow notifications to get alerts on this phone too.'}
        </Text>
        <View style={s.pushRow}>
          <Button
            label={push === 'granted' ? 'Notifications allowed' : 'Allow notifications'}
            variant="light"
            disabled={push === 'granted'}
            onPress={async () => setPush((await ensurePushPermission()) ? 'granted' : 'denied')}
            style={{ alignSelf: 'flex-start' }}
          />
          {push === 'granted' ? (
            <Pressable onPress={() => test('push')} disabled={busy !== null} accessibilityRole="button" style={s.remove}>
              <Text style={s.removeText}>{busy === 'push' ? 'Sending…' : 'Send test'}</Text>
            </Pressable>
          ) : null}
        </View>
        {note('push')}
      </View>
    </View>
  );
}

function InfoDot() {
  return (
    <View style={s.info} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Info size={12} color="#5df36a" />
    </View>
  );
}

const GRAY = '#8f8f8f';

const s = StyleSheet.create({
  pushRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emailAddr: { color: colors.text, fontFamily: font.medium },
  stack: { gap: 12 },
  toggles: { flexDirection: 'row', gap: 6 },
  help: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  error: { color: colors.down, fontFamily: font.medium, fontSize: 12 },
  saveRow: { alignItems: 'flex-end' },
  unsaved: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  unsavedText: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 11 },
  discard: { paddingHorizontal: 8, paddingVertical: 4 },
  discardText: { color: colors.muted, fontFamily: font.semibold, fontSize: 11 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  searchInput: { flex: 1, height: 44, color: colors.text, fontFamily: font.regular, fontSize: 16 },
  results: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 10 },
  resultSymbol: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 12 },
  resultType: { color: colors.muted, fontFamily: font.regular, fontSize: 11 },
  logo: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bg },
  card: { gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardSymbol: { color: colors.text, fontFamily: font.semibold, fontSize: 12 },
  remove: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  removeText: { color: colors.muted, fontFamily: font.semibold, fontSize: 11 },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: colors.muted, fontFamily: font.regular, fontSize: 11 },
  destCard: { gap: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#24252b', backgroundColor: 'rgba(28,28,34,0.4)' },
  h2: { color: '#ffffff', fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  p: { color: GRAY, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  inner: { gap: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#24252b', backgroundColor: alpha(colors.bg, 0.6) },
  innerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  innerTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  info: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: '#24252b', alignItems: 'center', justifyContent: 'center' },
  input: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#60616b',
    backgroundColor: '#0b0c10',
    color: colors.text,
    fontFamily: font.medium,
    fontSize: 16,
    paddingHorizontal: 12,
  },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  destType: { color: colors.text, fontFamily: font.semibold, fontSize: 12 },
  destUrl: { color: colors.muted, fontFamily: font.regular, fontSize: 11 },
});
