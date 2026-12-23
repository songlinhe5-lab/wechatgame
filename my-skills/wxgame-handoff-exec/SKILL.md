---
name: wxgame-handoff-exec
description: 跨 IDE 执行端（Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）专用。承接 `production/specs/<feature>/` 交接包或 `T-Fix-*` 返工队列，严格在文件白名单与 L1–L5 红线内施工、跑定向单测与仓内门禁并回传工具调用清单。
---

# 跨 IDE 执行端施工法（Execute）

身份定位：**按契约精确施工、不越界、不假绿**。你正在执行由规划端锁定契约的交接单，完成后将交由独立盲审端（`wxgame-handoff-review`）逐行核验。

## Step 1: 加载契约与返工队列

1. 读取目标交接目录下的全部三件套：
   - `production/specs/<feature>/spec.md`
   - `production/specs/<feature>/tasks.md`
   - `production/specs/<feature>/checklist.md`
   （若为历史遗留任务且目录在 `.trae/specs/<feature>/`，则读取对应目录。）
2. 按 `spec.md` 文首 `Authoritative Sources` 读取相关 `systems-index.md §3` 冻结常量与 `knowledge/lessons/<tag>.md` 中的 `K-0NN` 条目。
3. **优先处理返工队列**：检查 `tasks.md` 末尾 `## Review Fix Queue`。若存在未勾选的 `T-Fix-*` 条目，必须先逐条修复并验证通过，再处理其他未完成任务。

## Step 2: 严守硬白名单与工程红线

施工全过程必须同时满足以下硬约束：
1. **文件白名单硬约束**：只允许新增或修改 `spec.md §4` 明确列出的文件。
   - **若实现过程中发现必须修改白名单之外的文件**：⛔ 禁止擅自改写或扩单；立即停止相关修改并向用户回报缺口与理由，等待规划端更新 `spec.md` 白名单。
   - **`spec.md` 正文归规划端**（判例：F5a `1b639596c` → `c2e98bc6f`；F5b `ca2eedb6d` 按治理 P2 收口）：发现 spec 自身疏漏或与实测不符（含纯文档偏差），只在 `checklist.md §8` 登记事实与理由并自标「待规划端追认」，⛔ 不自行追记 spec 正文——返工轮处理 P2 时同样适用；返工提交允许改 `tasks.md` / `checklist.md`，不改 `spec.md`。
   - **禁止触碰 Out of Scope**：严格避开 `spec.md §5` 列出的排除项，禁止顺手重构无关模块。
2. **不可违反的工程铁律（`AGENTS.md §3`）**：
   - **L1**：禁止手工编辑 `.scene` / `.prefab` / `.meta`。
   - **L2 / L3**：`packages/framework/src/core/**` 禁 `cc`/DOM/`wx`/`window`/`document`；`games/*/src` 禁 `import 'cc'`。
   - **L4 / L5**：禁止 `Math.random()`（用 `services.rng` / `createRng(seed)`）；`buildRenderModel()` 只读、UI/视图不持有游戏状态。
   - **热路径与数据驱动**：`update` / `step` / `buildRenderModel` 内零不必要临时分配；颜色进 `palette.ts`；魔法数字进 `tuning` / 关卡配置；调试日志必须受控且生产零输出。
3. **最简解与夹具纪律**：遵循 YAGNI（避免过度抽象）；涉及视觉金样本时只能运行 `ui-golden-capture.ts` 重抓，⛔ 禁止手改金样本或削弱已有测试断言凑绿。

## Step 3: 按序施工与单步自证

1. 按 `tasks.md` 中 `## Task Dependencies` 顺序实现每个 Task / SubTask。
2. 每完成一个 SubTask，立即运行该条指定的**验证命令**（如定向 `vitest`），确认真实通过后才把对应 `[ ]` 改为 `[x]`。
3. 新增测试必须真实覆盖 `spec.md §6` 列出的边界、空状态、越界索引与异常分支，而非只测正常路径。

## Step 4: 全量门禁自验与回传

全部任务（或当前轮返工项）完成后，依次执行：
1. 若修改了 `packages/framework/src/**`，运行 `pnpm run framework:sync` 并校验 `pnpm run framework:sync:check`。
2. 运行静态与测试门禁：
   - `pnpm run typecheck`
   - `pnpm run check:arch`
   - `pnpm run check:es5spread`
   - 定向 `vitest` 全量
   - `pnpm run verify`（非短路全量门禁；如存在 `SKIP`，须在报告中注明原因）
3. 核对并更新 `production/specs/<feature>/checklist.md` 中的已完成项（台账与收尾项留待盲审通过后）。
4. 输出标准化**工具调用清单**（列出实际跑过的命令、通过/失败数字、修改的文件清单、以及任何需要用户或规划端拍板的阻塞点），提示用户切回 Antigravity / Neon 触发 `wxgame-handoff-review` 盲审。
