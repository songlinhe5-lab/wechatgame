# WXG-T-1358 · Wave 5-A 验收清单

## §1 机械红线核查（L1–L5 & 仓规）

- [ ] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`；新同步至 `cocos/assets/scripts/game/systems/{powerup-upgrade,flow-aura}.ts` 未手造 `.meta`
- [ ] **L2 / L3**：未触碰 `packages/framework/**`；`games/beads/src/**` 无 `import 'cc'`
- [ ] **L4**：新代码无 `Math.random()` / `Date.now()`（随机性走 `Rng`，日期由 `today` 入参注入）
- [ ] **L5**：`BeadsSnapshot` 新增 `flowAuraActive` / `flowAuraGraduated` 只读标量；零视图状态持有
- [ ] **白名单**：100% 改动落在 `spec.md §1.1–1.2`；零碰 `src/view/**`、`src/game/beads-shell.ts`、`systems-index.md`、`tests/fixtures/**`
- [ ] **K-045 隔离**：未触碰/暂存并发脏件（`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`、6 个未跟踪 `.meta`）
- [ ] **ES5 & 热路径**：`check:es5spread` PASS；`update` / `step` / `buildRenderModel` 零新增对象/数组分配

## §2 功能与数学红线核查

- [ ] `SOLVER_MAX_CELLS === 64`（`SIDE === 6` 未改）；`7×7 = 49` 窗口点名零截断
- [ ] **熨贴片**：Lv1 `6×6` 原选窗与 tie-break 不变；Lv2 `6×6` `focusColor` `+0.5` 加权；Lv3 `7×7` 加权最密集窗
- [ ] **抖豆筛**：Lv1 `12` / Lv2 `15` / Lv3 `18` 颗，保留优选色逻辑
- [ ] **扫豆刷**：Lv1 零额外调用/RNG 不变；Lv2/Lv3 双避让（`Rng` 消费次数 `= 1 + 换出次数`）+ `_execTrayPlan` 完结且未通关后额外直归 `1 / 2` 错位珠经 `_armSolverFx`
- [ ] **定格沙漏**：Lv1 `[12,24]s` / Lv2 `[14,26]s` / Lv3 `[16,28]s`；I-3 双补偿 `starErrMax === 0` 且 `speedErrMax === 0`
- [ ] **升级经济**：`Lv1→2 = 400`、`Lv2→3 = 800`（总 `4,800` 豆）；207 关 Lv3 硬顶 `noProfitViolations === 0`
- [ ] **I-6 广告锁 `Lv1`**：激励视频发奖强制 `levelOverride = 1`，无论玩家道具等级；录像记 `level: 1`
- [ ] **I-2 轨道二【灵光心流 A′】**：零局内分数倍率；充能满 `2` 激活 `1` 局、激活通关清零防永动；未毕业 `rank+1` 硬钳 `>= 4500ms` 且不提前交棒定心印；毕业 `+10` 豆/局、日上限 `30` 豆、跨日重置
- [ ] **Q10 模式禁用**：`daily` / `sprint` / `zen` 严格禁用轨道二 A′（每日/冲刺维持 `TIER0_FLOW_MODIFIERS`）
- [ ] **存档与 CRDT**：`SAVE_VERSION === 7`、`META_SAVE_VERSION === 3`；`powerupLevels` 逐型 `Math.max`、`flowAura` 防双领/防永动
- [ ] **录像重演**：`ReplayRecording.modifiers?` 与 `usePowerup.level?` 可选兼容 v1；重演沙箱精确复现高阶道具与广告锁 `Lv1`
- [ ] **零漂移**：`ui-golden` **15/15**、`bead-style-seal` **12/12**

## §3 `[R]` 真机 / 编辑器待测项

- [ ] `[R]` Cocos Creator 3.8.8 GUI 打开项目自动签发 `cocos/assets/scripts/game/systems/{powerup-upgrade,flow-aura}.ts.meta`（L1）
- [ ] `[R]` 道具升级 UI 入口与毕业灵光盘框光韵真机目检留待 `WXG-T-1362`（Wave 5-B）合入后统一验收

## §4 实测门禁工具调用报告（执行端回填）

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 专项单测 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts` | 待回填 | |
| 道具与解环回归 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/solver-vfx.test.ts` | 待回填 | |
| 心流与学徒回归 | `pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts` | 待回填 | |
| 存档与同步回归 | `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts tests/save-schema.test.ts` | 待回填 | |
| 录像重演回归 | `pnpm --filter @wxgame/beads exec vitest run tests/replay-*.test.ts` | 待回填 | |
| 金样与封箱 | `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts` | 待回填 | 期望 15/15 & 12/12 |
| 2B 仿真 | `node tools/scripts/sim-powerup-2b.mjs` | 待回填 | 贴 `SIM_2B_JSON` |
| 2A 仿真回归 | `node tools/scripts/sim-powerup-2a.mjs` | 待回填 | 贴 `SIM_2A_JSON` |
| 冻结常量 | `node tools/scripts/check-frozen-values.mjs --game=beads` | 待回填 | 期望 `STATUS: OK` |
| 镜像校验 | `pnpm run framework:sync:check` | 待回填 | 期望 PASS |
| 全仓门禁 | `pnpm run verify` | 待回填 | 若 `check:cocos-mask` 旧构建产物红，按 K-243 披露 |
