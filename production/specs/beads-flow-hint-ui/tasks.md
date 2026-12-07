# Tasks: 拼豆心流视觉微态与免费寻珠钮

> 关联 Spec：`production/specs/beads-flow-hint-ui/spec.md` ｜ Task ID：`WXG-T-1206`
> ⚠ **前置依赖**：必须等待包 1 `WXG-T-1205`（`beads-flow-hint-core`）盲审 PASS 并合入后再启动本单施工！

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先确认前置依赖 `WXG-T-1205`（`production/specs/beads-flow-hint-core/`）已合入当前 HEAD，然后读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-flow-hint-ui/`：
1. 完整阅读 `production/specs/beads-flow-hint-ui/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（特别注意 K-053/K-082/K-110/K-114/K-243）。
2. 开工前把本单实际 `git rev-parse HEAD` 记录到 `checklist.md` 备注中供盲审端核对；优先检查文末 `## Review Fix Queue`。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette 禁止裸 hex、0 文字气泡）；不得触碰 `§5 Out of Scope`、`palette.ts`、`systems-index.md` 与工作树存量改动。
4. 按依赖顺序逐项完成 `## Tasks`，跑通官方金样本重抓脚本与 `pnpm run framework:sync`，收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 寻珠钮几何常量、路由命中与 `BeadsGame.triggerLocateHint`
  - [ ] SubTask 1.1: 新增寻珠钮布局常量、冷却与挡路环透明度
    - **目标文件**：`games/beads/src/config/tuning/board.ts`、`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：按 `spec.md §3.1` 在 `board.ts` 导出 `LOCATE_HINT_RECT` 与 `LOCATE_HINT_HIT_RECT`；在 `motion.ts` 导出 `LOCATE_HINT_COOLDOWN_MS = 4000` 并调优 `FOCUS_BLOCK_RING_ALPHA_MIN/MAX/STATIC`（`0.32/0.68/0.55`），不动 `systems-index.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:frozen-values`
  - [ ] SubTask 1.2: 命中、路由与屏外箭头避让接线
    - **目标文件**：`games/beads/src/game/beads-game/hit-test.ts`、`control-map.ts`、`hud-router.ts`、`board-camera-controller.ts`
    - **具体改法**：按 `spec.md §3.2` 导出 `hitLocateHintButton`；在 `ControlMap.hitUi` 与 `HudRouter.route` 逐条同序于 `navigationHit` 后、`hitGear` 前接入 `'locateHint'`（禅意可用、托管接管）；在 `_armArrowAt` 补充对 `LOCATE_HINT_RECT` 的上移避让。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`
  - [ ] SubTask 1.3: `BeadsGame.triggerLocateHint()` 与 `locateHintCooldown` 快照投影
    - **目标文件**：`games/beads/src/game/state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`、`beads-game.ts`
    - **具体改法**：按 `spec.md §3.2`、`§3.3` 在 `BeadsSnapshot` / `PLAY_SHARD_FIELDS` 新增 `locateHintCooldown`（`projectPlayShard` 单行签名内直接写出）；实现 `triggerLocateHint()` 4s 冷却与复用包 1 决策器软选/定位逻辑（绝不代落珠/扣豆/录指令）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts`

- [ ] Task 2: 视图微态渲染（寻珠钮 + 托盘静态微标 + 双向挡路环 + 收拢定位脉冲）
  - [ ] SubTask 2.1: 更新 `play-page.ts` 四项低噪视觉渲染
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：按 `spec.md §3.4` 实现：① 左侧纯矢量 0 文字寻珠胶囊钮与冷却进度；② `drawTray` 恢复常态静态暖白微标（`TRAY_DOT_ALPHA_STATIC`，零闪烁；告警期保留放大强化）；③ `blockCueOn` 移除 `snap.traySelected >= 0` 单侧门实现双向挡路豆透视（`dimMix` 恒 0 不变）；④ 消费 `snap.locatePulse*` 在盘带内绘制单次收拢环（`reduceMotion` 静态环）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts`
  - [ ] SubTask 2.2: 按 `K-053` 同步 `ux-spec.md`
    - **目标文件**：`games/beads/design/ux/ux-spec.md`
    - **具体改法**：补充左侧免费寻珠图标钮、托盘常态静态微标与双向挡路豆口径（旧口径划线留档，严禁改任何 `##` / `###` 标题行）。
    - **验证命令**：`pnpm run ctx:check`

- [ ] Task 3: 测试补齐、金样本官方重抓、Cocos 镜像与全量门禁
  - [ ] SubTask 3.1: 编写 `flow-hint-ui.test.ts` 并同步既有渲染断言
    - **目标文件**：`games/beads/tests/flow-hint-ui.test.ts`、`play-page.test.ts`、`ux03-render-baseline.test.ts`、`flow-audit-regressions.test.ts`
    - **具体改法**：按 `spec.md §6` Scenario 1–5 编写全覆盖测试；同步三处既有测试中因「常态微标恢复静态显示」而更新的断言（保留原满槽强化与坐标不变量，禁止削弱有效断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts`
  - [ ] SubTask 3.2: 官方重抓金样本、同步 Cocos 镜像并跑通全量门禁
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：通过官方脚本重抓 UI 金样本并核对「菜单等非对局帧 SHA 逐字节零漂移」（K-082/K-114）；执行 `pnpm run framework:sync` 并验证全套门禁；更新 `checklist.md`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- 本单依赖 `WXG-T-1205`（`beads-flow-hint-core`）先行合入
- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
