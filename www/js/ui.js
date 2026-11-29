/* cyber-beads ui.js — 浏览器层：Canvas 渲染（sprite 缓存）、DOM 小部件、导出。
 * 依赖 window.CB.DATA / window.CB.Engine；不含交互规则（规则在 main.js）。
 */
(function (root) {
  'use strict';
  var D = root.CB.DATA, E = root.CB.Engine;
  var UI = {};

  /* ---------- 渲染器 ---------- */
  function makeRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var view = { zoom: 1, ox: 0, oy: 0, cursor: null, showGrid: true, hover: null };
    var spriteCache = {};   // key: code|cellPx → canvas
    var pegCache = {};      // key: cellPx → canvas

    function lighten(hex, f) {
      var n = parseInt(hex.slice(1), 16);
      var r = Math.min(255, Math.round(((n >> 16) & 255) + 255 * f));
      var g = Math.min(255, Math.round(((n >> 8) & 255) + 255 * f));
      var b = Math.min(255, Math.round((n & 255) + 255 * f));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }
    function darken(hex, f) {
      var n = parseInt(hex.slice(1), 16);
      var r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - f)));
      var g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - f)));
      var b = Math.max(0, Math.round((n & 255) * (1 - f)));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }

    function beadSprite(code, cell) {
      var key = code + '|' + cell;
      if (spriteCache[key]) return spriteCache[key];
      var c = document.createElement('canvas');
      var dpr = window.devicePixelRatio || 1;
      c.width = c.height = Math.max(2, Math.ceil(cell * dpr));
      var g = c.getContext('2d');
      g.scale(dpr, dpr);
      var color = D.colorByCode(code);
      var hex = color ? color.hex : '#888';
      var cx = cell / 2, r = cell * 0.40;
      if (cell >= 10) { // 只有大颗粒才烘焙辉光
        g.shadowColor = hex;
        g.shadowBlur = cell * 0.55;
      }
      var grad = g.createRadialGradient(cx - r * 0.35, cx - r * 0.35, r * 0.1, cx, cx, r);
      grad.addColorStop(0, lighten(hex, 0.55));
      grad.addColorStop(0.45, hex);
      grad.addColorStop(1, darken(hex, 0.38));
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.14)';
      g.lineWidth = Math.max(0.6, cell * 0.04);
      g.stroke();
      spriteCache[key] = c;
      return c;
    }
    function pegSprite(cell) {
      var key = 'peg|' + cell;
      if (pegCache[key]) return pegCache[key];
      var c = document.createElement('canvas');
      var dpr = window.devicePixelRatio || 1;
      c.width = c.height = Math.max(2, Math.ceil(cell * dpr));
      var g = c.getContext('2d');
      g.scale(dpr, dpr);
      var cx = cell / 2;
      g.fillStyle = '#1a2745';
      g.beginPath(); g.arc(cx, cx, Math.max(0.8, cell * 0.13), 0, Math.PI * 2); g.fill();
      pegCache[key] = c;
      return c;
    }

    function fit() {
      var cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return;
      var board = E.SIZE;
      var pad = 10;
      view.zoom = Math.max(0.3, Math.min((cw - pad * 2) / board, (ch - pad * 2) / board));
      view.ox = (cw - board * view.zoom) / 2;
      view.oy = (ch - board * view.zoom) / 2;
    }
    function cellAt(px, py) {
      var x = Math.floor((px - view.ox) / view.zoom);
      var y = Math.floor((py - view.oy) / view.zoom);
      return { x: x, y: y, inBounds: x >= 0 && y >= 0 && x < E.SIZE && y < E.SIZE };
    }

    function draw(board, opts) {
      opts = opts || {};
      var cw = canvas.clientWidth, ch = canvas.clientHeight;
      var dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      // 板底
      ctx.fillStyle = '#080d1c';
      ctx.fillRect(view.ox, view.oy, E.SIZE * view.zoom, E.SIZE * view.zoom);
      var cell = view.zoom;
      // 网格（够大才画）
      if (view.showGrid && cell >= 7) {
        ctx.strokeStyle = 'rgba(42,58,100,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var i = 0; i <= E.SIZE; i++) {
          var p = view.ox + i * cell;
          ctx.moveTo(p, view.oy); ctx.lineTo(p, view.oy + E.SIZE * cell);
          ctx.moveTo(view.ox, p); ctx.lineTo(view.ox + E.SIZE * cell, p);
        }
        ctx.stroke();
      }
      // 豆子
      for (var y = 0; y < E.SIZE; y++) {
        for (var x = 0; x < E.SIZE; x++) {
          var code = E.get(board, x, y);
          var spr = code ? beadSprite(code, cell) : pegSprite(cell);
          ctx.drawImage(spr, view.ox + x * cell + (cell - spr.width / dpr) / 2, view.oy + y * cell + (cell - spr.height / dpr) / 2, spr.width / dpr, spr.height / dpr);
        }
      }
      // 光标幽灵格
      var cur = opts.cursor || view.cursor;
      if (cur && cur.active && cur.x >= 0 && cur.y >= 0 && cur.x < E.SIZE && cur.y < E.SIZE) {
        ctx.strokeStyle = opts.cursorColor || '#00f0ff';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(view.ox + cur.x * cell - 1, view.oy + cur.y * cell - 1, cell + 2, cell + 2);
        ctx.setLineDash([]);
      }
    }

    return { view: view, fit: fit, cellAt: cellAt, draw: draw, clearSpriteCache: function () { spriteCache = {}; pegCache = {}; } };
  }

  /* ---------- 导出 PNG（独立离屏画布） ---------- */
  function exportPNG(board, scale, margin) {
    scale = scale || D.CONFIG.cellBase; margin = margin || D.CONFIG.exportMargin;
    var size = E.SIZE * scale + margin * 2;
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    g.fillStyle = '#04060d';
    g.fillRect(0, 0, size, size);
    var cache = {};
    for (var y = 0; y < E.SIZE; y++) {
      for (var x = 0; x < E.SIZE; x++) {
        var code = E.get(board, x, y);
        if (!code) continue;
        if (!cache[code]) {
          var s = document.createElement('canvas');
          s.width = s.height = scale;
          var sg = s.getContext('2d');
          var hex = D.colorByCode(code).hex;
          var cx = scale / 2, r = scale * 0.42;
          sg.shadowColor = hex; sg.shadowBlur = scale * 0.5;
          var grad = sg.createRadialGradient(cx - r * 0.35, cx - r * 0.35, r * 0.1, cx, cx, r);
          var n = parseInt(hex.slice(1), 16);
          grad.addColorStop(0, 'rgb(' + Math.min(255, ((n >> 16) & 255) + 120) + ',' + Math.min(255, ((n >> 8) & 255) + 120) + ',' + Math.min(255, (n & 255) + 120) + ')');
          grad.addColorStop(1, hex);
          sg.fillStyle = grad;
          sg.beginPath(); sg.arc(cx, cx, r, 0, Math.PI * 2); sg.fill();
          cache[code] = s;
        }
        g.drawImage(cache[code], margin + x * scale, margin + y * scale);
      }
    }
    return c;
  }

  /* ---------- DOM 小部件 ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function renderPalette(container, currentCode, onPick) {
    container.innerHTML = '';
    D.PALETTE.forEach(function (p) {
      var b = el('button', 'swatch' + (p.code === currentCode ? ' active' : ''), '');
      b.title = p.code + ' ' + p.name;
      b.style.background = p.hex;
      b.addEventListener('click', function () { onPick(p.code); });
      container.appendChild(b);
    });
  }

  function renderStats(container, board) {
    container.innerHTML = '';
    var s = E.stats(board);
    if (!s.used.length) {
      container.appendChild(el('div', 'stats-empty', '画布还是空的 —— 点几颗豆子试试'));
      return;
    }
    s.used.forEach(function (u) {
      var row = el('div', 'stat-row');
      var dot = el('span', 'stat-dot'); dot.style.background = u.hex;
      var name = el('span', 'stat-name', u.name);
      var code = el('span', 'stat-code', u.code);
      var count = el('span', 'stat-count', '×' + u.count);
      row.appendChild(dot); row.appendChild(name); row.appendChild(code); row.appendChild(count);
      container.appendChild(row);
    });
    var foot = el('div', 'stats-foot', '共 ' + s.total + ' 颗 · ' + s.used.length + ' 色');
    container.appendChild(foot);
  }

  function statsAsText(board, title) {
    var s = E.stats(board);
    var lines = [(title || '赛博拼豆') + ' 用料清单'];
    s.used.forEach(function (u) { lines.push(u.name + ' ' + u.code + ' ×' + u.count); });
    lines.push('合计：' + s.total + ' 颗');
    return lines.join('\n');
  }

  /* toast：合并同类 + 上限 2 条 */
  var toastState = { last: null, count: 0 };
  function toast(msg, kind) {
    var box = document.getElementById('toasts');
    if (!box) return;
    while (box.children.length >= 2) box.removeChild(box.firstChild);
    var t = el('div', 'toast' + (kind ? ' toast-' + kind : ''), msg);
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2200);
  }

  UI.makeRenderer = makeRenderer;
  UI.exportPNG = exportPNG;
  UI.renderPalette = renderPalette;
  UI.renderStats = renderStats;
  UI.statsAsText = statsAsText;
  UI.toast = toast;
  UI.el = el;

  root.CB.UI = UI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
