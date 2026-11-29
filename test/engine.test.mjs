import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../js/engine.js');
const D = require('../js/data.js');

const { SIZE, CONFIG } = { SIZE: E.SIZE, CONFIG: D.CONFIG };

test('engine: 棋盘尺寸为 29×29，初始全空', () => {
  const b = E.create();
  assert.equal(b.size, 29);
  assert.equal(b.cells.length, 29 * 29);
  assert.ok(E.isEmpty(b));
});

test('engine: 笔刷放置 + 越界安全', () => {
  const b = E.create();
  const changed = E.stroke(b, [[0, 0], [28, 28]], 'CY-01');
  assert.equal(changed, 2);
  assert.equal(E.get(b, 0, 0), 'CY-01');
  assert.equal(E.get(b, 28, 28), 'CY-01');
  // 越界坐标不崩溃、不生效
  E.stroke(b, [[29, 0]], 'CY-02');
  assert.equal(E.get(b, 29, 0), null);
});

test('engine: 对称镜像点集正确', () => {
  assert.deepEqual(E.mirror(3, 5, 29, 'off'), [[3, 5]]);
  assert.deepEqual(E.mirror(3, 5, 29, 'h'), [[3, 5], [25, 5]]);
  assert.deepEqual(E.mirror(3, 5, 29, 'v'), [[3, 5], [3, 23]]);
  assert.deepEqual(E.mirror(3, 5, 29, '4'), [[3, 5], [25, 5], [3, 23], [25, 23]]);
});

test('engine: 对称笔刷一次写四个镜像格', () => {
  const b = E.create();
  const changed = E.stroke(b, [[4, 4]], 'CY-02', '4');
  assert.equal(changed, 4);
  for (const [x, y] of [[4, 4], [24, 4], [4, 24], [24, 24]]) {
    assert.equal(E.get(b, x, y), 'CY-02');
  }
});

test('engine: 洪水填充只改连通区，不斜穿', () => {
  const b = E.create();
  // 左半区铺 CY-01，中间一列隔断
  for (let y = 0; y < 29; y++) {
    for (let x = 0; x < 14; x++) E.set(b, x, y, 'CY-01');
    E.set(b, 14, y, 'CY-13'); // 隔断墙
  }
  const changed = E.floodFill(b, 0, 0, 'CY-02');
  assert.equal(changed, 14 * 29);
  assert.equal(E.get(b, 0, 0), 'CY-02');
  assert.equal(E.get(b, 13, 0), 'CY-02');
  assert.equal(E.get(b, 14, 0), 'CY-13'); // 墙不变
  assert.equal(E.get(b, 15, 0), 0);        // 右侧空区未被填
});

test('engine: 撤销/重做栈（含上限，快照为改前状态）', () => {
  const b = E.create();
  const h = E.newHistory();
  E.pushHistory(h, b); E.stroke(b, [[0, 0]], 'CY-01');
  E.pushHistory(h, b); E.stroke(b, [[1, 1]], 'CY-02');
  assert.equal(E.get(b, 1, 1), 'CY-02');
  E.undo(h, b);
  assert.equal(E.get(b, 1, 1), 0);
  assert.equal(E.get(b, 0, 0), 'CY-01');
  E.redo(h, b);
  assert.equal(E.get(b, 1, 1), 'CY-02');
  assert.equal(E.canRedo(h), false);
  // 上限：超出 max 的历史被丢最旧
  const h2 = E.newHistory();
  const b2 = E.create();
  for (let i = 0; i < CONFIG.maxHistory + 10; i++) {
    E.pushHistory(h2, b2);
    E.stroke(b2, [[i % 29, Math.floor(i / 29)]], 'CY-01');
  }
  assert.ok(h2.undo.length <= CONFIG.maxHistory);
});

test('engine: 统计按调色板顺序且只含用过的颜色', () => {
  const b = E.create();
  E.stroke(b, [[0, 0], [1, 1], [2, 2]], 'CY-24');
  E.stroke(b, [[10, 10]], 'CY-01');
  const s = E.stats(b);
  assert.equal(s.total, 4);
  assert.deepEqual(s.used.map(u => u.code), ['CY-01', 'CY-24']);
  assert.equal(s.used[0].count, 1);
  assert.equal(s.used[1].count, 3);
});

test('engine: 图案序列化往返（含对称数据）', () => {
  const b = E.create();
  E.stroke(b, [[5, 5]], 'CY-07', '4');
  const json = JSON.stringify(E.toPattern(b, '测试图案'));
  const r = E.fromJSON(json);
  assert.ok(r.ok, r.reason);
  assert.equal(r.board.size, 29);
  for (const [x, y] of [[5, 5], [23, 5], [5, 23], [23, 23]]) {
    assert.equal(E.get(r.board, x, y), 'CY-07');
  }
});

test('engine: 存档格式（cells 平铺）往返', () => {
  const b = E.create();
  E.stroke(b, [[3, 3]], 'CY-01');
  const save = E.toSave(b, '自动保存');
  const back = E.fromSave(save);
  assert.equal(E.get(back, 3, 3), 'CY-01');
});

test('engine: 非法 JSON / 非法色号可观测失败', () => {
  assert.equal(E.fromJSON('not json').ok, false);
  assert.equal(E.fromJSON('{"foo":1}').ok, false);
  const bad = JSON.stringify({ v: 1, name: 'x', size: 29, beads: { 'NOPE': [[0, 0]], 'CY-01': [[1, 1], [99, 99]] } });
  const r = E.fromJSON(bad);
  assert.ok(r.ok);
  assert.equal(r.dropped, 2); // 1 个非法色号 + 1 个越界
  assert.equal(E.get(r.board, 1, 1), 'CY-01');
  assert.equal(E.get(r.board, 0, 0), 0);
});

test('engine: 样稿居中贴入且不越界', () => {
  const b = E.create();
  const ghost = D.SAMPLES[0];
  E.applySample(b, ghost);
  // 幽灵 w=11,h=12 → 居中起点 (9,8)；找第一个非空格
  assert.equal(E.get(b, 9 + 3, 8), 'CY-01'); // 顶部中间
  const s = E.stats(b);
  assert.ok(s.total > 0);
  // 样稿数据本身有效：矩形（11×12）、色号都在调色板内
  assert.equal(ghost.w, 11);
  assert.equal(ghost.h, 12);
  assert.equal(ghost.cells.length, 11 * 12);
});

test('data: 调色板色号唯一、hex 合法、名称齐全', () => {
  const codes = D.PALETTE.map(p => p.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const p of D.PALETTE) {
    assert.match(p.code, /^CY-\d{2}$/);
    assert.match(p.hex, /^#[0-9a-fA-F]{6}$/);
    assert.ok(p.name && p.name.length > 0);
  }
  assert.equal(D.colorByCode('CY-01').hex, '#00f0ff');
  assert.equal(D.colorByCode('NOPE'), null);
});

test('data: 每个样稿的字符都有映射且生成非空', () => {
  for (const s of D.SAMPLES) {
    assert.ok(s.cells.length > 0);
    assert.ok(s.cells.some(c => c !== 0), '样稿不能全空');
    assert.ok(s.w <= SIZE && s.h <= SIZE, '样稿必须能放进 29×29');
    const usedCodes = new Set(s.cells.filter(Boolean));
    for (const c of usedCodes) assert.ok(D.colorByCode(c), `样稿色号 ${c} 不在调色板`);
  }
});
