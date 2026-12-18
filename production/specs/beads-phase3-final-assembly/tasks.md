# Tasks: Beads Phase 3 Craft Bead Styles & Full Shell Assembly (`P3-C4`)

> 关联 Spec：`production/specs/beads-phase3-final-assembly/spec.md` ｜ Task ID：`WXG-T-1335`（阶段 3 终装总收口包 `P3-C4`）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-final-assembly/`：
1. 完整阅读 `production/specs/beads-phase3-final-assembly/spec.md`、`tasks.md`、`checklist.md` 及 Spec 所列权威来源与 `K-045` / `K-051` / `K-053` / `K-186` / `K-246` / `K-253` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止在 `games/beads/src/` 新建 `.ts`、严禁手改 `.scene/.prefab/.meta`、`packages/framework/src/**` 与 `systems-index.md §3`）。
4. 按依赖顺序完成 `## Tasks`，先登 `ui-architecture-beads.md §12` 再经官方 `tests/ui-golden-capture.ts` 官采（严禁手改 sha）；收尾跑通 `pnpm run framework:sync`、`pnpm run check:assets`（验证 0 孤儿）、全量 `pnpm run test` 与 `pnpm run verify`，勾选 `checklist.md` §1–§4 并输出工具调用清单（勿提前关闭任务，等待独立盲审）。
```

## Tasks

- [x] Task 1: 注册 4 款器物匠艺珠面、音振物性表与 8 张 Tint Mask（清零 `check:assets` 孤儿）
  - [x] SubTask 1.1: 扩展 `tuning/bead-style.ts`、`config/bead-styles/registry.ts`、`bead-material-feedback.ts` 与 `view/bead-styles/registry.ts`
    - **目标文件**：`games/beads/src/config/tuning/bead-style.ts`、`games/beads/src/config/bead-styles/registry.ts`、`games/beads/src/config/bead-material-feedback.ts`、`games/beads/src/view/bead-styles/registry.ts`
    - **具体改法**：按 `spec.md §3.1/§3.2` 追加 `'wood-lacquer'`(600) / `'ceramic-glaze'`(800) / `'celadon-crackle'`(1000) / `'amber-beeswax'`(1200) 的 ID/标签/定价/注册序/绘制器回退/深冻结音振与弹性档案
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 接入 8 张匠艺 Tint Mask 到白名单、Cocos 载体与 Harness 映射
    - **目标文件**：`games/beads/src/view/bead-tint-mask.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`tools/scripts/serve-harness.mjs`、`dev/harness/main.ts`
    - **具体改法**：按 `spec.md §3.3` 扩展 `MASK_ID_TABLE`/`MASK_TILE_ID_TABLE`；`MASK_ASSETS` 值类型放宽 `uuid?: string` 并登记 8 条新 mask 路径（不写伪造 uuid）；`/mask-assets/` 加 `mainres` 回退根；`dev/harness/main.ts` 补 8 条 `MASK_FILE`
    - **验证命令**：`pnpm run check:assets && pnpm run typecheck`

- [x] Task 2: 扩展轻量接口、设置页咪豆双套切换行与主菜单 `'cat-pet'` 热区
  - [x] SubTask 2.1: 扩展 `beads-game-types.ts`、`beads-game.ts` 与 `meta-state.ts`
    - **目标文件**：`games/beads/src/game/beads-game-types.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/meta-state.ts`
    - **具体改法**：按 `spec.md §3.4` 补 `BeadsGameOptions.onZenClear?`（仅在 zen 通关且非回放沙箱回调）与 `ShopCatController.project({ ..., styleSet? })` 就地写入 `_view.styleSet`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 扩展 `meta-types.ts`、`settings-content.ts`、`meta-widgets.ts` 与 `meta-layout.ts`
    - **目标文件**：`games/beads/src/view/meta-types.ts`、`games/beads/src/view/settings-content.ts`、`games/beads/src/view/meta-widgets.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：按 `spec.md §3.5` 追加 `catStyleSet?` / `'cycle-cat-style'`（插于 `edit-nickname` 后，索引 11，与 `scroll=0` 视窗隔离）及 `menuLayoutAnchored` 追加 `{ id: 'cat-pet', box: g.catBox }`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: 完成 `BeadsShell` 阶段 3 全量总装接线
  - [x] SubTask 3.1: 在 `beads-shell.ts` 接入 `ShopCatController`、摸猫与双套切换
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：按 `spec.md §3.6` 在 `init`/`update`/切屏/暂停/`_posterModel`/`cat-pet`/`cycle-cat-style` 完成接入（对局/暂停挂起 0 节点、每帧零分配就地投影）
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 3.2: 在 `beads-shell.ts` 接入签到/备料单双页签（含激励广告换任务）、展厅/印章双页签、8 事件推进与 16 印章自动评估
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：按 `spec.md §3.6` 实现 `_signinTab`/`_galleryTab`/`_stampsPage`、`_dailyPrepCache`/`_stampsCache`、`daily-prep-swap` 单飞激励广告（守卫 `canSwapAdUsable && !completed && !claimed`）、`gallery-tab-stamps` 延后清除持久未读、`bead:placed`/`level:cleared`/`onDailyClear`/`onZenClear`/`cat-pet`/购买事件联动 `_evaluateAndUnlockStamps()`，以及 `_hitMetaGated` 全参透传含 `prepSwapMask`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 4: 随迁既有测试并新增全链路总装回归测试
  - [x] SubTask 4.1: 随迁受 `P3-C4` 合法契约扩展影响的既有测试断言
    - **目标文件**：`spec.md §4` 列明的随迁测试文件
    - **具体改法**：仅更新因 8 款珠面（原 4）、13 主菜单热区（原 12）、14 设置行（原 13）及 `signin` / `gallery` 实链开双页签引起的选择器/计数/页签切换（严禁削弱任何无关断言）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts tests/settings-content.test.ts tests/skins-dual-tab.test.ts tests/cat-stamps-prep-ui.test.ts`
  - [x] SubTask 4.2: 新增 `games/beads/tests/phase3-final-assembly.test.ts`
    - **目标文件**：`games/beads/tests/phase3-final-assembly.test.ts`
    - **具体改法**：按 `spec.md §6` 覆盖 8 款珠面双页购买穿戴+音振/mask、纪念卡带入已穿戴新珠面、主菜单摸猫+设置页切双套+海报+对局隐藏、备料单 8 事件+换任务广告正/负/已领槽守卫+周宝箱、16 印章自动解锁+未读红点与无 `meta` 降级
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/phase3-final-assembly.test.ts`

- [x] Task 5: 先登 `ui-architecture-beads.md §12` 并官方重抓 UI 金样本
  - [x] SubTask 5.1: 在 `docs/architecture/ui-architecture-beads.md §12` 追加 `WXG-T-1335` 视觉变更登记，随后运行官方 `ui-golden-capture.ts`（两遍确定性核验）
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
    - **具体改法**：确认仅 `signin` 1 态更新，其余 10 态 sha 逐字节零漂移（⛔ 禁止手改 sha）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`

- [x] Task 6: 镜像同步与全仓门禁自验
  - [x] SubTask 6.1: 运行 `pnpm run framework:sync`、全静态门与全仓测试，勾选 `checklist.md` §1–§4
    - **目标文件**：`production/specs/beads-phase3-final-assembly/checklist.md`、机械同步 Cocos 镜像 `.ts`
    - **具体改法**：跑通 `framework:sync`、`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:assets`、`framework:sync:check`、`check:links`、`check:tasks`、`pnpm run test` 与 `pnpm run verify`，记录精确输出与 `SKIP`（若有）
    - **验证命令**：`pnpm run check:assets && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 3
- Task 5 depends on Task 3, Task 4
- Task 6 depends on Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] T-Fix-P2-1（盲审 P2 · 已修）：`beads-shell.ts` `_evaluateAndUnlockStamps` 的 `hasDailyClear` 取 `dailyClearedToday` 为当日口径 ⇒ 跨午夜通关与上线前已首通的老玩家需再通一次才解锁 `daily_first`。改 `m.dailyClearedDate !== ''`（曾通关，对齐印章 desc「完成 1 次每日挑战」）；新增回归例 `phase3-final-assembly.test.ts`「过去日期首通也解锁」；随迁 `daily-challenge.test.ts` Scenario 5（旧判据钉的正是错误基线：跨午夜 coins 150→175 = +25 daily_first，并补 `unlockedStampIds` 含 daily_first 断言）。
- [x] T-Fix-P2-2（盲审 P2 · **裁定缓做**）：`beads-shell.ts` L1095 `bead:placed` 逐颗 `recordDailyPrepEvent('place_beads', 1)`，任务在途未满时每颗同步写一次存储（已核实：`advanced=true ⇒ _save.patch + _saveAndNotify`）。改落组批量聚合属投机性性能优化（触发条件 = 低端真机 I/O 抖动实证，本机无真机），且 flush 时机需罩结算/退出/切屏三腿、有丢进度风险 ⇒ 本轮不改；解除条件 = 真机性能覆层（drawMs / 帧时长口径）证实落珠腿存储写入抖动，参照帧末合批脏旗模式设计。
