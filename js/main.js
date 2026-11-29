/* cyber-beads main.js — 组装层：真实时钟、localStorage、输入（触控/鼠标/键盘/指环/手杖）、导出导入。
 * 规则都在 Engine；这里只做接线。
 */
(function (root) {
  'use strict';
  var D = root.CB.DATA, E = root.CB.Engine, UI = root.CB.UI;
  var $ = function (id) { return document.getElementById(id); };

  var board = E.create();
  var history = E.newHistory();
  var state = {
    tool: 'pen',          // pen | eraser | fill | picker
    symmetry: 'off',      // off | h | v | 4
    color: D.PALETTE[0].code,
    showGrid: true,
    deviceCursor: { x: 14, y: 14, active: false },
    dirty: false,
    saveTimer: null
  };

  var canvas = $('board');
  var renderer = UI.makeRenderer(canvas);

  /* ---------- 核心操作（先快照，再改动 —— 引擎约定） ---------- */
  function beginOp() { E.pushHistory(history, board); }
  function commitUI() { render(); renderStatsPanel(); renderPaletteUI(); scheduleSave(); }

  function paintCell(x, y, code) {
    if (!E.inBounds(board, x, y)) return;
    if (state.tool === 'pen') { beginOp(); E.stroke(board, [[x, y]], code, state.symmetry); }
    else { beginOp(); E.erase(board, [[x, y]], state.symmetry); }
    commitUI();
  }
  /* 纯引擎落笔（不碰历史栈）—— 拖拽笔画在 pointerdown 已 beginOp */
  function strokeCell(x, y) {
    if (!E.inBounds(board, x, y)) return;
    if (state.tool === 'pen') E.stroke(board, [[x, y]], state.color, state.symmetry);
    else E.erase(board, [[x, y]], state.symmetry);
  }
  /* 笔刷连线：拖动时补中间点，避免快拖漏格 */
  function paintLine(x0, y0, x1, y1) {
    if (!E.inBounds(board, x0, y0) || !E.inBounds(board, x1, y1)) return;
    var pts = [];
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
    var x = x0, y = y0;
    while (true) {
      pts.push([x, y]);
      if (x === x1 && y === y1) break;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    if (state.tool === 'pen') E.stroke(board, pts, state.color, state.symmetry);
    else E.erase(board, pts, state.symmetry);
  }
  function tapCell(x, y) {
    if (!E.inBounds(board, x, y)) return;
    if (state.tool === 'fill') {
      beginOp();
      E.floodFill(board, x, y, state.color);
      commitUI();
    } else if (state.tool === 'picker') {
      var c = E.get(board, x, y);
      if (c) { setColor(c); }
    } else {
      paintCell(x, y, state.color);
    }
  }

  function setTool(t) {
    state.tool = t;
    document.querySelectorAll('[data-tool]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === t);
    });
    canvas.style.cursor = (t === 'picker' ? 'crosshair' : t === 'fill' ? 'cell' : 'pointer');
  }
  function setSymmetry(s) {
    state.symmetry = s;
    document.querySelectorAll('[data-sym]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.sym === s);
    });
    $('sym-label').textContent = { off: '对称:关', h: '对称:左右', v: '对称:上下', '4': '对称:四向' }[s];
  }
  function setColor(code) {
    state.color = code;
    var p = D.colorByCode(code);
    var chip = $('current-color');
    chip.style.background = p.hex;
    chip.title = p.code + ' ' + p.name;
    $('current-name').textContent = p.name;
    renderPaletteUI();
  }
  function cycleColor(delta) {
    var i = D.PALETTE.findIndex(function (p) { return p.code === state.color; });
    setColor(D.PALETTE[(i + delta + D.PALETTE.length) % D.PALETTE.length].code);
  }

  function undo() {
    if (!E.canUndo(history)) { UI.toast('没有可撤销的操作', 'warn'); return; }
    E.undo(history, board);
    commitUI();
  }
  function redo() {
    if (!E.canRedo(history)) { UI.toast('没有可重做的操作', 'warn'); return; }
    E.redo(history, board);
    commitUI();
  }
  function clearBoard() {
    if (!E.isEmpty(board) && !window.confirm('清空整个拼豆板？此操作可撤销。')) return;
    beginOp();
    E.clear(board);
    commitUI();
    UI.toast('已清空（可撤销）');
  }
  function loadSample(i) {
    if (!window.confirm('载入样稿将替换当前画布（可撤销）。继续？')) return;
    beginOp();
    E.applySample(board, D.SAMPLES[i]);
    commitUI();
    UI.toast('已载入样稿：' + D.SAMPLES[i].name);
  }

  /* ---------- 渲染 ---------- */
  function render() {
    renderer.draw(board, { cursor: state.deviceCursor });
    var c = state.deviceCursor;
    $('coord').textContent = c.active ? (c.x + ',' + c.y) : '—';
    $('saved-chip').textContent = state.dirty ? '未保存' : '已保存';
    $('saved-chip').classList.toggle('dirty', state.dirty);
    updateUndoButtons();
  }
  function updateUndoButtons() {
    $('btn-undo').disabled = !E.canUndo(history);
    $('btn-redo').disabled = !E.canRedo(history);
  }
  function renderPaletteUI() {
    UI.renderPalette($('palette'), state.color, setColor);
  }
  function renderStatsPanel() {
    UI.renderStats($('stats'), board);
  }

  /* ---------- 存储 ---------- */
  function scheduleSave() {
    state.dirty = true;
    render();
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(save, 400);
  }
  function save() {
    try {
      var name = $('title-input').value.trim() || '未命名图案';
      localStorage.setItem(D.CONFIG.autosaveKey, JSON.stringify(E.toSave(board, name)));
      state.dirty = false;
      render();
    } catch (err) {
      UI.toast('保存失败：' + err.message, 'err');
    }
  }
  function load() {
    try {
      var raw = localStorage.getItem(D.CONFIG.autosaveKey);
      if (!raw) return false;
      var r = E.fromJSON(raw);
      if (!r.ok) { UI.toast('存档损坏，已忽略：' + r.reason, 'warn'); return false; }
      board = r.board;
      $('title-input').value = JSON.parse(raw).name || '未命名图案';
      return true;
    } catch (err) { return false; }
  }

  /* ---------- 导出 / 导入 ---------- */
  function download(url, filename) {
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function ts() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function exportPNG() {
    var c = UI.exportPNG(board, D.CONFIG.cellBase, D.CONFIG.exportMargin);
    c.toBlob(function (blob) {
      download(URL.createObjectURL(blob), 'cyber-beads-' + ts() + '.png');
      UI.toast('PNG 已导出（' + c.width + '×' + c.height + '）');
    });
  }
  function exportJSON() {
    var name = $('title-input').value.trim() || 'cyber-beads';
    var blob = new Blob([JSON.stringify(E.toPattern(board, name), null, 2)], { type: 'application/json' });
    download(URL.createObjectURL(blob), name.replace(/[^\w\u4e00-\u9fa5-]+/g, '-') + '.json');
    UI.toast('图案 JSON 已导出');
  }
  function copyList() {
    var name = $('title-input').value.trim() || '未命名图案';
    navigator.clipboard.writeText(UI.statsAsText(board, name)).then(
      function () { UI.toast('用料清单已复制到剪贴板'); },
      function () { UI.toast('剪贴板不可用，请用导出 JSON', 'warn'); }
    );
  }
  function importJSON(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var r = E.fromJSON(reader.result);
      if (!r.ok) { UI.toast('导入失败：' + r.reason, 'err'); return; }
      beginOp();
      board = r.board;
      commitUI();
      UI.toast('已导入图案' + (r.dropped ? '（跳过 ' + r.dropped + ' 个无效点）' : ''));
    };
    reader.readAsText(file);
  }

  /* ---------- 指针输入（触控 + 鼠标） ---------- */
  var pointers = new Map();       // active pointers: id → {x,y}
  var drawing = false;
  var lastCell = null;
  var pinchStart = null;

  canvas.addEventListener('pointerdown', function (e) {
    // 合成事件（自动化/测试）没有活动指针，setPointerCapture 会抛 NotFoundError
    if (e.isTrusted) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drawing = true;
      lastCell = renderer.cellAt(relX(e), relY(e));
      if (state.tool === 'fill' || state.tool === 'picker') {
        tapCell(lastCell.x, lastCell.y);
      } else {
        beginOp();
        if (lastCell.inBounds) strokeCell(lastCell.x, lastCell.y);
        render();
        renderStatsPanel();
        scheduleSave();
      }
    } else if (pointers.size === 2) {
      // 第二根手指：进入缩放/平移，结束当前画笔
      drawing = false;
      pinchStart = pinchSnapshot();
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var p = renderer.cellAt(relX(e), relY(e));
    if (pointers.size >= 2) {
      var now = pinchSnapshot();
      if (pinchStart && now) {
        var v = renderer.view;
        v.zoom = Math.min(6, Math.max(0.3, pinchStart.zoom * (now.dist / pinchStart.dist)));
        v.ox = now.cx - (pinchStart.cx - pinchStart.ox) * (v.zoom / pinchStart.zoom);
        v.oy = now.cy - (pinchStart.cy - pinchStart.oy) * (v.zoom / pinchStart.zoom);
        renderer.clearSpriteCache();
        render();
      }
      return;
    }
    if (drawing && lastCell && p.inBounds && (state.tool === 'pen' || state.tool === 'eraser')) {
      if (p.x !== lastCell.x || p.y !== lastCell.y) {
        paintLine(lastCell.x, lastCell.y, p.x, p.y);
        lastCell = p;
        render();
        scheduleSave();
      }
    } else {
      renderer.view.hover = p.inBounds ? p : null;
      render();
    }
  });
  function endPointer(e) {
    var wasDrawing = drawing;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      drawing = false; lastCell = null; pinchStart = null;
      if (wasDrawing) { renderStatsPanel(); render(); }
    } else if (pointers.size === 1) {
      pinchStart = null;
      var it = pointers.values().next().value;
      drawing = true;
      lastCell = renderer.cellAt(relX(it.x), relY(it.y));
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var v = renderer.view;
    var p = renderer.cellAt(relX(e), relY(e));
    var oldZoom = v.zoom;
    v.zoom = Math.min(6, Math.max(0.3, v.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
    // 以指针位置为锚缩放
    v.ox = relX(e) - (relX(e) - v.ox) * (v.zoom / oldZoom);
    v.oy = relY(e) - (relY(e) - v.oy) * (v.zoom / oldZoom);
    renderer.clearSpriteCache();
    render();
  }, { passive: false });

  function relX(e) { return e.clientX - canvas.getBoundingClientRect().left; }
  function relY(e) { return e.clientY - canvas.getBoundingClientRect().top; }
  function pinchSnapshot() {
    if (pointers.size < 2) return null;
    var pts = Array.from(pointers.values());
    var dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
    return {
      dist: Math.max(20, Math.sqrt(dx * dx + dy * dy)),
      cx: (pts[0].x + pts[1].x) / 2 - canvas.getBoundingClientRect().left,
      cy: (pts[0].y + pts[1].y) / 2 - canvas.getBoundingClientRect().top,
      zoom: renderer.view.zoom, ox: renderer.view.ox, oy: renderer.view.oy
    };
  }

  /* ---------- 键盘 ---------- */
  document.addEventListener('keydown', function (e) {
    var mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.key === '[') cycleColor(-1);
    else if (e.key === ']') cycleColor(1);
  });

  /* ---------- 智能设备输入（阈值沿用 AGENTS.md 惯例；真机未验证） ---------- */
  var lastRingMove = 0, lastRingShake = 0, prevBeta = null, prevGamma = null;
  var lastCaneMove = 0, lastCaneTap = 0;
  var device = { ring: false, cane: false };

  function setDeviceStatus() {
    var parts = [];
    if (device.ring) parts.push('指环');
    if (device.cane) parts.push('手杖');
    $('device-chip').textContent = parts.length ? '⌖ ' + parts.join('+') + ' 已连接' : '⌖ 未连接设备';
  }
  function moveDeviceCursor(dx, dy) {
    var c = state.deviceCursor;
    c.active = true;
    c.x = Math.max(0, Math.min(E.SIZE - 1, c.x + dx));
    c.y = Math.max(0, Math.min(E.SIZE - 1, c.y + dy));
    render();
  }
  function devicePlace() {
    var c = state.deviceCursor;
    if (!c.active) { c.active = true; render(); }
    tapCell(c.x, c.y);
  }

  function initRing() {
    var onOrient = function (e) {
      if (e.beta === null || e.gamma === null) return;
      device.ring = true;
      var now = Date.now();
      var beta = e.beta, gamma = e.gamma;
      if (prevBeta !== null && (Math.abs(beta - prevBeta) > 20 || Math.abs(gamma - prevGamma) > 20)) {
        if (now - lastRingShake > 600) { lastRingShake = now; devicePlace(); return; }
      }
      prevBeta = beta; prevGamma = gamma;
      if (now - lastRingMove < 160) return;
      var moved = false;
      if (gamma > 12) { moveDeviceCursor(1, 0); moved = true; }
      else if (gamma < -12) { moveDeviceCursor(-1, 0); moved = true; }
      else if (beta > 12) { moveDeviceCursor(0, 1); moved = true; }
      else if (beta < -12) { moveDeviceCursor(0, -1); moved = true; }
      if (moved) lastRingMove = now;
    };
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      $('btn-ring').style.display = 'inline-block';
    } else if (typeof DeviceOrientationEvent !== 'undefined') {
      window.addEventListener('deviceorientation', onOrient);
    }
    return onOrient;
  }
  var ringHandler = initRing();
  $('btn-ring').addEventListener('click', function () {
    DeviceOrientationEvent.requestPermission().then(function (res) {
      if (res === 'granted') {
        window.addEventListener('deviceorientation', ringHandler);
        $('btn-ring').style.display = 'none';
        UI.toast('指环已连接：倾斜移动光标，甩动落豆');
      } else {
        UI.toast('未授权设备姿态权限', 'warn');
      }
    });
  });
  function initCane() {
    if (typeof DeviceMotionEvent === 'undefined') return;
    window.addEventListener('devicemotion', function (e) {
      var a = e.accelerationIncludingGravity;
      // 数值守卫：桌面/无头浏览器会发全 null 读数；null - 9.8 = -9.8 会让 mag 假性 > 8 误触落豆
      if (!a || typeof a.x !== 'number' || typeof a.y !== 'number' || typeof a.z !== 'number') return;
      device.cane = true;
      var now = Date.now();
      var gx = a.x, gy = a.y, gz = a.z - 9.8;
      var mag = Math.sqrt(gx * gx + gy * gy + gz * gz);
      if (mag > 8 && now - lastCaneTap > 500) { lastCaneTap = now; devicePlace(); return; }
      if (mag > 25 && now - lastCaneTap > 500) { lastCaneTap = now; undo(); return; }
      if (now - lastCaneMove < 160) return;
      if (Math.abs(gx) > 3) moveDeviceCursor(gx > 0 ? 1 : -1, 0);
      else if (Math.abs(gy) > 3) moveDeviceCursor(0, gy > 0 ? 1 : -1);
      lastCaneMove = now;
    });
  }
  initCane();
  setInterval(setDeviceStatus, 1000);
  setDeviceStatus();

  /* ---------- 面板（移动端滑出） ---------- */
  $('btn-panel').addEventListener('click', function () {
    document.body.classList.toggle('panel-open');
  });
  $('panel-close').addEventListener('click', function () {
    document.body.classList.remove('panel-open');
  });

  /* ---------- 接线 ---------- */
  document.querySelectorAll('[data-tool]').forEach(function (b) {
    b.addEventListener('click', function () { setTool(b.dataset.tool); });
  });
  document.querySelectorAll('[data-sym]').forEach(function (b) {
    b.addEventListener('click', function () { setSymmetry(b.dataset.sym); });
  });
  $('btn-undo').addEventListener('click', undo);
  $('btn-redo').addEventListener('click', redo);
  $('btn-clear').addEventListener('click', clearBoard);
  $('btn-grid').addEventListener('click', function () {
    state.showGrid = !state.showGrid;
    $('btn-grid').classList.toggle('active', state.showGrid);
    render();
  });
  $('btn-zoomin').addEventListener('click', function () {
    var v = renderer.view;
    v.zoom = Math.min(6, v.zoom * 1.25);
    renderer.clearSpriteCache(); render();
  });
  $('btn-zoomout').addEventListener('click', function () {
    var v = renderer.view;
    v.zoom = Math.max(0.3, v.zoom * 0.8);
    renderer.clearSpriteCache(); render();
  });
  $('btn-fit').addEventListener('click', function () {
    renderer.fit(); renderer.clearSpriteCache(); render();
  });
  $('btn-export-png').addEventListener('click', exportPNG);
  $('btn-export-json').addEventListener('click', exportJSON);
  $('btn-copy-list').addEventListener('click', copyList);
  $('btn-import').addEventListener('click', function () { $('file-input').click(); });
  $('file-input').addEventListener('change', function () {
    if (this.files && this.files[0]) importJSON(this.files[0]);
    this.value = '';
  });
  $('btn-sample-0').addEventListener('click', function () { loadSample(0); });
  $('btn-sample-1').addEventListener('click', function () { loadSample(1); });
  $('title-input').addEventListener('change', scheduleSave);
  window.addEventListener('beforeunload', function () { if (state.dirty) save(); });
  window.addEventListener('resize', function () {
    renderer.fit(); renderer.clearSpriteCache(); render();
  });

  /* ---------- 启动 ---------- */
  function boot() {
    var loaded = load();
    setTool('pen');
    setSymmetry('off');
    setColor(state.color);
    renderPaletteUI();
    renderStatsPanel();
    if (!loaded) UI.toast('空白 29×29 拼豆板 —— 开始布线');
    renderer.fit();
    renderer.clearSpriteCache();
    render();
  }
  boot();

  /* 程序化控制面：硬件适配 / 自动化测试 / 未来外设统一走这里 */
  root.CB.APP = {
    getBoard: function () { return board; },
    getHistory: function () { return history; },
    getState: function () { return state; },
    getRenderer: function () { return renderer; },
    setTool: setTool, setSymmetry: setSymmetry, setColor: setColor,
    undo: undo, redo: redo, tap: tapCell,
    commitUI: commitUI, save: save, load: load
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
