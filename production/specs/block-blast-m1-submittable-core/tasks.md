# Tasks: Block Blast M1（可提审核心闭环）

> 关联 Spec：`production/specs/block-blast-m1-submittable-core/spec.md` ｜ Task ID：`WXG-T-1511`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/block-blast-m1-submittable-core/`：
1. 完整阅读 `production/specs/block-blast-m1-submittable-core/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-012 / K-046 / K-089 / K-124 / K-151` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette.ts` / `config/skins/**`、禁止 `Math.random()`）；不得触碰 `§5 Out of Scope` 与 `systems-index.md §3`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `tsc -p games/block-blast/tsconfig.json --noEmit`、`node tools/scripts/check-frozen-values.mjs --game=block-blast`、`node tools/scripts/check-architecture.mjs`、`node tools/scripts/sync-framework-to-cocos.mjs --check`、`pnpm --filter @wxgame/block-blast test` 与 `node games/block-blast/scripts/stress-test.mjs --games=1000 --policy=greedy`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: Core 规则修复、17 格首局引导与零拷贝只读访问器
  - [ ] SubTask 1.1: 新增 `TutorialPreset.ts` 锁定 17 格引导盘面、首轮 3 块与引导步表
    - **目标文件**：`games/block-blast/src/core/TutorialPreset.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `TutorialGuideStep`、`TUTORIAL_INITIAL_BOARD`、`TUTORIAL_INITIAL_TRAY`、`TUTORIAL_GUIDE_STEPS`
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 1.2: 升级 `types.ts` 至 `SAVE_SCHEMA_VERSION = 2` 并扩展只读契约
    - **目标文件**：`games/block-blast/src/core/types.ts`
    - **具体改法**：按 `spec.md §3.2` 增补 `LEGACY_SAVE_SCHEMA_VERSION`、`allClear`/`brokeRecord`、`PowerUpResult.reason` 新分支、`GameSaveState` v2 字段、`ReadonlyRunState` 与 `IGameCore` 新方法
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 1.3: 修复 `PieceGenerator.ts` 的 `runStartBestScore`、`rescueBufferPending` 与双消优先
    - **目标文件**：`games/block-blast/src/core/PieceGenerator.ts`
    - **具体改法**：按 `spec.md §3.3` 更新 `PacingContext`、`determinePacingPhase`（复活缓冲优先于 `monetize`，且要求 `baseBest >= NEAR_BEST_MIN_SCORE`）及 `pickClearHelper`（`flow` 期按 `FLOW_DOUBLE_CLEAR_PROB` 优先双消解牌）
    - **验证命令**：`pnpm --filter @wxgame/block-blast exec vitest run tests/core.test.ts`
  - [ ] SubTask 1.4: 更新 `GameCore.ts` 并通过 `index.ts` 导出新符号
    - **目标文件**：`games/block-blast/src/core/GameCore.ts`、`games/block-blast/src/index.ts`
    - **具体改法**：按 `spec.md §3.4` 实现 `startTutorialGame`、v1→v2 迁移、`ALL_CLEAR_BONUS`、`brokeRecord`、引导步进/偏离退出、`refresh_tray`/`revive_clear_3x3` 边界防护、`trayPlaceableMask` 缓存与只读访问器
    - **验证命令**：`pnpm --filter @wxgame/block-blast exec vitest run tests/core.test.ts`

- [ ] Task 2: 双层账号档案与 K-124 动态安全区
  - [ ] SubTask 2.1: 新增 `ProfileStore.ts` 管理账号级持久化
    - **目标文件**：`games/block-blast/src/game/ProfileStore.ts`
    - **具体改法**：按 `spec.md §3.5` 导出 3 个存储键名、`PlayerProfile`、`createDefaultProfile`、`loadProfile`（安全清洗）与 `saveProfile`
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 2.2: 升级 `Layout.ts` 支持胶囊/安全区动态避让（K-124）
    - **目标文件**：`games/block-blast/src/view/Layout.ts`
    - **具体改法**：按 `spec.md §3.6` 导出 `resolveTopSafeInset()`，接口有效只信接口，无效才回落 `DEFAULT_TOP_SAFE_INSET`（禁 `Math.max` 抬高真机值）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [ ] Task 3: 深海青黛正式视觉、4 态状态机与零深拷贝视图
  - [ ] SubTask 3.1: 同步深海青黛玻璃配色与果冻圆角
    - **目标文件**：`games/block-blast/src/config/skins/board-mats.ts`、`games/block-blast/src/config/skins/block-styles.ts`
    - **具体改法**：按 `spec.md §3.7` 与 `art-bible.md` v1.3 更新 `DEEP_SEA_MAT` 与 `JELLY_STYLE`（`pieceColors[0] = '#163B4D'`、`radiusRatio = 0.22`）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 3.2: 改造 `block-blast-game.ts` 为 4 态正式 UI 与零深拷贝渲染
    - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`、`dev/harness/block-blast-harness.ts`
    - **具体改法**：按 `spec.md §3.8` 接入 `ProfileStore`、`resolveTopSafeInset`、`title/playing/revive/gameover` 四态、首局引导呼吸虚线框、破纪录临门提示、静音/重开/分享、默认隐藏换肤胶囊（`?debugSkins=1` 可显），并改用 `IGameCore` 零拷贝访问器渲染
    - **验证命令**：`pnpm --filter @wxgame/block-blast exec vitest run`

- [ ] Task 4: 聚焦单测、1000 局压测重锁基线、镜像同步与门禁自验
  - [ ] SubTask 4.1: 新增 2 份聚焦单测（各 ≤ 400L）并适配 `tests/core.test.ts`
    - **目标文件**：`games/block-blast/tests/m1-core-pacing-tutorial.test.ts`、`games/block-blast/tests/m1-profile-layout-screen.test.ts`、`games/block-blast/tests/core.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 6 组正常/边界/异常场景，禁止削弱既有断言
    - **验证命令**：`pnpm --filter @wxgame/block-blast test`
  - [ ] SubTask 4.2: 重跑 1000 局压测并回填 `systems-index.md §5`（禁改 §3）
    - **目标文件**：`games/block-blast/design/gdd/systems-index.md`
    - **具体改法**：运行压测验证 `runawayGames === 0`、单步峰值 `< 10ms`、中位轮数 `20–26`、`monetize` 触达率 `70%–85%`，将实测数据回填 §5 并在 §6 新增复验注记
    - **验证命令**：`node games/block-blast/scripts/stress-test.mjs --games=1000 --policy=greedy`
  - [ ] SubTask 4.3: 同步 Cocos 镜像并跑通全套门禁
    - **目标文件**：`games/block-blast/cocos/assets/scripts/game/**`（由脚本生成）
    - **具体改法**：执行 `pnpm run framework:sync` 并逐项跑通 `typecheck`、`check-frozen-values`、`check-architecture`、`sync:check` 与 `vitest`
    - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && node tools/scripts/check-frozen-values.mjs --game=block-blast && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && pnpm --filter @wxgame/block-blast test`

## Task Dependencies

- Task 2 可与 Task 1 并行推进
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
