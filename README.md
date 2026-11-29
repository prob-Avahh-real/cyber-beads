# 赛博拼豆 (Cyber Beads)

赛博朋克风拼豆图案设计器：在 29×29 网格上设计拼豆图案，支持四向对称、洪水填充、取色、撤销/重做、自动存档、PNG/JSON 导出与拼豆清单。目标平台：手机 / 手表 / 智能指环 / 手杖。

## 目标平台

| 平台 | 方式 | 产出 |
|------|------|------|
| 🍎 iOS | Capacitor → Xcode | unsigned IPA → Sideloadly 重签 |
| 🤖 Android | Capacitor → Gradle | APK |
| ⌚ 手表 | 触屏 + 窄屏 CSS | 同 APK |
| 💍 智能指环 | DeviceOrientation 倾斜移动 / 摇动落豆 | 同 APK |
| 🦯 手杖 | DeviceMotion 挥动 / 敲击落豆 | 同 APK |

## 分层架构

| 文件 | 层 | 职责 | 副作用 |
|------|-----|------|--------|
| `js/data.js` | 内容 | PALETTE 色库 / SAMPLES 样稿 / CONFIG | 无 |
| `js/engine.js` | 纯逻辑 | 棋盘、笔刷、镜像、填充、历史、序列化 | 无（Node 可直接 require 测试） |
| `js/ui.js` | 渲染 | Canvas 绘制、DOM 部件、导出 PNG | 仅画布/DOM |
| `js/main.js` | 组装 | 真实时钟、localStorage、输入（触屏/键盘/指环/手杖）、导出导入 | 所有交互规则仍在 Engine |

## 扩展方式（核心循环不动）

- **新增颜色**：`js/data.js` 的 `PALETTE` 加一行 `{code, name, hex}`。
- **新增样稿**：`js/data.js` 的 `SAMPLES` 加一条目 `{id, name, rows:[…]}`，并在 `index.html` 样稿栏加按钮。
- **新增输入设备**：在 `js/main.js` 注册传感器监听 → 调 `moveDeviceCursor()` / `devicePlace()` / `tapCell()`。
- **引擎约定**：`pushHistory(h, b)` 必须在【改动发生之前】调用（存改前快照）；改动后调用会使 undo 无效。

## 已知坑（必须遵守）

- **传感器数值守卫**：桌面/无头浏览器会持续发全 `null` 的 `devicemotion`/`deviceorientation`；`null - 9.8 = -9.8` 会让加速度幅值假性 > 8，误触发设备落豆。处理前必须验证三个分量为 `typeof === 'number'`。
- **合成 PointerEvent**（自动化测试）下 `setPointerCapture` 抛 NotFoundError；只在 `e.isTrusted` 时调用并 try/catch。
- **历史语义**：pointerdown 只对 pen/eraser `beginOp()` 一次；pointermove 只对 pen/eraser 画线（fill/picker 不沿线画）。

## 构建与验证

```bash
npm install
npm test          # node --test 'test/*.test.mjs' → 13/13
npm run build     # node scripts/build-web.js → www/ 5 files
npx cap sync android ios
# Android（本机验证组合：gradle 8.11.1-bin + AGP 8.7.2 + JDK21；全局代理在 ~/.gradle/gradle.properties）
cd android && JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ./gradlew assembleDebug
# iOS（无签名验证 + unsigned IPA，Sideloadly 重签）
cd ios/App && xcodebuild -workspace App.xcworkspace -scheme App -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGNING_IDENTITY=""
# 打包：Payload/App.app → zip → cyber-beads-unsigned.ipa
```

**产物**：
- Android：`android/app/build/outputs/apk/debug/app-debug.apk`（~4.1MB）
- iOS：`dist/ios/cyber-beads-unsigned.ipa`（Sideloadly 重签后 7 天有效）

**Done 判定**：测试全绿 + `www/` 就绪 + APK 产出 + iOS 工程 xcodebuild 通过。

## 样稿格式

`SAMPLES` 条目 `rows` 为字符串数组，字符→色号映射表在 `data.js` 顶部（如 `x`=CY-06，`.`=空）。
