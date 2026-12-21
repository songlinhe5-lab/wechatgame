# Tasks: Wave 1-B · 告急宽光晕两段递进、E1–E3 增强与 M5 进度条

> 关联 Spec：`production/specs/beads-v4-urgent-hint-vfx-ui/spec.md` ｜ Task ID：`WXG-T-1350` ｜ 前置：**`WXG-T-1349` 已于 `f79681f5d` 盲审 PASS 合并，现已解锁可立即开工**

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先确认 `WXG-T-1349` 已合并至当前 HEAD，再读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行 `production/specs/beads-v4-urgent-hint-vfx-ui/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `art-bible.md §3.5/§4.3`、`ui-architecture-beads.md §12`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复项再继续。
3. 严守 `spec.md §4` 硬白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁金近珠面、禁手改金样夹具）；严禁触碰 `game/**`、`systems/**`、`config/tuning/motion.ts`、`games/beads/package.json` 与 `detail-tips.ts.meta`。
4. 若对局帧因 M5 3px 进度条与托盘微光点描边发生预期漂移，先登 `ui-architecture-beads.md §12` 再用官方 `ui-golden-capture.ts` 重抓；收尾跑 `framework:sync`、`typecheck`、`check:arch`、`check:es5spread`、定向 vitest 与 `pnpm run verify`。
```

## Tasks

- [ ] Task 1: 纯函数包络与配置扩展（`bead-outline` / `scene-vfx` / `rank-panel` / `bead-material-feedback`）
  - [ ] SubTask 1.1: `bead-outline.ts` 新增 `drawBoardRimHalo`（`back: true` 双层宽光晕，复用 `_boardCache` 零分配）
    - **目标文件**：`games/beads/src/view/bead-outline.ts`
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: `scene-vfx.ts` 新增 `sandwichRingWidths`、`locatePulseScreenRadius`、`urgentClockEnvelope`
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [ ] SubTask 1.3: `config/tuning/rank-panel.ts` 更新 `RANK_RULE_LINES` 为新版 C7 工坊分规则（不动每日榜 4200）
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts`
  - [ ] SubTask 1.4: `config/bead-material-feedback.ts` 新增可选 `settleGlint` 与 `resolveBeadSettleGlint`
    - **目标文件**：`games/beads/src/config/bead-material-feedback.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`

- [ ] Task 2: `play-page.ts` 视觉集成（U1 / E1–E3 / 寻珠胶囊 / 托盘 / 清色环 / M1 / M5）
  - [ ] SubTask 2.1: 接入盘缘唯一优先级栈（`M2 预留 > U1 告急珊瑚红 > Lv4 Fever > Lv3 Burst`）、放大态顶部+左右 U 型红晕框、闹钟两段递进摇晃与 D1 静退
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 2.2: 接入 E1 三源/类别分级与 1.2s 驻留锁框、E2 三层夹心环双钳位、E3 钉板虚影/挡路豆底衬+上折符+`ghostSymbol` 联动
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [ ] SubTask 2.3: 复建左下 `drawLocateHintButton`（`snap.showLocateHint` 门控）、托盘组首微光点 `1.2px shadowInk` 描边、满槽可直清微抬 `2px`、清色末珠 `1.4×` 扩环、M5 3px 完成度进度条与 M1 落座微光
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/v4-urgent-hint-vfx-ui.test.ts`

- [ ] Task 3: 测试、§12 先登后采金样与全量校验
  - [ ] SubTask 3.1: 编写 `tests/v4-urgent-hint-vfx-ui.test.ts` 覆盖 `spec.md §6` 全部场景，同步既有 UI/榜单测试
    - **目标文件**：`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/play-page.test.ts`
  - [ ] SubTask 3.2: 若金样因 M5/托盘微光点产生预期变化，先登 `ui-architecture-beads.md §12`，再用官方脚本重抓（菜单族态零漂移）
    - **目标文件**：`docs/architecture/ui-architecture-beads.md` 及官采夹具
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`
  - [ ] SubTask 3.3: 同步 Cocos 镜像并跑全量校验
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- 本包全部任务前置依赖：`WXG-T-1349` 已合并至当前 HEAD
- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
