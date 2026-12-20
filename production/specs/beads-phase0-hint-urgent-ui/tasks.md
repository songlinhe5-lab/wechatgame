# Tasks: Beads Phase 0B — Hint Clarity & Urgent Visual UI/UE

> 关联 Spec：`production/specs/beads-phase0-hint-urgent-ui/spec.md` ｜ Task ID：`WXG-T-1347`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase0-hint-urgent-ui/`：
1. 完整阅读 `production/specs/beads-phase0-hint-urgent-ui/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-012/045/046/052/243`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单（绝不碰 `systems/**`、`game/**`、`systems-index.md` 及并行包 0A `WXG-T-1346` 归属文件）与 `AGENTS.md §3`（L1–L5、§3.8 无真位移震屏且 ≤3Hz、热路径零分配、色值进 palette）。
4. 按依赖顺序完成 `## Tasks`，跑通 `pnpm run framework:sync`、定向 `vitest`、`pnpm run verify` 与 `ui-golden`（确认 13/13 零漂移），勾选 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 新增视觉告急与清晰度常量及零分配纯函数
  - [ ] SubTask 1.1: 在 `motion.ts` 增加 `URGENT_VISUAL_*`、`URGENT_OUTLINE_*`、`URGENT_EDGE_GLOW_*`、`URGENT_CLOCK_*`、`LOCATE_PULSE_*`、`FOCUS_BLOCK_*` 常量与 `visualUrgentThresholdSec`、`urgentClockScale`、`urgentClockAngleRad`
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：严格按 `spec.md §3.1` 实现，不进 `systems-index.md §3`，零对象分配
    - **验证命令**：`pnpm --filter @wxgame/beads typecheck`

- [ ] Task 2: 盘面告急外轮廓与 `play-page.ts` 提示清晰度/闹钟动效升级
  - [ ] SubTask 2.1: 在 `bead-outline.ts` 新增 `drawBoardUrgentOutline`，复用 `_boardCache` 且走 `back: true`
    - **目标文件**：`games/beads/src/view/bead-outline.ts`
    - **具体改法**：保持既有 `drawBoardOutline` 逐字节不变，严格按 `spec.md §3.2` 实现
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/thumb-outline.test.ts`
  - [ ] SubTask 2.2: 在 `play-page.ts` 接线视觉告急（外轮廓 + 放大态左右边晕 + 闹钟单拍放大轻摆）、`locatePulse` 暖白外衬、挡路豆 3px+暖白衬、`snap.hintStyleTier` 兼容读取与 `setHintUiDebugOverrides`
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：严格按 `spec.md §3.3` 实现；默认非告急帧零新增图元；`mode === 'zen'` 永不触发告急
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/idle-hint.test.ts`

- [ ] Task 3: 接入 Harness 对比探针（dev-only）
  - [ ] SubTask 3.1: 解析 `?hintTier=A|B` 与 `?forceUrgent=1`
    - **目标文件**：`dev/harness/main.ts`
    - **具体改法**：按 `spec.md §3.4` 在 `isBeads && !isDialogPreview` 下调用 `setHintUiDebugOverrides`
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 4: 专项单测、镜像同步与全量自验
  - [ ] SubTask 4.1: 新建 `phase0-hint-urgent-ui.test.ts` 覆盖 `spec.md §6` 场景 1–6
    - **目标文件**：`games/beads/tests/phase0-hint-urgent-ui.test.ts`
    - **具体改法**：覆盖阈值边界、非告急零新增、告急外轮廓/边晕/闹钟拍/回退、禅意禁触发、脉冲与挡路豆白衬层序、D1 静态退化
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/phase0-hint-urgent-ui.test.ts tests/ui-golden.test.ts tests/idle-hint.test.ts tests/thumb-outline.test.ts`
  - [ ] SubTask 4.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（仅由脚本产出）
    - **具体改法**：运行 `pnpm run framework:sync` 后执行 `framework:sync:check` 与 `pnpm run verify`
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
