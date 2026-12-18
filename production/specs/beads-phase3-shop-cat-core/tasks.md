# Tasks: Beads Phase 3 Shop Cat Core (`P3-C2`)

> 关联 Spec：`production/specs/beads-phase3-shop-cat-core/spec.md` ｜ Task ID：`WXG-T-1332`（收编 `WXG-T-1225` / `WXG-T-1226` 逻辑段）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-shop-cat-core/`：
1. 完整阅读 `production/specs/beads-phase3-shop-cat-core/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035` / `K-045` / `K-060` / `K-064` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、禁用 `Math.random`、热路径零分配、禁止在 `games/beads/src/` 新建 `.ts`、严禁触碰 `src/view/**` 与 `beads-shell.ts`、不得升 `META_SAVE_VERSION`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest（含 `shop-cat-core`、`meta-state`、`cloud-sync`、`beads-shell`、`ui-golden`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 落盘咪豆非冻结配置常量
  - [ ] SubTask 1.1: 在 `config/tuning/menu.ts` 追加咪豆常量与短句表
    - **目标文件**：`games/beads/src/config/tuning/menu.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `ShopCatStyleSet`、`SHOP_CAT_STYLE_SETS`、`SHOP_CAT_DEFAULT_STYLE_SET`、`SHOP_CAT_PRIMARY_POSES`、`SHOP_CAT_PET_REWARD_COINS = 5`、`SHOP_CAT_BUBBLE_MAX_CHARS = 12`、`SHOP_CAT_MAX_BUBBLES_PER_SESSION = 1`、计时阈值与 `SHOP_CAT_BUBBLES`（零触碰 `systems-index.md §3`）
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 2: 扩展 `BeadsMeta` 扁平存档与 CRDT 云合并
  - [ ] SubTask 2.1: 在 `meta-save-schema.ts` 追加 4 个扁平字段与降级清洗
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`
    - **具体改法**：按 `spec.md §3.2` 追加 `catPetRewardDate`、`catPetTotalDays`、`catStyleSet`、`catAccessoryId`（保持 `META_SAVE_VERSION = 3`），补齐 `defaultBeadsMeta()` 与 `normalizeBeadsMeta()` 清洗/对账
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`
  - [ ] SubTask 2.2: 在 `cloud-sync.ts` 补齐 4 字段 CRDT 合并
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：按 `spec.md §3.4` 在 `mergeBeadsMeta` 合并 `catPetRewardDate`（较新日期）、`catPetTotalDays`（`max`）、`catStyleSet` / `catAccessoryId`（LWW）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts`

- [ ] Task 3: 实现 `MetaState` 首摸奖励接口与 `ShopCatController` 纯逻辑 FSM
  - [ ] SubTask 3.1: 在 `meta-state.ts` 新增首摸/双套接口并导出 `ShopCatController`
    - **目标文件**：`games/beads/src/game/meta-state.ts`
    - **具体改法**：按 `spec.md §3.3` 在 `MetaState` 落地 `canPetCatRewardToday`、`catPetTotalDays`、`catStyleSet`、`catAccessoryId`、`claimCatPetReward()`、`setCatStyleSet()`、`setCatAccessoryId()`；在同文件导出 `ShopCatController`（纯 FSM + `rng` 注入 + 对局/暂停挂起 `visible=false` + 会话气泡 ≤1 且 ≤12 字 + `project()` 模块/实例缓冲零分配）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`

- [ ] Task 4: 新增单测、同步 Cocos 镜像与全仓门禁自验
  - [ ] SubTask 4.1: 新建 `tests/shop-cat-core.test.ts` 覆盖 `spec.md §6` 全部场景
    - **目标文件**：`games/beads/tests/shop-cat-core.test.ts`
    - **具体改法**：覆盖确定性 3 姿态轮播（`createRng(seed)`）、每日首摸 +5 豆与跨日重置、同日二摸零加豆零事件、`catStyleSet` 切换与非法降级、`offlineHours >= 24` 门限、对局挂起 `visible=false`、气泡会话 ≤1 且全表 ≤12 字、`project()` 零对象新分配、老档/脏档清洗与双方向 CRDT 云合并
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/shop-cat-core.test.ts tests/meta-state.test.ts tests/cloud-sync.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 4.2: 镜像同步与全仓门禁校验
    - **目标文件**：`production/specs/beads-phase3-shop-cat-core/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync`、`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`，确认 `ui-golden` 13/13 零漂移并勾选 `checklist.md`
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
