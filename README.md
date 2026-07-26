# 雪线 Snowline

一款桌面浏览器优先的 2D 单板无尽滑雪游戏。

## 操作

- `Space`：换刃
- `W` / `↑`：加速
- `S` / `↓`：减速
- `J` / `Shift`：跳跃
- `Esc` / `P`：暂停
- `Enter`：开始或重开

游戏自动前进。树木和大岩石必须绕行，小石块和裂缝可以跳过。本地最高距离保存在浏览器中。

## 开发

项目使用 vinext 与 Canvas 2D。关键手感参数集中在 `app/game/config.ts`，游戏状态、生成和轨道逻辑位于 `app/game/engine.ts`，渲染与输入位于 `app/game/SnowGame.tsx`。

```bash
npm install
npm run dev
npm test
```
