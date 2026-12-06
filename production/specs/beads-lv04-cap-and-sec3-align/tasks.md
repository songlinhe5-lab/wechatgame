# Tasks: TODO-LV-04 先行收敛批 · `LEVEL_TIME_MAX` 1200s 结构硬顶与 §3 定价漂移追平

> 关联 Spec：`production/specs/beads-lv04-cap-and-sec3-align/spec.md` ｜ Task ID：`WXG-T-1184`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-lv04-cap-and-sec3-align/`：
1. 完整阅读 `production/specs/beads-lv04-cap-and-sec3-align/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与教训（K-161、K-165、K-188、K-190、K-192、K-223）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、禁止在 `games/beads/src/**` 新增 `.ts` 文件、禁止改 `WXG-T-1180` 已落地的采集链路、禁止改动 207 关 JSON 与金样夹具）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、定向 vitest、`node --test tools/scripts/calibrate-level-timing.test.mjs` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: §3 冻结常量变更单与下游文档三方对齐（K-190）
  - [x] SubTask 1.1: 更新 `systems-index.md`（v2.13）与 `systems-index-changelog.md`
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`
    - **具体改法**：
      - 头注版本升至 **v2.13**（任务号 `WXG-T-1184`）；
      - §3.5 新增三行干净原子行：`LEVEL_TIME_MAX` = `**1200 s**`、`SEC_PER_TAP_BY_TIER` = `**[0.95, 1.00, 1.18, 1.23]**`、`MIN_SEC_PER_BEAD_BY_TIER` = `**[0.62, 0.67, 0.74, 1.02]**`（后两者标 `[待外部样本二次校准]`）；
      - §3.7 `STAR_TIER_K` 值列归一为干净原子数组 `**[1.00, 0.80, 0.60]**`（括号说明移入说明列，消除 SKIP 盲区并追平 `47e102eb`）；
      - §3.13 规模闸备注更新 `LEVEL_TIME_MAX = 1200`（400 步，旧 2500 标为历史开发档）；
      - §3.15 `REPLAY_SEEK_MAX_MS` 改为 **`1200000`**（派生 = `LEVEL_TIME_MAX` 1200s × 1000）；
      - `systems-index-changelog.md` 末尾追加 **v2.13** 完整记录（保留旧行不删 K-053）。
    - **验证命令**：`pnpm run check:links`
  - [x] SubTask 1.2: 同步下游现行规范文档与 WXG-T-1180 草案进度注
    - **目标文件**：`games/beads/design/levels/levels-spec.md`、`games/beads/design/concept.md`、`games/beads/design/proposals/sec3-5-level-time-cap-draft.md`、`docs/architecture/adr/ADR-0038-beads-bot-replay.md`
    - **具体改法**：
      - `levels-spec.md`：更新现行区间 `[30, 1200]`；第 181 行旧 `2500s` 与第 459 行旧 `[1.00, 0.85, 0.70]` 标清「旧值/历史」语义防 B 面漂移；
      - `concept.md` 第 42 行 `[30, 2500]` → `[30, 1200]`；
      - `ADR-0038-beads-bot-replay.md` 第 283 行同步 `REPLAY_SEEK_MAX_MS=1200000`（保留原 2500000 史证注）；
      - `sec3-5-level-time-cap-draft.md`：标注结构硬顶 `LEVEL_TIME_MAX = 1200` 与 `REPLAY_SEEK_MAX_MS = 1200000` 已由 `WXG-T-1184` 先行落地，草案仅余普通关 600s 分档顶与真机样本重标定定案（⛔ 全文勿引入多余反引号等式污染 SKIP 面，K-192）。
    - **验证命令**：`pnpm run check:links`

- [x] Task 2: 代码常量收敛、Cocos 镜像同步与校准分析器去硬编码
  - [x] SubTask 2.1: 更新 `gameplay.ts` 与 `replay.ts` 并同步 Cocos 镜像
    - **目标文件**：`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/config/tuning/replay.ts`（+ `framework:sync` 同步至 2 个 Cocos 镜像）
    - **具体改法**：
      - `gameplay.ts`：`export const LEVEL_TIME_MAX = 1200;`，更新注释登记 v2.13（WXG-T-1184）结构硬顶收敛（保留 v1.47 历史注）；
      - `replay.ts`：`export const REPLAY_SEEK_MAX_MS = 1200000;`，注释同步 `LEVEL_TIME_MAX(1200s) × 1000`；
      - 运行 `pnpm run framework:sync` 同步两个镜像文件，并跑 `pnpm run check:frozen-values` 验证三方零漂移且 `STAR_TIER_K` 退出 SKIP 列表。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:frozen-values`
  - [x] SubTask 2.2: 消除 `calibrate-level-timing.mjs` 的 `2500` 硬编码并补自测
    - **目标文件**：`tools/scripts/calibrate-level-timing.mjs`、`tools/scripts/calibrate-level-timing.test.mjs`
    - **具体改法**：
      - `calibrate-level-timing.mjs`：将第 319 行 `Math.min(2500, ...)` 改为使用从 `tuning/gameplay.ts` 动态解析的 `LEVEL_TIME_MAX`（fallback `1200`），与该脚本既有动态解析 `SEC_PER_TAP_BY_TIER` 同源；
      - `calibrate-level-timing.test.mjs`：新增断言验证高 `t2` 场景下 `deriveProposedTimes`（或对应推导口）严格上钳至 `1200` 且不再超 1200。
    - **验证命令**：`node --test tools/scripts/calibrate-level-timing.test.mjs`

