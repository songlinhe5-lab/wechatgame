# Tasks: Beads LV-01 全库心流质量与近色/碎点/章内跃迁收敛

> 关联 Spec：`production/specs/beads-lv-01-flow-quality/spec.md` ｜ Task ID：`WXG-T-1168`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-lv-01-flow-quality/`（Task ID：`WXG-T-1168`，Base Commit：`d42642fafc22269c15d394140fb53dc5ba515890`）：
1. 完整阅读 `production/specs/beads-lv-01-flow-quality/spec.md`、`tasks.md`、`checklist.md`，以及 `spec.md` 列明的权威文档与 `knowledge/` 教训（`K-045`、`K-046`、`K-053`、`K-148`、`K-151`、`K-166`、`K-222`、`K-239`、`K-241`、`K-243`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`：
   - ⛔ 禁止触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`palette.json`、`src/view/**`、`__fixtures__/**`；
   - ⛔ 禁止触碰 `chapters/{mandala,A01}.json` 与 `singles/L00001..L00020.json`（保 `powerups-account.test.ts` 与 `save-schema.test.ts` 零漂移）；
   - ⛔ 禁止删改 2026-11-30 历史校准报告（K-053）或修改 `arcs.test.ts` / `difficulty.test.ts` / `powerups-account.test.ts` / `save-schema.test.ts` / `ui-golden.test.ts` / `bead-style-seal.test.ts`；
   - ⛔ 不得触碰或暂存工作区原有的 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）。
4. 按 Task 1 → Task 4 顺序执行：先锁门禁⑪⑫与 `closePairs22`，再修 10 关近色 + 4 关碎点（bot 重算定价），再做 14 章排序对齐 `manifest.json`/`singles/L*.json` 并跑 `levels:sync`、`levels:check`、输出 2026-12-04 校准报告与 `level-flow-quality.test.ts`，最后 `framework:sync` + `verify` 全绿后回填 `checklist.md §1–§4` 与 `§6`（保留 `§5` 等待盲审 PASS），显式白名单 commit + push 并做 `git ls-remote` / `git reflog` 取证。
```

## Tasks

- [x] Task 1: 升级 `tuning/gameplay.ts`、`difficulty.ts` 与 `sync-levels-data.mjs` 门禁⑪⑫分层硬闸
  - [x] SubTask 1.1: 在 `games/beads/src/config/tuning/gameplay.ts` 与 `games/beads/src/game/difficulty.ts` 落地 `closePairs22` 与新阈值常量
    - **目标文件**：`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/game/difficulty.ts`
    - **具体改法**：按 `spec.md §3.1–§3.2`：① 在 `gameplay.ts` 新增 `FLOW_CLOSE_DELTA_E_HARD_FLOOR = 22`、`FLOW_SAWTOOTH_HARD_JUMP = 2.00`、`FLOW_BOSS_MAX_JUMP = 2.50`（确认 `tuning.ts` barrel 自动导出）；② 在 `difficulty.ts` 的 `DifficultyResult` 新增 `readonly closePairs22: number`，并在 CIE76 色距循环按 `de < FLOW_CLOSE_DELTA_E_HARD_FLOOR` 累加返回。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts`
  - [x] SubTask 1.2: 升级 `tools/scripts/sync-levels-data.mjs` 门禁⑪/⑫ 分层硬闸并扩充 `tools/scripts/sync-levels-data.test.mjs`
    - **目标文件**：`tools/scripts/sync-levels-data.mjs`、`tools/scripts/sync-levels-data.test.mjs`
    - **具体改法**：按 `spec.md §3.3`：① `checkFlowQualityGate` 增加 `{ enforceHardFloor = false, includePeakTray = true }` 与 `closePairs22` 支持，生产调用传 `{ openingBlobsMin: t.FLOW_OPENING_BLOBS_MIN, enforceHardFloor: true, includePeakTray: false }`（硬拦 T0/T1 `ΔE < 28`、全库 `ΔE < 22`、`islandRatio > spec.islandCap`、`openingBlobs < 2`，剥离 `peakTrayUsed12` 噪音）；② `checkChapterSawtoothGate` 增加 `{ hardJump = Infinity, bossMaxJump = Infinity, forbidSkipTier = false }`，生产调用传 `{ hardJump: t.FLOW_SAWTOOTH_HARD_JUMP, bossMaxJump: t.FLOW_BOSS_MAX_JUMP, forbidSkipTier: true }`（硬拦跨两档断崖、普通 `> 2.00×` 与 BOSS `> 2.50×`，仅对普通 `(1.70, 2.00]` 出 WARN）；③ 保留 `sync-levels-data.test.mjs` 全部既有断言不变，补充新参数分支单测（测试完硬闸逻辑后继续 Task 2 修复存量关卡数据以跑通 `levels:check`）。
    - **验证命令**：`node --test tools/scripts/sync-levels-data.test.mjs`

