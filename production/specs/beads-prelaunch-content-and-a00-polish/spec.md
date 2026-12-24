# 一期上线前内容品控、重名合规与 A00 首章顺滑 Spec

- **Feature**: `beads-prelaunch-content-and-a00-polish`
- **Task ID**: `WXG-T-1417`
- **Target**: `beads`
- **Task Type**: `non-pure-refactor`（修关卡重名、合规 R-05 教堂十字架、A00 第 3/4 关难度倒挂与纯文档滞后注记；玩法规则与 §3 冻结数值不变）
- **Orchestration Mode**: `跨域编排子包`（总控 `production/plans/2026-12-24-beads-prelaunch-master-plan.md` 包 2；与 `WXG-T-1416` 并行零交集）
- **Base Commit**: `60e18597c6e26ebdd820b526d895efa04d2c99ff`
- **Authoritative Sources**:
  - `games/beads/design/worldview-bible.md` §8.1（文案与题材禁用词）
  - `production/release/beads/compliance-precheck-summary.md`（R-05 P2 教堂十字架）
  - `games/beads/design/gdd/systems-index.md`（§3 数值真源；本单零改数值）
  - 命中教训：`K-045`、`K-051`、`K-183`、`K-243`
- **上下文读取预算声明**：只读目标单关 JSON（`L00052`、`L00088`、`L00163`）、`chapters/mandala.json`、`review/face-review.json` 对应 3 键、`systems-index.md` L125–145 与 L195–215、`level-flow-quality.test.ts` L155–185、`difficulty.test.ts` L245–280。合计约 **12k tok**，⛔ 整读 `levels-data.ts`。

## 1. Why

2026-12-24 上线前内容与关卡审计检出 4 项小代价高收益问题：
1. **同章重名缺陷**：A05 同时存在两关「瓢虫」（`L00050`、`L00052`）；A17 同时存在两关「陀螺」（`L00158`、`L00163`）。
2. **合规 P2 `R-05` 未闭**：`L00088`「教堂」顶部含 20 颗 `'3'` 号色十字架（rows 02–07）。
3. **首章 A00 难度倒挂**：`L00001`（T0, 217 豆）→ `L00002`（T0, 221 豆）→ `L00003`（T1, 332 豆, 6 色, 225s）→ `L00004`（T0, 198 豆, 4 色, 160s），第 3 关骤升后第 4 关回落。
4. **文档滞后**：`systems-index.md` L136 把 `MIN_SEC_PER_BEAD_BY_TIER` 误写为 2★ 保底（实际代码作用于 1★ 保底）；L204 仍写「21★ 代码落码待 WXG-T-1349」（实已落码）。

## 2. What Changes

- 重命名 `L00052` → `绿叶瓢虫`、`L00163` → `彩纹陀螺`。
- `L00088` 重命名为 `彩窗钟楼`，并将 rows 02–07 十字架改形为尖顶钟楼塔尖（严格守恒：`'3'` 色恰好 20 颗、总豆数 359、用色 6 色、`misplaced` 与每色计数守恒）。
- `mandala.json` 互换 `L00004` 与 `L00003`，使 A00 档位严格单调 `[0,0,0,1,1,1,1,1,1]`。
- 更新 `face-review.json` 对应 3 键的 `note`；修正 `systems-index.md` 2 处滞后描述（零数值变更）。
- 用 `sync-levels-data.mjs --game=beads` 重生成 `levels-data.ts` 并镜像同步。
- 更新 2 份旧顺序断言，并新增 `level-content-quality.test.ts` 守卫测试。

## 3. 接口、数据与数值契约

### 3.1 D1 · 重名修复、`R-05` 改形与滞后注记
- `games/beads/design/levels/singles/L00052.json`：`name` 改为 `"绿叶瓢虫"`（pattern / pricing 不变）。
- `games/beads/design/levels/singles/L00163.json`：`name` 改为 `"彩纹陀螺"`（pattern / pricing 不变）。
- `games/beads/design/levels/singles/L00088.json`：
  - `name` 改为 `"彩窗钟楼"`；
  - 仅重排顶部 rows 02–07 的 20 颗 `'3'` 号色（当前 `333/333/33333/333/333/333` 为十字架形），改为对称尖顶塔尖/宝顶形（例如 `3` / `333` / `333` / `33333` / `33333` / `333` 类似非十字对称尖塔轮廓，⛔ 保留横臂十字造型）；
  - **守恒硬约束**：`'3'` 色总数恒 = `20`，全盘总豆数恒 = `359`，用色数恒 = `6`，`swaps` / `misplaced` 按新坐标合法对齐（每色 misplaced 合法、无越界/落空格、可通过 `levels:check` 与 Bot 可解校验）；改形后按 `beads-bot` 实测刷新该关 `pricing`（保持 `time=241` 不变，过 `bot-policy.test.ts`）。
