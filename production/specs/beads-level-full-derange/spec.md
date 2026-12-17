# 25 关主色占比 ≤50% 全错豆改造 Spec

- **Feature**: `beads-level-full-derange`
- **Task ID**: `WXG-T-1326`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `34eb756e36a242c318cf8cfb416b09196fe46ae4`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（`BEAD_COLOR_MAX=16`、色数硬定档、N/时长冻结常量；本单不改任何冻结常量）
  - `games/beads/src/config/tuning/gameplay.ts`（`TIER_N_MIN=[180,300,450,660]`、`TIER_N_MAX=[300,450,660,960]` 以文件现值为准；`COLOR_TIER_MAX_C=[5,8,11]`）
  - `games/beads/design/levels/levels-spec.md`、`games/beads/design/levels/pattern-legibility.md`（T1–T7）
  - `games/beads/design/levels/face-review.md`（单关精修 SOP）、`docs/architecture/control-manifest.md`（L1–L5）
  - `knowledge/lessons/criteria.md` / `process.md` / `testing-guard.md`（命中：`K-012`、`K-051`、`K-053`、`K-222`）

## 1. Why

现池 207 关中有 **25 关非全错豆**（`F = N - M > 0`，其中 19 关错豆率 `<95%`）。逐关核算已确认：这 25 关当前 `M` 均已等于在“不改图案配色”前提下的理论最大值 `N - (2×主色数 - N)`，根因是单一主导色占可填格 `50.1%–68.2%`（>50%）。仅重排 `misplaced` 不可能再降 F。

用户 2026-12-17 拍板：**所有无法全错豆的关卡重做目标图配色 / 降低主色占比到 ≤50%，改造为全错豆；制作成全错豆面后，错豆面避免独豆；改图与配色后重跑 bot / 门禁 / 台账**。其余正位独豆保留（既有 15 关不动）。

## 2. What Changes

