/* global klinecharts, ReactNativeWebView */
// Runs inside the chart WebView. React Native owns the data; this file only draws it.
// RN -> web: window.__cmd({ t, ... });  web -> RN: post({ t, ... }).
(function () {
  var UP = '#2ee6a8';
  var DOWN = '#ff4d6d';
  var GRID = '#2a2e39';
  var AXIS = '#1e1e28';
  var TICK_TEXT = '#9ca3af';
  var CROSS = '#758696';
  var FONT = 'Inter';
  var MONO = 'ui-monospace, Menlo, monospace';

  var chart = null;
  var bars = [];
  var periodMs = 60000;
  var liveCallback = null;
  var selecting = false;
  var countdownOn = true;
  var keepRange = null;
  var signals = {}; // timestamp -> 'buy' | 'sell'

  // BUY under the candle's low, SELL over its high, like the GainzAlgo signal tiles.
  function drawSignals(p) {
    var ctx = p.ctx;
    var list = p.chart.getDataList();
    var range = p.chart.getVisibleRange();
    ctx.save();
    ctx.font = '700 10px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = Math.max(0, range.from); i < Math.min(list.length, range.to); i++) {
      var side = signals[list[i].timestamp];
      if (!side) continue;
      var buy = side === 'buy';
      var x = p.xAxis.convertToPixel(i);
      var yEdge = p.yAxis.convertToPixel(buy ? list[i].low : list[i].high);
      var w = buy ? 28 : 30, h = 16, gap = 10;
      var boxY = buy ? yEdge + gap : yEdge - gap - h;
      ctx.strokeStyle = buy ? UP : DOWN;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, buy ? yEdge + 2 : yEdge - 2);
      ctx.lineTo(x, buy ? boxY : boxY + h);
      ctx.stroke();
      ctx.fillStyle = buy ? UP : DOWN;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - w / 2, boxY, w, h, 3); else ctx.rect(x - w / 2, boxY, w, h);
      ctx.fill();
      ctx.fillStyle = buy ? '#0a0a0d' : '#ffffff';
      ctx.fillText(buy ? 'BUY' : 'SELL', x, boxY + h / 2 + 0.5);
    }
    ctx.restore();
    return true;
  }

  function post(msg) {
    if (window.ReactNativeWebView) ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function countdown(last) {
    if (!countdownOn || !last) return '';
    var left = Math.max(0, Math.floor((last.timestamp + periodMs - Date.now()) / 1000));
    var h = Math.floor(left / 3600);
    var m = Math.floor((left % 3600) / 60);
    var s = left % 60;
    if (h >= 24) return Math.floor(h / 24) + 'd ' + pad(h % 24) + 'h';
    return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }

  function styles() {
    var axis = {
      axisLine: { color: AXIS },
      tickLine: { color: AXIS },
      tickText: { color: TICK_TEXT, family: FONT, size: 11 },
    };
    return {
      grid: {
        horizontal: { color: GRID, style: 'solid' },
        vertical: { color: GRID, style: 'solid' },
      },
      candle: {
        type: 'candle_solid',
        bar: {
          compareRule: 'current_open',
          upColor: UP, downColor: DOWN, noChangeColor: UP,
          upBorderColor: UP, downBorderColor: DOWN, noChangeBorderColor: UP,
          upWickColor: UP, downWickColor: DOWN, noChangeWickColor: UP,
        },
        priceMark: {
          high: { show: false },
          low: { show: false },
          last: {
            show: true,
            compareRule: 'current_open',
            upColor: UP, downColor: DOWN, noChangeColor: UP,
            line: { show: true, style: 'dashed', size: 1, dashedValue: [4, 4] },
            text: {
              show: true, color: '#0a0a0d', family: FONT, size: 12, weight: 500,
              paddingLeft: 4, paddingRight: 4, paddingTop: 3, paddingBottom: 2, borderRadius: 2,
            },
            extendTexts: [{
              show: countdownOn, position: 'below_price', updateInterval: 1000,
              color: '#0a0a0d', family: MONO, size: 11, weight: 400,
              paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 3, borderRadius: 2,
              style: 'fill', borderStyle: 'solid', borderSize: 0, borderDashedValue: [2, 2], borderColor: 'transparent',
            }],
          },
        },
        tooltip: { showRule: 'none' },
      },
      indicator: { tooltip: { showRule: 'none' }, lastValueMark: { show: false } },
      xAxis: axis,
      yAxis: axis,
      separator: { color: AXIS },
      crosshair: {
        horizontal: { line: { style: 'dashed', color: CROSS }, text: { backgroundColor: GRID, color: '#ffffff', family: FONT } },
        vertical: { line: { style: 'dashed', color: CROSS }, text: { backgroundColor: GRID, color: '#ffffff', family: FONT } },
      },
    };
  }

  function applyKeepRange() {
    if (!keepRange) return;
    var to = Math.min(keepRange.to, bars.length - 1);
    keepRange = null;
    try { chart.scrollToDataIndex(to); } catch (e) { /* range not ready */ }
  }

  function init(opts) {
    periodMs = opts.periodMs;
    chart = klinecharts.init('chart', {
      styles: styles(),
      timezone: opts.timezone || 'UTC',
      thousandsSeparator: { sign: '' },
      formatter: {
        formatExtendText: function (p) { return countdown(p.data); },
      },
    });
    klinecharts.registerIndicator({
      name: 'GA_SIGNALS',
      calc: function (list) { return list.map(function () { return {}; }); },
      draw: drawSignals,
    });
    chart.createIndicator({ name: 'GA_SIGNALS', paneId: 'candle_pane' }, true);
    chart.setSymbol({ ticker: opts.ticker, pricePrecision: opts.pricePrecision, volumePrecision: 0 });
    chart.setPeriod(opts.period);
    chart.setOffsetRightDistance(8 * 10);
    chart.setDataLoader({
      getBars: function (p) {
        p.callback(p.type === 'init' ? bars.slice() : [], false);
        if (p.type === 'init') setTimeout(applyKeepRange, 0);
      },
      subscribeBar: function (p) { liveCallback = p.callback; },
      unsubscribeBar: function () { liveCallback = null; },
    });
    chart.subscribeAction('onCrosshairChange', function (c) {
      post({ t: 'cross', bar: c && c.kLineData ? c.kLineData : null });
    });
    var el = document.getElementById('chart');
    var start = null;
    el.addEventListener('touchstart', function (e) {
      var p = e.touches[0];
      start = { x: p.clientX, y: p.clientY, at: Date.now() };
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (!selecting || !start) return;
      var p = e.changedTouches[0];
      var moved = Math.abs(p.clientX - start.x) + Math.abs(p.clientY - start.y);
      if (moved > 12 || Date.now() - start.at > 600) return; // a drag, not a tap
      pick(p.clientX, p.clientY);
    });
    el.addEventListener('click', function (e) {
      if (selecting && !('ontouchstart' in window)) pick(e.clientX, e.clientY);
    });
    window.addEventListener('resize', function () { chart.resize(); });
    post({ t: 'ready' });
  }

  function pick(x, y) {
    var rect = document.getElementById('chart').getBoundingClientRect();
    var pt = chart.convertFromPixel([{ x: x - rect.left, y: y - rect.top }], { paneId: 'candle_pane' });
    var p = Array.isArray(pt) ? pt[0] : pt;
    if (!p || typeof p.dataIndex !== 'number') return;
    var index = Math.max(0, Math.min(bars.length - 1, p.dataIndex));
    post({ t: 'pick', index: index });
  }

  var handlers = {
    init: init,
    // Replace every bar. keep: keep the visible range (replay steps) instead of jumping to the end.
    data: function (m) {
      bars = m.bars;
      if (m.periodMs) periodMs = m.periodMs;
      if (m.period) chart.setPeriod(m.period);
      keepRange = m.keep ? chart.getVisibleRange() : null;
      chart.resetData();
    },
    // Update the last bar, or append when the timestamp is newer.
    bar: function (m) {
      var last = bars[bars.length - 1];
      if (last && last.timestamp === m.bar.timestamp) bars[bars.length - 1] = m.bar;
      else bars.push(m.bar);
      if (liveCallback) liveCallback(m.bar);
    },
    selecting: function (m) {
      selecting = m.on;
      document.body.classList.toggle('selecting', m.on);
    },
    signals: function (m) {
      signals = {};
      m.list.forEach(function (sg) { signals[sg.timestamp] = sg.side; });
      chart.resize(); // cheapest public call that repaints every pane
    },
    countdown: function (m) {
      countdownOn = m.on;
      chart.setStyles(styles()); // arrays are replaced on merge, so resend the full style
    },
  };

  window.__cmd = function (m) {
    var h = handlers[m.t];
    if (!h) return;
    if (m.t !== 'init' && !chart) return;
    try { h(m); } catch (e) { post({ t: 'error', message: String(e && e.message) }); }
  };

  function boot() {
    post({ t: 'loaded' });
  }
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('11px Inter'), document.fonts.load('500 12px Inter')]).then(boot, boot);
  } else {
    boot();
  }
})();