- `games/beads/design/levels/review/face-review.json`：仅为 `L00052`、`L00088`、`L00163` 的 `note` 追加本次改名/改形记录及日期（不批量改动其他 204 关状态）。
- `games/beads/design/gdd/systems-index.md`：
  - L136 附近：修正 `MIN_SEC_PER_BEAD_BY_TIER` 描述为「1★ 档保底（实测见 `level-import.ts:157-158`）」；
  - L204 附近：修正「21★ 代码落码待 WXG-T-1349」为「已由 `WXG-T-1349` 落码于 `arc-ticket.ts`」；
  - ⛔ 禁止改动任何冻结常量数值。

### 3.2 D2 · A00「初见集」三源同换重排
- 根因防坑：`sync-levels-data.mjs` 以 `manifest.json` 的 `order` 为唯一顺序真源，且第 685 行硬锁 `levels[i].id === i + 1`；仅改 `mandala.json` 会使 `arcs.ts` 碎裂为多段 `levelRefs` 并击穿 `arcs`/`arc-*`/`save-schema` 测试。必须**三源同换**：
  1. `games/beads/design/levels/manifest.json`：将 `L00004` 与 `L00003` 的 `order` 互换（`L00004` 置 `order: 3`、`L00003` 置 `order: 4`，按 `order` 排列，其余条目不变）；
  2. `games/beads/design/levels/chapters/mandala.json`：`levels` 顺序改为：
     `["L00001", "L00002", "L00004", "L00003", "L00005", "L00006", "L00007", "L00008", "L00009"]`
  3. `games/beads/design/levels/singles/L00004.json` 与 `L00003.json`：仅互换 `id` 字段（`L00004.json` `id: 4 → 3`、`L00003.json` `id: 3 → 4`，⛔ 不改 `pattern`/`misplaced`/`pricing`/`name`/`palette` 等任何字段）；
- 第 1 关 `L00001`、第 9 关 Boss `L00009` 位置不变；存档走 `uid` 键（不受第 3/4 槽互换影响）；A00 难度档由 `[0,0,1,0,1,1,1,1,1]` 变为单调 `[0,0,0,1,1,1,1,1,1]`。
- 运行 `node tools/scripts/sync-levels-data.mjs --game=beads` 重生成 `games/beads/src/config/levels-data.ts`（⛔ 手改），并确认 `git diff games/beads/src/config/arcs.ts` 为空（`levelRefs` 仍为单一连续区间 `[[1, 9]]`）。
- 运行 `pnpm run framework:sync` 同步 Cocos 镜像 `games/beads/cocos/assets/scripts/game/config/levels-data.ts`。