- `games/beads/design/levels/singles/<25 关 uid>.json`：本地重排目标图既有色块（不改题材、构图对象、N、C、base/palette），使主导色占比 ≤50%；按新 pattern 重建全错豆 `misplaced`（每格均错、每色守恒、错豆面零独豆）；`swaps` 保持 `[]`；重跑 `beads-bot --patch` 写回定价。
- `games/beads/design/levels/review/face-review.json`：25 关 `status → refined` + 备注；其余 182 关语义不变。
- `games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`：仅 `pnpm run levels:sync` 生成产物。
- A00 金样区联动（仅 B1 批 L00001/L00002/L00004）：`games/beads/tests/difficulty.test.ts` 重锚 EXPECT_DI/主序；`powerups-account.test.ts` 108000 次重跑回填；`wxg-t-298-ui-golden.json` 官采重抓；`docs/architecture/ui-architecture-beads.md §12` 登记视觉变更。
- 其余必要联动测试仅允许重锚硬编码数据，不得放宽断言：`level-flow-quality.test.ts`、`powerup-price-and-calm-mode.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 25 关清单与现状（全部需改）

| 批 | uid | 名称 | 章/位 | base | C | N | 当前 F | 错豆率 | 当前主色占比 |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| B1 | L00001 | 爱心 | mandala P1 | 19 | 4 | 233 | 13 | 94.4% | 52.8% |
| B1 | L00002 | 小花 | mandala P2 | 27 | 4 | 264 | 42 | 84.1% | 58.0% |
| B1 | L00004 | 太阳帽 | mandala P4 | 30 | 4 | 295 | 59 | 80.0% | 60.0% |
| B1 | L00022 | 棕熊 | A02 P2 | 22 | 4 | 276 | 68 | 75.4% | 62.3% |
| B1 | L00024 | 兔子 | A02 P4 | 24 | 4 | 274 | 66 | 75.9% | 62.0% |
| B2 | L00035 | 海龟 | A03 P6 | 40 | 9 | 555 | 1 | 99.8% | 50.1% |
| B2 | L00042 | 孔雀 | A04 P4 | 25 | 4 | 286 | 104 | 63.6% | 68.2% |
| B2 | L00051 | 蜻蜓 | A05 P4 | 27 | 4 | 275 | 53 | 80.7% | 59.6% |
| B2 | L00058 | 甜甜圈 | A06 P2 | 25 | 5 | 267 | 69 | 74.2% | 62.9% |
| B2 | L00064 | 曲奇 | A06 P8 | 34 | 9 | 499 | 15 | 97.0% | 51.5% |
| B3 | L00067 | 香蕉 | A07 P2 | 28 | 4 | 236 | 54 | 77.1% | 61.4% |
| B3 | L00069 | 草莓 | A07 P4 | 27 | 4 | 266 | 68 | 74.4% | 62.8% |
| B3 | L00075 | 蜡笔盒 | A08 P1 | 26 | 5 | 248 | 40 | 83.9% | 58.1% |
| B3 | L00076 | 橡皮 | A08 P2 | 30 | 4 | 217 | 7 | 96.8% | 51.6% |
| B3 | L00094 | 圣诞树 | A10 P2 | 35 | 5 | 278 | 62 | 77.7% | 61.2% |
| B4 | L00096 | 中国结 | A10 P4 | 31 | 4 | 219 | 1 | 99.5% | 50.2% |
| B4 | L00121 | 月亮 | A13 P2 | 29 | 4 | 257 | 57 | 77.8% | 61.1% |
| B4 | L00132 | 三角龙 | A14 P4 | 25 | 5 | 269 | 51 | 81.0% | 59.5% |
| B4 | L00134 | 霸王龙 | A14 P6 | 42 | 9 | 520 | 14 | 97.3% | 51.3% |
| B4 | L00147 | 玉米 | A16 P1 | 28 | 4 | 246 | 16 | 93.5% | 53.3% |
| B5 | L00150 | 麦穗 | A16 P4 | 34 | 5 | 269 | 83 | 69.1% | 65.4% |
| B5 | L00156 | 棉花糖 | A17 P1 | 26 | 4 | 264 | 64 | 75.8% | 62.1% |
| B5 | L00166 | 沙发 | A18 P2 | 25 | 4 | 255 | 45 | 82.4% | 58.8% |
| B5 | L00176 | 茶壶 | A19 P3 | 33 | 6 | 399 | 13 | 96.7% | 51.6% |
| B5 | L00202 | 披萨 | A22 P2 | 24 | 4 | 278 | 64 | 77.0% | 61.5% |

### 3.2 目标图（pattern）硬约束

- **不改盘面与色数**：`cols/rows/base` 不变、可填珠数 `N` 不变、已用色字符集合及数量 `C` 不变、`palette` / `paletteCodes` 逐项不变；只允许在既有已用字符间重排颜色，禁止新增色码/新 hex/新色数。
- **主色占比**：对 pattern 每个色统计可填格数 `count`，必须满足 `2 × max(count) ≤ N`（即主导色 ≤50%；奇数 N 取 `floor(N/2)`）。
- **视觉可识别**：本地改色，⛔ 不调用外部生图；保持原题材轮廓与章节风格可辨认；改色后正位目标盘不得新增孤立同色 8 邻独豆（本 25 关目标盘正位独豆均应为 0；其余既有 15 关保留不动）。
- **可读性**：`pattern-legibility` 的 fails 不得比改前新增（允许保持既有 warning；⛔ 调门限 `K-012`）。

### 3.3 错豆面（misplaced）硬约束

- `swaps` 保持 `[]`；全盘 `misplaced` 由新 pattern 确定性构造（可用仓内既有 `derangeCell` 甲档或 `/tmp` 本地搜解脚本，不要求入库新工具）。
- **全错豆**：每个可填格满足 `misplaced[r][c] !== pattern[r][c]` ⇒ `M = N`、`F = 0`、错豆率 100%。
- **每色守恒（K-222）**：`misplaced` 每色珠数与 `pattern` 完全相同，`.x` 掩码逐格一致。
- **错豆面零独豆**：错豆盘每颗可填珠在 8 邻域内至少有 1 颗同色珠；`level-face-review` 的 `marks.solo.length === 0`。
- 必须可通关：`beads-bot` `cleared === true`。

### 3.4 生成产物与数值联动

- 每关改后运行（⛔ 旧 ts-js-resolve 写法已过期）：
  ```bash
  node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs \
    tools/scripts/beads-bot.ts games/beads/design/levels/singles/<uid>.json --patch
  ```
- `C/N` 不变 ⇒ 档位与心流档不变；`levels:sync` 硬门禁（含 ⑥ 无并列、⑫ 章内跃迁）必须全过；既有 WARN 不升级为硬红。
- 台账：25 关置 `refined`，note 追加 `【全错豆改造 2026-12-17】主色 a%→b%；M=N/F=0；错豆独豆 0；time A→Bs`；⛔ 改动其他 182 关记录。
- B1 批 A00 金样联动：L00001/2/4 改色后按 §6 场景重锚 `difficulty.test.ts`、`powerups-account.test.ts`（108000 次同口径重跑）、`ui-golden` 官采重抓、`docs/architecture/ui-architecture-beads.md` 视觉变更登记（sha/total 必须来自官采，禁手改）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/specs/beads-level-full-derange/` 下由执行端回填的审阅/证据文件（如需；临时脚本放 `/tmp` 不入库）

