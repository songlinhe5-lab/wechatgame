# Tasks: Wave 2-A · v4.6 学徒成长、渐进开启核心与双核心防线

> 关联 Spec：`production/specs/beads-v4-apprentice-and-unlock-core/spec.md` ｜ Task ID：`WXG-T-1351` ｜ **Base Commit：`510c5c61eed5cdd16b0ed0fd8cfab4d007590788`** ｜ **与 `WXG-T-1353` 100% 互斥并行**

## 执行端启动指令（复制到执行端 IDE）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-v4-apprentice-and-unlock-core/` 施工 `WXG-T-1351`（Base Commit: 510c5c61eed5cdd16b0ed0fd8cfab4d007590788）：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及权威来源（v4.6 规划、`systems-index.md §3.11/§3.14`、`craft-stamps.md` v1.1）。
2. 本单与 `WXG-T-1353`（M4 烫豆美化轨）并行：严禁触碰 `motion.ts`、`bead-material-feedback.ts`、`feedback-fx.ts`、`beads-shell.ts`、`src/view/**`、`src/ui/**`、`iron-finale.test.ts`、`v4-urgent-hint-vfx-ui.test.ts` 与金样文件；严禁暂存既有并发脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）。
3. 严守 `systems-index.md` 真源先行（`INTERSTITIAL_MIN_CLEARS 3→9` 升级至 v2.36）、L1–L5、热路径零分配与确定性运行钟（禁 `Math.random()` / `Date.now()`）。
4. 收尾跑定向单测、`pnpm run framework:sync && pnpm run framework:sync:check`、`pnpm run verify`（27/27 PASS）、`kb:sync -- --task=WXG-T-1351`，仅暂存本单白名单文件 commit + push 并回传 `git ls-remote` + `git reflog show origin/develop` 取证。
```

## Tasks

- [ ] Task 1: v4.6 Wave 1-A 两条核心防线（补齐 `WXG-T-1349`）
  - [ ] SubTask 1.1: 在 `games/beads/src/systems/flow-modifiers.ts` 新增 `canTriggerErrorHint`（`>=2500ms` 且 `>=max(4500, rank<=1 ? 6000 : locateCooldownMs)`）、`voidGuardBandPx`（`clamp(cell*1.5, 14, 28)`）、`isVoidTapBeyondGuardBand`
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`
  - [ ] SubTask 1.2: 补全 `tests/flow-modifiers.test.ts` 对双闸门冷却与异形边缘 `void` 保护带的边界单测
    - **目标文件**：`games/beads/tests/flow-modifiers.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`

- [ ] Task 2: 学徒成长轨、渐进开启状态机与经济真源批
  - [ ] SubTask 2.1: 新建 `games/beads/src/systems/apprentice-track.ts`（0→4 阶、L05/12★ 升 2 阶、`58★+Lv2(32)` 提前开手感、L27 统一交棒 S12、老档不降阶、S12 定心印接 `FlowModifier`）
    - **目标文件**：`games/beads/src/systems/apprentice-track.ts`、`games/beads/tests/apprentice-track.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/apprentice-track.test.ts`
  - [ ] SubTask 2.2: 新建 `games/beads/src/systems/progressive-unlock.ts`（§5.2 12 钮矩阵、老档 `>=9`/缺省全解锁、`MetaNoticeQueue` 单槽优先级队列、`InRunGuideGate` 互斥与单局上限 2 条）
    - **目标文件**：`games/beads/src/systems/progressive-unlock.ts`、`games/beads/tests/progressive-unlock.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-unlock.test.ts`
  - [ ] SubTask 2.3: 梯次首通豆与 A00 零插屏原子批（先改 `systems-index.md §3.11` v2.36 + changelog，再改 `gameplay.ts` `INTERSTITIAL_MIN_CLEARS=9`、`menu.ts` `CLEAR_COIN_FIRST_BY_ARC` + `firstClearCoinTable`、`tests/positive-iaa.test.ts`）
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/config/tuning/menu.ts`、`games/beads/tests/positive-iaa.test.ts`
    - **验证命令**：`pnpm run check:frozen-values && pnpm --filter @wxgame/beads exec vitest run tests/positive-iaa.test.ts`

- [ ] Task 3: 存档可选字段、体力茶歇、印章门控与备料过滤
  - [ ] SubTask 3.1: `meta-save-schema.ts` 扁平追加 5 个可选字段（不升 `META_SAVE_VERSION`）+ `cloud-sync.ts` CRDT 单调合并
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/cloud-sync.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/meta-state.test.ts`
  - [ ] SubTask 3.2: `meta-state.ts` 接梯次首通豆可选 `arcIndex`、`shouldChargeStartStamina`、`tryGrantApprenticeTeaBreak`（`stamina<=5` 动态 +2 心软溢出）、L09 前印章延迟发豆与 `flushDeferredStamps`；`daily-challenge.ts` 增 `DailyPrepUnlockFilter`
    - **目标文件**：`games/beads/src/game/meta-state.ts`、`games/beads/src/systems/daily-challenge.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/stamps-and-daily-prep.test.ts tests/clear-coins.test.ts`

- [ ] Task 4: 宿主接线（双闸门、`void` 保护带、音效、埋点与只读快照）
  - [ ] SubTask 4.1: 更新 `board-tap-router.ts`、`beads-game.ts`（确定性 `_runClockMs` / `_lastValidActionMs` / `_lastAnyHintMs`、`cancelSelectionOnVoid(tapX, tapY)`、学徒修饰器与 `InRunGuideGate` 接线）、`effects-dispatch.ts`（`apprentice:rankup` → `AUDIO_CLIP_APPRENTICE_RANKUP`）、`analytics-feature.ts`（`apprentice_rank_up`）及 3 个快照投影字段
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/features/analytics-feature.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts`

- [ ] Task 5: 镜像同步与全量验证
  - [ ] SubTask 5.1: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2, Task 3 depend on Task 1 (Task 2.1 / 2.2 可在 Task 1 完成前并行开发)
- Task 4 depends on Task 1, Task 2, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
