# Checklist: Wave 1-A · v4 心流修饰器安全钳位、残局拆雷与交互核心

> 关联：`production/specs/beads-v4-flow-modifiers-and-hint-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1349`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零触碰 `view/**`、`rank-panel.ts`、`bead-material-feedback.ts`、`games/beads/package.json` 与 `detail-tips.ts.meta`）
- [x] `RunFlowModifiers` 禁含 `lowMidComboGraceSec` 与 `flowActionScoreBonus`，中盘全项 `>= 4500ms`
- [x] `arcGateStars(9) === 21`，匠人订单 `combo-flow` 校准为 `32` 颗，20s 退避已废除
- [x] 快照新字段均已精确登记进 `PLAY_SHARD_FIELDS` / `FX_SHARD_FIELDS` 且与 `spec.md §3.4` 一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；快照只读投影、视图不持状态
- [x] 热路径零不必要分配（`pickBestNextHint`、`snapshot-projection`、`feedback-fx` 均复用预分配槽位）

## 3. 测试覆盖与自动化门禁
- [x] `tests/flow-modifiers.test.ts` 真实覆盖 I-1 钳位、0 阶双态、废 20s 退避、连错/盲点轻提示、残局双口径、满槽绕行、`void` 取消选中、`+2s` 迟滞、3 埋点（12 纯函数 + 11 game 级 = 23 例）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `tests/ui-golden.test.ts` **13/13 零漂移**（默认 `showLocateHint === false`）
- [x] `pnpm run verify` 全量门禁通过

## 4. 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1349` 完成状态（并解锁 `WXG-T-1350`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1349` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 执行端自验记录（Qoder / 2026-12-21）

