# Tasks: 阶段 2 感官升级包 A——核心打击与飞行手感

> **关联 Spec**：`production/specs/beads-phase2-impact-and-flight-feel/spec.md`
> **关联 Checklist**：`production/specs/beads-phase2-impact-and-flight-feel/checklist.md`
> **Task ID**：`WXG-T-1285`（收编 `WXG-T-1274` / `1275` / `243` / `1280`）｜ **Base Commit**：`cc59597eb72492c38a9dad6c5b3acafec40393fc`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 my-skills/wxgame-handoff-exec/SKILL.md，然后严格按以下交接包施工：
- Spec: production/specs/beads-phase2-impact-and-flight-feel/spec.md
- Tasks: production/specs/beads-phase2-impact-and-flight-feel/tasks.md
- Checklist: production/specs/beads-phase2-impact-and-flight-feel/checklist.md

硬约束提醒：
1. 严格遵守 spec.md §4 文件变更白名单（零新增 games/beads/src/**/*.ts、零改 .meta/.scene/.prefab、零改 packages/framework/**、零改 systems-index.md、零改 audio.ts/effects-dispatch.ts/combo-vfx.ts/view-model.ts、禁止手改或重抓金样本与封箱夹具、禁止触碰 ctx/savings-baseline.json）。
2. 严守 AGENTS.md §3（L1–L5、禁止 Math.random()、热路径零分配、色值复用 BEAD_HIGHLIGHT_HEX / WOOD_CONTROL_INK.goldAccent / endpointOf(inks, c).lit 禁止裸 hex、源码禁止对象 spread 过 check:es5spread）。
3. 严守 §3.8 零位移震屏与静态默认帧零漂移：batchPulseScale 仅缩放无 dx/dy；fillPopEnvelope 原函数逐字节不动；静态帧 impactCount=0 / flightCount=0 / batchPulseProgress=0 / rippleElapsedMs=-1 下 ui-golden 13/13 与 bead-style-seal 须零漂移全绿。
4. 完成后运行 pnpm run framework:sync、定向 vitest、pnpm run typecheck、pnpm run check:es5spread、pnpm run check:arch 与全量 pnpm run verify（如实披露 PASS/SKIP/FAIL，禁止把 SKIP 报 PASS），勾选 tasks.md 与 checklist.md，commit + push 并用 git ls-remote 确认远端 hash 后提示切回规划端（wxgame-handoff-review）触发盲审。
```

---

## SubTasks

- [x] **Task 1：表现层常量与 4 材质弹性档案 / 阶梯短震（`tuning/motion.ts` + `bead-material-feedback.ts`）**
  - **目标文件**：
    - `games/beads/src/config/tuning/motion.ts`
    - `games/beads/src/config/bead-material-feedback.ts`
  - **具体改法**：
    1. 在 `motion.ts` 新增 `spec.md §3.1` 全部 `IMPACT_*`、`BATCH_PULSE_*`、`NEIGHBOR_RIPPLE_*`、`FLIGHT_ARC_SCALE_PEAK`、`FLIGHT_TRAIL_*` 导出常量（禁止改既有 `FILL_POP_MS`、`WRONG_FX_*`、`FLIGHT_*`）。
    2. 在 `bead-material-feedback.ts` 新增 `BeadMaterialImpactProfile` 接口并在 `BeadMaterialFeedbackProfile` 追加可选 `readonly impact?: Readonly<BeadMaterialImpactProfile>;`（兼容既有测试合成表）；为 `FACET4` / `MATTE` / `JELLY` / `PEARL` 冻结填入 `spec.md §3.2` 对应数值；导出 `resolveBeadMaterialImpact`（`hasOwnProperty` 防原型链污染）与 `hapticForBatchImpact`（`lastInBatch && batchSize >= IMPACT_TIER_BIG_MIN && profile.lastBeatHaptic !== null` 返回 `'medium'`，其余委托 `shouldVibrateOnPlaceBeat`）。注意零对象 spread（守 `check:es5spread`）。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/bead-material-feedback.test.ts tests/fill-pop.test.ts`

- [x] **Task 2：纯函数包络集合（`view/scene-vfx.ts`）**
  - **目标文件**：
    - `games/beads/src/view/scene-vfx.ts`
  - **具体改法**：
    1. 新增 `ImpactSquashState`、`ImpactRingState` 接口及 5 个纯函数：`impactSquashEnvelope`、`impactRingEnvelope`、`batchPulseScale`、`neighborRippleScale`、`flightArcScale`，严格按 `spec.md §3.3` 实现。
    2. 确保所有函数均支持复用 `out` 槽（零分配）、非法/越界输入安全钳位、单峰 0 往复（≤3Hz）、`reduceMotion` 干净退化，且 `batchPulseScale` 不含任何 `dx/dy` 字段。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/combo-vfx.test.ts`

- [x] **Task 3：特效片快照、`FeedbackFx` 冲击池/涟漪/跨格防吞与 `BeadsGame` 短震接线**
  - **目标文件**：
    - `games/beads/src/game/state.ts`
    - `games/beads/src/game/snapshot-shards.ts`
    - `games/beads/src/game/beads-game/feedback-fx.ts`
    - `games/beads/src/game/beads-game.ts`
  - **具体改法**：
    1. `state.ts` & `snapshot-shards.ts`：在 `BeadsSnapshot` 新增 `spec.md §3.4` 11 个只读特效字段，全部登记进 `FX_SHARD_FIELDS`，在 `createFxShard()` 中一次性预分配 `IMPACT_POOL_MAX (16)` 长度数组（初值 `-1 / 0`）与标量（`0 / -1`）。
    2. `feedback-fx.ts`：
       - `FeedbackFxHost.placeBeat` 补可选第 5 参 `batchSize?: number`；`FlightSlot` 补 `batchSize: number`（`_pushFlight` 写入 `n`）；
       - 构造期预分配定长 `_impacts` 池（16 槽）及 `_batchPulse*` / `_ripple*` / `_lastWrongRow/Col` 标量，`reset()` / `resetForLevel()` 全部复位；
       - 落子飞行（`kind !== FLIGHT_KIND_BOARD_TO_TRAY`）在触底帧及池满即时落座退化路径写入 `_impacts`（槽满覆写 `elapsedMs` 最大者），末珠触底按 `batchSize` 分档驱动 `_armBatchPulse`（`≥4`）与 `_armNeighborRipple`（`≥9`），并透传 `batchSize` 至 `placeBeat`；`armPlace(row, col, colorIdx = 0)` 可选落 1 条 `tier=0` 冲击环；
       - `stepPresentation(dt)` 推进 `_stepImpacts` / `_stepBatchPulse` / `_stepRipple`；`writeSnapshot(s)` 原地写值零分配；
       - `armWrong(row, col)` 升级（`WXG-T-243`）：500ms 门内同格静默，跨格不重启 `_wrongFx` 而转调 `this.armDenied(row, col)`。
    3. `beads-game.ts`：`placeBeat` 回调改用 `hapticForBatchImpact(order ?? 0, lastInBatch === true, batchSize ?? 1, profile)`；`armPlace` 调用点（若有）按需传 `colorIdx`。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/flight-fx.test.ts tests/feedback-vfx.test.ts tests/denied-press.test.ts tests/bead-material-feedback.test.ts`

- [x] **Task 4：tint 臂非均匀缩放、冲击环/邻珠涟漪/星屑与飞行透视尾迹（`bead-render.ts` + `play-page.ts`）**
  - **目标文件**：
    - `games/beads/src/view/bead-render.ts`
    - `games/beads/src/view/play-page.ts`
  - **具体改法**：
    1. `bead-render.ts`：`FilledBeadOptions` 增可选 `scaleX?: number; scaleY?: number;`；`drawFilledBead` tint 臂（含 `melt` 双 blit 分支）使用 `tintW = tintOuter * (options.scaleX ?? 1)`、`tintH = tintOuter * (options.scaleY ?? 1)` 居中绘制（`1/1` 时与旧码逐字节一致）；矢量臂不动。
    2. `play-page.ts`：
       - `drawPlayPage` 头部合并 `comboPseudoShake` 与 `batchPulseScale` 取较大者发单次 `setTransform`；
       - `drawGrid` 增加模块级 `impactScratch` / `impactRingScratch`（零分配），逐格显式复位 `beadDraft.scaleX = undefined; beadDraft.scaleY = undefined;`；接线 `popProgress > 0` 挤压回弹 + 暖白高光闪、`deniedP > 0` tint 臂轻压、`rippleElapsedMs >= 0` 1 圈已就位邻珠轻弹；
       - `drawGrid` 末尾新增 `drawImpactEffects(builder, snap, inks)`（`snap.impactCount <= 0 || snap.reduceMotion` 早退），绘制冲击环（`pearl` 走 `WOOD_CONTROL_INK.goldAccent`，其余走 `endpointOf(inks, c).lit`）与 `tier >= 1` 黄金角确定性星屑（4/6 枚）；
       - `drawFlights` 接线 `flightArcScale` 乘入 `flightDraft.size`，并在距离 `>= FLIGHT_TRAIL_MIN_DIST_CELLS * snap.gridCell` 且非 `reduceMotion` 时绘制 3 节零分配同色 `builder.circle` 尾迹。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/bead-render.test.ts tests/fill-pop.test.ts tests/flight-fx.test.ts tests/ui-golden.test.ts tests/ux03-render-baseline.test.ts`

- [x] **Task 5：专项单测全覆盖、Cocos 镜像同步与全量门禁**
  > 执行记录（2026-12-14 执行端）：专项测试 30/30、定向全组 142/142、typecheck / check:es5spread / check:arch / check:frozen-values / check:links / check:tasks / ctx:check 全 PASS；`pnpm run verify` 25 PASS / 0 SKIP / 1 FAIL —— 唯一红 `check:cocos-mask` 为**存量/环境红**（菜单纹理历史批次「源改过未 reimport」，需 Cocos 编辑器重建；本轮 `git status` 零纹理/产物改动取证，K-243 只报不修）。封箱随迁：`seal-fixture.ts` 排空预算 0.3→0.55s（冲击环 335ms > 旧 300ms 预算），**用户授权扩单**，期望 sha/kinds/total/复评台账零改动，spec §4 已补记。 → 收尾后清除：上述 `check:cocos-mask` 环境红已随 `WXG-T-1231` 收尾全量重建清红（2026-12-14，移交与处置记录见 `production/specs/beads-phase2-artisan-orders/checklist.md` §5），执行端复核 `pnpm run verify` **26/26 PASS / 0 WARN / 0 SKIP / 0 FAIL**，Task 5 全绿腿闭环。
  - **目标文件**：
    - `games/beads/tests/impact-and-flight-feel.test.ts`（新增）
    - `games/beads/tests/snapshot-shards.test.ts` / `games/beads/tests/ux03-render-baseline.test.ts`（按需补新预分配字段零分配断言）
    - `games/beads/cocos/assets/scripts/game/**`（经 `pnpm run framework:sync` 自动同步）
    - `production/specs/beads-phase2-impact-and-flight-feel/{tasks,checklist}.md`
  - **具体改法**：
    1. 新增 `tests/impact-and-flight-feel.test.ts`，完整覆盖 `spec.md §6` Scenario 1–5（4 材质挤压包络差异与 `reduceMotion` 退化、tint 臂 `w ≠ h` 非均匀 blit 断言、真输入链 K-038 小/中/大批三级冲击+邻珠 1 圈涟漪+零位移脉冲+大批 `medium` 短震且无 `heavy`、取回飞行零冲击负臂、`WXG-T-243` 同格静默 vs 跨格 `denied` 轻压双臂对照、长/短距飞行透视缩放与 3 节尾迹、16 槽溢出覆盖与 `NaN`/原型链健壮性、数组引用稳定零分配）。
    2. 运行 `pnpm run framework:sync` 并核验 `pnpm run framework:sync:check`。
    3. 跑 `pnpm run typecheck`、`pnpm run check:es5spread`、`pnpm run check:arch`、`pnpm run check:frozen-values`、`tests/ui-golden.test.ts`、`tests/bead-style-seal*.test.ts`（或全量 `pnpm run verify`），勾选本文件与 `checklist.md`，commit + push 并附 `git ls-remote` 取证。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/impact-and-flight-feel.test.ts tests/fill-pop.test.ts tests/flight-fx.test.ts tests/feedback-vfx.test.ts tests/bead-material-feedback.test.ts tests/ui-golden.test.ts tests/ux03-render-baseline.test.ts && pnpm run framework:sync:check && pnpm run verify`

---

## Dependencies
- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 2, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
