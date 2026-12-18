# R5 生图交接单（1 关 · 用户 2026-12-17 拍板 · WXG-T-1325）

> 管线与单关硬约束**完全沿用** `production/specs/beads-level-face-regen/spec.md` §2/§3
> （Figma AI 生图 → 128×128 量化出豆 → `derangeCell` 甲档写回 + K-222 守恒 → T1–T7 判读全绿 →
> `beads-bot --patch` 重定价 → `levels:sync`/`levels:check` → 台账置 refined）。
> base∈[10,64]、C∈[4,16]、tier N 区间、色板 artkal-s、`swaps=[]`、门禁⑥⑫。每关 **3 变体**。
> 台账/Token 账读数必须写**写回后现盘终值**（第十四轮先例），⛔ 选稿初稿值。

| uid | 现规格 | 现 N/C | 反馈 | 主题与要求 |
|---|---|---|---|---|
| L00100 | 28×28 | N320·C6 | R5 复核「豆面还是不像狮头」（第 4 次打回；用户拍板：最后再出一次，仍不像则换物品） | **舞狮头**：正面大圆眼（白眼珠+黑瞳，占面宽 1/4）+ 阔口露齿 + 额镜圆牌 + 卷毛边饰一圈 + 独角；红金主色（S05/S03/S16/S01 系）；轮廓近圆、上宽下收；⛔ 抽象色块堆叠——若变体仍无「兽面」感，直接放弃本主题回报换物品候选（邮筒/中国结/拨浪鼓） |

## 联动提醒

1. 本关非金样、在官采视口外（>L00018）⇒ 不触发夹具链；⛔ 触碰 L00001–9。
2. Token/Figma 用量 append `production/qa/token-plan-usage-ledger.md`（K-053 不删史）。
3. 提交纪律：⛔ 混入 `information.json`；含 `.md` 先 `git reset -q ctx/`；`levels-data.ts` 冲突以最后 `levels:sync` 者为准。
