# GainzAlgo Charts (mobile demo)

A React Native CLI app for Android and iOS with three things from the gainzalgo.com chart page, built to match its current mobile view:

1. **One live chart**: BTC/USD by default, every timeframe from 1m to 12M. Tap the pair to switch to EUR/USD, gold (XAU/USD) or Apple (AAPL). No login.
2. **Replay**: pick a candle, then play the market forward from it.
3. **Alerts**: get an email, a Discord message, a webhook call or a push notification when a strategy prints a BUY or SELL.

**Download**: the [latest release](https://github.com/sultanranait/gainzalgo-mobile/releases/latest) has the Android `.apk` and the iOS `.ipa`. The `.ipa` is unsigned; see [Release builds](#release-builds) for installing it.

## Market data: Twelve Data

[Twelve Data](https://twelvedata.com) has a free plan with an API key and no card.

- **History**: REST `time_series` (1min to 1month). Timeframes the API lacks (2m, 3m, 10m, 3h, 3M, 6M, 12M) are built from smaller bars on the device.
- **Live**: WebSocket price stream (`wss://ws.twelvedata.com/v1/quotes/price`). Each tick updates the current candle, and a new candle opens on the bar boundary.
- **Gaps**: if the phone sleeps or loses its connection long enough to miss whole candles, the next tick reloads history, so the chart has no holes and alerts are never computed across one.
- **Venue**: Coinbase Pro, the same venue gainzalgo.com charts BTC/USD from, so prices line up with the site.
- **Pairs**: the free plan's WebSocket streams only a few trial symbols live and rejects ETH/USD and other crypto pairs. The pair picker offers the ones that stream: BTC/USD, EUR/USD, XAU/USD and AAPL. AAPL moves only during US market hours, and forex and gold pause at the weekend.

Twelve Data has no volume for BTC/USD, so the app has no volume pane. It has no 1-second bars either, so the site's 1s timeframe is left out.

## Run it

Requirements: Node 22+, a current Xcode with CocoaPods (iOS 15.1+), and the Android SDK with JDK 17 (Android 7.0+). See the React Native [environment setup](https://reactnative.dev/docs/set-up-your-environment) guide.

```bash
npm install
cp .env.example .env              # then add your keys, see below
(cd ios && pod install)           # iOS only, once
npm run ios                       # or: npm run android
```

### Adding the API key

1. Create a free account at twelvedata.com and copy your key from **Account → API Keys**.
2. Put it in `.env`:

   ```
   TWELVE_DATA_API_KEY=your_key_here
   ```

`.env` is gitignored, so no key is committed. `babel.config.js` inlines the key into the JavaScript bundle at build time, which means a release build carries the key inside the app. That is fine for a demo. A production app would call the provider through its own backend instead. After changing `.env`, restart Metro.

The free plan allows 8 history requests a minute and 800 a day. If the app hits the per-minute limit, for example after switching timeframes quickly, it waits and retries on its own.

### Email alerts (EmailJS)

The app has no server, so alert emails go out through [EmailJS](https://www.emailjs.com), a service built for sending email from client apps. Its free plan sends 200 emails a month, at most one a second (the app spaces them out). It sends through a mailbox you connect, so alerts arrive from that address.

1. Create a free account at emailjs.com.
2. **Email Services → Add New Service → Gmail** (or another provider) and connect the mailbox alerts should come from. On Google's consent screen, allow it to send email on your behalf. Copy the **Service ID**.
3. **Email Templates → Create New Template**:
   - **To Email**: `{{to_email}}`
   - **From Name**: `GainzAlgo Alerts`
   - **Subject**: `{{{subject}}}` (three braces, so the `/` in `BTC/USD` is not escaped)
   - **Content**: open the code editor and paste [`docs/email-template.html`](docs/email-template.html).

   Save and copy the **Template ID**.
4. **Account → General**: copy the **Public Key**.
5. **Account → Security → API Settings**: choose **Hybrid** and leave *Require Private Key for server-side requests* off, then **Save Changes**. EmailJS counts calls from a native app as server-side, and the default *Client-side* setting rejects them with "API access from server-side environments is disabled".
6. Add the three values to `.env`:

   ```
   EMAILJS_SERVICE_ID=service_...
   EMAILJS_TEMPLATE_ID=template_...
   EMAILJS_PUBLIC_KEY=...
   ```

These ids are public by design: they can only send this template. Without them the app still runs, and the Email card says email is not set up in this build.

### Release builds

Create `.env` first: the keys are built into the app.

```bash
cd android && ./gradlew assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk
```

iOS, unsigned (after `pod install`):

```bash
xcodebuild -workspace ios/GainzAlgoCharts.xcworkspace -scheme GainzAlgoCharts \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -archivePath build/GainzAlgoCharts.xcarchive archive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
mkdir -p build/Payload && cp -R build/GainzAlgoCharts.xcarchive/Products/Applications/GainzAlgoCharts.app build/Payload/
(cd build && zip -qr GainzAlgoCharts.ipa Payload)
```

The `.ipa` is unsigned. To install it on an iPhone, re-sign it with your own Apple ID or team, for example with Sideloadly, AltStore or `codesign`. To try it without a device, run `npm run ios` against a simulator.

### Tests

```bash
npm test
```

These cover replay timing and candle formation, timeframe resampling, live-tick folding, signal detection and alert delivery to every destination.

## How it's built

```
App.tsx                      screen: header, legend, chart, sheets
src/chart/web/bridge.js      runs inside the WebView: draws, reports taps and crosshair
src/chart/ChartView.tsx      WebView host + typed commands (setBars, updateBar, setSignals…)
src/data/                    pairs, Twelve Data client, shared price feed, timeframe math
src/replay/                  formation rules (pure, tested) + useReplay state machine
src/alerts/                  signal detection, rule storage, delivery
src/ui/                      header, legend, sheets, replay bar, alert manager
specs/                       Turbo Native Module spec for notifications
docs/email-template.html     the alert email, pasted into EmailJS
android/, ios/               native projects
```

- **React Native CLI, New Architecture.** Plain React Native 0.88 with Hermes, Fabric and Turbo Modules. Alert notifications come from a small native module: one TypeScript spec (`specs/NativeLocalNotifications.ts`), with Codegen bindings implemented in Kotlin (`LocalNotificationsModule.kt`) and Objective-C++ (`RCTNativeLocalNotifications.mm`). Inter ships with the app as native font assets.
- **Same chart engine as the site.** gainzalgo.com draws with [KLineChart](https://klinecharts.com) 10.0.2. The app uses the same version with the same colors, grid, crosshair, last-price label and countdown. The page is built into the app at install time (`scripts/build-chart-html.mjs`, with Inter embedded), so the chart needs no CDN.
- **The WebView only draws.** Data, replay state and alert evaluation live in React Native, mostly as pure functions with tests. All UI around the chart is native.
- **Design tokens** come from the site's `--calc-*` CSS variables (`src/theme.ts`). Sizes, radii and spacing were measured from the live mobile page at the same width.

### Replay

Replay follows the website's behavior:

- **Starting**: *Chart options → Replay from a bar*. A pill says "Click a candle to start replay from there". Tap a candle and the chart cuts to it.
- **Controls**: select a different bar, play/pause, step back, step forward, jump to real time, speed, update interval, bar counter, hide bar and exit.
- **Speed**: 0.1x to 10x. A new bar appears every 700 ms ÷ speed.
- **Update interval**: how each new candle forms.
  - *150ms, 350ms, 650ms, 1 tick*: an animated approximation.
  - *Real lower timeframe* (e.g. 1m inside a 15m candle): the candle is built from actual sub-bars, taking longer the more there are (1.1 s to 9 s). If there is no sub-bar data, it falls back to the approximation and the interval button shows a "~" mark.
- **During replay** live ticks are held back from the chart and the legend follows the replayed candle. As on the site, the countdown under the price keeps counting down the live candle.
- **One deliberate difference**: on the site the replay bar covers the bottom of the chart, including the logo and time axis. Here the chart ends above the bar so both stay visible.

### Alerts

On gainzalgo.com, alerts fire when a GainzAlgo indicator prints a BUY/SELL signal. The site sends them to email, Discord or a webhook, and so does the app.

The indicators are proprietary, so this demo uses a transparent stand-in strategy, **EMA 9/21 Cross**. It has the same shape: one BUY or SELL on a closed candle, with take-profit and stop-loss levels set 1.5 and 1 ATR away. Its signals are drawn as the site's BUY/SELL callouts with TP/SL, so you can see what triggers an alert.

The alert manager (*Chart options → Add alert*) has the site's three tabs:

- **This chart**: the alert for the charted pair. Pick a timeframe, which signals to act on (*Buy and Sell / Buy / Sell*) and where to send them: **Email**, **Discord**, **Webhook** (the site's three) and **Push**. Tapping a destination that isn't set up yet opens its form.
- **All alerts**: add an instrument, and edit each alert's timeframe, strategy, side and destinations. A counter shows "n / 20 instruments".
- **Destinations**:
  - *Email*: the address alerts go to, with *Send test email*. Sent with EmailJS (see [Email alerts](#email-alerts-emailjs)).
  - *Discord webhook*: posts a message to a Discord channel.
  - *Custom webhook*: pick it in the **Type** menu. Any HTTPS URL gets a JSON `POST` for each signal, using the site's field names.
  - *Push*: a notification on this phone.

  Each one has *Send test*, so you can see it work without waiting for a signal.

A custom webhook receives:

```json
{
  "event": "signal.created",
  "signal_id": "BTC/USD-1-1796826600000",
  "instrument": "BTC/USD",
  "symbol": "BTCUSD",
  "timeframe": "1m",
  "side": "buy",
  "price": 50910.32,
  "tp": 51419.42,
  "sl": 50401.22,
  "strategy": "EMA 9/21 Cross",
  "strategy_id": "ema-cross",
  "time": "9 Dec 2026, 14:30 UTC",
  "time_iso": "2026-12-09T14:30:00.000Z",
  "created_at": "2026-12-09T14:31:00.412Z"
}
```

*Send test* posts the same body with `"event": "test"`.

**Trying it**: open *Chart options → Add alert → Destinations*, add your email and a webhook URL (a free catcher such as webhook.site works), and press each *Send test*. For real signals, go to *This chart*, pick **1m**, turn on Email, Webhook and Discord, and press *Save*. EMA 9/21 crosses on 1m come roughly once an hour, and every destination that is on gets the same signal.

Changes stay in a draft until **Save**. "You have unsaved changes" offers *Discard*, and closing with unsaved changes asks first.

Limit: alerts are checked on the phone, so they fire while the app is open (foreground or recently backgrounded). Delivering with the app closed is what the website's backend does, and is out of scope for a client-only demo. Saving an alert says so.

### Not included

These are site features outside the brief: full instrument search (the picker lists the four pairs above), drawing tools, indicators menu, chart type and settings, screener, notes, layouts, sharing and account. The header keeps the site's *Home* pill, which opens gainzalgo.com.
