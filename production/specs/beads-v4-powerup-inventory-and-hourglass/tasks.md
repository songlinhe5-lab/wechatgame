# Tasks — beads-v4-powerup-inventory-and-hourglass (`WXG-T-1356`)

## 可直接粘贴给执行端的启动 Prompt（`wxgame-handoff-exec`）

```text
请以 wxgame-handoff-exec 模式执行交接包 WXG-T-1356（beads-v4-powerup-inventory-and-hourglass · Wave 3-A）。
Base Commit: 0edc095b5221f579e2a34c11be5fc90bb264b6cf
交接三件套：
- production/specs/beads-v4-powerup-inventory-and-hourglass/spec.md
- production/specs/beads-v4-powerup-inventory-and-hourglass/tasks.md
- production/specs/beads-v4-powerup-inventory-and-hourglass/checklist.md

硬约束：
1. 严格遵守 spec.md §3 硬白名单与 L1–L5 铁律；零改视图文件（view/**、powerup-layout.ts）、beads-shell.ts、BeadsBootstrap.ts、dev/harness/main.ts、cocos/assets/textures/**、golden/seal 夹具及既有单测（含 powerups.test.ts）。
2. 严禁暂存或修改并发脏件：games/beads/package.json、production/plans/2026-12-21-beads-architecture-refactor-plan.md（K-045）。
3. 严格落实用户拍板 A1/A2/A3=A：定格沙漏锁定 100 豆四档 60/80/100/150、冻结时长 clamp(round(level.time × 0.12), 12, 24)s、老三件提质通过可选 PowerupInputs 向后兼容旧 seed 断言、BeadsGame.hourglassSlotEnabled 默认 false 保 3 槽金样零漂移。
4. 门禁口径（K-243）：跑定向 Vitest、node tools/scripts/sim-powerup-2a.mjs、pnpm run framework:sync、pnpm run check:frozen-values 与 pnpm run verify；若 check:cocos-mask 因既有陈旧构建产物 FAIL，严禁伪造掩盖，如实记为 26/27 PASS 并写明原因。
5. 若遇到 kb:sync 新补号 0 误截断 knowledge/CHANGELOG.md，请 git checkout -- knowledge/CHANGELOG.md 还原。
6. 完成后提交（禁 --no-verify）并回传工具调用清单与 SIM_2A_JSON 读数，供 Antigravity 执行 wxgame-handoff-review 盲审。
```

---

## 原子任务拆解（按序执行）

- [x] **T1 — 真源修订 `systems-index.md §3.6` v2.37 与 `tuning/gameplay.ts` / `audio.ts`**：
  - 更新 `games/beads/design/gdd/systems-index.md`（版本 v2.37，新增 `POWERUP_BUY_PRICE_HOURGLASS=100` 及沙漏/库存/I-5 参数）与 `systems-index-changelog.md`；
  - 在 `games/beads/src/config/tuning/gameplay.ts` 保留 `POWERUP_TYPES` 3 键不动，新增 `ALL_POWERUP_TYPES`、`AllPowerupType`、`POWERUP_BUY_PRICE_HOURGLASS`、`ALL_POWERUP_BUY_PRICES`、`powerupBuyPrice(type: AllPowerupType)`、`HOURGLASS_*`、`hourglassFreezeSeconds`、`POWERUP_CAST_FREEZE_*`、`POWERUP_INV_*`、`POWERUP_WEEKLY_BUDGET_COINS`、`POWERUP_OVERFLOW_CONVERT_COINS`；
  - 在 `games/beads/src/config/tuning/audio.ts::powerupClipForType` 补 `'hourglass' → AUDIO_CLIP_POWERUP_HOURGLASS`。
  - 验证：`node tools/scripts/check-frozen-values.mjs --game=beads`
- [x] **T2 — 新建 `powerup-inventory.ts` 与扩展 `powerups.ts`**：
  - 新建 `games/beads/src/systems/powerup-inventory.ts`，实现库存归一化、7 日滚动窗裁剪/周预算、Soft Cap 源、溢出固定折 `20 豆/件`、消费与老档免费额度幂等迁移；
  - 在 `games/beads/src/systems/powerups.ts` 新增 `ALL_POWERUP_LABELS`、可选 `preferredColors`/`preferredEmpties`（未传逐位等价旧实现）、沙漏计数（计入 `usedCount`）、`canUseHourglass(mode)` 与 `recordHourglassUse()`。
- [x] **T3 — 存档扁平字段与 CRDT 合并**：
  - 更新 `games/beads/src/game/meta-save-schema.ts`（不升 `META_SAVE_VERSION`，扁平追加 `powerupInventory` / `powerupWeeklyGrants` / `powerupMilestoneGiftMask` / `powerupInventoryMigrated` 并清洗）、`games/beads/src/game/meta-state.ts`（读写与 `grantPowerup`/`consumePowerup`/`claimMilestonePowerupGift`/`migrateLegacyPowerupFreeOnce`）、`games/beads/src/game/cloud-sync.ts`（CRDT 单调合并）。
