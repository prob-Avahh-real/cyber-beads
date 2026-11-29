#!/usr/bin/env node
/* cyber-beads build-web.js — 静态产物拷贝：www/ = index.html + js/（纯逻辑层与 UI 层）。
 * Capacitor webDir 指向 www/；无打包器，零依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'js'), { recursive: true });

fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const f of ['data.js', 'engine.js', 'ui.js', 'main.js']) {
  fs.copyFileSync(path.join(root, 'js', f), path.join(out, 'js', f));
}

// 快速自检：入口与四个 JS 都在，且都非空
const files = ['index.html', 'js/data.js', 'js/engine.js', 'js/ui.js', 'js/main.js'];
for (const f of files) {
  const p = path.join(out, f);
  if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
    console.error('✗ build-web: 缺少或空文件 ' + f);
    process.exit(1);
  }
}
console.log('✓ build-web: www/ 就绪 (' + files.length + ' files)');
