# WXG-T-1358 · Wave 5-A 执行任务拆解

> 严格遵守 [spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-powerup-upgrade-and-flow-aura/spec.md) §1 白名单与禁改红线。每项完成后跑对应验证；全部收口后由 `wxgame-handoff-review` 盲审。

## 任务列表

### T1 · 扩容 `SOLVER_MAX_CELLS` 与新增非冻结 2B 调参常量
- **改动**：
  - `games/beads/src/config/tuning/motion.ts`：`SOLVER_MAX_CELLS = Math.max(SIDE * SIDE, 64)`（不动 `SIDE = 6`）。
  - `games/beads/src/config/tuning/gameplay.ts`：新增 `PowerupLevel`、`POWERUP_MAX_LEVEL`、`POWERUP_UPGRADE_COSTS`、`WINDOW_RESTORE_SIDES`、`RANDOM_RESTORE_COUNTS`、`TRAY_RESTORE_BONUS_COUNTS`、`HOURGLASS_FREEZE_LEVEL_BONUS_S`、`FLOW_AURA_*`；扩展 `hourglassFreezeSeconds(levelTime, level = 1)`（默认 `1` 逐位兼容）。
  - `games/beads/src/config/tuning.ts`：re-export 新增符号。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts` 与 `node tools/scripts/check-frozen-values.mjs --game=beads`（`STATUS: OK`）。

### T2 · 新建 `powerup-upgrade.ts` 与升级 `powerups.ts` Lv1–Lv3 算法
- **改动**：
  - 新建 `games/beads/src/systems/powerup-upgrade.ts`（`PowerupLevels`、`defaultPowerupLevels`、`normalizePowerupLevels`、`powerupUpgradeCost`、`upgradePowerupLevel`、`mergePowerupLevels`）。
  - 修改 `games/beads/src/systems/powerups.ts`：
    - `PowerupInputs` 增可选 `level?`、`focusColor?`、`preferredEmptiesSecondary?`；
    - `PowerupOutcome` `'used'` 增可选 `effectiveLevel?`、`trayBonusCount?`；
    - `densestWindow` 支持 `side` + 可选 `focusColor` 加权（建议整数 `×2`：`+3`/`+2`，无 `focusColor` 严格退化为 Lv1 整数计数）；
    - `randomRestore` 按等级取 `12 / 15 / 18`；
    - `trayRestore` 双避让抽池（保 `Rng` 消费次数 `= 1 + 换出次数`）+ 透传 `trayBonusCount`；
    - 新增 `selectTrayBonusCells(pool, count, preferredColors?)` 纯方法。
  - 更新 `games/beads/src/index.ts` 按需导出。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/powerups.test.ts tests/powerup-inventory-and-hourglass.test.ts`。

### T3 · 新建 `flow-aura.ts` 轨道二【灵光心流 A′】状态机
- **改动**：新建 `games/beads/src/systems/flow-aura.ts`（`FlowAuraState`、`normalizeFlowAuraState`、`resolveEffectiveApprenticeRankWithAura`、`settleFlowAuraOnClear`、`mergeFlowAuraState`），严格无 `Math.random` / `Date.now` / 对象展开。
- **规则核对**：
  - `daily` / `sprint` / `zen` 全禁用；
  - 未毕业 `rank < 4` 临时体验 `rank + 1`（绝不提前置位 `s12HandedOff`）；
  - 毕业 `rank >= 4` 零局内分数倍率、返回 `graduated-aura`、`+10` 豆/局、日上限 `30` 豆；
  - 激活局通关清零 `armed = false, charge = 0`（防永动）。