- [x] Task 2: 收敛 10 关 `ΔE < 22` 高危近色与 4 关孤立碎点
  - [x] SubTask 2.1: 清零 10 关 `ΔE < 22` 高危近色（不动 `palette.json`、`pattern` 与 `L00001..L00020`）
    - **目标文件**：`games/beads/design/levels/singles/{L00083,L00092,L00108,L00110,L00117,L00119,L00126,L00127,L00128,L00136}.json`
    - **具体改法**：① 为 8 关原全局色板关（`L00108/110/117/119/126/127/128/136`）补齐单关 `palette: 'artkal-s'` + `paletteCodes`（真源 `games/beads/design/art/specs/artkal-s.json`），替换冲突对中最接近且偏移最小的一侧色码；② 微调 `L00083`（笔筒）与 `L00092`（城堡主楼）的 `paletteCodes` 冲突对；③ 验证 10 关全部 `minDeltaE ≥ 22.0`（推荐 `≥ 23.0`）且 `closePairs22 === 0`，`pattern`/`misplaced`/`N`/`C`/`tier`/`time` 零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts`
  - [x] SubTask 2.2: 清理 4 关孤立碎点并经 `beads-bot` 重算 `pricing` / `time`
    - **目标文件**：`games/beads/design/levels/singles/{L00042,L00049,L00129,L00131}.json`
    - **具体改法**：① 按 `K-239` 将 `pattern` 中 size ≤ 2 的孤立碎珠原地改为 8-邻域最频非空邻色（保持 `N`、`C`、`tier` 严格不变）；② 按 `K-222` 复用错位构造逻辑重建对应 `misplaced`（保持逐色多重集与 `pattern` 严格守恒、`openingBlobs ≥ 2`）；③ 运行 `tools/scripts/beads-bot.ts` 重算合法 `pricing`（含 `stepsByCap`、`taps`、`tier`）与 `time`，确保 4 关全部 `islandRatio ≤ 0.02` 且通过 `validateBeadsLevel` 与门禁⑩⑪。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts tests/level-import.test.ts`

- [x] Task 3: 重排 14 章展示序、同步全库关卡产物、输出 2026-12-04 校准报告与常驻单测
  - [x] SubTask 3.1: 重排 `A02–A11/A15/A19/A21/A22`（及按需 `A14`）章内展示序并对齐 `manifest.json` 与 `id` 轴
    - **目标文件**：`games/beads/design/levels/manifest.json`、`games/beads/design/levels/chapters/*.json`、`games/beads/design/levels/singles/L*.json`、`games/beads/src/config/levels-data.ts`、`games/beads/src/config/arcs.ts`
    - **具体改法**：① 在碎点重算完成后，严守不动 `mandala` / `A01` 与各章末位 BOSS（K-166），将 14 章前 8 关按 `(tier, t2)` 升序排；② 同步重排 `manifest.json` 对应章内 `entries[].order` 并回写对应 `singles/L*.json` 的 `id`（保证每章 `ARCS[i].levelRefs` 仍为单段连续递增区间 `[[start, end]]` 且 `lv.id === index + 1`，`contentVersion` `207 → 208`，`DEMO_LEVEL_COUNT` 保持 `207`）；③ 运行 `pnpm run levels:sync && pnpm run levels:check` 验证门禁⑪⑫ 0 硬错。
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`
  - [x] SubTask 3.2: 输出 2026-12-04 全库校准报告（含 `TODO-LV-02` 触发集）并新增 `level-flow-quality.test.ts` 常驻守卫
    - **目标文件**：`tools/scripts/calibrate-level-timing.mjs`、`production/qa/level-flow-calibration-report-20261204.md`、`games/beads/tests/level-flow-quality.test.ts`
    - **具体改法**：① 更新 `calibrate-level-timing.mjs` 同步统计 `ΔE < 22` 与分层跃迁（保留 2026-11-30 旧报告零改动），生成 `production/qa/level-flow-calibration-report-20261204.md`，明确列出全库 207 关收敛对比与 **T2/T3 `22 ≤ ΔE < 28` 近色关清单（供 `TODO-LV-02` 消费）**；② 新增 `games/beads/tests/level-flow-quality.test.ts` 覆盖 `spec.md §6` S1–S3（T0/T1 `closePairs28 === 0`、全库 `closePairs22 === 0`、4 关与全库新口径 `islandRatio ≤ spec.islandCap`、全 22 章无跨两档断崖且普通 `≤ 2.00×` / BOSS `≤ 2.50×`、每章末位 BOSS 与单段连续 `levelRefs`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/level-flow-quality.test.ts tests/arcs.test.ts tests/difficulty.test.ts tests/save-schema.test.ts tests/powerups-account.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

- [x] Task 4: 框架镜像同步、全量门禁与推送交验
  - [x] SubTask 4.1: 执行 `framework:sync`、全量 `verify` 并回填 `checklist.md`
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`、`production/specs/beads-lv-01-flow-quality/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`；确认全部 26 项门禁、全部既有测试与 `ui-golden` / `bead-style-seal` 零修改夹具全绿；回填 `checklist.md §1–§4` 与 `§6` 实测摘要（保留 `§5` 等待盲审 PASS）。
    - **验证命令**：`pnpm run verify`
  - [x] SubTask 4.2: 提交白名单改动并推送远端取证
    - **目标文件**：`production/specs/beads-lv-01-flow-quality/{tasks,checklist}.md`
    - **具体改法**：仅显式 `git add` 本单白名单改动（严禁触碰工作区原有 5 个并发脏文件），执行 `commit`（禁 `--no-verify`）+ `git push origin develop`，并用 `git ls-remote origin refs/heads/develop` 与 `git reflog show origin/develop -n 2` 取证回报。
    - **验证命令**：`git ls-remote origin refs/heads/develop && git reflog show origin/develop -n 2`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
