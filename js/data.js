/* cyber-beads data.js — 内容层：调色板 / 样稿 / 配置。
 * UMD：浏览器挂在 window.CB.DATA，Node 可 require 供测试。
 * 新增颜色 = PALETTE 加一行；新增样稿 = SAMPLES 加一个条目，核心循环不动。
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.CB = root.CB || {}; root.CB.DATA = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 赛博色号（自制编号 CY-xx，非 Perler 官方色号） */
  var PALETTE = [
    { code: 'CY-01', name: '霓虹青', hex: '#00f0ff' },
    { code: 'CY-02', name: '荧光粉', hex: '#ff2d95' },
    { code: 'CY-03', name: '电路黄', hex: '#ffe14d' },
    { code: 'CY-04', name: '磷光绿', hex: '#3dff8f' },
    { code: 'CY-05', name: '熔岩橙', hex: '#ff8a2a' },
    { code: 'CY-06', name: '火线红', hex: '#ff3b3b' },
    { code: 'CY-07', name: '等离子紫', hex: '#a06bff' },
    { code: 'CY-08', name: '星云蓝', hex: '#3d7bff' },
    { code: 'CY-09', name: '极光绿', hex: '#00ffc8' },
    { code: 'CY-10', name: '全息白', hex: '#e8f4ff' },
    { code: 'CY-11', name: '月光灰', hex: '#9aa7c4' },
    { code: 'CY-12', name: '暗钢灰', hex: '#55617a' },
    { code: 'CY-13', name: '虚空黑', hex: '#141827' },
    { code: 'CY-14', name: '樱花粉', hex: '#ffa8d4' },
    { code: 'CY-15', name: '沙金', hex: '#ffcf7a' },
    { code: 'CY-16', name: '丛林绿', hex: '#1be05e' },
    { code: 'CY-17', name: '深钴蓝', hex: '#2a4bff' },
    { code: 'CY-18', name: '靛青紫', hex: '#4737d8' },
    { code: 'CY-19', name: '血橙', hex: '#ff5c2a' },
    { code: 'CY-20', name: '玫瑰红', hex: '#ff7096' },
    { code: 'CY-21', name: '天青', hex: '#7ae0ff' },
    { code: 'CY-22', name: '薰衣草', hex: '#c9b1ff' },
    { code: 'CY-23', name: '骨白', hex: '#f2ead8' },
    { code: 'CY-24', name: '铜棕', hex: '#9c6b3f' }
  ];

  function colorByCode(code) {
    for (var i = 0; i < PALETTE.length; i++) if (PALETTE[i].code === code) return PALETTE[i];
    return null;
  }

  /* 样稿：字符串行，'.' = 空，其余字符 → charMap 里的色号。 */
  function parseSample(def) {
    var rows = def.rows;
    var map = def.charMap;
    var h = rows.length, w = rows[0].length;
    var cells = new Array(w * h).fill(0);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var c = rows[y][x];
        if (c !== '.' && map[c]) cells[y * w + x] = PALETTE[map[c] - 1].code;
      }
    }
    return { name: def.name, w: w, h: h, cells: cells };
  }

  var SAMPLES = [
    parseSample({
      name: '霓虹幽灵 NEON GHOST',
      charMap: { C: 1, W: 10, M: 2 },
      rows: [
        '..CCCCCCC..',
        '.CCCCCCCCC.',
        'CCCCCCCCCCC',
        'CCWCCCCCWCC',
        'CCWCCCCCWCC',
        'CCCCCCCCCCC',
        'CCCCCCCCCCC',
        'CCMCCCCCMCC',
        'CCCCCCCCCCC',
        'CCCCCCCCCCC',
        'C.C.C.C.C.C',
        'C.C.C.C.C.C'
      ]
    }),
    parseSample({
      name: '故障之心 GLITCH HEART',
      charMap: { M: 2, W: 10, Y: 3 },
      rows: [
        '..MM.....MM..',
        '.MMMM...MMMM.',
        'MMMWWMMMMMMM',
        'MMMMYYMMMMMM',
        'MMMMMMMMMMMMM',
        '.MMMMMMMMMMM.',
        '..MMMMMMMMM..',
        '...MMMMMMM...',
        '....MMMMM....',
        '.....MMM.....',
        '......M......'
      ]
    })
  ];

  var CONFIG = {
    size: 29,                 // 标准 Perler 大方板 29×29
    maxHistory: 100,
    autosaveKey: 'cyberbeads.save.v1',
    cellBase: 18,             // 导出 PNG 每豆像素
    exportMargin: 10
  };

  return { PALETTE: PALETTE, SAMPLES: SAMPLES, CONFIG: CONFIG, colorByCode: colorByCode };
});