- [x] **T4 — `BeadsGame` 定格沙漏 I-3 / I-5、老三件提质、音效与埋点**：
  - 更新 `beads-game-types.ts`、`beads-game.ts`（`hourglassSlotEnabled` 默认 `false`、`useHourglass()`、I-3 判星与速度奖双补偿、I-5 `0.8s` 短冻结且不计入 `freezeSec`、老三件 `preferredColors`/`preferredEmpties`、匠人订单改读 `usedCount`）、`state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`（5 个中性默认只读字段）、`effects-dispatch.ts`（沙漏双音效订阅）、`analytics-feature.ts`（`powerup_inventory_used` 转发）。
- [x] **T5 — 专项测试与 207 关仿真**：
  - 新建 `games/beads/tests/powerup-inventory-and-hourglass.test.ts`，覆盖 spec §5 全部 8 个场景；
  - 新建 `tools/scripts/sim-powerup-2a.mjs`，全库 207 关验证沙漏时长 `[12,24]s`、I-3 零误差、四档「不赚豆」0 违例与周预算上限，输出 `SIM_2A_JSON:{...}`；
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/cloud-sync.test.ts tests/meta-state.test.ts` 与 `node tools/scripts/sim-powerup-2a.mjs`。
- [x] **T6 — 镜像同步与门禁收尾**：
  - 运行 `pnpm run framework:sync`、`pnpm run verify`、`node tools/scripts/check-tasks.mjs`、`node tools/scripts/check-ide-links.mjs`；
  - 核对 `git status -s` 零越界、零夹带脏件（`games/beads/package.json`、`2026-12-21-beads-architecture-refactor-plan.md`），勾选 `checklist.md` 后提交。

---

## Review Fix Queue

> **一轮盲审结论（2026-12-22 · FAIL · 0 P0 / 4 P1 / 0 P2）**
> - 审阅范围：`18eceb2ab..a3558ee20`（Base `0edc095b5221f579e2a34c11be5fc90bb264b6cf`，交接包 `18eceb2ab`，施工提交 `a3558ee20`，共 38 个变更文件）+ 工作树。
> - 白名单追认：`ctx/BUDGET.md`、`ctx/ROUTES.md`、`ctx/hot-files.md`、`ctx/index.json` 属于 `pre-commit` / `ctx:check` D 门锚点同步（含 `ROUTES.md` 同步 `§3.6` 标题），**追认为合规**；零触碰视图文件、`powerup-layout.ts`、`beads-shell.ts`、`BeadsBootstrap.ts`、`dev/harness/main.ts`、`cocos/assets/textures/**`、golden/seal 夹具及既有单测；并发脏件 `games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md` 零暂存（K-045）。
> - 实测门禁基线：定向 9 套件 Vitest **211/211 PASS**（`powerup-inventory-and-hourglass` 30 / `powerups` 32 / `ui-golden` 15 / `bead-style-seal` 12 / `cloud-sync` 13 / `meta-state` 27 / `clear-panel` 16 / `audio-dispatch` 47 / `craft-audio-and-powerup-vfx` 19）；`node tools/scripts/sim-powerup-2a.mjs` 退出码 `0`（`SIM_2A_JSON:{"levels":207,"minFreeze":12,"maxFreeze":24,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"weeklyBudgetCap":210}`）；`node tools/scripts/check-frozen-values.mjs --game=beads` `STATUS: OK`（117/106/127 零不一致）；`pnpm run verify` **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为既有陈旧构建产物 `check:cocos-mask` 缺 `ui_btn_side_wood_normal` / `ui_btn_dialog_close`，按 K-243 如实披露；注意执行端此前在 `checklist.md` 误记为 27/27，已在本次退回修正）。

- [x] **`T-Fix-01`（P1）— 每日结算漏补偿 `_freezeTotalSec` 且普通结算保命冻结局 `_clearElapsed` 少算真实流逝**：
  - **目标文件**：`games/beads/src/game/beads-game.ts`（`level-clear` L4130–L4175）、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`。
  - **修复要求**：
    1. 在 `if (game._mode === 'daily')` 分支（L4130–L4159）：`useHourglass()` 放行了每日模式，但结算仍用原始 `dRemaining` 计算判星与 `normalSettleScore`，导致每日榜白赚 `+12..24s`（违背 I-3 / I-4）。改为：
       - `const dJudgeRemaining = Math.max(0, dRemaining - game._freezeTotalSec);` 传入 `computeClearStars`；
       - `game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec - dRemaining + game._freezeTotalSec);`。
    2. 在普通分支（L4175）：`game._clearElapsed` 当前减去被钳位的 `judgeRemaining = Math.max(0, remaining - _freezeTotalSec)`，当 `remaining < _freezeTotalSec`（保命冻结）时会少算真实用时，污染结算用时与匠人 `speed-master`。改为：
       - `game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec + game._starJudgeBonusSec - remaining + game._freezeTotalSec);`（`computeClearStars` 仍传 `judgeRemaining`）。
    3. 补测 `daily` 模式与普通模式保命态（`remaining < _freezeTotalSec`）用例，断言 `stars`、`lastSettleScore`、`_clearElapsed` 与同真实耗时无冻结局恒等。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/clear-panel.test.ts`

- [x] **`T-Fix-02`（P1）— `_stepPlaying` 未起跑（`_clockArmed === false`）时定格沙漏提前空耗并累加 `_freezeTotalSec`**：
  - **目标文件**：`games/beads/src/game/beads-game.ts`（`_stepPlaying` L4892–L4901，对照主钟 L4975）、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`。
  - **修复要求**：
    1. 将 L4892 `if (this._freezeRemainingSec > 0)` 改为 `if (this._clockArmed && this._freezeRemainingSec > 0)`，避免首次有效操作前发动沙漏空烧冻结时长并白记 `+12..24s` 到 `_freezeTotalSec`。
    2. 补测首触前发动沙漏并 `advance(5)`：断言 `_freezeTotalSec === 0` 且 `_freezeRemainingSec === duration`；起跑后才开始递减并计入 `_freezeTotalSec`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts`

- [x] **`T-Fix-03`（P1）— `_powerupInputs` 错位色统计误用目标色 `req` 而非实际错位珠色 `cell.beadColorIdx`**：
  - **目标文件**：`games/beads/src/game/beads-game.ts`（`_powerupInputs` L3184）、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`。
  - **修复要求**：
    1. 将 L3184 `if (misplaced) misCount[req] = (misCount[req] ?? 0) + 1;` 改为 `if (misplaced && cell.beadColorIdx >= 0) misCount[cell.beadColorIdx] = (misCount[cell.beadColorIdx] ?? 0) + 1;`，对齐 `PowerupSystem` / `drawRandomPreferred` 按实际珠色匹配的契约。
    2. 补真实 `BeadsGame` 盘面用例：令色 `C` 仅 1 颗错位珠落在目标色 `D` 格上，断言 `preferredColors` 选中 `C` 而非误计 `D`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts`

- [x] **`T-Fix-04`（P1）— `usePowerup` 未消费 `onConsumePowerupInventory` 且老三件未发 `powerup_inventory_used` 埋点**：
  - **目标文件**：`games/beads/src/game/beads-game.ts`（`usePowerup` L2847–L2876、`confirmPowerupBuy` L2931–L2956）、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`。
  - **修复要求**：
    1. `BeadsGameOptions.onConsumePowerupInventory` 已声明覆盖全部 4 型，但 `usePowerup()` 从未调用且未发 `powerup_inventory_used`（将导致 Wave 3-B 壳层接线时跳过库存直弹购买确认）。
    2. 在 `!this._replaySandbox && this._onConsumePowerupInventory` 已注入分支：先做零扣减非空检查（`pool.length > 0`；`trayRestore` 同时校验 `tray.length > 0`），通过后再调用 `this._onConsumePowerupInventory(type)`；返回 `true` 则走 `requestAuthorized` + `_applyPowerupUse` + 发出 `powerup_inventory_used({ type, levelId, mode: this._mode, source: 'inventory' })`；返回 `false` 则落入购买确认流程（且 `confirmPowerupBuy` 成功生效后补发 `source: 'purchase'`）。
    3. 未注入 `onConsumePowerupInventory` 时保持原 `_powerups.request` 路径逐位不变，确保 `powerups.test.ts`（32/32）零改动全绿。
    4. 补测老三件库存优先扣减、空盘/无合法目标零扣减拒用、库存为空回落购买确认、以及 `source: 'inventory' | 'purchase'` 埋点断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/audio-dispatch.test.ts`

> **二轮盲审结论（2026-12-22 · FAIL · 0 P0 / 1 P1 / 0 P2）**
> - 审阅范围：`b044de927..2ec37c2b5`（返工提交 `2ec37c2b5`，6 文件；全量累计 `18eceb2ab..2ec37c2b5` 共 40 文件）+ 工作树。
> - 一轮核销：`T-Fix-01`（daily/保命态冻结补偿）、`T-Fix-02`（`_clockArmed` 同闸）、`T-Fix-03`（`cell.beadColorIdx` 实际珠色统计）**全部通过**；`T-Fix-04` 主链打通但库存优先分支遗留 `trayRestore` 空托盘误弹购买确认并静默扣 60 豆（追加 `T-Fix-05`）。
> - 实测门禁基线：定向 9 套件 Vitest **220/220 PASS**（`powerup-inventory-and-hourglass` 39 / `powerups` 32 / `ui-golden` 15 / `bead-style-seal` 12 / `cloud-sync` 13 / `meta-state` 27 / `clear-panel` 16 / `audio-dispatch` 47 / `craft-audio-and-powerup-vfx` 19）；`node tools/scripts/sim-powerup-2a.mjs` exit `0`（`SIM_2A_JSON:{"levels":207,"minFreeze":12,"maxFreeze":24,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"weeklyBudgetCap":210}`）；`node tools/scripts/check-frozen-values.mjs --game=beads` `STATUS: OK`（117/106/127 零不一致）；`node tools/scripts/sync-framework-to-cocos.mjs --check` PASS（`beads 128+178 / breakout 128+16`）；`pnpm run verify` **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为主仓本地既有陈旧构建产物 `games/beads/cocos/build/wechatgame` 的 `check:cocos-mask` exit 1，按 K-243 如实披露；执行端在无本地 `build/wechatgame` 的工作树内测得 27/27）。

- [x] **`T-Fix-05`（P1）— `trayRestore` 空托盘（`!castable`）仍误弹购买确认并在 `confirmPowerupBuy` 静默扣 60 豆**：
  - **目标文件**：`games/beads/src/game/beads-game.ts`（`usePowerup` L2857–L2885、`confirmPowerupBuy` L2965–L3000）、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`（+ `pnpm run framework:sync` 同步 Cocos 镜像）。
  - **修复要求**：
    1. 在 `usePowerup` 库存优先分支（L2857–L2885）：将 `castable` 细化为 `pool.length > 0 && (type !== 'trayRestore' || ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0))`；并将 L2876 `if (pool.length === 0 || !this._powerups.canPurchase(type))` 改为 `if (!castable || !this._powerups.canPurchase(type))`，确保托盘空 / 无合法目标时绝不弹出购买确认弹窗（无论库存是否有余量）。
    2. 在 `confirmPowerupBuy`（L2972–L2986）：在调用 `this._onPowerupPurchase(type)` 扣豆**之前**先取 `const inputs = this._powerupInputs();` 并校 `const castable = pool.length > 0 && (type !== 'trayRestore' || ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));`，`!castable` 直接走关窗 + `POWERUP_BUY_DENIED_HINT` 零扣豆拒用；成功时复用该 `inputs` 传给 `this._powerups.purchase(type, pool, inputs)`。
    3. 在 `games/beads/tests/powerup-inventory-and-hourglass.test.ts`：更新 `fix4.notray` 断言 `expect(priv(h)._pendingBuy).toBeNull()`（既不扣库存也不弹购买确认）；新增 `confirmPowerupBuy` 在 `trayRestore` 托盘空场景下的保护单测，断言 `_onPowerupPurchase` 调用 0 次、返回 `false`、`_pendingBuy === null`。
    4. 运行 `pnpm run framework:sync` 同步 `games/beads/cocos/assets/scripts/game/game/beads-game.ts`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts` + `node tools/scripts/sync-framework-to-cocos.mjs --check`

> **三轮盲审结案（2026-12-22 · PASS · 0 P0 / 0 P1 / 0 P2）**：审阅 `0a995d6d7..ac6251a93`（全量累计 `18eceb2ab..ac6251a93` 共 40 文件），`T-Fix-01..05` 全清；定向 9 套件 Vitest **221/221 PASS**（专项 40 / `powerups` 32 / `ui-golden` 15 / `bead-style-seal` 12 / `cloud-sync` 13 / `meta-state` 27 / `clear-panel` 16 / `audio-dispatch` 47 / `craft-audio-and-powerup-vfx` 19）、`sim-powerup-2a.mjs` exit 0（`SIM_2A_JSON:{"levels":207,"minFreeze":12,"maxFreeze":24,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"weeklyBudgetCap":210}`）、`check:frozen-values` OK（117/106/127 零不一致）、`framework:sync:check` OK、`pnpm run verify` **26/27 PASS**（唯一 FAIL 为主仓既有陈旧 `build/wechatgame` 的 `check:cocos-mask`，按 K-243 披露）；`kb:sync -- --task=WXG-T-1356`：活跃 `265` / 归档 `0` / 本次新补号 `0` / `nextId` `269`（`knowledge/CHANGELOG.md` 0 新增误截断已还原）；正式解锁 `WXG-T-1361`（Wave 3-B）。