### 3.3 测试适配、金样先登后采与新增守卫
- `games/beads/tests/level-flow-quality.test.ts`（L170）：A00 `uid` 顺序预期改为 `['L00001', 'L00002', 'L00004', 'L00003', 'L00005', 'L00006', 'L00007', 'L00008', 'L00009']`。
- `games/beads/tests/difficulty.test.ts`：互换 `EXPECT_DI[3]` ↔ `EXPECT_DI[4]`；主序 `[4,1,2,7,3,5,6,8,9]` → `[3,1,2,7,4,5,6,8,9]`；L257 `a00` 数组同步改为新顺序，预期 `[0, 0, 0, 1, 1, 1, 1, 1, 1]`。
- `games/beads/tests/powerups-account.test.ts`：互换 `DW_12[2]` ↔ `DW_12[3]`、`DM_12[2]` ↔ `DM_12[3]`（`DW_CAP` 不变，补 1 行追补注）。
- `games/beads/tests/menu-thumb-primitives.test.ts`：仅当 L262/L362 对 `LEVELS[2]`/`LEVELS[3]` 盘形假设受影响时按新索引适配，否则零改。
- **UI 金样（先登后采，严守 `K-051` / `§12`）**：在 `docs/architecture/ui-architecture-beads.md` §12 末尾登记本次 A00 槽位 3↔4 视觉变更，再运行 `tests/ui-golden-capture.ts` 重抓 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（硬判据：仅 `level-select` 与 `level-select-mid` 2 态变动，其余 13 态 `sha/total` 逐字节零漂移，⛔ 手改 JSON）。
- 新增 `games/beads/tests/level-content-quality.test.ts`（≤400L）：
  1. 全 23 章每章内所有关卡 `name` 唯一（无同章重名）；
  2. 全库 207 关 `name` 零命中禁用词正则 `/魔法|教堂|十字架/`；
  3. A00 前 3 关全为 `tier === 0`，首关 `L00001`，Boss `L00009`；
  4. `L00088` 总豆数 `359`、用色数 `6`、`'3'` 色恰好 `20` 颗。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/level-content-quality.test.ts`

### 允许修改
- `games/beads/design/levels/manifest.json`（仅互换 `L00004` 与 `L00003` 的 `order` 3↔4）
- `games/beads/design/levels/singles/L00003.json`（仅改 `id: 3 → 4`）
- `games/beads/design/levels/singles/L00004.json`（仅改 `id: 4 → 3`）
- `games/beads/design/levels/singles/L00052.json`
- `games/beads/design/levels/singles/L00088.json`
- `games/beads/design/levels/singles/L00163.json`
- `games/beads/design/levels/chapters/mandala.json`
- `games/beads/design/levels/review/face-review.json`
- `games/beads/src/config/levels-data.ts`（仅由 `sync-levels-data.mjs` 生成，及其 Cocos 镜像 `.ts`）
- `games/beads/design/gdd/systems-index.md`（仅 §3 外/注记两处纯滞后表述，零改数值）
- `games/beads/tests/level-flow-quality.test.ts`
- `games/beads/tests/difficulty.test.ts`
- `games/beads/tests/powerups-account.test.ts`
- `games/beads/tests/menu-thumb-primitives.test.ts`（仅当 `LEVELS[2]`/`LEVELS[3]` 断言受影响）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 视觉变更登记）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅由 `tests/ui-golden-capture.ts` 重抓 `level-select` / `level-select-mid` 2 态，⛔ 手改）
- `production/specs/beads-prelaunch-content-and-a00-polish/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/**`、`games/beads/src/view/**`、`games/beads/src/game/**`（并发包 `WXG-T-1416` 领域）
- ⛔ `games/beads/src/config/arcs.ts`（三源同换后应零 diff）
- ⛔ `games/beads/design/levels/singles/` 下除 `L00003`/`L00004`/`L00052`/`L00088`/`L00163` 外的其他关卡文件
- ⛔ `systems-index.md §3` 冻结常量数值、`production/TASKS*.md`、`tools/scripts/arch-baseline.json`、除 `wxg-t-298-ui-golden.json` 官采外的所有 `tests/__fixtures__/**`（含封箱夹具）

## 5. Out of Scope（明确不做）

- ❌ 不重绘 A00 `L00001`–`L00009` 像素图案
- ❌ 不修改任何金币/体力/倒计时公式数值（留待外部 `t_act` 样本回来后的 `LV-04` 专项）
- ❌ 不修改 `panels-rank-ad-coordinator.ts:401` 的 `'即将开放'`（被 `revive.test.ts` 锁定）
- ❌ 不做 86 关 `refined` 全量人工目检

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（重名清零与 A00 顺滑）
- **WHEN** `sync-levels-data.mjs --game=beads` 生成完毕并运行 `level-content-quality.test.ts`、`level-flow-quality.test.ts`、`difficulty.test.ts`
- **THEN** 23 章内零同章重名；207 关名零命中 `魔法|教堂|十字架`；A00 顺序为 `L00001,L00002,L00004,L00003,...` 且档位 `[0,0,0,1,1,1,1,1,1]`。

### Scenario: 边界与守恒（`L00088` 塔尖改形）
- **WHEN** 跑 `pnpm run levels:check` 与 `L00088` 相关测试
- **THEN** `L00088` 仍为 37×37、总豆数 `359`、6 色、`'3'` 色恰好 `20` 颗，视觉不再呈十字架，且 `misplaced`/`swaps` 合法可解。

### Scenario: 异常与全仓门禁
- **WHEN** 跑 `pnpm run check:frozen-values && pnpm run framework:sync:check && pnpm run verify`
- **THEN** `check:frozen-values` 三方零不一致、镜像一致、`arcs.ts` 零 diff、`ui-golden` 15/15 PASS（仅 `level-select`/`level-select-mid` 2 态随 §12 先登后采重抓，余 13 态零漂移）与 `bead-style-seal` 12/12 零漂移、`verify` 28/28 全绿。
