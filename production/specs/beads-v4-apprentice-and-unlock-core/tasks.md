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

- [x] Task 1: v4.6 Wave 1-A 两条核心防线（补齐 `WXG-T-1349`）
  - [x] SubTask 1.1: 在 `games/beads/src/systems/flow-modifiers.ts` 新增 `canTriggerErrorHint`（`>=2500ms` 且 `>=max(4500, rank<=1 ? 6000 : locateCooldownMs)`）、`voidGuardBandPx`（`clamp(cell*1.5, 14, 28)`）、`isVoidTapBeyondGuardBand`
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`
  - [x] SubTask 1.2: 补全 `tests/flow-modifiers.test.ts` 对双闸门冷却与异形边缘 `void` 保护带的边界单测
    - **目标文件**：`games/beads/tests/flow-modifiers.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`

- [x] Task 2: 学徒成长轨、渐进开启状态机与经济真源批
  - [x] SubTask 2.1: 新建 `games/beads/src/systems/apprentice-track.ts`（0→4 阶、L05/12★ 升 2 阶、`58★+Lv2(32)` 提前开手感、L27 统一交棒 S12、老档不降阶、S12 定心印接 `FlowModifier`）
    - **目标文件**：`games/beads/src/systems/apprentice-track.ts`、`games/beads/tests/apprentice-track.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/apprentice-track.test.ts`
  - [x] SubTask 2.2: 新建 `games/beads/src/systems/progressive-unlock.ts`（§5.2 12 钮矩阵、老档 `>=9`/缺省全解锁、`MetaNoticeQueue` 单槽优先级队列、`InRunGuideGate` 互斥与单局上限 2 条）
    - **目标文件**：`games/beads/src/systems/progressive-unlock.ts`、`games/beads/tests/progressive-unlock.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-unlock.test.ts`
  - [x] SubTask 2.3: 梯次首通豆与 A00 零插屏原子批（先改 `systems-index.md §3.11` v2.36 + changelog，再改 `gameplay.ts` `INTERSTITIAL_MIN_CLEARS=9`、`menu.ts` `CLEAR_COIN_FIRST_BY_ARC` + `firstClearCoinTable`、`tests/positive-iaa.test.ts`）
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/config/tuning/menu.ts`、`games/beads/tests/positive-iaa.test.ts`
    - **验证命令**：`pnpm run check:frozen-values && pnpm --filter @wxgame/beads exec vitest run tests/positive-iaa.test.ts`

- [x] Task 3: 存档可选字段、体力茶歇、印章门控与备料过滤
  - [x] SubTask 3.1: `meta-save-schema.ts` 扁平追加 5 个可选字段（不升 `META_SAVE_VERSION`）+ `cloud-sync.ts` CRDT 单调合并
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/cloud-sync.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/meta-state.test.ts`
  - [x] SubTask 3.2: `meta-state.ts` 接梯次首通豆可选 `arcIndex`、`shouldChargeStartStamina`、`tryGrantApprenticeTeaBreak`（`stamina<=5` 动态 +2 心软溢出）、L09 前印章延迟发豆与 `flushDeferredStamps`；`daily-challenge.ts` 增 `DailyPrepUnlockFilter`
    - **目标文件**：`games/beads/src/game/meta-state.ts`、`games/beads/src/systems/daily-challenge.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/stamps-and-daily-prep.test.ts tests/clear-coins.test.ts`

- [x] Task 4: 宿主接线（双闸门、`void` 保护带、音效、埋点与只读快照）
  - [x] SubTask 4.1: 更新 `board-tap-router.ts`、`beads-game.ts`（确定性 `_runClockMs` / `_lastValidActionMs` / `_lastAnyHintMs`、`cancelSelectionOnVoid(tapX, tapY)`、学徒修饰器与 `InRunGuideGate` 接线）、`effects-dispatch.ts`（`apprentice:rankup` → `AUDIO_CLIP_APPRENTICE_RANKUP`）、`analytics-feature.ts`（`apprentice_rank_up`）及 3 个快照投影字段
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/features/analytics-feature.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts`

- [x] Task 5: 镜像同步与全量验证
  - [x] SubTask 5.1: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2, Task 3 depend on Task 1 (Task 2.1 / 2.2 可在 Task 1 完成前并行开发)
