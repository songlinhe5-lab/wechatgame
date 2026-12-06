# Checklist: TODO-LV-04 先行收敛批 · `LEVEL_TIME_MAX` 1200s 结构硬顶与 §3 定价漂移追平

> 关联：`production/specs/beads-lv04-cap-and-sec3-align/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1184`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰 `WXG-T-1180` 采集链路与 207 关 JSON）——执行端实测 `git status --porcelain` 16 件全在白名单（2026-12-06）
- [x] `LEVEL_TIME_MAX = 1200`、`REPLAY_SEEK_MAX_MS = 1200000`、`STAR_TIER_K = [1.00, 0.80, 0.60]`、`SEC_PER_TAP_BY_TIER = [0.95, 1.00, 1.18, 1.23]`、`MIN_SEC_PER_BEAD_BY_TIER = [0.62, 0.67, 0.74, 1.02]` 在 `systems-index.md §3` / `changelog` / `src/config/tuning/` 三方一致（K-190）——`check:frozen-values` A 面 60→64 全对账
- [x] `tools/scripts/calibrate-level-timing.mjs` 已消除 `2500` 硬编码，动态与 `LEVEL_TIME_MAX = 1200` 同源（`parseLevelTimeMax` 解真源 + `deriveProposedTimes` cap 入参；grep `2500` 仅剩注释）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改普通关 600s 分档顶、未跑 `--apply` 覆写 207 关）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且未在 `games/beads/src/**` 新增 `.ts` 文件（镜像 `.ts` 由 `framework:sync` 机械重写，脚本自注「`.meta` 永不触碰」）
- [x] L2/L3：`packages/framework/src/core/**` 未触碰；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态（本批零视图/零玩法改动）
- [x] 性能与数据驱动：热路径零新增分配，零无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/lv04-cap-and-frozen-align.test.ts`（11 例，S1–S3）与 `tools/scripts/calibrate-level-timing.test.mjs`（+2 例，S4 钳位同源）真实断言 `spec.md §6`（正常路径、边界钳位、越界拒收与异常输入），未削弱任何既有断言（`level-import.test.ts` 两处 `difficulty` 锚值随 D 分母 2500→1200 换档 = 草案 §4 预告的断言改档，非削弱）
- [x] `pnpm run typecheck` 通过（三包 Done）
- [x] `pnpm run check:arch`（OK，1 warning = L1 编辑器产物在册提示，非本批引入）与 `pnpm run check:es5spread`（OK，303 件）通过
- [x] `pnpm run check:frozen-values` 通过（`STATUS: OK`；`STAR_TIER_K` 进 A 面、SKIP·§3 31→30 退出该员；文档 SKIP 64→62 零增长，K-192）
- [x] `pnpm run check:links`（OK，五 IDE）与 `pnpm run check:tasks`（OK，主表 432 行/详情 459 节配对）通过
- [x] 定向 `vitest` 6 文件 130 passed / 4 skipped、`pnpm --filter @wxgame/beads exec vitest run` 164 文件 2302 passed / 7 skipped、`node --test tools/scripts/calibrate-level-timing.test.mjs` 13/13 全绿
- [x] `pnpm run verify` 全量门禁通过：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（2026-12-06 实测读数，零 SKIP 无需核因）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync`（写入 2 = `gameplay.ts`/`replay.ts` 镜像）且 `pnpm run framework:sync:check` 通过（beads framework 128 + game 160 一致）
- [x] 金样本与封箱快照零触碰、零漂移（`git status` 无 `__fixtures__` 条目；`ui-golden` 与 `bead-style-seal` 相关件在全量 vitest 零修改直接绿）

## 5. 收尾闭环（盲审 PASS 后执行）

- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1184` 完成状态与实测摘要（2026-12-06，二轮盲审 PASS）
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track D `TODO-LV-04` 已同步标注 `WXG-T-1184` 结构硬顶与 §3 追平状态（真机样本定案批仍挂起，主项保持 `- [ ]`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1184` 已执行并记录沉淀统计（活跃 249 / 归档 0；新增 0 / 修改 0 / 激活 0 / 归档 0，无写入）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 双证据核验

## 6. 执行端读数（2026-12-06，施工会话 = Trae）

- **Base Commit**：`96462bdc`（spec 头部）⇒ 施工面 = Base..HEAD + 本批工作树。
- **门禁读数**：`typecheck` 三包 Done ｜ `check:arch` OK（1 warning = L1 编辑器产物在册提示，非本批引入）｜ `check:es5spread` OK（303 件）｜ `check:frozen-values` STATUS OK：A 面 60→**64**（五常量全进机械守）、SKIP·§3 31→**30**（`STAR_TIER_K` 退出）、文档 SKIP 64→**62**（零增长，K-192）｜ `framework:sync` 写入 2 + `sync:check` 一致 ｜ `check:links` / `check:tasks` OK ｜ 定向 vitest 6 文件 **130 passed / 4 skipped** ｜ beads 全量 **2302 passed / 7 skipped**（164 文件）｜ `node --test calibrate-level-timing.test.mjs` **13/13** ｜ `pnpm run verify` **PASS 26 / WARN 0 / SKIP 0 / FAIL 0**。
- **形态注**：`SEC_PER_TAP_BY_TIER` / `MIN_SEC_PER_BEAD_BY_TIER` 由 `Object.freeze([…] as const)` 改为 `: readonly number[] = Object.freeze([…])`（`TRAY_TIER_SLOTS` 先例），原因 = 前者形态 `check-frozen-values.mjs` 代码侧解析不出、进不了 A 面（该脚本不在本批白名单，改代码形态适配门而非改门）；运行值与冻结性不变，typecheck 全绿。
- **断言改档注**：`level-import.test.ts` 两处 `difficulty` 期望值（16→34、5→11）= D 分母 `LEVEL_TIME_MAX` 2500→1200 的派生换档（草案 §4 预告、spec §2 允许的最小对齐），⛔ 非削弱；其余既有断言零改动。
- **遗留**：真机样本定案批（普通关 600s 分档顶 + 207 关重标定）仍 BLOCKED（规程 §0 解除条件未满足）；本批 §5 收尾项待 `wxgame-handoff-review` 盲审 PASS 后回填。

