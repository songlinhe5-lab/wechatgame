# Tasks: Wave F4a · `game/cloud-sync.ts` 按公告策略、CRDT 合并与同步会话切片

> 关联 Spec：`production/specs/beads-refactor-wave-f4a-cloud-sync-split/spec.md` ｜ Task ID：`WXG-T-1404`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f4a-cloud-sync-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f4a-cloud-sync-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；3 个新子片须 ≤480L/≤6,200 tok、零新增 `config/tuning.js` barrel 导入、零同级 runtime 互引（仅允许 `import type`）、零反引 `../cloud-sync.js`、零裸 hex/L3/L4、禁手造或暂存 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [x] Task 1: 拆出 3 个正交子模块并瘦身 `cloud-sync.ts`
  - [x] SubTask 1.1: 新建 `announcements-and-policy.ts`（≤280L）与 `crdt-merge.ts`（≤470L）
    - **目标文件**：`games/beads/src/game/cloud-sync/announcements-and-policy.ts`、`games/beads/src/game/cloud-sync/crdt-merge.ts`
    - **具体改法**：逐字迁出公告/策略常量与解析/wire 类型，以及全部纯无状态 CRDT 合并函数；零同级 runtime 互引、零裸 hex。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `sync-ops.ts`（≤480L），迁出会话/网络操作实现
    - **目标文件**：`games/beads/src/game/cloud-sync/sync-ops.ts`
    - **具体改法**：定义窄接口 `CloudSyncOpsHost`，由宿主注入状态读写及 `mergeBeadsSave`/`mergeBeadsMeta`/`stableContentHash`/`normalizeRemoteAnnouncements` 引用（零同级 runtime 互引）；原样迁出 `createScopedCloud`/`doSyncOnBoot`/`applyBootSync`/`tryEraseDoc`/`debugResetCloudSaves`/`doFlush`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 瘦身 `games/beads/src/game/cloud-sync.ts` 至 ≤500L / ≤6,200 tok
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：保留 `BeadsCloudSyncController` 状态/构造/调度/`CloudSyncOpsHost` 接线，显式重导出全部 18 项既有导出。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 运行定向 10 套件与 `pnpm run verify`，确认 `cloud-sync.ts` 退出 `check:split-candidates`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f4a-cloud-sync-split/checklist.md`
    - **具体改法**：同步 Cocos 镜像后跑通全门禁；提交前核 `git diff --cached --stat`（零测试文件、零 `.meta`、`K-045`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/cloud-quota-budget.test.ts tests/cloud-capabilities-wiring.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/table-mats.test.ts tests/stamps-and-daily-prep.test.ts tests/shop-cat-core.test.ts tests/progressive-unlock.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1, 1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

## 执行端缺口裁定（2026-12-23，用户拍板「授权重锚 ① 一行」）

- **缺口**：`tests/save-schema.test.ts` §8-22 静态臂① 对 `starsByUid` 命中文件做**精确数组**断言；
  `mergeBeadsSave` 按本单契约逐字迁出至 `game/cloud-sync/crdt-merge.ts` 后，命中集必然离开
  `game/cloud-sync.ts`。三条件（零改测试 ∧ 宿主 ≤500L ∧ 逐字迁出）在旧白名单下互斥。
- **裁定**：仅重锚①期望数组中一个路径字面量（`game/cloud-sync.ts` → `game/cloud-sync/crdt-merge.ts`），
  不放宽断言本体（仍为全 src 递归精确匹配）。登记为 `spec.md §4` 白名单的用户授权例外。
- **旁证红（只报不修，K-045/K-137）**：`check:board-seam` 红源于同批并行单
  `F4b-bead-render-split` 在共享工作树的未提交 WIP（`M view/bead-render.ts` + 新建 `view/bead-render/`），
  与本单白名单零交集。
- **提交归因事故（K-045 实损，2026-12-23 16:53）**：执行端 `git add` 本单 11 件后、提交前，
  并行 F4b 会话（WXG-T-1405）以全索引抢先提交 `9088602ba`，本单全部产物（3 子片 + 宿主 +
  镜像 4 件 + `save-schema.test.ts` 重锚行 + 本三件套勾选）被整体裹入该笔并已推送 origin/develop。
  **内容零丢失、门禁全绿结论仍成立**（verify 27 PASS 于同一工作树状态实测）；
  盲审端核销时请以 `9088602ba` 中的 F4a 文件集为本单交付面，`production/TASKS.md` 回填时
  将 WXG-T-1404 归因到该笔（同笔双单），⛔ 不改写已推送历史。