- 提交：`eb28d2bdc`（task1）→ `dd98f1e83`（task2）→ `d63796d4c`（task3.1）→ `41defbdd3`（task3.2/3.3/4.1）→ 本次收尾提交（task4.2）。
- 门禁：`pnpm run verify` **27/27 PASS**（含 `test` 3118 例、`framework:sync:check`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks`）；定向 5 文件 **112/112**（`flow-modifiers` 23 / `flow-hint-core` 17 / `idle-hint` 29 / `flow-audit-regressions` 28 / `ui-golden` 15 = 十三帧结构门全空零漂移）。
- 既有断言同步（均属 §4「直接受影响的既有单测」，断言未削弱）：`arc-ticket-gate.test.ts` / `beads-shell.test.ts` 门票 24★→21★（§3.7 v2.34 回调）；`bead-style-settings.test.ts` 取样帧 0.9s→2.2s（新增 `LOCATE_HOLD_MS = 1200` 驻留段，脉冲环半径不随豆径档）。
- 遗留交接事实：工作树存在两个未跟踪 `.meta`（`cocos/assets/scripts/game/systems/flow-modifiers.ts.meta`、`config/detail-tips.ts.meta`）——L1 + §4 禁碰，未入库，待 Cocos 编辑器自然产生后由盲审方处置。

## 7. 返工轮自验记录（Qoder / 2026-12-21 · base `8c342cf8a`）

- 施工面（仅 §4 白名单）：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/game-settings.ts`、`games/beads/tests/flow-modifiers.test.ts` + `framework:sync` 自动镜像 2 件；⛔ `src/view/**`、`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`*.meta` 零触碰（后两者为他方脏件，按 K-045 不 add）。
- T-Fix-01：`_setupSprintRun` 补齐与 `_setupLevel` 同式的重解析 + 复位（`_urgentVisual` / `_locateCooldownMs` / `_resetIdleHint` / `_resetSelectedIdle(true)` / `setFlowModifiers(_flowRaw)` / `_openingHintMs`）。
- T-Fix-02：离 `playing` 腿与 `_setupLevel` / `_setupSprintRun` 各加 `setBgmDuck(false)`；`_stepPlaying` 告急腿加 `mode === 'zen'` 隔离分支；结构根因修在共享函数 `switchBgm`（换曲即清 `_bgmDucked`，否则幂等门使后续告急永不再退让）。
- T-Fix-03：`bead:placed` 取 `{row, col, colorIdx}` 传 `_maybeColorCue(colorIdx, row, col)` ⇒ `markColorAligned` 同处 `armColorCompleteRing`（全盘收官仍走 `isComplete()` 早退）。
- T-Fix-04：`SnapshotSource.hintStyleTier` getter 动态升 `'B'`（个人档 / 告急 / `freeCount <= SMART_URGENT_FREE_SLOTS` / 残局），标量比较零分配；已核实 view 侧不消费该字段 ⇒ 金样零漂移。
- T-Fix-05：`_routeTap` 的 `if (cell)` 后补 `else if (y ∈ PUZZLE_BAND) _cancelSelectionOnVoid()`；`HudRouter` 寻珠钮分支经 `tapDesign` 真链覆盖常态 `'consumed'` 与托管 `'swallowed'`。
- 门禁：定向 4 文件 **92/92**（`flow-modifiers` 31 = 12 纯函数 + 11 原 game 级 + 8 返工新增 / `idle-hint` 29 / `flow-hint-ui` 17 / `ui-golden` 15 = 十三帧结构门全空零漂移）；`framework:sync` 写入 2 → `framework:sync:check` 全等；`pnpm run verify` **27/27 PASS**。
- 附带修复：`ctx:check` 的 C 项在 base 即不同源（HEAD 的 `memory/INDEX.md` 未随上一批 `.md` 变更重建）⇒ 本轮跑 `pnpm run ctx:build` 重建 `ctx/index.json` + `memory/INDEX.md` 随本提交入库。

## 8. 独立盲审复审裁决（Antigravity · 2026-12-21）

- **裁决**：**PASS**（二轮复审区间 `8c342cf8a..f79681f5d`，0 P0 / 0 P1 / 3 P2）
- **`T-Fix-01..05` 核验**：全部到位并附单测回归（含 `game-settings.ts::switchBgm` 换曲清 `_bgmDucked` 的根因修复）。
- **独立复验**：`pnpm run verify` **27/27 PASS**；7 套定向 Vitest **132/132 PASS**（`flow-modifiers` 31 / `flow-hint-core` 17 / `flow-hint-ui` 17 / `idle-hint` 29 / `ui-golden` 15 零漂移 / `snapshot-shards` 9 / `snapshot-projection` 14）；静态 7 门全绿。
- **闭环统计**：`pnpm run kb:sync -- --task=WXG-T-1349` → 活跃 265 / 归档 0 / 新补号 0 / `nextId` 269（`knowledge/CHANGELOG.md` 因 0 新增误截断已还原）；同步锚定并解锁 `WXG-T-1350`（Base `f79681f5de6daaeed1d4e376899dc413d182218a`）。

### P2 口径备案（不改码 · 执行端 2026-12-21 回执）

- **P2-1**：`pickBestNextHint` 缺省 `layout` 时，档③ 跳过 `groupSize <= freeCount` 容量优选（仅影响旧 4 参调用方；宿主均已传 `layout`）⇒ 备案不改码。
- **P2-2**：`clearLocateHold()` 仅挂 `_settleIdleTap`（错点亦清驻留、直调公开 API 不清驻留）⇒ 备案；后续如需按「有效动作出口」统一收口。
- **P2-3**：禅意模式在 `_stepPlaying` 的 else 分支同步跳过 `setEndgameAudio`（禅意无倒计时、保持平稳音高）⇒ 口径备案，不改码。
- **K-045 并发工作树披露**：未提交脏/未跟踪件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`cocos/assets/scripts/game/config/detail-tips.ts.meta`、`cocos/assets/scripts/game/systems/flow-modifiers.ts.meta`）全程未触碰、未入库。
- **并行轨**：`WXG-T-1355`（音频 32→35，`3221994a6..259797b76`）仍待单独盲审，不与本单合并裁决。
