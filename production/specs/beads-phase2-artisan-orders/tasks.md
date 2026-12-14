# Tasks: 阶段 2 第三单——「匠人订单」满星后再玩约束与 207 关 Bot 可达性闭环

> **关联 Spec**：`production/specs/beads-phase2-artisan-orders/spec.md`
> **关联 Checklist**：`production/specs/beads-phase2-artisan-orders/checklist.md`
> **Task ID**：`WXG-T-1231` ｜ **Base Commit**：`99a67173ed156be481722c8eb56ea2830e68d66f`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
⚠ 施工前请先确认 WXG-T-1285（包 A）已合入 origin/develop（避免 beads-game.ts / state.ts / snapshot-shards.ts 合并冲突），执行 git fetch origin && git pull --rebase origin develop 同步到最新 develop，再读取 my-skills/wxgame-handoff-exec/SKILL.md，严格按以下交接包施工：
- Spec: production/specs/beads-phase2-artisan-orders/spec.md
- Tasks: production/specs/beads-phase2-artisan-orders/tasks.md
- Checklist: production/specs/beads-phase2-artisan-orders/checklist.md

硬约束提醒：
1. 严格遵守 spec.md §4 文件变更白名单（零新增 games/beads/src/**/*.ts、零改 .meta/.scene/.prefab、零改 packages/framework/**、零改 systems-index.md、零改 save-schema.ts、不升 META_SAVE_VERSION、零改 play-page.ts、禁止手改或重抓 wxg-t-298-ui-golden.json、禁止触碰 ctx/savings-baseline.json）。
2. 严守 D-5（匠人订单绝不发豆、不发免费道具，只记 artisanOrderUids 徽记与 level:cleared 印章钩子）与 L1–L5（零 Math.random()、热路径零分配、ES5 零对象 spread 过 check:es5spread）。
3. 必须实际运行 tools/scripts/verify-artisan-orders.mjs 完成 207 关全池 Bot 可达性核验，若存在 speed-master 不可达关须如实填入 ARTISAN_SPEED_EXEMPT_UIDS 并复跑至 207/207 PASS (0 unreachable)。
4. 完成后运行 pnpm run framework:sync、定向 vitest（含 ui-golden 13/13 零漂移）、pnpm run typecheck、pnpm run check:es5spread 与全量 pnpm run verify（如实披露 PASS/SKIP/FAIL，禁止把 SKIP 报 PASS），勾选 tasks.md 与 checklist.md，commit + push 并用 git ls-remote origin refs/heads/develop 确认远端 hash 后提示切回规划端（wxgame-handoff-review）触发盲审。
```

---

## SubTasks

- [ ] **Task 1：纯逻辑订单池、确定性派单与判定引擎（`clear-panel.ts`）**
  - **目标文件**：
    - `games/beads/src/systems/clear-panel.ts`
  - **具体改法**：
    1. 引入 `fnv1a32`（`./daily-challenge.js`）、`COMBO_STREAK_TIERS` 与 `tierSecondsFor`（`../config/tuning.js`），复用已有 `tierForStreak`（`./sprint.js`）。
    2. 按 `spec.md §3.1` 完整导出：`ArtisanOrderKind`、`ARTISAN_ORDER_KINDS`、`ARTISAN_SPEED_RATIO`、`ARTISAN_SPEED_MIN_SEC`、`ARTISAN_SPEED_EXEMPT_UIDS`、`ArtisanOrderSpec`、`ArtisanOrderRunContext`、`artisanSpeedTargetSec`、`artisanOrderForLevel`、`evaluateArtisanOrder`、`clearArtisanOrderLabel`。
    3. 确保零 `Math.random()`、零对象 spread（过 `check:es5spread`）、非有限数/边界值安全。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts`

- [ ] **Task 2：207 关全池 Bot 可达性核验脚本与 `ARTISAN_SPEED_EXEMPT_UIDS` 实证回填**
  - **目标文件**：
    - `tools/scripts/verify-artisan-orders.mjs`（新增）
    - `games/beads/src/systems/clear-panel.ts`（按实测回填 `ARTISAN_SPEED_EXEMPT_UIDS`）
  - **具体改法**：
    1. 编写 `tools/scripts/verify-artisan-orders.mjs`：遍历生产全库 `LEVELS`（207 关），对每关计算 `order = artisanOrderForLevel(levelIdOf(lv), lv.time, lv.starTierK, fillableTotal)`，并用生产 `BeadsGame` + `createBotPolicy('greedy-acb')`（0 道具、12 槽不扩容、按生产 `SEC_PER_STEP` 或 `BotDriver` 步频实算有效用时）逐关跑完并校验当关订单可达：
       - `'no-powerup'`：Bot 0 道具通关；
       - `'no-expand'`：Bot 不扩容通关；
       - `'combo-flow'`：Bot 通关且 `maxPlaceCombo >= 7`；
       - `'speed-master'`：Bot 通关且实算用时 `<= order.speedTargetSec`。
    2. 首次运行若发现任何 `'speed-master'` 不可达关卡，将其 `uid` 登记进 `ARTISAN_SPEED_EXEMPT_UIDS`（附注释标明实测数据），再次运行脚本确认 **207/207 PASS（0 unreachable）** 且 4 类订单分布均衡，结果摘要记入 `checklist.md`。
  - **验证命令**：
    - `node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/verify-artisan-orders.mjs`

- [ ] **Task 3：`BeadsMeta` 徽记持久化、`MetaState` 零发豆记账与 CRDT 并集云合并**
  - **目标文件**：
    - `games/beads/src/game/meta-save-schema.ts`
    - `games/beads/src/game/meta-state.ts`
    - `games/beads/src/game/cloud-sync.ts`
  - **具体改法**：
    1. `meta-save-schema.ts`：`BeadsMeta` 扁平追加 `artisanOrderUids: string[];`（**不升 `META_SAVE_VERSION = 3`**），`defaultBeadsMeta()` 初值 `[]`；`normalizeBeadsMeta` 清洗去重非空字符串数组并纳入 `changed` 判定。
    2. `meta-state.ts`：新增 `_artisanOrderUids: Set<string>`，同步载入/重载；导出 `hasArtisanOrder(uid)`、`get artisanOrderUids()`、`recordArtisanOrder(uid): boolean`（幂等、首次写盘并触发 `_onMetaWritten?.()`、**严格零发豆**）。
    3. `cloud-sync.ts`：`mergeBeadsMeta` 增加 `artisanOrderUids: unionStringLists(local.artisanOrderUids, remote.artisanOrderUids)`。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts`

- [ ] **Task 4：`BeadsGame` 通关判定、事件钩子、快照投影与 `BeadsShell` 接线**
  - **目标文件**：
    - `games/beads/src/game/beads-game-types.ts`
    - `games/beads/src/game/beads-game.ts`
    - `games/beads/src/game/state.ts`
    - `games/beads/src/game/snapshot-shards.ts`
    - `games/beads/src/game/beads-game/snapshot-projection.ts`
    - `games/beads/src/game/beads-shell.ts`
  - **具体改法**：
    1. `beads-game-types.ts`：`BeadsGameOptions` 增 `onArtisanOrderComplete?`；`BeadsEvents['level:cleared']` 增可选 `artisanOrderKind?: ArtisanOrderKind; artisanOrderFirstComplete?: boolean;`。
    2. `beads-game.ts`：新增 `_clearArtisanOrderTitle` / `_clearArtisanOrderFirst` 与只读 getter，在 `_setupLevel` / `_setupSprintRun` 复位；在 `level-clear` 普通关分支（`!replaySandbox && prevStars >= 3`）按 `spec.md §3.3` 判定、落账并附带至 `level:cleared` payload。
    3. `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`：在 `PANEL_SHARD_FIELDS` 新增 `clearArtisanOrderTitle` 与 `clearArtisanOrderFirst`（⛔ 不进 `PLAY_SHARD_FIELDS`），非 normal 模式恒投影为 `''` / `false`。
    4. `beads-shell.ts`：注入 `onArtisanOrderComplete`；在打开 `level-detail` 且 `stars >= 3` 时投影只读 `detailArtisanOrder`（未满 3★ / 关闭详情页一律 `undefined`）。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts tests/combo-clear-display.test.ts`

- [ ] **Task 5：详情木牌与结算木牌只读呈现（K-186 缩放 + 零金样漂移）**
  - **目标文件**：
    - `games/beads/src/view/meta-types.ts`
    - `games/beads/src/view/meta-level-detail-page.ts`
    - `games/beads/src/view/view-model.ts`
  - **具体改法**：
    1. `meta-types.ts`：新增 `DetailArtisanOrderView` 并在 `MetaViewData` 追加可选 `detailArtisanOrder?: DetailArtisanOrderView;`。
    2. `meta-level-detail-page.ts`：在 `drawDetailContentLeg` 仅当 `data.detailArtisanOrder !== undefined` 时于 `orderCy = band.showcaseY + 193` 绘制只读暖木/烫金胶囊（宽 396、高 34，零裸 hex，全量 `frame*` 换算 K-186，零热区）。
    3. `view-model.ts`：`drawClearContent` 普通关第 4 行 `layout.hintY` 按 `spec.md §3.4` 四级排他优先级插入匠人订单达成/徽记行（同锚、同 `GOLD_ACCENT` / `bodyFont(snap.largeText, 'sub')` / `TEXT_SHADOW_DARK` / `frame*` 换算）。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/detail-pause-assist.test.ts tests/clear-panel.test.ts tests/ui-golden.test.ts`

- [ ] **Task 6：专项单测全覆盖、Cocos 镜像同步与全量门禁**
  - **目标文件**：
    - `games/beads/tests/artisan-orders.test.ts`（新增）
    - `games/beads/tests/{meta-state,cloud-sync,snapshot-shards,snapshot-projection,meta-level-detail}.test.ts`（按需随迁）
    - `games/beads/cocos/assets/scripts/game/**`（经 `pnpm run framework:sync` 自动同步）
    - `production/specs/beads-phase2-artisan-orders/{tasks,checklist}.md`
  - **具体改法**：
    1. 新增 `tests/artisan-orders.test.ts`，覆盖 `spec.md §6` Scenario 1–5（确定性派单 + 207 关 4 类分布与豁免守卫、4 类判定边界 + 准入门、代表性 T0/T1/T2/BOSS 真实 Bot 可达测试、首通不触发 + 3★ 复刷触发与 D-5 零发豆 + `level:cleared` 钩子 + 二次复刷幂等、老档/脏档降级 + CRDT 并集、详情木牌 0–2★ 零图元 + 3★ 胶囊几何防重叠 + opening 缩放 K-186、结算木牌四级排他）。
    2. 运行 `pnpm run framework:sync` + `pnpm run framework:sync:check` + `pnpm run typecheck` + `pnpm run check:es5spread` + `pnpm run verify`，勾选文档并推送。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/artisan-orders.test.ts tests/ui-golden.test.ts tests/combo-clear-display.test.ts tests/meta-level-detail.test.ts tests/meta-state.test.ts tests/cloud-sync.test.ts && pnpm run framework:sync:check && pnpm run verify`

---

## Dependencies
- Task 2 depends on Task 1
- Task 4 depends on Task 1, Task 3
- Task 5 depends on Task 1, Task 4
- Task 6 depends on Task 2, Task 3, Task 4, Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