- Task 4 depends on Task 1, Task 2, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> **首轮盲审基线**：`510c5c61eed5cdd16b0ed0fd8cfab4d007590788..e5ba03177`（`9431692bc` + `e5ba03177`，审结裁定 **FAIL**）。

- [ ] **T-Fix-01 [P0 — 越界修改 / L1 红线 / 虚假勾项]**：提交 `e5ba03177` 违反 `spec.md §4` 与 `tasks.md` 硬禁令，将明确禁止暂存的 4 个并发脏文件合入远端（`games/beads/cocos/assets/scripts/game/config/detail-tips.ts.meta`、`games/beads/cocos/assets/scripts/game/systems/flow-modifiers.ts.meta`、`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`），且 `checklist.md:7` 仍勾选 `[x] 未暂存或修改 4 项并发脏文件`。
  - **修复要求**：按用户拍板方案处置（**方案 A 推荐**：用户追认 `e5ba03177` 为独立工作区同步提交，保留其改动并在 `checklist.md:7` 如实改写说明、禁止再触碰该 4 文件；**方案 B**：执行 `git revert e5ba03177` 回退越界提交后再继续）。同时严禁暂存当前工作树残留脏文件 `games/beads/package.json`。
  - **目标文件**：`production/specs/beads-v4-apprentice-and-unlock-core/checklist.md`（若选方案 B 另含 `git revert e5ba03177`）。
  - **验证命令**：`git status -s` 与 `git log --stat -n 3` 核对白名单与勾项事实一致。