### §6.1 一轮盲审返工（T-Fix 队列，2026-12-06）

- **T-Fix-01 [P1]**：`deriveProposedTimes` 改为正本 `level-import.ts:226-229` 顺序——先 `t1 = min(cap, max(30, round(t2Raw×a1)))` 再 `t2 = max(26, min(t1−4, t2Raw))`，消除 `t2 > cap−4` 时外层 `Math.max(t2+4,…)` 反穿 1200（旧缺陷实测 t2=1198→1202、1500→1504）；selftest 保留 1100/500 用例，新增 `t2=1198` 与 `t2=1500` 两例断言 `t1===1200`、`t2≤1196`、`t1−t2≥4`、`1>k[1]>k[2]>0` ⇒ **15/15 绿**。
- **T-Fix-02 [P2]**：§3.5 头牌行值列 `clamp(…, 30, 2500)` → `clamp(…, LEVEL_TIME_MIN, LEVEL_TIME_MAX)` + 豆数保底（`MIN_SEC_PER_BEAD_BY_TIER` 两式取大）说明；`check:frozen-values` 复跑 `STATUS: OK`，A 面 64、SKIP·§3 30、文档 SKIP 62 零增长 ✓。
- **返工轮门禁**：`node --test calibrate-level-timing.test.mjs` **15/15** ｜ `check:links` OK ｜ `pnpm run verify` **PASS 26 / WARN 0 / SKIP 0 / FAIL 0**（2026-12-06 二轮实测）。

## 7. 盲审记录（Neon · wxgame-handoff-review · 2026-12-06）

- **一轮盲审（`96462bdc..810e724c`）**：裁定 **`FAIL（需返工）`** —— 发现 `T-Fix-01 [P1]`（`deriveProposedTimes` 在 `t2 > cap - 4` 时反穿 1200 硬顶：实测 `t2=1198→1202`、`1500→1504`，违背 `spec.md §6 S4`）与 `T-Fix-02 [P2]`（`systems-index.md:137` 头牌行遗留字面 `30, 2500`）；返工单落盘 `222e65b9`。
- **二轮盲审（`96462bdc..8961cda2`）**：裁定 **`PASS（零缺陷）`**（0 P0 / 0 P1 / 0 P2）。
  - **范围与白名单**：本批提交 `7d3cf6dc`（规划）、`810e724c`（施工 20 件）、`222e65b9`（一轮返工单）、`8961cda2`（返工 8 件）全部落在 `spec.md §4` 硬白名单内；同区间并发提交 `a6537240` / `4f058b35`（`WXG-T-1183`）与区间外 `b6f74f0e`（`WXG-T-1185`）以及本地并发脏文件 `M games/beads/package.json`（`1.0.171→1.0.172`）均已按 K-045/K-243 隔离未触碰。
  - **返工核验**：独立执行 `deriveProposedTimes` 8 点边界探针（`t2 = 26, 500, 1100, 1198, 1200, 1300, 1500, 99999`）全数满足 `t1 <= 1200`、`t1 - t2 >= 4`、`1 > k[1] > k[2] > 0`（`t2 >= 1196` 统一安全钳位 `{ t1: 1200, t2: 1196, t3: 985, k: [1, 0.9967, 0.8208] }`），前轮缺陷复现已先证两例新增断言有牙（K-089）；`systems-index.md:137` 已改为符号边界并补豆数保底说明。
  - **独立重跑门禁**：`node --test tools/scripts/calibrate-level-timing.test.mjs` **15/15** ｜ 定向 `vitest` 6 文件 **130 passed / 4 skipped** ｜ `check:frozen-values` **STATUS: OK**（beads A 面 **64**、SKIP·§3 **30**、文档 SKIP **62**）｜ `check:arch` OK（0 违规，1 既有 L1 提示）｜ `check:es5spread` OK（303 件）｜ `framework:sync:check` OK（128+160 一致）｜ `check:cocos-scripts` OK（2/2）｜ `check:links` / `check:tasks` OK ｜ `verify-all.mjs` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**。
  - **L1–L5 & 零越界**：未触碰 `.scene`/`.prefab`/`.meta`、未碰 `packages/framework/src/core/**`、零 `import 'cc'`、零 `Math.random()`、零 UI/快照/金样/207 关 JSON 改动。
  - **知识库收口**：`kb:sync -- --task=WXG-T-1184` ⇒ 活跃 249 / 归档 0（新增 0 / 修改 0 / 激活 0 / 归档 0）。
