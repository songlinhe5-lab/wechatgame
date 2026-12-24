# Tasks: 一期上线前内容品控、重名合规与 A00 首章顺滑

> 关联 Spec：`production/specs/beads-prelaunch-content-and-a00-polish/spec.md` ｜ Task ID：`WXG-T-1417`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-prelaunch-content-and-a00-polish/`：
1. 完整阅读 `production/specs/beads-prelaunch-content-and-a00-polish/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`。禁止整读 `levels-data.ts`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：零手改 `levels-data.ts`（必须走 `sync-levels-data.mjs --game=beads`）；零改 `systems-index.md §3` 数值；零触碰 `packages/**`、`view/**`、`game/**`、`.meta`；本包与并发包 `WXG-T-1416` 零交集，严禁越界修改。开工前先 `git fetch`（K-183）。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前核 `git diff --cached --stat`；发现并发文件先隔离；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `levels:check` + `framework:sync` + `framework:sync:check` + `check:frozen-values` + 定向 vitest + `verify`，更新 `checklist.md` 并回传工具调用报告表。
```

## Tasks

- [x] Task 1: D1 同章重名修复、`R-05` 去十字架与文档注记修正
  - [x] SubTask 1.1: 更新 `L00052.json`（`绿叶瓢虫`）与 `L00163.json`（`彩纹陀螺`）名称
    - **目标文件**：`games/beads/design/levels/singles/L00052.json`、`games/beads/design/levels/singles/L00163.json`
    - **具体改法**：仅改 `name` 字段。
    - **验证命令**：`pnpm run levels:check`
  - [x] SubTask 1.2: 更新 `L00088.json` 改名「彩窗钟楼」并将 rows 02–07 十字架改形为非十字尖顶塔尖
    - **目标文件**：`games/beads/design/levels/singles/L00088.json`
    - **具体改法**：按 `spec.md §3.1` 保持 `'3'` 色恰好 20 颗、总豆数 359、6 色不变；同步合法对齐 `misplaced`/`swaps` 并通过校验。
    - **验证命令**：`pnpm run levels:check`
  - [x] SubTask 1.3: 记录 `face-review.json` 3 键 `note` 并修正 `systems-index.md` 2 处滞后描述（零改数值）
    - **目标文件**：`games/beads/design/levels/review/face-review.json`、`games/beads/design/gdd/systems-index.md`
    - **具体改法**：按 `spec.md §3.1`。
    - **验证命令**：`pnpm run check:frozen-values`

- [x] Task 2: D2 A00 三源同换重排与载荷生成
  - [x] SubTask 2.1: 三源同换：`manifest.json`（`order` 3↔4）+ `mandala.json`（`L00004`↔`L00003`）+ `L00003.json`/`L00004.json`（仅 `id` 3↔4）
    - **目标文件**：`games/beads/design/levels/manifest.json`、`games/beads/design/levels/chapters/mandala.json`、`games/beads/design/levels/singles/L00003.json`、`games/beads/design/levels/singles/L00004.json`
    - **具体改法**：按 `spec.md §3.2`，跑 `sync-levels-data.mjs --game=beads` 并验证 `git diff games/beads/src/config/arcs.ts` 为空。
    - **验证命令**：`node tools/scripts/sync-levels-data.mjs --game=beads && git diff --exit-code games/beads/src/config/arcs.ts && pnpm run levels:check`
  - [x] SubTask 2.2: 同步 `levels-data.ts` 镜像
    - **目标文件**：`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`
    - **具体改法**：跑 `framework:sync`（⛔ 手改载荷）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`

- [x] Task 3: 更新受影响测试、金样先登后采、补内容守卫单测与全量自验
  - [x] SubTask 3.1: 同步 `level-flow-quality.test.ts`、`difficulty.test.ts`、`powerups-account.test.ts`（按需 `menu-thumb-primitives.test.ts`）+ 先登 `ui-architecture-beads.md §12` 后官采重抓 `ui-golden` 2 态
    - **目标文件**：`games/beads/tests/level-flow-quality.test.ts`、`games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`、`games/beads/tests/menu-thumb-primitives.test.ts`（按需）、`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
    - **具体改法**：按 `spec.md §3.3`；金样只能由 `tests/ui-golden-capture.ts` 重抓，硬判据仅 `level-select`/`level-select-mid` 2 态变动，余 13 态零漂移。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/level-flow-quality.test.ts tests/difficulty.test.ts tests/powerups-account.test.ts tests/menu-thumb-primitives.test.ts tests/arcs.test.ts tests/save-schema.test.ts`
  - [x] SubTask 3.2: 新增 `games/beads/tests/level-content-quality.test.ts`（≤400L）
    - **目标文件**：`games/beads/tests/level-content-quality.test.ts`
    - **具体改法**：按 `spec.md §3.3` 锁定 4 条断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/level-content-quality.test.ts tests/levels.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [x] SubTask 3.3: 全量门禁自验
    - **目标文件**：无
    - **具体改法**：跑 `pnpm run verify`。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
