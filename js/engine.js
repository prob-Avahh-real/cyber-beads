/* cyber-beads engine.js — 纯逻辑层：棋盘、笔刷、填充、对称、历史、统计、序列化。
 * 无 DOM / 无 localStorage / 无随机源 / 无时钟 —— Node 可直接 require 测试。
 */
(function (root, factory) {
  var mod = factory(
    typeof module === 'object' && module.exports ? require('./data.js') : (root.CB && root.CB.DATA)
  );
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.CB = root.CB || {}; root.CB.Engine = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DATA) {
  'use strict';

  var SIZE = DATA.CONFIG.size;
  var MAX_HISTORY = DATA.CONFIG.maxHistory;

  function create(size) {
    size = size || SIZE;
    return { size: size, cells: new Array(size * size).fill(0) };
  }

  function inBounds(b, x, y) {
    return x >= 0 && y >= 0 && x < b.size && y < b.size;
  }

  function get(b, x, y) { return inBounds(b, x, y) ? b.cells[y * b.size + x] : null; }
  function set(b, x, y, code) {
    if (!inBounds(b, x, y)) return false;
    b.cells[y * b.size + x] = code || 0;
    return true;
  }
  function idx(b, x, y) { return y * b.size + x; }

  /* 笔刷：一次涂抹（pointer 按下到抬起的轨迹）。返回改动数。 */
  function stroke(b, points, code, symmetry) {
    var changed = 0;
    for (var i = 0; i < points.length; i++) {
      var pts = mirror(points[i][0], points[i][1], b.size, symmetry);
      for (var j = 0; j < pts.length; j++) {
        var p = pts[j];
        if (b.cells[p[1] * b.size + p[0]] !== code) { b.cells[p[1] * b.size + p[0]] = code; changed++; }
      }
    }
    return changed;
  }

  function erase(b, points, symmetry) {
    var changed = 0;
    for (var i = 0; i < points.length; i++) {
      var pts = mirror(points[i][0], points[i][1], b.size, symmetry);
      for (var j = 0; j < pts.length; j++) {
        var p = pts[j];
        if (b.cells[p[1] * b.size + p[0]] !== 0) { b.cells[p[1] * b.size + p[0]] = 0; changed++; }
      }
    }
    return changed;
  }

  /* 四邻域洪水填充：替换 (x,y) 所在连通区。 */
  function floodFill(b, x, y, code) {
    if (!inBounds(b, x, y)) return 0;
    var target = b.cells[y * b.size + x];
    if (target === code) return 0;
    var q = [y * b.size + x], changed = 0;
    while (q.length) {
      var i = q.pop();
      if (b.cells[i] !== target) continue;
      b.cells[i] = code; changed++;
      var cx = i % b.size, cy = (i - cx) / b.size;
      if (cx > 0) q.push(i - 1);
      if (cx < b.size - 1) q.push(i + 1);
      if (cy > 0) q.push(i - b.size);
      if (cy < b.size - 1) q.push(i + b.size);
    }
    return changed;
  }

  /* 对称镜像点集。sym: 'off' | 'h' | 'v' | '4' */
  function mirror(x, y, size, sym) {
    var out = [[x, y]];
    if (sym === 'h' || sym === '4') out.push([size - 1 - x, y]);
    if (sym === 'v' || sym === '4') out.push([x, size - 1 - y]);
    if (sym === '4') out.push([size - 1 - x, size - 1 - y]);
    return out;
  }

  /* 历史（快照栈）。约定：pushHistory 必须在【改动发生之前】调用，
   * 存入的是改前状态；undo/redo 恢复快照并维护 redo 栈。 */
  function newHistory() { return { undo: [], redo: [], max: MAX_HISTORY }; }
  function snapshot(b) { return b.cells.slice(); }
  function pushHistory(h, b) {
    h.undo.push(snapshot(b));
    if (h.undo.length > h.max) h.undo.shift();
    h.redo.length = 0;
  }
  function undo(h, b) {
    if (!h.undo.length) return null;
    h.redo.push(snapshot(b));
    var prev = h.undo.pop();
    b.cells = prev.slice();
    return b;
  }
  function redo(h, b) {
    if (!h.redo.length) return null;
    h.undo.push(snapshot(b));
    var next = h.redo.pop();
    b.cells = next.slice();
    return b;
  }
  function canUndo(h) { return h.undo.length > 0; }
  function canRedo(h) { return h.redo.length > 0; }

  /* 统计：按调色板顺序返回用量（count>0），并给 total。 */
  function stats(b) {
    var counts = {}, total = 0;
    for (var i = 0; i < b.cells.length; i++) {
      var c = b.cells[i];
      if (c) { counts[c] = (counts[c] || 0) + 1; total++; }
    }
    var used = [];
    for (var p = 0; p < DATA.PALETTE.length; p++) {
      var code = DATA.PALETTE[p].code;
      if (counts[code]) used.push({ code: code, name: DATA.PALETTE[p].name, hex: DATA.PALETTE[p].hex, count: counts[code] });
    }
    return { used: used, total: total };
  }

  /* 序列化：图案格式 {v,name,size,beads:{code:[[x,y]...]}} */
  function toPattern(b, name) {
    var beads = {};
    for (var i = 0; i < b.cells.length; i++) {
      var c = b.cells[i];
      if (!c) continue;
      if (!beads[c]) beads[c] = [];
      var x = i % b.size, y = (i - x) / b.size;
      beads[c].push([x, y]);
    }
    return { v: 1, name: name || 'cyber-beads', size: b.size, beads: beads };
  }

  /* 反序列化：图案格式 + 存档格式（cells 平铺数组）都能读。失败返回 {ok:false,reason}。 */
  function fromJSON(text, size) {
    size = size || SIZE;
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, reason: 'JSON 解析失败：' + e.message }; }
    if (!obj || typeof obj !== 'object') return { ok: false, reason: '不是有效的拼豆图案' };
    var b = create(size), dropped = 0;

    if (Array.isArray(obj.cells)) {
      for (var i = 0; i < size * size && i < obj.cells.length; i++) {
        var c = obj.cells[i];
        b.cells[i] = (c && DATA.colorByCode(c)) ? c : 0;
      }
      return { ok: true, board: b, dropped: dropped };
    }
    if (obj.beads && typeof obj.beads === 'object') {
      for (var code in obj.beads) {
        var valid = DATA.colorByCode(code) ? code : 0;
        if (!valid) { dropped += obj.beads[code].length; continue; }
        var pts = obj.beads[code];
        if (!Array.isArray(pts)) continue;
        for (var j = 0; j < pts.length; j++) {
          var p = pts[j];
          if (Array.isArray(p) && inBounds(b, p[0], p[1])) b.cells[p[1] * size + p[0]] = valid;
          else dropped++;
        }
      }
      return { ok: true, board: b, dropped: dropped };
    }
    return { ok: false, reason: '缺少 beads 或 cells 数据' };
  }

  /* 存档：cells 平铺 + savedAt */
  function toSave(b, name) {
    return { v: 1, name: name || 'cyber-beads', size: b.size, cells: b.cells, savedAt: Date.now() };
  }
  function fromSave(obj) {
    var r = fromJSON(JSON.stringify(obj));
    return r.ok ? r.board : null;
  }

  /* 样稿贴入：居中放置，越界部分裁剪。 */
  function applySample(b, sample) {
    var ox = Math.max(0, Math.floor((b.size - sample.w) / 2));
    var oy = Math.max(0, Math.floor((b.size - sample.h) / 2));
    for (var y = 0; y < sample.h; y++) {
      for (var x = 0; x < sample.w; x++) {
        var c = sample.cells[y * sample.w + x];
        if (c) {
          var tx = ox + x, ty = oy + y;
          if (inBounds(b, tx, ty)) b.cells[ty * b.size + tx] = c;
        }
      }
    }
    return b;
  }

  function clear(b) { b.cells = new Array(b.size * b.size).fill(0); return b; }
  function isEmpty(b) { for (var i = 0; i < b.cells.length; i++) if (b.cells[i]) return false; return true; }

  return {
    SIZE: SIZE, create: create, inBounds: inBounds, get: get, set: set, idx: idx,
    stroke: stroke, erase: erase, floodFill: floodFill, mirror: mirror,
    newHistory: newHistory, snapshot: snapshot, pushHistory: pushHistory,
    undo: undo, redo: redo, canUndo: canUndo, canRedo: canRedo,
    stats: stats, toPattern: toPattern, fromJSON: fromJSON, toSave: toSave, fromSave: fromSave,
    applySample: applySample, clear: clear, isEmpty: isEmpty
  };
});
