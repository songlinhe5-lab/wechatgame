# Tasks: 阶段 2 感官升级包 B——动作拍连击重做与触底声画同拍

> 关联 Spec：`production/specs/beads-phase2-combo-audio-sync/spec.md` ｜ Task ID：`WXG-T-1286`（收编 `WXG-T-1276` / `1277` / `1278` + `[P2-1]`）

---

## 执行端启动指令（直接复制粘贴给 Trae / Qoder / Cursor / CodeBuddy）

```text
请严格遵循 `my-skills/wxgame-handoff-exec/SKILL.md` 执行跨 IDE 交接任务包：
- Spec：`production/specs/beads-phase2-combo-audio-sync/spec.md`
- Tasks：`production/specs/beads-phase2-combo-audio-sync/tasks.md`
- Checklist：`production/specs/beads-phase2-combo-audio-sync/checklist.md`

强制纪律：
1. 开工前先核对 `git status` 与当前分支（`develop`，基线 `7413fed743f385ab05a5252425815ebb8338fb1c`），并读完上述三件套。
2. 严守 `spec.md §4` 文件变更白名单与 `§5 Out of Scope`：零改动 `packages/framework/**`、零改动 `beads-game-types.ts`/`sprint.ts`、零新增 `games/beads/src/**/*.ts`、零触碰 `.scene/.prefab/.meta` 与金样本/封箱期望值、零碰 `ctx/savings-baseline.json`；若遇本地存量/环境红，按 K-243 只报不修。
3. 严守 L1–L5、热路径零分配（预分配定长队列/池/scratch，零对象展开过 `check:es5spread`）、§3.8 零位移/≤3Hz、D6 零实时分数/倍率/常驻 HUD、K-190（§3.12 v2.24 文档与代码同批对齐）。
4. 按 Task 1 → Task 6 顺序施工，完成后运行 `pnpm run framework:sync`、定向单测与 `pnpm run verify` 全量门禁，勾清 `tasks.md` / `checklist.md` 并回传实测工具调用清单（勿自改 `production/TASKS.md` 与 `BACKLOG.md`，留待盲审收口）。
```

---

## 原子任务列表（按依赖拓扑顺序）

### Task 1 · §3.12 v2.24 文档三件套与音频调参/材质/派发落码（`J3-1`）
- [x] **目标文件**：
  - `games/beads/design/gdd/systems-index.md`
  - `games/beads/design/gdd/systems-index-changelog.md`
  - `games/beads/design/audio/audio-events.md`
  - `games/beads/design/audio/audio-spec.md`
  - `games/beads/src/config/tuning/audio.ts`
  - `games/beads/src/config/bead-material-feedback.ts`
  - `games/beads/src/config/audio-voices.ts`
  - `games/beads/src/game/beads-game/effects-dispatch.ts`
- **具体改法**：
  1. 按 `spec.md §3.1` 升级 `systems-index.md` 头注至 `v2.24 · WXG-T-1286`，更新 §3.12（`AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.060 s`、`AUDIO_PLACE_BATCH_MAX_BEATS = 5`、`sfx_place ×0.92` 注）与 §3.10 动作拍/半窗续期说明；同步追加 `systems-index-changelog.md` v2.24 行，并更新 `audio-events.md` / `audio-spec.md` 对应等式与 L2 增益注（守 K-190 / K-053，不留未加史证标注的旧等式导致 B 面漂移）。
  2. 按 `spec.md §3.2` 更新 `tuning/audio.ts`（冻结镜像、自适应三档常量与零分配 `placeCadenceForBatch`、`AUDIO_PLACE_PENTATONIC_RATES` 拓宽至 `1.682`、`placeVolumeForRate` 线性减益 `-6%` 至 `0.94`、`AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL = 1.12`、普通关和弦音量与里程碑倍频常量）。
  3. 更新 `bead-material-feedback.ts`（`MATERIAL_PLACE_RATE_MAX = 1.85`）与 `audio-voices.ts`（`sfx_place` gain 改 `AUDIO_BUS_GAIN_SFX * 0.92`）。
  4. 更新 `effects-dispatch.ts`：`combo:up` 解除普通关硬静音，按 `AUDIO_NORMAL_COMBO_VOL_T1/T2/T3` 播柔和和弦，且 `tier === 3 && streak > COMBO_STREAK_TIERS[2]` 传 `rate: AUDIO_NORMAL_COMBO_MILESTONE_RATE`（冲刺模式零改动）。
