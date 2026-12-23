# Tasks: Wave F5a · `game/beads-game.ts` 构造装配体迁出 `wiring/` 装配器

> 关联 Spec：`production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/spec.md` ｜ Task ID：`WXG-T-1408`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`、`K-183`、`K-243`。分段读 `beads-game.ts`：L1–235、L680–1616，禁止整读。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；每个装配器自声明窄接口；构造函数内只允许一处新增 `this as unknown as BeadsGameWiring`；既有 `_emit` 的 `as unknown as` 原样保留；装配器只返回对象、不写宿主字段；`this._x = new X(...)` 留构造函数；装配器零互引、零反引 `beads-game.js`、直连 tuning 子件、禁新增 view runtime 边、禁手造或暂存 `.meta`。静态门字符串不得迁入装配器。禁触碰 `board-camera-controller.ts`（F4c）与 `beads-shell*`（F5b）。白名单外存量/环境红只报不修（K-243）。抽取前先 `git fetch` 对远端（K-183）。
4. ⚠️ 本批 4 包并行共享同一工作树（K-045）：只用 `git add <精确文件>`，**提交前立即核 `git diff --cached --stat`**，发现他单文件先 `git restore --staged` 再提交；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表。本单不追求宿主退出拆分候选。
```

## Tasks

- [x] Task 1: 拆出 7 个装配器并瘦身构造函数
  - [x] SubTask 1.1: 新建前 3 个依赖对象装配器
    - **目标文件**：`games/beads/src/game/beads-game/wiring/rank-snapshot-wiring.ts`、`core-systems-wiring.ts`、`input-powerup-crash-wiring.ts`
    - **具体改法**：按 spec §3.1 原区间搬迁；各文件自声明窄 `XxxWiringTarget`；`self.`/`this.` 改为 `t.`；只返回对象。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建后 4 个协调器宿主面装配器
    - **目标文件**：`wiring/flow-panels-hosts.ts`、`board-step-hosts.ts`、`boot-state-hosts.ts`、`lifecycle-progression-hosts.ts`
    - **具体改法**：按 spec §3.1 原区间搬迁宿主面字面量；超限则再细分并登记。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 瘦身 `beads-game.ts` 构造函数至 ≤120L，宿主 ≤2,120L / ≤35,000 tok
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：保留 L681–685 字段赋值；构造内一处 `const w = this as unknown as BeadsGameWiring`；按原顺序调用装配器并保留全部 `new Xxx` 赋值；补模块地图；`pnpm run framework:sync`。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 跑定向 10 套件与 `pnpm run verify`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/checklist.md`
    - **具体改法**：记录宿主/构造/7 装配器实测行数与 tok；提交前核 `git diff --cached --stat`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/save-identity-boot.test.ts tests/bead-style-settings.test.ts tests/game-view-decoupling.test.ts tests/snapshot-shards.test.ts tests/skin-system.test.ts tests/in-level-snapshot.test.ts tests/board-tap-router.test.ts tests/flow-hint-ui.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1、1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