### 允许修改
- `games/beads/design/levels/singles/L00001.json`、`L00002.json`、`L00004.json`、`L00022.json`、`L00024.json`、`L00035.json`、`L00042.json`、`L00051.json`、`L00058.json`、`L00064.json`、`L00067.json`、`L00069.json`、`L00075.json`、`L00076.json`、`L00094.json`、`L00096.json`、`L00121.json`、`L00132.json`、`L00134.json`、`L00147.json`、`L00150.json`、`L00156.json`、`L00166.json`、`L00176.json`、`L00202.json`（仅此 25 关）
- `games/beads/design/levels/review/face-review.json`（仅上述 25 关 ledger 记录）
- `games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`（仅 levels:sync 产物）
- `games/beads/design/levels/chapters/*.json`（仅 levels:sync 自动写入时；预期无变化）
- `games/beads/tests/difficulty.test.ts`、`powerups-account.test.ts`、`level-flow-quality.test.ts`、`powerup-price-and-calm-mode.test.ts`（仅重锚硬编码预期/计数，⛔ 放宽断言）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅官采重抓）
- `docs/architecture/ui-architecture-beads.md`（仅 §12 视觉变更登记行）
- `production/specs/beads-level-full-derange/tasks.md`、`checklist.md`
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（仅 `WXG-T-1326` 状态回填）

### 明确禁止触碰
- ⛔ 其他 182 关 `singles/*.json`（含其余既有正位独豆关、L00129）
- ⛔ `systems-index.md §3` / 冻结常量 / `COLOR_TIER_MAX_C` / palette specs / 门禁阈值
- ⛔ `tools/scripts/**` 新增或修改；`games/beads/src/**` 业务代码（除 levels:sync 生成物）；`packages/framework/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`
- ⛔ `games/breakout/**`、`games/beads/cocos/settings/**` 等无关目录
- ⛔ 手工编辑金样 sha、手改 `levels-data.ts`、`Math.random()`

## 5. Out of Scope（明确不做）

- ❌ 不修其余 15 关既有正位独豆；不改任何关的题材、构图对象、盘面尺寸、N、C、palette/base。
- ❌ 不改档位/色带/时长/门禁阈值；不新增调色板 spec 或外部生图。
- ❌ 不处理其他错豆盘独豆关卡（仅 25 关改造后错豆面要求零独豆）。
- ❌ 不新增游戏功能/UI；不碰其他游戏与编辑器产物。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（25 关全改造）
- **WHEN** 25 关按 B1–B5 逐批完成改色、全错豆重建、bot 重定价、levels:sync 后。
- **THEN** 每关 `2×maxColorCount ≤ N`、`M=N/F=0`、`misplaced` 每色守恒、`marks.solo.length=0`、`marks.soloPattern.length=0`、`cleared=true`；审阅页统计 `notFull=0`、`lowRatio=0`、`tierViol=0`、`heartDev=0`、`soloPattern=15`（其余 15 关保留）。

### Scenario: 边界值
- **WHEN** 某关主色数恰好等于 `N/2`（或奇数 N 的 `floor(N/2)`）。
- **THEN** 判为允许（`2×max ≤ N`）；仍须 M=N/F=0 且错豆面零独豆；不得把恰好 50% 误判为超限。

### Scenario: 异常 / 不可解状态
- **WHEN** 某关在保持轮廓识别/不增 legibility fail/不增硬门禁错误前提下，无法同时满足 `max≤50%`、全错豆与零独豆。
- **THEN** 不写回半成品，台账该关标 `issue` 并写明阻塞原因，立即停下上报用户决断；不得放宽契约或偷偷跳过。

### Scenario: 联动不回归
- **WHEN** B1 批 A00 三关改色后执行官方重锚/官采，最终执行全量门禁。
- **THEN** `pnpm run levels:sync`（硬闸）与 `pnpm run verify` 27/27 PASS；B1 金样官采两遍确定；其他 182 关数据逐字节不变；其余测试仅重锚数据未削弱断言；`git ls-remote origin develop` 与目标提交一致。