### T4 · 存档零升版字段扩展与 CRDT 合并
- **改动**：
  - `games/beads/src/game/meta-save-schema.ts`：`BeadsMeta` 扁平追加 `powerupLevels?`、`flowAuraCharge?`、`flowAuraArmed?`、`flowAuraCoinDate?`、`flowAuraCoinsToday?`（`META_SAVE_VERSION` 维持 `3`）。
  - `games/beads/src/game/meta-state.ts`：新增 `powerupLevels`、`powerupLevel(type)`、`powerupUpgradeCost(type)`、`upgradePowerup(type)`、`flowAuraState`、`settleFlowAuraOnClear(...)`。
  - `games/beads/src/game/cloud-sync.ts`：接入 `mergePowerupLevels`（逐型 `Math.max`）与 `mergeFlowAuraState`。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts tests/save-schema.test.ts`。

### T5 · `BeadsGame` 集成、I-6 广告锁 `Lv1`、快照与录像重演
- **改动**：
  - `games/beads/src/game/state.ts`、`snapshot-shards.ts`、`beads-game/snapshot-projection.ts`：新增只读标量 `flowAuraActive` / `flowAuraGraduated`（默认 `false`）。
  - `games/beads/src/game/beads-game-types.ts`（如需最小可选扩展）。
  - `games/beads/src/game/beads-game.ts`：
    - 新增 `setPowerupLevels`、`setFlowAuraActive`、`getReplayModifiers`；
    - `_powerupInputs(levelOverride?)` 传 `level`、`focusColor`、`preferredEmptiesSecondary`；
    - `_onAdRewarded`（`kind === 'powerup'`）显式传 `levelOverride = 1`（I-6 广告锁 `Lv1`）；
    - `_applyPowerupUse` 在 `_execTrayPlan` 后若 `trayBonusCount > 0 && !this._grid.isComplete()` 选额外错位珠交 `_armSolverFx(bonusCells, 'trayRestore')`（`Lv1` 零额外调用）；
    - `_activateHourglass` 按沙漏等级调 `hourglassFreezeSeconds(level.time, lv)`；
    - `setApprenticeFlow` 叠加轨道二 A′ 后经 `resolveRunFlowModifiers` 硬钳 `>= 4500ms`；
    - `_reportCommand('usePowerup', ...)` 记录可选 `level`（确保重演可还原广告锁 `Lv1` 与高阶施放）。
  - `games/beads/src/replay/{recorder,player,sandbox}.ts`：新增可选 `ReplayModifiersSnapshot` 与 `usePowerup.level` 透传/复现（兼容旧 v1 录像）。
- **禁改确认**：不碰 `games/beads/src/view/**`、`games/beads/src/game/beads-shell.ts`。

### T6 · 207 关仿真 `sim-powerup-2b.mjs` 与专项单测
- **改动**：
  - 新建 `tools/scripts/sim-powerup-2b.mjs`（5 条腿全 import 真源，输出 `SIM_2B_JSON:{...}`，exit 0）。
  - 新建 `games/beads/tests/powerup-upgrade-and-flow-aura.test.ts`，覆盖 8 大场景：
    1. `powerup-upgrade` 升级扣豆、满阶拒升、归一化、CRDT 单调合并；
    2. `windowRestore` Lv1 回归 + Lv2 `focusColor` 加权选窗 + Lv3 `7×7`（49 颗 `SOLVER_MAX_CELLS=64` 零截断）；
    3. `randomRestore` Lv1=12 / Lv2=15 / Lv3=18；
    4. `trayRestore` Lv1 零额外 RNG + Lv2/3 双避让守恒与 `_execTrayPlan` 后额外直归 `1/2` 错位珠（通关不额外调）；
    5. `hourglass` Lv1/Lv2/Lv3 冻结时长 `+0/+2/+4s` 与 I-3 判星/速度分零误差；
    6. **I-6 广告锁 `Lv1`**：玩家已升 Lv3 后走 `_onAdRewarded` 仍按 Lv1 生效且录像记 `level: 1`；
    7. **轨道二【灵光心流 A′】**：充能满 2 激活 1 局、未毕业 `rank+1` 仍钳 `>= 4500ms` 且不提前交棒定心印、毕业 `+10` 豆日限 `30` 豆与跨日重置、`daily/sprint/zen` 禁用、激活局消耗清零防永动、CRDT 合并；
    8. **录像头修饰器与重演**：含 `modifiers` 与 `usePowerup.level` 的录像在 `ReplaySandbox` 精确复现（含旧 v1 录像缺省兼容）。
- **验证**：`node tools/scripts/sim-powerup-2b.mjs && node tools/scripts/sim-powerup-2a.mjs`。

### T7 · 镜像同步与全量门禁自验
- 执行 `pnpm run framework:sync && pnpm run framework:sync:check`。
- 跑 [checklist.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-powerup-upgrade-and-flow-aura/checklist.md) §4 全部定向单测与 `pnpm run verify`（披露 `check:cocos-mask` 既有状态 K-243）。
- 回填 `checklist.md §4` 实测数据后提交，**严禁暂存并发脏件（K-045）**。

---

## T-Fix 返工区（预留）

> 首轮施工完成后，仅当 `wxgame-handoff-review` 盲审检出问题时由审阅端追加 `T-Fix-*`。

## Review Fix Queue

### T-Fix-01 · 跨模式切回普通关时轨道二【灵光心流 A′】预览阶位丢失（已完成 ✅）
- **级别**：P1（阻断）
- **目标文件**：
  - `games/beads/src/game/beads-game.ts:4824`（`_setupLevel`）及 `:4914`（`_startSprintRun`）
  - `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（经 `pnpm run framework:sync` 自动镜像同步）
  - `games/beads/tests/powerup-upgrade-and-flow-aura.test.ts`
- **具体修改要求**：
  1. 根因：`_refreshApprenticeFlow()` 按当前 `this._mode` 计算 `resolveEffectiveApprenticeRankWithAura(this._mode, this._apprenticeRank, this._flowAuraArmed)` 并覆写 `this._flowRaw`；若在 `daily`/`sprint`/`zen` 态调过 `applyApprenticeFlowModifiers` 或 `setFlowAuraActive(true)`，切回 `normal` 执行 `_setupLevel` 时只调了 `this.setFlowModifiers(this._flowRaw)` 而未重调 `this._refreshApprenticeFlow()`，导致 `snapshot.flowAuraActive === true` 但 `_flowModifiers` 漏掉未毕业 `rank + 1` 预览。
  2. 将 `_setupLevel`（L4824）与 `_startSprintRun`（L4914）的 `this.setFlowModifiers(this._flowRaw);` 改为：
     ```ts
     if (this._hasApprenticeFlow) this._refreshApprenticeFlow();
     else this.setFlowModifiers(this._flowRaw);
     ```
  3. 补回归单测：`daily` 态设 `applyApprenticeFlowModifiers(2, false, false)` + `setFlowAuraActive(true)` → `goToLevel(0)` 切回 `normal` ⇒ 断言 `snapshot.flowAuraActive === true` 且 `_flowModifiers` 为 `rank 3`（`idleDelayMs === 5000`、`selectedIdleDelayMs === 5500`、`locateCooldownMs === 5500`）。
  4. 执行 `pnpm run framework:sync` 同步 Cocos 镜像。
- **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts tests/flow-modifiers.test.ts tests/apprentice-track.test.ts && pnpm run framework:sync:check`

### T-Fix-02 · 冲刺模式 `trayRestore` Lv2/Lv3 清完 Stage 后误向下一 Stage 偷发额外直归珠（已完成 ✅）
- **级别**：P1（阻断）
- **目标文件**：
  - `games/beads/src/game/beads-game.ts:3290-3301`（`_applyPowerupUse`）及 `:3349-3352`（`_execTrayPlan`）
  - `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（经 `pnpm run framework:sync` 自动镜像同步）
  - `games/beads/tests/powerup-upgrade-and-flow-aura.test.ts`
- **具体修改要求**：
  1. 根因：`_execTrayPlan` 在 `this._grid.isComplete()` 且 `this._mode === 'sprint'` 时同步调用 `this._completeStage()` → `_loadStage(advance.stageIndex)`，装入**下一 Stage 的全新未完成棋盘**（`this._grid.isComplete()` 立刻变为 `false`）。控制流回到 `_applyPowerupUse` 时 `!this._grid.isComplete()` 误判为 `true`，导致上一 Stage 的扫豆刷把下一 Stage 的 1–2 颗错位珠免费直归并错用上一 Stage 的 `preferredColors`。
  2. 将 `_execTrayPlan(plan: readonly TrayMove[]): boolean` 改为返回本批是否触发了通关/过 stage：
     ```ts
     const completed = this._grid.isComplete();
     if (completed) {
       if (this._mode === 'sprint') this._completeStage();
       else this._machine.transition('level-clear');
     }
     return completed;
     ```
  3. `_applyPowerupUse` 改为：`const trayCompleted = outcome.trayPlan ? this._execTrayPlan(outcome.trayPlan) : false;`（无 `trayPlan` 分支仍调 `this._armSolverFx(outcome.affectedCells, outcome.type)`），额外直归判定收紧为：
     `if (!trayCompleted && this._machine.current === 'playing' && outcome.trayBonusCount !== undefined && outcome.trayBonusCount > 0 && !this._grid.isComplete())`。
  4. 补回归单测：冲刺模式 Stage 1 仅余托盘 1 颗珠时用 Lv3 `trayRestore` 清完同步切入 Stage 2 ⇒ 断言 `stageIndex` 推进、`priv(h)._solverFx === null`，且 Stage 2 错位珠数不被偷消。
  5. 执行 `pnpm run framework:sync` 同步 Cocos 镜像。
- **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts tests/powerups.test.ts tests/powerup-inventory-and-hourglass.test.ts && pnpm run framework:sync:check`
