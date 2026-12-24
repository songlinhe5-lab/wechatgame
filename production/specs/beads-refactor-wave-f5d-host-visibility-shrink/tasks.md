# Tasks: Wave F5d · 收回对局宿主下划线外直面

> 关联 Spec：`production/specs/beads-refactor-wave-f5d-host-visibility-shrink/spec.md` ｜ Task ID：`WXG-T-1415`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f5d-host-visibility-shrink/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f5d-host-visibility-shrink/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`、`K-271`、`K-272`。`beads-game.ts` 按 spec 文首 `#region` 分段读，禁止一次整读 976L。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：61 个成员改 `protected`；基线 5 个名字保持公开；构造仍只留一处 `as unknown as`；22 处操作调用改吃保存下来的擦除句柄；测试只改访问方式、不削弱断言；禁止改成 `private` 或只加 `@internal`；禁手造或暂存 `.meta`。白名单外存量/环境红只报不修（K-243）。开工前先 `git fetch`（K-183）。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前立即核 `git diff --cached --stat`；发现他单文件先 `git restore --staged`；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [ ] Task 1: 复测可见性基线
  - [ ] SubTask 1.1: 按签发同口径重算宿主下划线成员；漂移则停工回报
    - **目标文件**：无（只读）
    - **具体改法**：无修饰符集合、显式 `public` 翻出 4 名、基线存量 5 名、宿主 `as unknown as` 处数、22 处 `this` 传参行号。签发锚：无修饰符 62、显式 public 4、保持公开 5、收回 61、擦除 1 处。
    - **验证命令**：`python3 -c "from pathlib import Path; t=Path('games/beads/src/game/beads-game.ts').read_text(); print(len(t.split(chr(10)))); print(t.count('this as unknown as'))"`
  - [ ] SubTask 1.2: 定点核对本单 33 个测试文件的直访点，写入 checklist
    - **目标文件**：`spec.md §4` 列出的测试（只读）
    - **具体改法**：记录每个文件仍直访的收回成员名，供 Task 3 对照。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/idle-hint.test.ts tests/progressive-ui-and-shell.test.ts`

- [ ] Task 2: 收回宿主可见性并改操作调用
  - [ ] SubTask 2.1: 把 §3.2 的 61 个成员改为 `protected`；5 个基线名字保持公开
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：只改可见性修饰符。禁止改名字、参数、返回类型、方法体语义。禁止改成 `private`。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 2.2: 保存构造期唯一擦除句柄，并把 22 处 `this` 传参改为该句柄
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：按 `spec.md §3.3`。允许新增一个 `private` 字段保存 `w`。禁止新增第二处 `as unknown as`。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 2.3: 仅当 typecheck 点名协调器或 wiring 仍把宿主当成 `BeadsGame` 实例时，才改被点名文件
    - **目标文件**：`spec.md §4` 允许的协调器 / wiring（默认零改）
    - **具体改法**：改完后在 checklist 登记文件与理由。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`

- [ ] Task 3: 测试改访问方式并补可见性守卫
  - [ ] SubTask 3.1: 白名单内 33 个测试文件改为 `as unknown as` 窄类型访问
    - **目标文件**：`spec.md §4` 列出的 33 个测试
    - **具体改法**：只改访问方式。断言条数与期望值不变。已收窄的读点可保持。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/idle-hint.test.ts tests/progressive-ui-and-shell.test.ts tests/flow-combo-score-and-tray-fix.test.ts tests/helpers.ts`
  - [ ] SubTask 3.2: 新增可见性测试，锁住外部不能直访已收回成员
    - **目标文件**：`games/beads/tests/beads-game-host-visibility.test.ts`
    - **具体改法**：按 `spec.md §3.4.3`。单文件 ≤400L。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-game-host-visibility.test.ts && pnpm run typecheck`

- [ ] Task 4: 引用锚、棘轮、镜像与全量自验
  - [ ] SubTask 4.1: 若 TS6133 集合变化，按 `K-272` 重算 `__f5aWiringAnchor`
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：按 `spec.md §3.5`。锚内只许 `private` 未用成员。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 4.2: 宿主仍 `< 1000L`；把棘轮收到完工实测
    - **目标文件**：`tools/scripts/arch-baseline.json`
    - **具体改法**：只改 `game/beads-game.ts` 这一键。禁止放宽其他键。
    - **验证命令**：`python3 -c "from pathlib import Path; t=Path('games/beads/src/game/beads-game.ts').read_text(); n=len(t.split(chr(10))); print(n); assert n<1000" && pnpm run check:arch && pnpm run check:arch:selftest`
  - [ ] SubTask 4.3: 镜像同步与全量门禁
    - **目标文件**：本单改动对应的 Cocos 镜像 `.ts`（不含 `.meta`）
    - **具体改法**：`pnpm run framework:sync` 后 `framework:sync:check`；再跑 `pnpm run verify`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
