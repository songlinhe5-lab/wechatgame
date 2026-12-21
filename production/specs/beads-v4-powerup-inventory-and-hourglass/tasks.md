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

_（待盲审按需追加 `T-Fix-*`；当前无条目。）_