- **验证命令**：
  - `pnpm run check:frozen-values`
  - `pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts tests/bead-material-feedback.test.ts`

### Task 2 · 动作拍连击、半窗续期与末珠触底同步点火（`J2-1`）
- [x] **目标文件**：
  - `games/beads/src/config/tuning/gameplay.ts`
  - `games/beads/src/config/tuning/motion.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/board-tap-router.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game.ts`
- **具体改法**：
  1. `tuning/gameplay.ts` 新增 `COMBO_RETRIEVE_EXTEND_S = COMBO_WINDOW_S / 2` 与 `COMBO_MILESTONE_STEP = 3`；`tuning/motion.ts` 新增 `COMBO_STAR_COUNT_LV1/2/3`、`COMBO_TOAST_POOL_MAX`、`COMBO_TOAST_LV1/2/3_MS`、`COMBO_TOAST_OFFSET_Y`、`COMBO_TOAST_FLOAT_Y`、`COMBO_PULSE_MS`、`COMBO_SWEEP_ALPHA_MAX`（保持既有 `COMBO_VFX_LV1/2/3_MS` 与 `COMBO_PARTICLE_COUNT=4` 不变）。
  2. `state.ts` 与 `snapshot-shards.ts` 新增 10 个特效片字段（`comboToast*` 6 个 + `comboPulse*` 4 个），全部登记进 `FX_SHARD_FIELDS`，默认全 `0 / -1 / 定长 4 槽`。
  3. `board-tap-router.ts`：`tryDirectFill` 跟踪 `pushedAnyFlight` 与 `(lastRow, lastCol)`，经扩展后的 `onDirectFillCompleted(used, lastRow, lastCol, pushedAnyFlight)` 回传宿主。
  4. `feedback-fx.ts`：新增 `activeBatchId` getter、`onPlaceBatchLanded?(batchId, row, col)` 回调（在 `_stepFlights` 落子末珠触底帧同拍调用）；`_fireFlightBeatAt` 与 `stepLandings` 改用 `placeCadenceForBatch(batchSize)` 抽稀；新增预分配 4 槽 `_comboToasts`（`armComboToast`）与 `_comboPulse*`（`armComboPulse`）并在 `stepPresentation` / `writeSnapshot` / `resetForLevel` 完整接线。
  5. `beads-game.ts`：新增预分配 4 槽 `_pendingCombos` 与 `_armPlaceActionBeat`；`_placeSelected` 撤掉逐颗 `_armPlaceCombo`、改为整批结束调用一次 `_armPlaceActionBeat`；`onDirectFillCompleted` 接入 `_armPlaceActionBeat`；`retrieveBead` 成功入槽且 `flightOrder === 0` 时对活跃普通连击续半窗（上限钳 `COMBO_WINDOW_S`）；`onPlaceBatchLanded` 触底引爆（非 `playing` 丢弃）；`_breakPlaceCombo` / `_resetPlaceCombo` 清空 `_pendingCombos`；`placeBeat` 回调接入 `placeCadenceForBatch` 地板与大批末拍 `AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL` 叠乘钳位。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/combo-clear-display.test.ts tests/flight-fx.test.ts`

### Task 3 · 连击纯函数、三级视觉重做、短瞬工艺飘字与 `[P2-1]`（`J2-2`）
- [x] **目标文件**：
  - `games/beads/src/systems/combo-vfx.ts`
  - `games/beads/src/view/play-page.ts`
- **具体改法**：
  1. `systems/combo-vfx.ts`：保持所有既有导出签名与返回值不变，新增 `ComboStarSample`、`ComboToastSample`、`comboStarCount`、`comboStarInto`、`comboToastText`（复用 `CLEAR_COMBO_TIER2_PREFIX`/`CLEAR_COMBO_TIER3_PREFIX`）、`comboToastEnvelopeInto`、`comboPulseEnvelope`（全部零分配纯函数）。
  2. `view/play-page.ts`：
     - 预分配模块级星芒菱形顶点 scratch（8 float）、斜扫平行四边形 scratch（8 float）、`comboStarScratch`、`comboToastScratch`。
     - 重做 `drawComboVfx`：Lv1 6 枚暖金菱形星芒；Lv2 `row/col >= 0 && !reduceMotion` 时叠绘 8 星芒+双暖金细环（`row/col < 0` 维持 0 命令守 `combo-shake.test.ts`）；Lv3 8 星芒+四边 3 层柔焦暖琥珀灯晕+45° 暖金斜扫（`α ≤ 0.24`，淘汰旧 12px 边条与灰横条）；新增高档续连微脉冲绘制与短瞬工艺飘字绘制（自动钳在可视棋盘带内不压 HUD/托盘，零分数/零倍率守 D6，D1 优雅退化，静态帧 0 命令）。
     - 收编 `[P2-1]`（`play-page.ts:1605-1616`）：邻珠涟漪判断加 `deniedP <= 0` 且仅 `rs !== 1` 时写 `draft.scaleX / scaleY`。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/combo-vfx.test.ts tests/combo-shake.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

### Task 4 · 既有单测口径随迁（6 件）与包 B 专项单测新增（1 件）
- [x] **目标文件**：
  - `games/beads/tests/place-combo.test.ts`
  - `games/beads/tests/audio-cadence.test.ts`
  - `games/beads/tests/audio-dispatch.test.ts`
  - `games/beads/tests/effects-dispatch.test.ts`
  - `games/beads/tests/bead-material-feedback.test.ts`
  - `games/beads/tests/flow-audit-regressions.test.ts`
  - `games/beads/tests/combo-audio-sync.test.ts`（新增）
- **具体改法**：
  1. 随迁更新 6 份既有单测里受本单已拍板契约影响的断言（动作拍触底点火、0.060s/5 拍自适应、1.682× 音阶、-6% 减益、`sfx_place ×0.92`、`MATERIAL_PLACE_RATE_MAX = 1.85`、普通关柔和连击和弦），⛔ 禁止删除覆盖或弱化不变量。
  2. 新建 `games/beads/tests/combo-audio-sync.test.ts`，完整覆盖 `spec.md §6` Scenario 1–6（含 K-038 真输入链、K-245 多帧快照隔离、D6 负臂无分数/倍率文本、静态默认帧零新增图元、`reduceMotion` 退化、P2-1 防覆写回归）。
  3. **[授权随迁 · 用户 2026-12-14]** `bead-style-settings.test.ts`（白名单外，TC-STY-06）：动作拍改为触底帧点火后，`fillRow(13)` 的升档 `combo:up` 落入该用例 advance(1) 观察窗（基线 T-434 同步点火时发生在窗前）⇒ 窗口期望事件集加 `'combo:up'` 一处并注明语义；改档零响应三腿（零写入/零落盘/点按当场零事件）零削弱。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/combo-audio-sync.test.ts tests/place-combo.test.ts tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/effects-dispatch.test.ts tests/bead-material-feedback.test.ts tests/flow-audit-regressions.test.ts tests/combo-vfx.test.ts tests/combo-shake.test.ts tests/combo-clear-display.test.ts tests/impact-and-flight-feel.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

### Task 5 · Cocos 镜像同步与全量门禁自验
- [x] **目标文件**：
  - `games/beads/cocos/assets/scripts/game/**`（自动同步 13 件）
  - `production/specs/beads-phase2-combo-audio-sync/{tasks,checklist}.md`
- **具体改法**：
  1. 运行 `pnpm run framework:sync` 并核验 `pnpm run framework:sync:check` 通过（确认镜像增量恰为白名单 13 件，零 `.meta` 改动）。
  2. 依次运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run verify` 全量门禁。
  3. 勾选 `tasks.md` 与 `checklist.md`（保留 §5 盲审收口与真机 `[R]` 项未勾），在 `develop` 提交施工 commit 并回传完整工具调用报告表（如遇本地环境差红项按 K-243 如实汇报）。
- **验证命令**：
  - `pnpm run framework:sync && pnpm run framework:sync:check`
  - `pnpm run verify`

---

## Review Fix Queue

> 一轮盲审（2026-12-14 · Antigravity/Neon，审阅施工提交 `1809596c` + 合并态 `887a1145`）发现 **2 项 P1 实质缺陷 + 1 项顺带文档/断言对齐**，裁决 `FAIL（需返工）`。全部门禁（定向 14 套件 257/257、`verify` 26/26、`check:frozen-values`、`framework:sync:check`）已绿，返工仅限下列 3 项，严禁顺带扩大范围：

### `T-Fix-01` [P1] 修复 `FeedbackFx` 高档续连微脉冲 `_comboPulseTier` 到期未归零串档 Bug + 飘字尾槽清零
- [ ] **目标文件**：
  - `games/beads/src/game/beads-game/feedback-fx.ts`（+ `pnpm run framework:sync` 同步对应 Cocos 镜像）
  - `games/beads/tests/combo-audio-sync.test.ts`
- **具体修改要求**：
  1. `feedback-fx.ts::_stepComboPulse`（约 L1639-1643）：脉冲到期将 `_comboPulseElapsedMs = -1` 时，**同步重置 `this._comboPulseTier = 0`、`this._comboPulseRow = -1`、`this._comboPulseCol = -1`**。
  2. `feedback-fx.ts::armComboPulse`（约 L547-552）：仅当脉冲当前**活跃**（`this._comboPulseElapsedMs >= 0`）时取 `Math.max(this._comboPulseTier, tier)`；若已到期/未激活，直接赋值 `this._comboPulseTier = tier`（根治同局先达 Lv3 续连过期后、断连再打 Lv2 续连仍永久误绘 Lv3 四边灯晕的串档 Bug）。
  3. `feedback-fx.ts::writeSnapshot`（约 L1342-1356）：对 `toastActive .. this._comboToasts.length - 1` 的非活跃尾槽显式归零（`comboToastStreaks[i] = 0` / `Tiers = 0` / `Rows = -1` / `Cols = -1` / `Progress = 0`），对齐上方 `impactRows` 零残留口径。
  4. `combo-audio-sync.test.ts`：补充回归用例——同局触发 `armComboPulse(3, ...)` → 推进过 `COMBO_PULSE_MS` 到期 → 再次 `armComboPulse(2, ...)` ⇒ 断言 `snap.comboPulseTier === 2` 且 `drawComboVfx` 不再绘 Lv3 四边灯晕；同时验证 `comboToastCount` 降为 0 后尾槽全归 `0/-1`。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/combo-audio-sync.test.ts tests/feedback-vfx.test.ts tests/snapshot-shards.test.ts`

### `T-Fix-02` [P1] 修正 `play-page.ts::diamondVertsInto` 旋转矩阵退化为矩形的几何错误
- [ ] **目标文件**：
  - `games/beads/src/view/play-page.ts`（+ `pnpm run framework:sync` 同步对应 Cocos 镜像）
  - `games/beads/tests/combo-audio-sync.test.ts`
- **具体修改要求**：
  1. `play-page.ts::diamondVertsInto`（约 L2611-2624）：将 `(rx, 0)` 与 `(0, ry)` 绕中心旋转 `rot` 的标准 2D 旋转公式修正为：
     - `out[0] = cx + rx * c; out[1] = cy + rx * s;`
     - `out[2] = cx - ry * s; out[3] = cy + ry * c;`
     - `out[4] = cx - rx * c; out[5] = cy - rx * s;`
     - `out[6] = cx + ry * s; out[7] = cy - ry * c;`
     （原式误把 `rx/ry` 拆到不同轴向，导致 `rot = π/4` 时退化为 `(±0.707r, ±0.389r)` 的扁平水平矩形，影响全部续连微星、Lv3 飘字双星与 `p=0` 放射星芒）。
  2. `combo-audio-sync.test.ts` S5：补充 1 条几何不变量断言——取 `rot = π/4` 下绘制的菱形星芒 `polygon` 顶点，验证两条对角线垂直且半长比 `≈ 1 : 0.55`（非轴对齐矩形）。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/combo-audio-sync.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

### `T-Fix-03` [P2 · 顺带对齐] 补齐白名单扩单记录与 `audio-cadence.test.ts` 8 颗批文案
- [ ] **目标文件**：
  - `production/specs/beads-phase2-combo-audio-sync/checklist.md`
  - `games/beads/tests/audio-cadence.test.ts`
- **具体修改要求**：
  1. `checklist.md §1`：在已登记的 `[授权随迁]` 说明中补列 `tests/seal-fixture.ts`（`clearComboPresentations()` 静态帧清池，零改期望 sha/kinds/total）与 `tests/bead-style-settings.test.ts` 成对留痕（两项白名单外随迁均已在盲审中正式追认）。
  2. `audio-cadence.test.ts`（约 L372 及相邻注释）：`placeCadenceForBatch(8)` 属中批（`4..8` 颗 = `48ms / 4 拍`，`≥9` 才进 `42ms / 5 拍` 大批），将误写为 `42ms 地板 + 5 拍上限` 的用例标题与注释更正为 `48ms 地板 + 4 拍上限（中批档 placeCadenceForBatch(8)）`，断言上限同步对齐 `placeCadenceForBatch(8).maxBeats`（4）。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/audio-cadence.test.ts`
  - `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
