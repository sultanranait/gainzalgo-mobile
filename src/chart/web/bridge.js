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
  var replayCloseAt = 0; // while replaying: when the live candle closes (the site keeps its countdown running)
  var keepRange = null;
  var signals = {}; // timestamp -> { side, tp, sl }

  // Signal callouts like GainzAlgo's: SELL above the high pointing down, BUY under the low pointing up,
  // with take-profit and stop-loss lines.
  var BUY_BG = '#1bff29';
  var SELL_BG = '#ff0000';
  var precision = 2; // the instrument's price decimals
  function fmt(n) { return n.toLocaleString('en-US', { minimumFractionDigits: precision, maximumFractionDigits: precision, useGrouping: false }); }
  function drawSignals(p) {
    var ctx = p.ctx;
    var list = p.chart.getDataList();
    var range = p.chart.getVisibleRange();
    var padX = 10, padY = 5, gap = 3, arrow = 8, radius = 7, offset = 6;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var i = Math.max(0, range.from); i < Math.min(list.length, range.to); i++) {
      var sg = signals[list[i].timestamp];
      if (!sg) continue;
      var buy = sg.side === 'buy';
      var lines = [buy ? 'BUY' : 'SELL', 'TP: ' + fmt(sg.tp), 'SL: ' + fmt(sg.sl)];
      ctx.font = '700 13px Inter';
      var w = ctx.measureText(lines[0]).width;
      ctx.font = '400 10px Inter';
      w = Math.max(w, ctx.measureText(lines[1]).width, ctx.measureText(lines[2]).width) + padX * 2;
      var h = padY * 2 + 13 + gap + 10 + gap + 10;
      var x = p.xAxis.convertToPixel(i);
      var tip = p.yAxis.convertToPixel(buy ? list[i].low : list[i].high) + (buy ? offset : -offset);
      var top = buy ? tip + arrow : tip - arrow - h;
      ctx.fillStyle = buy ? BUY_BG : SELL_BG;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - w / 2, top, w, h, radius); else ctx.rect(x - w / 2, top, w, h);
      ctx.fill();
      ctx.beginPath();
      if (buy) { ctx.moveTo(x - arrow, top + 0.5); ctx.lineTo(x, tip); ctx.lineTo(x + arrow, top + 0.5); }
      else { ctx.moveTo(x - arrow, top + h - 0.5); ctx.lineTo(x, tip); ctx.lineTo(x + arrow, top + h - 0.5); }
      ctx.fill();
      ctx.fillStyle = buy ? '#0a0a0d' : '#ffffff';
      ctx.font = '700 13px Inter';
      ctx.fillText(lines[0], x, top + padY);
      ctx.font = '400 10px Inter';
      ctx.fillText(lines[1], x, top + padY + 13 + gap);
      ctx.fillText(lines[2], x, top + padY + 13 + gap + 10 + gap);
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
    if (!last) return '';
    var now = Date.now();
    var closeAt = last.timestamp + periodMs;
    if (replayCloseAt) {
      while (replayCloseAt <= now) replayCloseAt += periodMs; // live candles keep closing during a replay
      closeAt = replayCloseAt;
    }
    var left = Math.max(0, Math.floor((closeAt - now) / 1000));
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
              show: true, position: 'below_price', updateInterval: 1000,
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
    precision = opts.pricePrecision;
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
    chart.subscribeAction('onCrosshairChange', function () {
      var c = crosshair();
      post({ t: 'cross', bar: c ? c.kLineData : null });
      // A tap shows the crosshair on the tapped candle; while choosing a replay start that is the pick.
      if (selecting && c) pickIndex(c.dataIndex);
    });
    // Also watch raw taps, for taps the crosshair doesn't report. No time limit: on a slow device
    // touchend can be handled long after the finger lifted, so only movement tells a tap from a drag.
    var el = document.getElementById('chart');
    var start = null;
    el.addEventListener('touchstart', function (e) {
      var p = e.touches[0];
      start = { x: p.clientX, y: p.clientY };
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      // A touch away from the crosshair hides it without an onCrosshairChange; send the legend the result.
      setTimeout(function () {
        var c = crosshair();
        post({ t: 'cross', bar: c ? c.kLineData : null });
      }, 0);
      if (!selecting || !start) return;
      var p = e.changedTouches[0];
      var moved = Math.abs(p.clientX - start.x) + Math.abs(p.clientY - start.y);
      if (moved > 12) return; // a drag, not a tap
      pickAt(p.clientX, p.clientY);
    });
    el.addEventListener('click', function (e) {
      if (selecting && !('ontouchstart' in window)) pickAt(e.clientX, e.clientY);
    });
    window.addEventListener('resize', function () { chart.resize(); });
    post({ t: 'ready' });
  }

  // onCrosshairChange only passes {x, y, paneId}; the candle under it is resolved in the chart store.
  // shortcut: getChartStore is internal (klinecharts is pinned at 10.0.2); recheck it on upgrade.
  function crosshair() {
    var c = chart.getChartStore().getCrosshair();
    return c && typeof c.paneId === 'string' && c.kLineData ? c : null;
  }

  function pickAt(x, y) {
    var rect = document.getElementById('chart').getBoundingClientRect();
    var pt = chart.convertFromPixel([{ x: x - rect.left, y: y - rect.top }], { paneId: 'candle_pane' });
    var p = Array.isArray(pt) ? pt[0] : pt;
    if (p && typeof p.dataIndex === 'number') pickIndex(p.dataIndex);
  }

  function pickIndex(dataIndex) {
    if (!selecting || !bars.length) return;
    selecting = false; // one pick per selection, whichever signal arrives first
    post({ t: 'pick', index: Math.max(0, Math.min(bars.length - 1, dataIndex)) });
    // Drop the tap's crosshair so the legend follows the replay instead of the tapped candle. Deferred:
    // klinecharts handles the same touchend on the document afterwards and would pin it again.
    setTimeout(function () {
      chart.executeAction('onCrosshairChange', null);
      post({ t: 'cross', bar: null });
    }, 0);
  }

  var handlers = {
    init: init,
    // Another instrument: its decimals for the price axis, price label and callouts.
    symbol: function (m) {
      precision = m.pricePrecision;
      chart.setSymbol({ ticker: m.ticker, pricePrecision: m.pricePrecision, volumePrecision: 0 });
    },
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
      m.list.forEach(function (sg) { signals[sg.timestamp] = sg; });
      chart.resize(); // cheapest public call that repaints every pane
    },
    // Sent before the replay's bars, so the last bar here is still the live one.
    replay: function (m) {
      var last = bars[bars.length - 1];
      replayCloseAt = m.on && last ? last.timestamp + periodMs : 0;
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