- [x] Task 3: 专项测试守卫与全量门禁自验

  - [x] SubTask 3.1: 新增 `lv04-cap-and-frozen-align.test.ts` 并对齐既有测试注释
    - **目标文件**：`games/beads/tests/lv04-cap-and-frozen-align.test.ts`、`games/beads/tests/tuning.test.ts`、`games/beads/tests/level-import.test.ts`、`games/beads/tests/misplaced-assembler.test.ts`
    - **具体改法**：
      - 新增 `lv04-cap-and-frozen-align.test.ts` 覆盖 `spec.md §6` S1–S3（`LEVEL_TIME_MAX === 1200`、`REPLAY_SEEK_MAX_MS === LEVEL_TIME_MAX * 1000 === 1200000`、全库 207 关 `time <= 1200` 且规模闸 `<= 1200`、`validateBeadsLevel` 放行 1200 / 拒收 1201、各定价函数 1200 精准钳位与 NaN/负值兜底）；
      - 最小对齐 `tuning.test.ts` / `level-import.test.ts` / `misplaced-assembler.test.ts` 中涉及旧 `2500` 注释或测试入参（⛔ 严禁削弱既有断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/lv04-cap-and-frozen-align.test.ts tests/tuning.test.ts tests/level-import.test.ts tests/levels.test.ts tests/misplaced-assembler.test.ts tests/replay-facility.test.ts`
  - [x] SubTask 3.2: 全量门禁复核与 checklist 回填
    - **目标文件**：`production/specs/beads-lv04-cap-and-sec3-align/checklist.md`、`production/specs/beads-lv04-cap-and-sec3-align/tasks.md`
    - **具体改法**：依次跑全量门禁、核验 `git diff --name-only` 严守白名单、勾选 `checklist.md` 第 1–4 节并输出工具调用清单，等待 `wxgame-handoff-review` 盲审。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run framework:sync:check && pnpm run check:links && pnpm run check:tasks && pnpm --filter @wxgame/beads exec vitest run && node --test tools/scripts/calibrate-level-timing.test.mjs && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

- [x] `T-Fix-01` **[P1]** `tools/scripts/calibrate-level-timing.mjs:324-327` & `tools/scripts/calibrate-level-timing.test.mjs:190-198` — `deriveProposedTimes` 外层 `Math.max(t2 + 4, Math.min(cap, ...))` 在 `t2 > cap - 4`（含 `spec.md §6 S4` 明文要求的 `t2 > 1200` 场景）击穿 `cap = 1200` 结构硬顶（实测 `t2=1198 → t1=1202`、`t2=1300 → t1=1304`、`t2=1500 → t1=1504`，违背 `LEVEL_TIME_MAX = 1200` 且 `--apply` 会产出被 BOOT 拒收的非法 `time`）；且现有单测改用 `t2=1100` 绕开了该边界。
  - **目标文件**：`tools/scripts/calibrate-level-timing.mjs`、`tools/scripts/calibrate-level-timing.test.mjs`
  - **修改要求**：
    1. 对齐正本 `games/beads/src/game/level-import.ts:226-229` 先钳顶再压 `t2` 的顺序：
       - `const t2Raw = Math.max(26, t2Override ?? predictT2(m, w));`
       - `const t1 = Math.min(cap, Math.max(30, Math.round(t2Raw * a1)));`
       - `const t2 = Math.max(26, Math.min(t1 - 4, t2Raw));`
       保证任意高 `t2` 输入恒满足 `t1 <= cap`、`t1 - t2 >= 4`（当 `cap >= 30`）、且 `1 > k[1] > k[2] > 0`；
    2. 在 `calibrate-level-timing.test.mjs` 保留既有 `t2=1100`/`t2=500` 用例，并新增 `t2 = 1198`（贴顶反抬边界）与 `t2 = 1500`（`spec.md §6 S4` 要求的 `t2 > 1200` 场景）两例，断言 `t1 === 1200`、`t2 <= 1196`、`k[0] === 1 && k[1] < 1 && k[2] < k[1] && k[2] > 0`。
  - **验证命令**：`node --test tools/scripts/calibrate-level-timing.test.mjs && pnpm run verify`

- [x] `T-Fix-02` **[P2]** `games/beads/design/gdd/systems-index.md:137` — §3.5 头牌定价行值列仍残留旧字面上限 `T₁ = clamp(ceil(need ÷ STAR_TIER_K[1]), 30, 2500)`，与第 139 行 `LEVEL_TIME_MAX = 1200 s` 及第 141 行 `MIN_SEC_PER_BEAD_BY_TIER` 同表口径未对齐（建议随 `T-Fix-01` 顺手收口）。
  - **目标文件**：`games/beads/design/gdd/systems-index.md`
  - **修改要求**：将 §3.5 第 137 行值列 `clamp(..., 30, 2500)` 同步更新为 `clamp(..., LEVEL_TIME_MIN, LEVEL_TIME_MAX)`（或 `30, 1200`）并注明配合 `MIN_SEC_PER_BEAD_BY_TIER` 按豆数保底；同时核实 `pnpm run check:frozen-values` 保持 `STATUS: OK` 且 SKIP 计数零增长。
  - **验证命令**：`pnpm run check:frozen-values && pnpm run check:links`
