# 赛博拼豆

29×29 赛博朋克拼豆设计器，手机上作画，指环和手杖也能落豆。

## 用途与 Target 判定

| 平台 | 需要? | 方式 |
|------|-------|------|
| 移动端 | 需要 | Capacitor Android / iOS |
| 智能硬件 | 需要 | DeviceOrientation 倾斜移动，DeviceMotion 敲击落豆 |

## 命令

```bash
npm test
```

## Harness / Loop（助手）

- 遵循根 `/Users/skat/AGENTS.md` Harness + Loop
- Guide = 本文件；Sensor = `npm test`
- 同类失误第二次 → 规则或测试（棘轮）

## 验证环 / Done

```bash
npm test
```

**Done 示例**：上面的验证命令通过。目标表里标成可选或未实现的壳可以搁置。