- [ ] **T-Fix-02 [P1 — 错点双闸门冷却多处运行期缺陷]**：`games/beads/src/game/beads-game.ts` 存在 4 处实现缺陷导致 `spec.md §2.5 Delta-1` 在真局内偏离设计：
  1. `_lastAnyHintMs` 初始化及每局重置为 `0`（`beads-game.ts:538, 4230, 4310`）而非 `Number.NEGATIVE_INFINITY`，导致新局前 6000ms（0–1 阶）内即便零历史提示、距上次有效操作已 ≥2500ms 且连续 2 次错点，仍被 `nowMs - 0 < 6000` 误拦（连单测 `flow-modifiers.test.ts:114` 都被迫先 `h.advance(6.1)` 绕过）；
  2. 无选中兜底提示 `pickIdleHints(...)` 触发时（`beads-game.ts:4709`）未刷新 `_lastAnyHintMs`，违反 `spec.md §2.5 Delta-1`「主动或兜底弹环分别刷新对应时间戳」；
  3. 系统自动软选（`soft === true`）也会在 `selectTraySlot`（`beads-game.ts:2119`）与 `selectBoardBead`（`beads-game.ts:2258`）误刷 `_lastValidActionMs`，压缩玩家真实停顿计数；
  4. `daily` / `sprint` 模式下 `beads-game.ts:4807`、`4844` 仍把 `this._apprenticeRank` 直接传入 `canTriggerErrorHint`（而同文件其余学徒修正均对 `daily`/`sprint` 屏蔽为 `0` 阶）。
  - **修复要求**：
    - `beads-game.ts:538, 4230, 4310` 将 `this._lastAnyHintMs` 初始/重置值改为 `Number.NEGATIVE_INFINITY`；
    - `beads-game.ts:4709` 在 `this._idleHintCount > 0` 时刷新 `this._lastAnyHintMs = this._runClockMs`；
    - `beads-game.ts:2119, 2258` 仅在 `!soft` 时刷新 `this._lastValidActionMs = this._runClockMs`；
    - `beads-game.ts:4807, 4844` 传入 `const effectiveRank = this._mode === 'daily' || this._mode === 'sprint' ? 0 : this._apprenticeRank;`；
    - 在 `games/beads/tests/flow-modifiers.test.ts` 补充回归单测：新局 `t < 6s`（如 `t=2.6s`）零历史提示下连续 2 次错点可立即触发提示；兜底 `pickIdleHints` 弹环后 6000ms 内错点提示受抑制；`soft` 软选不重置 `_lastValidActionMs`。
  - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/tests/flow-modifiers.test.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`

- [ ] **T-Fix-03 [P1 — 离线恢复体力丢失 / 误耗一次性茶歇]**：`games/beads/src/game/meta-state.ts:1110-1119` 的 `tryGrantApprenticeTeaBreak` 未先调用 `this.refresh()`，且 `patch()` 未写回 `staminaAnchorMs: this._anchor`（对比同文件 `grantAdHearts` `L1059`）。若玩家离线期间体力已自然恢复至 `>5`，读取陈旧 `_cur <= 5` 会白耗一次性 `teaBreakGranted` 并将体力倒写覆盖为 `_cur + 2`，丢失离线自然恢复。
  - **修复要求**：在 `tryGrantApprenticeTeaBreak` 入口调用 `this.refresh()`，并在 `this.patch(...)` 中同时持久化 `staminaAnchorMs: this._anchor`、`staminaCur: this._cur`、`teaBreakGranted: true`。
  - **目标文件**：`games/beads/src/game/meta-state.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-unlock.test.ts tests/meta-state.test.ts`

- [ ] **T-Fix-04 [P1 — `spec.md §6-4 / §6-6 / §2.6` 零新增单测覆盖]**：全仓 `games/beads/tests/` 对以下 5 块新增核心契约均为 **0 覆盖**：
  1. `CLEAR_COIN_FIRST_BY_ARC` / `firstClearCoinTable` / `MetaState.grantClearCoins(..., arcIndex)`（A00 `10/15/20` & Boss `20/30/40`、A01 `15/20/25`、A02 `15/25/35`、A03+ `20/30/40`、`1★→3★` 等价性、老档 `prevStars >= stars` 零首通豆且不倒扣）；
  2. `MetaState.shouldChargeStartStamina`（`0/1/2 → false`、`3+ → true`）与 `MetaState.tryGrantApprenticeTeaBreak`（`stamina=5 → 7`、`stamina=6` 拒发、`inArc0=false` 拒发、幂等仅 1 次、离线 `refresh()` 恢复后 `>5` 不误发、发后 `stamina:changed` 触发与持久化）；
  3. `MetaState.evaluateStampsWithGate(facts, false)` 延迟记录不发豆/不解锁 → `flushDeferredStamps()` 补发 1 次且二次调用幂等返回空数组；
  4. `pickDailyPrepTasks` / `buildDailyPrepViewData` / `MetaState.getDailyPrepViewData` 的 `DailyPrepUnlockFilter`（`dailyUnlocked:false` 剔除 `prep_daily_1`、`threeStarCount<3` 剔除 `prep_artisan_1`、确定性 3 条 + 换槽第 4 条、缺省与原行为逐字节等价）；
  5. `normalizeBeadsMeta`（旧档默认值与 5 字段脏值钳制：`apprenticeRank` / `teaBreakGranted` / `seenGuideMask` / `seenNoticeMask` / `firstGiftMask`）与 `mergeBeadsMeta` CRDT 单调合并（`Math.max` / `||` / 按位 `|`）。
  - **修复要求**：在白名单内的 `games/beads/tests/progressive-unlock.test.ts`（及/或 `games/beads/tests/apprentice-track.test.ts`）补齐上述全部 5 组自动化单测（不触碰白名单外文件）。
  - **目标文件**：`games/beads/tests/progressive-unlock.test.ts`、`games/beads/tests/apprentice-track.test.ts`
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-unlock.test.ts tests/apprentice-track.test.ts tests/meta-state.test.ts tests/cloud-sync.test.ts tests/stamps-and-daily-prep.test.ts tests/clear-coins.test.ts`

- [ ] **T-Fix-05 [P2 — 虚假门禁勾项与保护带 void 细节]**：
  1. `production/specs/beads-v4-apprentice-and-unlock-core/checklist.md:20` 宣称 `pnpm run verify 27/27 PASS`，与实测 `26/27 PASS + 1 FAIL (check:cocos-mask 既有陈旧构建产物缺失 2 张主菜单贴图)` 不符，需如实记录实际项数与既有非本单阻塞原因（不得虚报 27/27）；
  2. `games/beads/src/game/beads-game/board-tap-router.ts:176-179`：点在保护带内的 `void` 格且当前无选锚（`anchor === null && tray.selectedSlot < 0`）时仍落入 `noteBlindTap()`，建议在保护带命中 `void` 时直接安全吸收（无锚时也不计盲点干扰，有锚时保留选态不播错音）。
  - **目标文件**：`production/specs/beads-v4-apprentice-and-unlock-core/checklist.md`、`games/beads/src/game/beads-game/board-tap-router.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
