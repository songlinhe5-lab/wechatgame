# Tasks: <Feature Title>

> 关联 Spec：`production/specs/<feature>/spec.md` ｜ Task ID：`WXG-T-xxxx`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/<feature>/`：
1. 完整阅读 `production/specs/<feature>/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: <模块/能力 1>
  - [ ] SubTask 1.1: <原子步骤描述>
    - **目标文件**：`<path/to/file.ts>`
    - **具体改法**：<精确说明接口/逻辑/常量落点>
    - **验证命令**：`pnpm --filter @wxgame/<target> exec vitest run <test-file>`

- [ ] Task 2: <模块/能力 2>
  - [ ] SubTask 2.1: <原子步骤描述>
    - **目标文件**：`<path/to/file.ts>`
    - **具体改法**：<精确说明接口/逻辑/常量落点>
    - **验证命令**：`pnpm --filter @wxgame/<target> exec vitest run <test-file>`

- [ ] Task 3: 测试补齐与全量自验
  - [ ] SubTask 3.1: 覆盖 `spec.md §6` 正常路径、边界/空状态与异常场景测试
    - **目标文件**：`games/<game>/tests/<feature>.test.ts`
    - **具体改法**：<断言清单，禁止削弱既有断言>
    - **验证命令**：`pnpm --filter @wxgame/<target> exec vitest run`
  - [ ] SubTask 3.2: 若涉及 `packages/framework/src/**` 或视觉基线，同步镜像/按官方脚本重抓金样本（禁止手改）
    - **目标文件**：<如无则写「不适用」>
    - **具体改法**：`pnpm run framework:sync` / `ui-golden-capture.ts`
    - **验证命令**：`pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
