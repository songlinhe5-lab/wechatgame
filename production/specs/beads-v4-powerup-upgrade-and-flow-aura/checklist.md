# WXG-T-1358 · Wave 5-A 验收清单

## §1 机械红线核查（L1–L5 & 仓规）

- [x] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`；新同步至 `cocos/assets/scripts/game/systems/{powerup-upgrade,flow-aura}.ts` 未手造 `.meta`
- [x] **L2 / L3**：未触碰 `packages/framework/**`；`games/beads/src/**` 无 `import 'cc'`
- [x] **L4**：新代码无 `Math.random()` / `Date.now()`（随机性走 `Rng`，日期由 `today` 入参注入）
- [x] **L5**：`BeadsSnapshot` 新增 `flowAuraActive` / `flowAuraGraduated` 只读标量；零视图状态持有
- [x] **白名单**：100% 改动落在 `spec.md §1.1–1.2`；零碰 `src/view/**`、`src/game/beads-shell.ts`、`systems-index.md`、`tests/fixtures/**`
- [x] **K-045 隔离**：未触碰/暂存并发脏件（`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`、6 个未跟踪 `.meta`）
- [x] **ES5 & 热路径**：`check:es5spread` PASS；`update` / `step` / `buildRenderModel` 零新增对象/数组分配

## §2 功能与数学红线核查

- [x] `SOLVER_MAX_CELLS === 64`（`SIDE === 6` 未改）；`7×7 = 49` 窗口点名零截断
- [x] **熨贴片**：Lv1 `6×6` 原选窗与 tie-break 不变；Lv2 `6×6` `focusColor` `+0.5` 加权；Lv3 `7×7` 加权最密集窗
- [x] **抖豆筛**：Lv1 `12` / Lv2 `15` / Lv3 `18` 颗，保留优选色逻辑
- [x] **扫豆刷**：Lv1 零额外调用/RNG 不变；Lv2/Lv3 双避让（`Rng` 消费次数 `= 1 + 换出次数`）+ `_execTrayPlan` 完结且未通关后额外直归 `1 / 2` 错位珠经 `_armSolverFx`
- [x] **定格沙漏**：Lv1 `[12,24]s` / Lv2 `[14,26]s` / Lv3 `[16,28]s`；I-3 双补偿 `starErrMax === 0` 且 `speedErrMax === 0`
- [x] **升级经济**：`Lv1→2 = 400`、`Lv2→3 = 800`（总 `4,800` 豆）；207 关 Lv3 硬顶 `noProfitViolations === 0`
- [x] **I-6 广告锁 `Lv1`**：激励视频发奖强制 `levelOverride = 1`，无论玩家道具等级；录像记 `level: 1`
- [x] **I-2 轨道二【灵光心流 A′】**：零局内分数倍率；充能满 `2` 激活 `1` 局、激活通关清零防永动；未毕业 `rank+1` 硬钳 `>= 4500ms` 且不提前交棒定心印；毕业 `+10` 豆/局、日上限 `30` 豆、跨日重置
- [x] **Q10 模式禁用**：`daily` / `sprint` / `zen` 严格禁用轨道二 A′（每日/冲刺维持 `TIER0_FLOW_MODIFIERS`）
- [x] **存档与 CRDT**：`SAVE_VERSION === 7`、`META_SAVE_VERSION === 3`；`powerupLevels` 逐型 `Math.max`、`flowAura` 防双领/防永动
- [x] **录像重演**：`ReplayRecording.modifiers?` 与 `usePowerup.level?` 可选兼容 v1；重演沙箱精确复现高阶道具与广告锁 `Lv1`
- [x] **零漂移**：`ui-golden` **15/15**、`bead-style-seal` **12/12**

## §3 `[R]` 真机 / 编辑器待测项

> `[WXG-T-1363]` 2026-12-22：真机项已并入统一总卡 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（对应 `V4-11`），后续以总卡为准。

- [x] `[R]` Cocos Creator 3.8.8 GUI 打开项目自动签发 `cocos/assets/scripts/game/systems/{powerup-upgrade,flow-aura}.ts.meta`（L1）——已入库并核：`importer: typescript` · `ver: 4.0.24` · uuid `d4e9d5b5…` / `50c9953b…`（非真机项，就地关闭）。
- [ ] `[R]` 道具升级 UI 入口与毕业灵光盘框光韵真机目检留待 `WXG-T-1362`（Wave 5-B）合入后统一验收

## §4 实测门禁工具调用报告（执行端回填）

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 专项单测 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts` | PASS 27/27 | 8 大场景全覆盖 |
| 道具与解环回归 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/solver-vfx.test.ts` | PASS 84/84（3 files） | 40 + 32 + 12 |
| 心流与学徒回归 | `pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts` | PASS 58/58（2 files） | 40 + 18 |
| 存档与同步回归 | `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts tests/save-schema.test.ts` | PASS 95/95（3 files） | 含 meta-state 27 + cloud-sync 13 + save-schema 55 |
| 录像重演回归 | `pnpm --filter @wxgame/beads exec vitest run tests/replay-facility.test.ts tests/replay-page.test.ts` | PASS 45/45（2 files） | 22 + 23 |
| 金样与封箱 | `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts` | PASS 27/27（2 files） | `ui-golden` **15/15** & `bead-style-seal` **12/12** 零漂移 |
| 2B 仿真 | `node tools/scripts/sim-powerup-2b.mjs` | PASS exit 0 | `SIM_2B_JSON:{"levels":207,"solverMaxCells":64,"lv3WindowCap":49,"lv3RandomCap":18,"lv3TrayCap":50,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"auraDailyCap":30,"upgradeTotalCoins":4800}` |
| 2A 仿真回归 | `node tools/scripts/sim-powerup-2a.mjs` | PASS exit 0 | `SIM_2A_JSON:{"levels":207,"minFreeze":12,"maxFreeze":24,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"weeklyBudgetCap":210}` |
| 冻结常量 | `node tools/scripts/check-frozen-values.mjs --game=beads` | PASS `STATUS: OK` | §3 / 落码 / 下游文档三方零不一致 |
| 镜像校验 | `pnpm run framework:sync` + `pnpm run framework:sync:check` | PASS | beads（framework 128 + game 181）；写入 17、未变 292、删除 0；`.meta` 零触碰 |
| 全仓门禁 | `pnpm run verify` | 26 PASS / 1 FAIL | `check:cocos-mask` 红为**主仓既有旧 `build/wechatgame` 产物陈旧**（`ui_btn_side_wood_normal` / `ui_btn_dialog_close` 不进包，K-243），本批零资产/零视图改动；其余 26 项含 `test` / `harness:smoke` / `cocos:check` / `check:arch` / `check:es5spread` / `typecheck` 全绿 |
| 返工 `pnpm run framework:sync` | PASS | beads 写入 1（`beads-game.ts` 镜像）/ 未变 308 / 删除 0；breakout 写入 0 | T-Fix-01..02 |
| 返工定向 Vitest 7 套件 | PASS | 7 files / **186 tests passed**：powerup-upgrade-and-flow-aura 29、flow-modifiers 40、apprentice-track 18、powerups 32、powerup-inventory-and-hourglass 40、ui-golden 15、bead-style-seal 12 | 新增 T-Fix-01 跨模式预览回归、T-Fix-02 冲刺 Stage 2 不偷发直归珠回归 |
| 返工 `pnpm run framework:sync:check` | PASS | EXIT 0；beads（framework 128 + game 181）、breakout（framework 128 + game 16）拷贝件与源码一致 | — |
| 返工 `pnpm --filter @wxgame/beads run typecheck` | PASS | `tsc --noEmit && tsc -p opendata/tsconfig.json --noEmit` 零错误 | T-Fix-01..02 |
| 二次盲审复核 | `13 套件 338/338 + sim-2b/2a 0 违例 + verify 26/27 (K-243) + framework:sync:check PASS` | **PASS（零缺陷，`T-Fix-01..02` 全清）** | `kb:sync`：活跃 `265` / 归档 `0` / 新补号 `0` / `nextId` `269`；`WXG-T-1358` 闭合解锁 `WXG-T-1362` |
