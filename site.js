/* Ding's working notes: behaviour shared by every page. Each part runs only on pages that have its elements.
   Parts, in order: helpers, hero drawing field, story drawings (loop guide, opening figure, weekly tracking),
   variance data, channel chart, review slide, SQL, scroll story and chapter rail, AI pipeline,
   side panels, the work (tabs, raw output), template copy. */
(function () {
  'use strict';

  // ---- Helpers
  var NS = 'http://www.w3.org/2000/svg';
  var SPRITE = 'icons.svg';
  // Pages in zh/ load the same script from one folder up; the sprite is found next to the script itself
  var ASSET_BASE = (function () {
    var script = document.currentScript;
    return script && script.src ? script.src.slice(0, script.src.lastIndexOf('/') + 1) : '';
  })();
  // Chinese pages set lang="zh-CN"; every label the script writes has both versions
  var ZH = (document.documentElement.getAttribute('lang') || '').toLowerCase().indexOf('zh') === 0;
  function say(en, zh) { return ZH ? zh : en; }
  // Reading-progress events for Umami (loaded by the public build). Analytics must never break the page, so a
  // missing or blocked script is simply skipped.
  function track(name, data) {
    try {
      if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, data);
    } catch (e) { /* analytics unavailable: nothing to do */ }
  }
  function $(id) { return document.getElementById(id); }
  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function htmlEl(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function icon(name, attrs) {
    var use = svgEl('use', attrs);
    use.setAttribute('href', ASSET_BASE + SPRITE + '#i-' + name);
    return use;
  }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
  function fmt(n, digits) {
    var s = Math.abs(n).toFixed(digits);
    return (n > 0 ? '+' : n < 0 ? '−' : '') + s;
  }
  function percentLabel(n) { return fmt(n, Math.abs(n) >= 10 ? 0 : 1) + '%'; }
  function varianceColor(n) { return n >= 0 ? 'var(--good)' : 'var(--bad)'; }
  // A piece appears once the story reaches `at` and, if `until` is given, leaves again at `until`
  function piece(node, at, until) {
    node.setAttribute('data-at', at.toFixed(3));
    if (until !== undefined) node.setAttribute('data-until', String(until));
    return node;
  }
  function drawn(node) {
    node.classList.add('ico', 'draw');
    node.setAttribute('pathLength', 1);
    return node;
  }
  // A hand-drawn loop around a box, drawn in like the other line art
  function loopPath(x1, y1, x2, y2) {
    var cx = (x1 + x2) / 2;
    var cy = (y1 + y2) / 2;
    return 'M' + (cx + 6) + ' ' + y1 + 'C' + (x2 - 10) + ' ' + (y1 - 1) + ' ' + x2 + ' ' + (cy - 7) + ' ' + x2 + ' ' + cy +
      'C' + x2 + ' ' + (y2 - 2) + ' ' + (cx + 30) + ' ' + y2 + ' ' + cx + ' ' + y2 +
      'C' + (x1 + 12) + ' ' + y2 + ' ' + x1 + ' ' + (cy + 6) + ' ' + x1 + ' ' + cy +
      'C' + x1 + ' ' + (y1 + 4) + ' ' + (cx - 30) + ' ' + (y1 - 1) + ' ' + (cx + 14) + ' ' + (y1 + 2);
  }
  // An arc on a circle, angles in degrees clockwise from twelve o'clock
  function arcPath(cx, cy, r, from, to) {
    function point(deg) {
      var rad = deg * Math.PI / 180;
      return (cx + r * Math.sin(rad)).toFixed(2) + ' ' + (cy - r * Math.cos(rad)).toFixed(2);
    }
    return 'M' + point(from) + 'A' + r + ' ' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + point(to);
  }
  // ---- Moving between pages: always open the next page at its top.
  // The site may be shown inside a frame whose surroundings keep their scroll position, so a link to another page
  // leaves a note, and the page it opens brings its own top into view.
  var NAV_NOTE = 'notes-page-switch';
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* not supported: the browser default applies */ }
  document.addEventListener('click', function (e) {
    var link = e.target.closest ? e.target.closest('a[href]') : null;
    if (!link || link.target || link.origin !== location.origin || link.pathname === location.pathname) return;
    try { sessionStorage.setItem(NAV_NOTE, '1'); } catch (err) { /* storage blocked: the page still opens, just without the extra scroll */ }
  });
  (function openAtTop() {
    var cameFromLink = false;
    try { cameFromLink = sessionStorage.getItem(NAV_NOTE) === '1'; sessionStorage.removeItem(NAV_NOTE); } catch (e) { cameFromLink = false; }
    if (location.hash) return;
    window.scrollTo(0, 0);
    if (cameFromLink) {
      var top = document.getElementById('top');
      if (top) window.requestAnimationFrame(function () { top.scrollIntoView({ block: 'start', behavior: 'instant' }); });
    }
  })();

  var LOOP_ARCS = [[6, 84], [96, 174], [186, 264], [276, 354]];
  var LOOP_NAMES = say(['Plan', 'Do', 'Check', 'Act'], ['计划', '执行', '检查', '改进']);
  var NUMBER_WORDS = say(['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'], ['零', '一', '两', '三', '四', '五', '六']);
  var scrollHandlers = [];

  // ---- Home: a field of line drawings that draws itself in once on load
  (function drawHeroField() {
    var svg = $('hero-field');
    if (!svg) return;
    var icons = ['ticket', 'bars', 'person', 'sheet', 'bot', 'magnifier', 'book', 'database', 'calendar', 'kpi', 'monitor', 'bubble', 'clipboard', 'flow', 'idea', 'screen', 'cup', 'laptop'];
    var seed = 7;
    function random() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var n = 0;
    for (var r = 0; r < 7; r++) {
      for (var c = 0; c < 9; c++) {
        if (random() < 0.22) continue;
        var size = 26 + Math.round(random() * 14);
        var x = c * 60 + 12 + Math.round((random() - 0.5) * 18);
        var y = r * 62 + 10 + Math.round((random() - 0.5) * 16);
        var tone = n % 6 === 2 ? 'accent' : n % 9 === 4 ? 'teal' : n % 11 === 7 ? 'amber' : 'line';
        var use = icon(icons[n % icons.length], { x: x, y: y, width: size, height: size, class: 'ico' });
        use.style.setProperty('--i', n);
        if (tone !== 'line') use.classList.add(tone);
        else use.style.color = 'var(--muted)';
        svg.appendChild(use);
        n++;
      }
    }
  })();

  // ---- The playbook story
  (function playbookStory() {
    var scrolly = $('scrolly');
    if (!scrolly) return;

    // The loop guide above the drawing: Plan, Do, Check, Act, with what the current stage is for
    var loopItems = document.querySelectorAll('#loop-steps li');
    var LOOP_PURPOSE = say([
      'agree the target and how it\u2019s measured',
      'run the business and track the numbers',
      'confirm what changed, then find out why',
      'agree the action, then follow up'
    ], [
      '商定目标和衡量方式',
      '开展业务，跟踪数据',
      '确认变化，再找原因',
      '商定行动，再跟进落实'
    ]);

    // Opening figure: three ways in, all leading into the same loop. It sits beside the summary and draws itself in on load.
    (function drawWaysIn() {
      var svg = $('ways-canvas');
      var order = 0;
      function onLoad(node) {
        node.classList.add('onload');
        node.style.setProperty('--i', order++);
        svg.appendChild(node);
      }
      var cx = 220;
      var cy = 276;
      var R = 84;
      // The three ways in drop into one bar, and a single arrow leads from it into Plan: whichever way the work
      // starts, it runs the whole loop from Plan. Three separate arrows landed on three parts of the circle
      // and looked as if each one fed a different stage.
      var BAR_Y = 140;
      var ENTRY_ANGLE = 310; // on the Plan arc, between its label and the top of the circle
      var ENTRY_R = 96; // the arrow stops 12px short of the circle
      function point(x, y) { return x.toFixed(1) + ' ' + y.toFixed(1); }
      function entryArrow() {
        var a = ENTRY_ANGLE * Math.PI / 180;
        var tipX = cx + ENTRY_R * Math.sin(a);
        var tipY = cy - ENTRY_R * Math.cos(a);
        var away = [Math.sin(a), -Math.cos(a)]; // from the tip, away from the centre
        function wing(turn) {
          var c = Math.cos(turn);
          var s = Math.sin(turn);
          return point(tipX + 10 * (away[0] * c - away[1] * s), tipY + 10 * (away[0] * s + away[1] * c));
        }
        var tip = point(tipX, tipY);
        return 'M' + point(70, BAR_Y + 10) + 'C' + point(70, BAR_Y + 38) + ' ' + point(105, BAR_Y + 50) + ' ' + tip + 'M' + wing(0.5) + 'L' + tip + 'L' + wing(-0.5);
      }
      var ways = [
        { icon: 'kpi', lines: say(['An owned KPI', 'moves'], ['自己负责的', '指标有变化']), cx: 70, path: 'M70 116V' + (BAR_Y + 10) },
        { icon: 'ticket', lines: say(['Another team', 'makes a request'], ['其他团队', '提出需求']), cx: 220, path: 'M220 116V' + BAR_Y },
        // The bar runs from the right-hand way to the left one, with rounded corners, and turns down into the arrow.
        { icon: 'idea', lines: say(['A team starts', 'an initiative'], ['团队启动', '专项项目']), cx: 370, path: 'M370 116V' + (BAR_Y - 10) + 'Q370 ' + BAR_Y + ' 360 ' + BAR_Y + 'H80Q70 ' + BAR_Y + ' 70 ' + (BAR_Y + 10) }
      ];
      ways.forEach(function (w) {
        onLoad(icon(w.icon, { x: w.cx - 26, y: 8, width: 52, height: 52, class: 'ico draw' }));
        var label = svgEl('text', { x: w.cx, y: 82, 'text-anchor': 'middle' });
        w.lines.forEach(function (line, j) { label.appendChild(svgEl('tspan', { x: w.cx, dy: j === 0 ? 0 : 18 }, line)); });
        onLoad(label);
        onLoad(drawn(svgEl('path', { d: w.path })));
      });
      onLoad(drawn(svgEl('path', { d: entryArrow() })));
      // Read like the strip above the story: Plan top left, then clockwise through Do, Check and Act, each arc
      // ending in an arrowhead. Names sit towards the sides, clear of the arrows coming in from above.
      var ARCS = [[276, 354], [6, 84], [96, 174], [186, 264]];
      var LABEL_ANGLES = [290, 70, 110, 250];
      function arcHead(endDeg) {
        var e = endDeg * Math.PI / 180;
        var tipX = cx + R * Math.sin(e);
        var tipY = cy - R * Math.cos(e);
        var back = [-Math.cos(e), -Math.sin(e)]; // opposite to the clockwise direction of travel
        function wing(turn) {
          var c = Math.cos(turn);
          var s = Math.sin(turn);
          return (tipX + 10 * (back[0] * c - back[1] * s)).toFixed(1) + ' ' + (tipY + 10 * (back[0] * s + back[1] * c)).toFixed(1);
        }
        return 'M' + wing(0.5) + 'L' + tipX.toFixed(1) + ' ' + tipY.toFixed(1) + 'L' + wing(-0.5);
      }
      ARCS.forEach(function (a, i) {
        var arc = drawn(svgEl('path', { d: arcPath(cx, cy, R, a[0], a[1]) + arcHead(a[1]) }));
        arc.style.strokeWidth = '2.5';
        onLoad(arc);
        var angle = LABEL_ANGLES[i] * Math.PI / 180;
        var lx = cx + 106 * Math.sin(angle);
        var ly = cy - 106 * Math.cos(angle) + 5;
        onLoad(svgEl('text', { class: 'big', x: lx.toFixed(1), y: ly.toFixed(1), 'text-anchor': lx > cx ? 'start' : 'end' }, LOOP_NAMES[i]));
      });
      onLoad(svgEl('text', { class: 'note', x: cx, y: cy + 5, 'text-anchor': 'middle' }, say('the same loop', '同一个循环')));
    })();

    // Orders are in thousands. English shows them as 54.0 and −1.6; Chinese readers expect plain counts, 54,000 and −1,600.
    function orderCount(v) { return ZH ? Math.round(v * 1000).toLocaleString('en-US') : v.toFixed(1); }
    function orderChange(d) {
      return ZH ? (d > 0 ? '+' : d < 0 ? '−' : '') + Math.round(Math.abs(d) * 1000).toLocaleString('en-US') : fmt(d, 1);
    }

    // Weekly tracking through September and October. October's first week dips just under target; in the second week
    // the tracker shows the same channel and shops behind the fall, so the analyst starts checking. Lunch cover goes back
    // at the start of week 3, and week 4 shows the recovery. The month's totals (118.2k against 124.0k) come from these weeks.
    (function drawTracking() {
      var svg = $('track-canvas');
      var lastYear = [27.8, 27.9, 27.9, 28.0, 27.9, 28.0, 28.0, 28.1, 28.1];
      var thisYear = [28.4, 28.3, 28.4, 28.2, 27.4, 26.6, 26.0, 26.7, 27.0];
      var target = 27.5;
      var PATTERN = 5; // October's second week: the check starts
      var FIX = 5.5; // the start of week 3: one barista per shop moves back to the lunch shift
      var last = thisYear.length - 1;
      var SHOWN_FIRST = PATTERN; // the opening step shows the weeks up to the pattern; the rest arrive with the fix
      function x(i) { return 34 + i * 44; }
      function y(v) { return 280 - (v - 25.6) * 60; }
      function line(i, at, until) {
        svg.appendChild(piece(svgEl('line', { class: 'wk-this', x1: x(i - 1), y1: y(thisYear[i - 1]).toFixed(1), x2: x(i), y2: y(thisYear[i]).toFixed(1) }), at, until));
      }
      function dot(i, at) { svg.appendChild(piece(svgEl('circle', { class: 'wk-dot-this', cx: x(i), cy: y(thisYear[i]).toFixed(1), r: 4 }), at)); }
      function marker(at, i, label, until) {
        svg.appendChild(piece(svgEl('line', { class: 'wk-start', x1: x(i), y1: 62, x2: x(i), y2: 296 }), at, until));
        svg.appendChild(piece(svgEl('text', { class: 'wk-start-label', x: x(i) + 6, y: 58 }, label), at, until));
      }
      // side: 'right' puts the labels after the point; otherwise they sit before it. thisAbove lifts this year's label above its point.
      function labels(i, at, until, side, thisAbove) {
        var anchor = side === 'right' ? 'start' : 'end';
        var lx = side === 'right' ? x(i) + 8 : x(i) - 8;
        svg.appendChild(piece(svgEl('text', { class: 'wk-num', x: lx, y: thisAbove ? y(thisYear[i]) - 12 : y(thisYear[i]) + 24, 'text-anchor': anchor }, say('this year ', '今年 ') + orderCount(thisYear[i])), at, until));
        svg.appendChild(piece(svgEl('text', { class: 'wk-num', x: lx, y: y(lastYear[i]) - 14, 'text-anchor': anchor }, say('last year ', '去年 ') + orderCount(lastYear[i])), at, until));
      }

      svg.appendChild(piece(svgEl('line', { class: 'axis', x1: 20, y1: 296, x2: 415, y2: 296 }), 2));
      [[1.5, say('September', '9 月')], [6, say('October', '10 月')]].forEach(function (m) {
        svg.appendChild(piece(svgEl('text', { class: 'wk-axis', x: x(m[0]), y: 318, 'text-anchor': 'middle' }, m[1]), 2.02));
      });
      [3.5, 8.5].forEach(function (i) { svg.appendChild(piece(svgEl('line', { class: 'axis', x1: x(i), y1: 290, x2: x(i), y2: 302 }), 2.02)); });

      svg.appendChild(piece(svgEl('line', { class: 'wk-target', x1: 20, y1: y(target), x2: 415, y2: y(target) }), 2.05));
      svg.appendChild(piece(svgEl('text', { class: 'wk-target-label', x: 20, y: y(target) + 18 }, say('weekly target ', '每周目标 ') + orderCount(target)), 2.05));

      var lastPath = lastYear.map(function (v, i) { return (i ? 'L' : 'M') + x(i) + ' ' + y(v).toFixed(1); }).join('');
      var lastLine = drawn(svgEl('path', { d: lastPath }));
      lastLine.classList.add('wk-last');
      svg.appendChild(piece(lastLine, 2.08));
      lastYear.forEach(function (v, i) { svg.appendChild(piece(svgEl('circle', { class: 'wk-dot-last', cx: x(i), cy: y(v).toFixed(1), r: 3 }), 2.1)); });

      // Up to October's second week: a small dip, then the pattern
      for (var i = 0; i <= SHOWN_FIRST; i++) {
        var at = 2.14 + i * 0.045;
        if (i > 0) line(i, at);
        dot(i, at);
      }
      svg.appendChild(piece(svgEl('text', { class: 'note', x: x(PATTERN - 1), y: y(thisYear[PATTERN - 1]) + 26, 'text-anchor': 'end' }, say('small dip', '小幅下滑')), 2.42, 11));
      marker(2.5, PATTERN, say('check starts', '开始排查'), 11);
      labels(PATTERN, 2.54, 11, 'right');
      svg.appendChild(piece(svgEl('line', { class: 'wk-gap', x1: x(PATTERN), y1: y(lastYear[PATTERN]) + 7, x2: x(PATTERN), y2: y(thisYear[PATTERN]) - 7 }), 2.58, 11));
      svg.appendChild(piece(svgEl('text', { class: 'wk-gap-label', x: x(PATTERN) + 8, y: (y(lastYear[PATTERN]) + y(thisYear[PATTERN])) / 2 + 5 },
        say(fmt(thisYear[PATTERN] - lastYear[PATTERN], 1) + 'k a week', '每周 ' + orderChange(thisYear[PATTERN] - lastYear[PATTERN]) + ' 单')), 2.6, 11));

      // The fix goes in at the start of week 3, and the weeks after it show the recovery
      marker(11.02, FIX, say('lunch shift restaffed', '咖啡师调回午班'));
      for (var j = SHOWN_FIRST + 1; j <= last; j++) {
        line(j, 11.06 + (j - SHOWN_FIRST) * 0.06);
        dot(j, 11.06 + (j - SHOWN_FIRST) * 0.06);
      }
      labels(last, 11.3, undefined, 'left', true);
      svg.appendChild(piece(svgEl('text', { class: 'note', x: 20, y: 24 }, say('Orders start to recover in week 4, after the lunch shift is restaffed.', '咖啡师调回午班后，第 4 周订单开始回升。')), 11.36));
    })();

    // Change by channel (illustrative, thousands of orders). The story's analysis runs on the first two weeks of October
    // against the same weeks last year; the month-end slide uses the whole month.
    var CHANNELS = [
      { key: 'delivery_app', name: say('Delivery apps', '外卖平台'), lead: say('Delivery apps', '外卖平台') },
      { key: 'takeaway', name: say('Takeaway', '外带'), lead: say('Takeaway', '外带') },
      { key: 'dine_in', name: say('Dine-in', '堂食'), lead: say('Dine-in', '堂食') },
      { key: 'app_preorder', name: say('App pre-order', 'App 预点单'), lead: say('App pre-orders', 'App 预点单') },
      { key: 'catering', name: say('Catering', '团餐'), lead: say('Catering', '团餐') },
      { key: 'drive_through', name: say('Drive-through', '得来速'), lead: say('The drive-through', '得来速') }
    ];
    function summarise(figures) {
      var rows = CHANNELS.map(function (c, i) {
        var lastValue = figures[i][0];
        var nowValue = figures[i][1];
        return { key: c.key, name: c.name, lead: c.lead, last: lastValue, now: nowValue,
          d: Math.round((nowValue - lastValue) * 10) / 10, pct: (nowValue - lastValue) / lastValue * 100 };
      });
      var sumLast = rows.reduce(function (a, s) { return a + s.last; }, 0);
      var sumNow = rows.reduce(function (a, s) { return a + s.now; }, 0);
      var change = Math.round((sumNow - sumLast) * 10) / 10;
      var shares = {};
      rows.forEach(function (s) { shares[s.key] = s.d / change * 100; });
      var byChange = rows.slice().sort(function (a, b) { return a.d - b.d; });
      var byRate = rows.slice().sort(function (a, b) { return a.pct - b.pct; });
      return { segments: rows, totalLast: sumLast, totalNow: sumNow, totalD: change, totalPct: (sumNow - sumLast) / sumLast * 100,
        shareOf: shares, orders: { split: rows.slice(), abs: byChange, pct: byRate }, biggest: byChange[0], steepest: byRate[0],
        falling: rows.filter(function (s) { return s.d < 0; }).length };
    }
    // [last year, this year] per channel, in the order of CHANNELS
    var twoWeeks = summarise([[21.6, 20.0], [14.0, 13.8], [10.2, 10.4], [6.3, 6.1], [2.9, 3.0], [0.9, 0.7]]);
    var wholeMonth = summarise([[48.0, 43.2], [31.0, 30.1], [22.5, 23.4], [14.0, 13.3], [6.5, 6.9], [2.0, 1.3]]);
    var segments = twoWeeks.segments;
    var totalLast = twoWeeks.totalLast;
    var totalNow = twoWeeks.totalNow;
    var totalD = twoWeeks.totalD;
    var totalPct = twoWeeks.totalPct;
    var shareOf = twoWeeks.shareOf;
    var orders = twoWeeks.orders;
    var biggest = twoWeeks.biggest;
    var steepest = twoWeeks.steepest;
    var falling = twoWeeks.falling;
    // Each chart title states the message of its step
    var chartTitles = ZH ? {
      total: '10 月前两周，订单量同比下降 ' + Math.abs(totalPct).toFixed(1) + '%',
      split: NUMBER_WORDS[falling] + '种点单方式下降，' + NUMBER_WORDS[segments.length - falling] + '种增长',
      abs: '净减少的 ' + orderCount(Math.abs(totalD)) + ' 单中，' + Math.round(shareOf[biggest.key]) + '% 来自' + biggest.lead,
      pct: steepest.lead + '降得最快，但只少了 ' + orderCount(Math.abs(steepest.d)) + ' 单'
    } : {
      total: 'Orders are down ' + Math.abs(totalPct).toFixed(1) + '% on the same weeks last year',
      split: NUMBER_WORDS[falling] + ' ways of ordering fell, and ' + NUMBER_WORDS[segments.length - falling].toLowerCase() + ' grew',
      abs: biggest.lead + ' explain ' + Math.round(shareOf[biggest.key]) + '% of the net ' + Math.abs(totalD).toFixed(1) + 'k drop',
      pct: steepest.lead + ' fell fastest, but by only ' + Math.abs(steepest.d).toFixed(1) + 'k'
    };

    // Channel chart: pieces arrive with scroll, rows slide to their new rank, the variance bars rescale
    var CH = { top: 34, row: 60, barScale: 180 / 21.6, axis: 372, absScale: 45, pctScale: 2, right: 440 };
    var STEP = { total: 3, split: 6, abs: 7, pct: 8 };
    var chart = $('story-chart');
    var chartTitle = $('ch-title');
    var varianceHead;
    var rowEls = {};
    (function buildStoryChart() {
      var t = STEP.total;
      var scale = 340 / totalLast;
      var nowW = totalNow * scale;
      var lastW = totalLast * scale;
      chart.appendChild(piece(svgEl('text', { class: 't-label', x: 0, y: 54 }, say('All channels', '全部渠道')), t + 0.04, t + 1));
      chart.appendChild(piece(svgEl('text', { class: 't-last', x: lastW, y: 54, 'text-anchor': 'end' }, say('Same weeks 2025: ', '2025 年同期：') + orderCount(totalLast)), t + 0.08, t + 1));
      chart.appendChild(piece(svgEl('rect', { class: 'bar-last', x: 0.75, y: 66.75, width: lastW - 1.5, height: 26 }), t + 0.08, t + 1));
      chart.appendChild(piece(svgEl('rect', { class: 'bar-this', x: 0, y: 76, width: nowW, height: 26 }), t + 0.14, t + 1));
      chart.appendChild(piece(svgEl('text', { class: 't-value', x: lastW + 8, y: 96 }, orderCount(totalNow)), t + 0.18, t + 1));
      chart.appendChild(piece(svgEl('rect', { x: nowW, y: 112, width: lastW - nowW, height: 14, fill: 'var(--bad)' }), t + 0.24, t + 1));
      chart.appendChild(piece(svgEl('line', { class: 'axis', x1: lastW, y1: 108, x2: lastW, y2: 130 }), t + 0.24, t + 1));
      chart.appendChild(piece(svgEl('text', { class: 't-delta', x: lastW, y: 152, 'text-anchor': 'end' }, orderChange(totalD) + say('k, ', ' 单，') + percentLabel(totalPct)), t + 0.3, t + 1));
      chart.appendChild(piece(svgEl('text', { class: 't-note', x: 0, y: 196 }, say('The red gap is the shortfall against last year.', '红色部分是比去年同期少掉的订单。')), t + 0.38, t + 1));

      var s0 = STEP.split;
      chart.appendChild(piece(svgEl('text', { x: 0, y: 14, class: 'ch-colhead' }, say('Oct 1–14, 2026 vs same weeks 2025, thousands', '10 月前两周对比去年同期，单位：单')), s0));
      varianceHead = piece(svgEl('text', { x: CH.axis, y: 14, 'text-anchor': 'middle', class: 'ch-colhead' }, say('Change, thousands', '变化，单')), s0);
      chart.appendChild(varianceHead);
      segments.forEach(function (s, i) {
        var g = piece(svgEl('g', { class: 'vrow' }), s0 + 0.05 + i * 0.06);
        g.appendChild(svgEl('text', { class: 'rlabel', x: 0, y: 18 }, s.name));
        var note = svgEl('text', { class: 'rnote', x: CH.right, y: 18, 'text-anchor': 'end' }, '');
        g.appendChild(note);
        // Last year outlined behind this year, offset across the bar only; the stroke inset lines the outline's outer edge up with the solid bar
        g.appendChild(svgEl('rect', { class: 'bar-last', x: 0.75, y: 25.75, width: s.last * CH.barScale - 1.5, height: 14 }));
        g.appendChild(svgEl('rect', { class: 'bar-this', x: 0, y: 31, width: s.now * CH.barScale, height: 15 }));
        g.appendChild(svgEl('text', { class: 'rval', x: Math.max(s.now, s.last) * CH.barScale + 6, y: 44 }, orderCount(s.now)));
        var bar = svgEl('rect', { class: 'vbar', x: CH.axis, y: 28, width: 1, height: 16, fill: varianceColor(s.d) });
        var label = svgEl('text', { class: 'vlabel', x: 0, y: 40 }, '');
        g.appendChild(bar);
        g.appendChild(label);
        chart.appendChild(g);
        rowEls[s.key] = { g: g, note: note, bar: bar, label: label };
      });
      chart.appendChild(piece(svgEl('line', { class: 'axis', x1: CH.axis, y1: 24, x2: CH.axis, y2: CH.top + segments.length * CH.row - 6 }), s0));
      // The focus row always ranks first, so the loop sits on the first row's note
      var ring = loopPath(252, CH.top + 1, 452, CH.top + 25);
      chart.appendChild(piece(svgEl('path', { class: 'chart-ring draw', pathLength: 1, d: ring }), STEP.abs + 0.12, STEP.abs + 1));
      chart.appendChild(piece(svgEl('path', { class: 'chart-ring draw', pathLength: 1, d: ring }), STEP.pct + 0.12, STEP.pct + 1));
    })();

    function layoutChart(state) {
      chartTitle.textContent = chartTitles[state] || chartTitles.split;
      if (state === 'total') return;
      var order = orders[state] || orders.split;
      var usePct = state === 'pct';
      var focusKey = state === 'abs' ? biggest.key : usePct ? steepest.key : null;
      varianceHead.textContent = usePct ? say('Change, %', '变化，%') : say('Change, thousands', '变化，单');
      order.forEach(function (s, i) {
        var el = rowEls[s.key];
        var width = usePct ? s.pct * CH.pctScale : s.d * CH.absScale;
        var labelX = width < 0 ? CH.axis + width - 6 : CH.axis + width + 6;
        el.g.style.transform = 'translate(0px, ' + (CH.top + i * CH.row) + 'px)';
        el.g.classList.toggle('is-dim', focusKey !== null && s.key !== focusKey);
        el.bar.style.transform = 'scaleX(' + width.toFixed(2) + ')';
        el.label.setAttribute('text-anchor', width < 0 ? 'end' : 'start');
        el.label.style.transform = 'translate(' + labelX.toFixed(2) + 'px, 0px)';
        el.label.textContent = usePct ? percentLabel(s.pct) : orderChange(s.d);
        var note = '';
        if (s.key === focusKey) note = usePct ? say('steepest, but only ' + Math.abs(s.d).toFixed(1) + 'k', '降幅最大，但只少 ' + orderCount(Math.abs(s.d)) + ' 单')
          : say(Math.round(shareOf[s.key]) + '% of the net drop', '占净减少量的 ' + Math.round(shareOf[s.key]) + '%');
        el.note.textContent = note;
      });
    }
    layoutChart('split');

    // Month-end slide: the whole of October, ranked by the size of the change
    (function drawSlideChart() {
      var svg = $('slide-chart');
      var L = { top: 4, row: 29, axis: 250, scale: 18 };
      wholeMonth.orders.abs.forEach(function (s, i) {
        var y = L.top + i * L.row;
        var w = s.d * L.scale;
        var g = piece(svgEl('g', {}), 12.14 + i * 0.05);
        g.appendChild(svgEl('text', { class: 'slabel', x: 0, y: y + 18 }, s.name));
        g.appendChild(svgEl('rect', { x: w < 0 ? L.axis + w : L.axis, y: y + 6, width: Math.abs(w), height: 14, fill: varianceColor(s.d) }));
        g.appendChild(svgEl('text', { class: 'sval', x: w < 0 ? L.axis + w - 5 : L.axis + w + 5, y: y + 18, 'text-anchor': w < 0 ? 'end' : 'start' }, orderChange(s.d)));
        svg.appendChild(g);
      });
      svg.appendChild(piece(svgEl('line', { class: 'axis', x1: L.axis, y1: 0, x2: L.axis, y2: L.top + wholeMonth.segments.length * L.row }), 12.14));
      svg.appendChild(piece(svgEl('path', { class: 'slide-ring draw', pathLength: 1, d: loopPath(-6, L.top - 1, 130, L.top + L.row - 3) }), 12.42));
      $('slide-title').textContent = say(wholeMonth.biggest.lead + ' explain ' + Math.round(wholeMonth.shareOf[wholeMonth.biggest.key]) + '% of a net ' + Math.abs(wholeMonth.totalD).toFixed(1) + 'k drop in orders',
        '订单净减少 ' + orderCount(Math.abs(wholeMonth.totalD)) + ' 单，其中 ' + Math.round(wholeMonth.shareOf[wholeMonth.biggest.key]) + '% 来自' + wholeMonth.biggest.lead);
    })();

    // Raw output for the side panel, from the same data
    (function renderRawOutput() {
      var table = $('raw-output');
      if (!table) return;
      var head = htmlEl('thead');
      var body = htmlEl('tbody');
      function appendRow(parent, cells, tag) {
        var tr = htmlEl('tr');
        cells.forEach(function (c) { tr.appendChild(htmlEl(tag, tag === 'th' ? { scope: 'col' } : {}, c)); });
        parent.appendChild(tr);
      }
      appendRow(head, ['order_channel', 'last_year', 'this_year', 'change', 'change_pct'], 'th');
      orders.abs.forEach(function (s) {
        var last = Math.round(s.last * 1000);
        var now = Math.round(s.now * 1000);
        appendRow(body, [s.key, String(last), String(now), String(now - last), (Math.round((now - last) / last * 1000) / 10).toFixed(1)], 'td');
      });
      table.appendChild(head);
      table.appendChild(body);
      $('raw-meta').textContent = say(orders.abs.length + ' rows returned', '返回 ' + orders.abs.length + ' 行');
    })();

    // SQL highlighting; the story's snippet types itself in, line by line
    highlightSql($('sql-code'));
    highlightSql($('scene-sql')).forEach(function (line, i) { piece(line, 5.36 + i * 0.035); });

    // Scroll story: the step under the trigger line sets the scene; how far into it you are reveals its pieces
    var stage = $('stage');
    var steps = Array.prototype.slice.call(document.querySelectorAll('.step'));
    var narrow = window.matchMedia('(max-width: 899px)');
    var railLinks = Array.prototype.slice.call(document.querySelectorAll('#rail a'));
    var waysSection = $('ways');
    var pieces = Array.prototype.map.call(stage.querySelectorAll('[data-at]'), function (node) {
      var until = node.getAttribute('data-until');
      return { node: node, at: parseFloat(node.getAttribute('data-at')), until: until === null ? Infinity : parseFloat(until), shown: false };
    });
    var activeStep = null;
    var activeStage = -1;

    var TRIGGER = 0.6;
    // Drawings finish in the first part of each step, so the picture is complete while its text is still in view
    var BUILD_SPEED = 4;
    var started = false;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Position in the story: the step whose top has passed the trigger line, plus how far into that step you are.
    // On phones the text box is fixed to the screen, so the story stops once its section scrolls away.
    function storyPosition() {
      var line = window.innerHeight * TRIGGER;
      if (narrow.matches && scrolly.getBoundingClientRect().bottom < window.innerHeight) return -1;
      var index = -1;
      steps.forEach(function (step, i) { if (step.getBoundingClientRect().top < line) index = i; });
      if (index === -1) return -1;
      var top = steps[index].getBoundingClientRect().top;
      var end = index + 1 < steps.length ? steps[index + 1].getBoundingClientRect().top : steps[index].getBoundingClientRect().bottom;
      return index + clamp((line - top) / Math.max(1, end - top) * BUILD_SPEED, 0, 0.999);
    }

    // Text box progress and Back/Next. Each button scrolls to the point where that step's drawing is complete,
    // so tapping and scrolling stay one system.
    function scrollToStep(i) {
      var behavior = reduceMotion.matches ? 'auto' : 'smooth';
      if (i >= steps.length) { waysSection.scrollIntoView({ behavior: behavior, block: 'start' }); return; }
      var top = steps[i].getBoundingClientRect().top + window.scrollY;
      var end = i + 1 < steps.length ? steps[i + 1].getBoundingClientRect().top + window.scrollY : top + steps[i].offsetHeight;
      window.scrollTo({ top: top + (end - top) * (0.7 / BUILD_SPEED) - window.innerHeight * TRIGGER, behavior: behavior });
    }
    steps.forEach(function (step, i) {
      var card = step.querySelector('.step-card');
      var bar = htmlEl('span', { class: 'card-progress', 'aria-hidden': 'true' });
      var fill = htmlEl('i');
      fill.style.width = ((i + 1) / steps.length * 100).toFixed(1) + '%';
      bar.appendChild(fill);
      card.insertBefore(bar, card.firstChild);
      var nav = htmlEl('div', { class: 'card-nav' });
      var back = htmlEl('button', { type: 'button', class: 'card-btn' }, say('Back', '上一步'));
      back.disabled = i === 0;
      back.addEventListener('click', function () { scrollToStep(i - 1); });
      var next = htmlEl('button', { type: 'button', class: 'card-btn' }, i === steps.length - 1 ? say('Finish', '完成') : say('Next', '下一步'));
      next.addEventListener('click', function () { scrollToStep(i + 1); });
      nav.appendChild(back);
      nav.appendChild(htmlEl('span', { class: 'card-count' }, say('Step ' + (i + 1) + ' of ' + steps.length, '第 ' + (i + 1) + ' 步，共 ' + steps.length + ' 步')));
      nav.appendChild(next);
      card.appendChild(nav);
    });

    // Phones: split the screen between the drawing and the text box by measuring this phone (its screen height,
    // browser bars and font-size setting), so every step's text fits the box and every drawing fits above it.
    // It re-measures only when the width, screen height or text size changes, never as the browser bar hides,
    // so the drawing doesn't jump while scrolling.
    (function fitPhoneLayout() {
      var root = document.documentElement;
      var cards = steps.map(function (step) { return step.querySelector('.step-card'); });
      var scenes = Array.prototype.slice.call(stage.querySelectorAll('.scene'));
      var scenesBox = stage.querySelector('.scenes');
      var shortScreen = window.matchMedia('(max-height: 780px)');
      // 100svh is the screen height with the browser bar showing; it stays put while the bar hides and shows
      var screenProbe = htmlEl('div', { 'aria-hidden': 'true' });
      screenProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
      // Its width follows the phone's text size, including font-size settings in Android and WeChat
      var textProbe = htmlEl('span', { 'aria-hidden': 'true' }, say('Monthly orders by channel', '各渠道每月订单量'));
      textProbe.style.cssText = 'position:absolute;top:0;left:0;white-space:nowrap;visibility:hidden;pointer-events:none';
      document.body.appendChild(screenProbe);
      document.body.appendChild(textProbe);
      var DRAWING_SHARE = { min: 0.36, max: 0.52 };
      var MIN_SCENE_SCALE = 0.6;
      var lastKey = '';

      function tallestCardHeight() {
        cards.forEach(function (card) { card.style.top = 'auto'; });
        var tallest = Math.max.apply(null, cards.map(function (card) { return card.offsetHeight; }));
        cards.forEach(function (card) { card.style.top = ''; });
        return tallest;
      }
      // Each drawing keeps its natural size, or shrinks just enough to fit the space it has
      function contentBottom(scene) {
        var sceneTop = scene.getBoundingClientRect().top;
        var bottom = 0;
        each(scene.children, function (child) {
          var end = child instanceof HTMLElement ? child.offsetTop + child.offsetHeight : child.getBoundingClientRect().bottom - sceneTop;
          bottom = Math.max(bottom, end);
        });
        return bottom;
      }
      // A visual scale, not a re-layout: the drawing keeps its own arrangement and shrinks from the top centre
      function scaleScene(scene, scale) {
        scene.style.transform = scale < 1 ? 'scale(' + scale.toFixed(3) + ')' : '';
        scene.style.transformOrigin = scale < 1 ? '50% 0' : '';
      }
      function fitScenes() {
        var room = scenesBox.clientHeight;
        scenes.forEach(function (scene) { scaleScene(scene, 1); });
        scenes.forEach(function (scene) {
          var needed = contentBottom(scene);
          if (needed > room + 1) scaleScene(scene, Math.max(MIN_SCENE_SCALE, room / needed));
        });
      }
      function fit() {
        if (!narrow.matches) {
          root.style.removeProperty('--stage-h');
          scenes.forEach(function (scene) { scaleScene(scene, 1); });
          lastKey = '';
          return;
        }
        var screenHeight = screenProbe.offsetHeight || window.innerHeight;
        var key = [window.innerWidth, screenHeight, textProbe.offsetWidth, shortScreen.matches].join('|');
        if (key === lastKey) return;
        lastKey = key;
        root.style.removeProperty('--stage-h');
        var gap = parseFloat(getComputedStyle(root).getPropertyValue('--box-gap')) || 8;
        var top = parseFloat(getComputedStyle(stage.parentNode).paddingTop) || 12;
        var bottom = parseFloat(getComputedStyle(cards[0]).bottom) || 12;
        var room = screenHeight - top - gap - bottom - tallestCardHeight() - 2;
        var stageHeight = clamp(room, screenHeight * DRAWING_SHARE.min, screenHeight * DRAWING_SHARE.max);
        root.style.setProperty('--stage-h', Math.floor(stageHeight) + 'px');
        fitScenes();
      }

      var fitQueued = false;
      function queueFit() {
        if (fitQueued) return;
        fitQueued = true;
        window.requestAnimationFrame(function () { fitQueued = false; fit(); });
      }
      fit();
      window.addEventListener('resize', queueFit);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastKey = ''; fit(); });
    })();

    // Scroll cues: shown until the first step starts, then gone for the rest of the visit
    function updateCues(position) {
      if (!started && position >= 0) {
        started = true;
        document.documentElement.classList.add('story-started');
      }
      var rect = scrolly.getBoundingClientRect();
      scrolly.classList.toggle('in-view', !started && rect.top < window.innerHeight * 0.5 && rect.bottom > window.innerHeight);
    }
    // Stage -2 is before the story starts, -1 the café example; 0 to 3 are plan, do, check and act;
    // 4 means the loop has come back round to plan
    function updateLoop(stageIndex) {
      each(loopItems, function (li, i) {
        var done = stageIndex === 4 || (stageIndex >= 0 && i < stageIndex);
        var current = stageIndex === 4 ? i === 0 : i === stageIndex;
        li.className = current ? 'current' : done ? 'done' : '';
      });
      var name;
      var purpose;
      if (stageIndex === -2) { name = say('Plan, do, check, act', '计划、执行、检查、改进'); purpose = say('one example, step by step', '用一个例子逐步走一遍'); }
      else if (stageIndex === -1) { name = say('The example', '示例'); purpose = say('a café chain and its monthly orders', '一家连锁咖啡店的每月订单'); }
      else if (stageIndex === 4) { name = say('Back to plan', '回到计划'); purpose = say('the result feeds the next plan', '结果进入下一轮计划'); }
      else { name = LOOP_NAMES[stageIndex]; purpose = LOOP_PURPOSE[stageIndex]; }
      $('loop-name').textContent = name;
      $('loop-desc').textContent = say(': ', '：') + purpose;
    }
    function updateRail() {
      var current = activeStep ? (activeStage === 4 ? 3 : activeStage) : -2;
      if (waysSection.getBoundingClientRect().top < window.innerHeight * 0.5) current = 5;
      railLinks.forEach(function (a) { a.classList.toggle('is-current', current !== null && Number(a.getAttribute('data-rail')) === current); });
    }
    // Reading progress: the first time each step becomes active in a visit, so Umami shows how far readers get
    var reportedSteps = {};
    function reportStep(step) {
      var index = steps.indexOf(step);
      if (index < 0 || reportedSteps[index]) return;
      reportedSteps[index] = true;
      var heading = step.querySelector('h3');
      track('playbook-step', { step: index + 1, title: (index + 1) + '. ' + (heading ? heading.textContent.trim() : ''), lang: ZH ? 'zh' : 'en' });
    }
    function activate(step) {
      if (step === activeStep) return;
      if (activeStep) activeStep.classList.remove('is-active');
      activeStep = step;
      if (!step) {
        stage.setAttribute('data-scene', 'none');
        stage.setAttribute('data-state', 'none');
        return;
      }
      step.classList.add('is-active');
      reportStep(step);
      var scene = step.getAttribute('data-scene');
      var state = step.getAttribute('data-state');
      stage.setAttribute('data-scene', scene);
      stage.setAttribute('data-state', state);
      activeStage = Number(step.getAttribute('data-stage'));
      updateLoop(activeStage);
      if (scene === 'chart') layoutChart(state);
    }
    function reveal(position) {
      pieces.forEach(function (p) {
        var show = position >= p.at && position < p.until;
        if (show === p.shown) return;
        p.shown = show;
        p.node.classList.toggle('is-shown', show);
      });
    }
    updateLoop(-2);
    scrollHandlers.push(function updateStory() {
      var position = storyPosition();
      activate(position < 0 ? null : steps[Math.floor(position)]);
      reveal(position);
      updateRail();
      updateCues(position);
    });
  })();

  // ---- SQL highlighting
  function highlightSql(code) {
    if (!code) return [];
    var KEYWORDS = ['WITH', 'AS', 'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'IN', 'GROUP', 'BY', 'ORDER', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'TRUE', 'FALSE', 'NOT', 'NULL', 'DISTINCT', 'ASC', 'DESC'];
    var FUNCTIONS = ['COUNT', 'SUM', 'ROUND', 'NULLIF', 'MAX', 'MIN', 'AVG'];
    var TOKEN = /(--.*$)|('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_.]*)|(\s+|.)/g;
    function tokenClass(match) {
      if (match[1]) return 'tok-c';
      if (match[2]) return 'tok-s';
      if (match[3]) return 'tok-n';
      if (match[4]) {
        var word = match[4].toUpperCase();
        if (KEYWORDS.indexOf(word) >= 0) return 'tok-k';
        if (FUNCTIONS.indexOf(word) >= 0) return 'tok-f';
      }
      return '';
    }
    var source = code.textContent.replace(/^\n/, '').replace(/\s+$/, '');
    var lines = [];
    code.textContent = '';
    source.split('\n').forEach(function (line) {
      var lineEl = htmlEl('span', { class: 'line' });
      var match;
      TOKEN.lastIndex = 0;
      while ((match = TOKEN.exec(line)) !== null) {
        var cls = tokenClass(match);
        lineEl.appendChild(cls ? htmlEl('span', { class: cls }, match[0]) : document.createTextNode(match[0]));
      }
      code.appendChild(lineEl);
      lines.push(lineEl);
    });
    return lines;
  }

  // ---- Using AI: the line fills with scroll, and each step draws in once the line reaches it
  (function aiPipeline() {
    var pipeline = $('pipeline');
    if (!pipeline) return;
    scrollHandlers.push(function updatePipeline() {
      var rect = pipeline.getBoundingClientRect();
      var progress = clamp((window.innerHeight * 0.6 - rect.top) / rect.height, 0, 1);
      var reach = progress * rect.height;
      pipeline.style.setProperty('--progress', progress.toFixed(4));
      each(pipeline.children, function (li) { li.classList.toggle('reached', li.offsetTop + 24 <= reach + 1); });
    });
  })();

  // ---- Side panels: opened from where the detail is relevant; Esc, the close button or the backdrop closes them
  each(document.querySelectorAll('[data-open]'), function (button) {
    var drawer = $(button.getAttribute('data-open'));
    if (!drawer) return;
    button.addEventListener('click', function () { drawer.showModal(); });
  });
  each(document.querySelectorAll('dialog.drawer'), function (drawer) {
    drawer.addEventListener('click', function (e) { if (e.target === drawer) drawer.close(); });
    each(drawer.querySelectorAll('[data-close]'), function (button) { button.addEventListener('click', function () { drawer.close(); }); });
  });

  // ---- Tabs
  function initTabs(tablist) {
    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        $(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        select(tabs[next], true);
      });
    });
  }
  each(document.querySelectorAll('[role="tablist"]'), initTabs);

  // ---- Template copy: the text is built from the template shown on the page, so the two never drift
  (function templateCopy() {
    var button = $('copy-template');
    if (!button) return;
    var status = $('copy-status');
    var fallback = $('copy-fallback');
    function templateText() {
      var lines = [];
      each(document.querySelectorAll('#tpl > div'), function (row) {
        var name = row.querySelector('dt').textContent.trim();
        var guide = row.querySelector('dd').textContent.trim().match(/^[^.?。？]*[.?。？]?/)[0].replace(/[.。]$/, '');
        lines.push(name + say(': [', '：[') + guide + ']');
      });
      return lines.join('\n');
    }
    button.addEventListener('click', function () {
      var text = templateText();
      var copied = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error('Clipboard unavailable'));
      copied.then(function () {
        fallback.hidden = true;
        status.textContent = say('Copied.', '已复制。');
      }, function () {
        fallback.value = text;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
        status.textContent = say('Copy is blocked here. The text is selected below; press Ctrl+C.', '这里无法直接复制。下面的文字已选中，请按 Ctrl+C。');
      });
    });
  })();

  // ---- Using AI chapters: the "In this chapter" list marks the section being read,
  // which is the last heading that has passed the top third of the screen
  (function chapterContents() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.guide-sections a[href^="#"]'));
    var sections = links.map(function (link) {
      return { link: link, heading: document.getElementById(link.getAttribute('href').slice(1)) };
    }).filter(function (section) { return section.heading; });
    if (!sections.length) return;
    var READING_LINE = 1 / 3;
    var contents = $('guide-contents');
    var toContents = $('to-contents');
    // The end of the chapter: the self-check section. Reaching it once per visit counts as reading to the end.
    var chapterEnd = $('self-check');
    var endReported = false;
    scrollHandlers.push(function markCurrentSection() {
      var line = window.innerHeight * READING_LINE;
      var current = null;
      sections.forEach(function (section) { if (section.heading.getBoundingClientRect().top < line) current = section; });
      sections.forEach(function (section) { section.link.classList.toggle('is-current', section === current); });
      // Phones: offer the way back to the contents once they have scrolled out of view
      if (contents && toContents) toContents.classList.toggle('is-shown', contents.getBoundingClientRect().bottom < 0);
      if (chapterEnd && !endReported && chapterEnd.getBoundingClientRect().top < window.innerHeight * 0.8) {
        endReported = true;
        track('chapter-end', { lang: ZH ? 'zh' : 'en' });
      }
    });
  })();

  // ---- Check the work: the margin example. Moving revenue changes total profit ÷ total revenue,
  // while the simple average of the two margins never moves.
  (function marginCalculator() {
    var revenueA = $('rev-a');
    var revenueB = $('rev-b');
    if (!revenueA || !revenueB) return;
    var MARGIN_A = 0.10;
    var MARGIN_B = 0.30;
    var BAR_FULL = 0.30; // the highest possible answer fills its bar

    function money(amount) { return 'RM' + Math.round(amount).toLocaleString('en-GB'); }
    function tidy(number) { return Math.abs(number - Math.round(number)) < 0.05 ? String(Math.round(number)) : number.toFixed(1); }
    function percent(share) { return tidy(share * 100) + '%'; }
    function barWidth(share) { return (share / BAR_FULL * 100).toFixed(1) + '%'; }

    function describe(simple, weighted, profit, revenue) {
      if (weighted === null) return say('With no revenue at all, there is no margin to compare.', '没有收入，就没有利润率可比。');
      var gap = Math.abs(weighted - simple) * 100;
      var totals = say('Total profit is ' + money(profit) + ' on ' + money(revenue) + ' of revenue. ',
        '总收入 ' + money(revenue) + '，总利润 ' + money(profit) + '。');
      if (gap < 0.05) return totals + say('Both products bring in the same revenue, so the two answers agree.', '两种产品收入一样，所以两个答案相同。');
      return totals + say('The two answers differ by ' + tidy(gap) + ' percentage points.', '两个答案相差 ' + tidy(gap) + ' 个百分点。');
    }
    function update() {
      var a = Number(revenueA.value);
      var b = Number(revenueB.value);
      var profit = a * MARGIN_A + b * MARGIN_B;
      var simple = (MARGIN_A + MARGIN_B) / 2;
      var weighted = a + b > 0 ? profit / (a + b) : null;
      $('rev-a-out').textContent = money(a);
      $('rev-b-out').textContent = money(b);
      $('m-simple').textContent = percent(simple);
      $('bar-simple').style.width = barWidth(simple);
      $('m-weighted').textContent = weighted === null ? say('n/a', '无') : percent(weighted);
      $('bar-weighted').style.width = weighted === null ? '0%' : barWidth(weighted);
      $('calc-note').textContent = describe(simple, weighted, profit, a + b);
    }
    revenueA.addEventListener('input', update);
    revenueB.addEventListener('input', update);
    update();
  })();

  // ---- Judge whether it's worth it: three ways to get the same monthly work done, as fee plus the value of your time
  (function costCalculator() {
    var hoursInput = $('ai-hours');
    var rateInput = $('hour-value');
    if (!hoursInput || !rateInput) return;
    var DIY_HOURS = 12;
    var AI_FEE = 100;
    var HIRE_FEE = 400;
    var HIRE_HOURS = 1;
    var NAMES = say({ diy: 'Doing it yourself', ai: 'AI-assisted work', hire: 'Hiring a person' }, { diy: '自己做', ai: '用 AI 协助', hire: '请人做' });

    function money(amount) { return 'RM' + Math.round(amount).toLocaleString('en-GB'); }
    function tidy(number) { return Math.abs(number - Math.round(number)) < 0.05 ? String(Math.round(number)) : number.toFixed(1); }
    function update() {
      var hours = Number(hoursInput.value);
      var rate = Number(rateInput.value);
      var costs = { diy: DIY_HOURS * rate, ai: AI_FEE + hours * rate, hire: HIRE_FEE + HIRE_HOURS * rate };
      var highest = Math.max(costs.diy, costs.ai, costs.hire);
      var cheapest = 'diy';
      Object.keys(costs).forEach(function (key) {
        $('cost-' + key).textContent = money(costs[key]);
        $('bar-' + key).style.width = (costs[key] / highest * 100).toFixed(1) + '%';
        if (costs[key] < costs[cheapest]) cheapest = key;
      });
      $('ai-hours-out').textContent = say(hours + (hours === 1 ? ' hour' : ' hours'), hours + ' 小时');
      $('hour-value-out').textContent = money(rate);
      $('cost-note').textContent = say(NAMES[cheapest] + ' costs least here. At ' + money(rate) + ' an hour, the ' + money(AI_FEE) +
        ' subscription pays for itself only if AI saves you more than ' + tidy(AI_FEE / rate) + ' hours a month.',
        '这里最省钱的是' + NAMES[cheapest] + '。按每小时 ' + money(rate) + ' 算，AI 每月要帮你省下 ' + tidy(AI_FEE / rate) +
        ' 小时以上，' + money(AI_FEE) + ' 的订阅费才回本。');
    }
    hoursInput.addEventListener('input', update);
    rateInput.addEventListener('input', update);
    update();
  })();

  // ---- Check your understanding: tap an answer to see whether it's the best one, and why.
  // Without the script, the answers and the explanation simply show as text.
  (function quizzes() {
    each(document.querySelectorAll('.quiz'), function (quiz) {
      var answer = quiz.getAttribute('data-answer');
      var options = quiz.querySelectorAll('.quiz-option');
      var result = quiz.querySelector('.quiz-result');
      quiz.classList.add('is-ready');
      each(options, function (option) {
        option.setAttribute('aria-pressed', 'false');
        option.addEventListener('click', function () {
          var right = option.getAttribute('data-option') === answer;
          each(options, function (other) {
            other.classList.toggle('is-right', other.getAttribute('data-option') === answer);
            other.classList.toggle('is-wrong', other === option && !right);
            other.setAttribute('aria-pressed', other === option ? 'true' : 'false');
          });
          result.textContent = right ? say('Right.', '答对了。') : say('Not quite. The best answer is marked with a tick.', '不太对。最佳答案已打勾。');
          quiz.classList.add('is-answered');
        });
      });
    });
  })();

  // ---- One scroll listener for every part that follows the reader
  if (scrollHandlers.length) {
    var frameQueued = false;
    var onScroll = function () {
      if (frameQueued) return;
      frameQueued = true;
      window.requestAnimationFrame(function () {
        frameQueued = false;
        scrollHandlers.forEach(function (handler) { handler(); });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }
})();
