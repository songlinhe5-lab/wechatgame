# Tasks: Wave F5c · `game/beads-game.ts` 状态容器化收到千行内

> 关联 Spec：`production/specs/beads-refactor-wave-f5c-beads-game-container-thin/spec.md` ｜ Task ID：`WXG-T-1413`（收编 `WXG-T-1412`）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f5c-beads-game-container-thin/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f5c-beads-game-container-thin/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`。`beads-game.ts` 按 spec 文首 `#region` 分段读，禁止一次整读 2,125L。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：公共签名只许改成转发；字段袋必须拆出宿主；新文件只许平铺在已保护的 `game/beads-game/`；禁止改 `flow-modifiers.ts` / `bead-outline.ts` / `dialog-shell.ts`；禁止放宽棘轮；禁手造或暂存 `.meta`。白名单外存量/环境红只报不修（K-243）。开工前先 `git fetch`（K-183）。可与 `WXG-T-1414` 并行；后闭合一方须重跑 `framework:sync:check`。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前立即核 `git diff --cached --stat`；发现他单文件先 `git restore --staged`；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 复测宿主基线并锁定静态门
  - [x] SubTask 1.1: 按官方口径复测宿主行数/tok 与各 `#region` 体量；漂移则停工回报
    - **目标文件**：无（只读）
    - **具体改法**：`python3` 计 `split('\n').length`；tok 走 `context-tokens.mjs`。签发锚：2,125L / 33,017 tok。
    - **验证命令**：`python3 -c "from pathlib import Path; t=Path('games/beads/src/game/beads-game.ts').read_text(); print(len(t.split(chr(10))))"`
  - [x] SubTask 1.2: 定点核对 `spec.md §3.4` 静态门现行硬句仍在宿主
    - **目标文件**：`games/beads/tests/save-schema.test.ts` 等 §3.4 所列测试（只读）
    - **具体改法**：记录每条硬句行号，写入 checklist。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/save-identity-boot.test.ts tests/game-view-decoupling.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts`

- [x] Task 2: 拆出状态容器
  - [x] SubTask 2.1: 新增至少两份 `run-state-*.ts`，迁出字段袋；每份 ≤500L / ≤7,500 tok
    - **目标文件**：`games/beads/src/game/beads-game/run-state-play.ts`、`run-state-progress.ts`（必要时 `run-state-session.ts`）
    - **具体改法**：按 `spec.md §3.2`；零 sibling runtime 互引；零反引宿主；直连 tuning 叶子。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`
  - [x] SubTask 2.2: 宿主改为持有容器；协调器/wiring 经既有窄接口继续读写
    - **目标文件**：`games/beads/src/game/beads-game.ts`、必要时 `wiring/*.ts` 与既有协调器
    - **具体改法**：公共签名不变；构造仍只留一处 `as unknown as BeadsGameWiring`。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: 迁出剩余方法体并保留公共转发
  - [x] SubTask 3.1: 把仍留在宿主的方法体迁入既有协调器或同目录新操作文件
    - **目标文件**：`games/beads/src/game/beads-game.ts` 与 §4 允许的协调器/新文件
    - **具体改法**：并入后不得突破该协调器当前棘轮；超限则新建操作文件。静态门字符串优先留宿主。
    - **验证命令**：`pnpm run check:arch`
  - [x] SubTask 3.2: 宿主公共 API 改为转发；官方行数 `< 1000`（实测 976L）
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：保留 `createBeadsGame`、`BeadsPalette` type 导入、构造唯一擦除。
    - **验证命令**：`python3 -c "from pathlib import Path; t=Path('games/beads/src/game/beads-game.ts').read_text(); n=len(t.split(chr(10))); print(n); assert n<1000"`

- [x] Task 4: 静态门、引用锚、棘轮
  - [x] SubTask 4.1: 静态门字符串若迁出宿主，只改 §4 列出的测试路径/锚点，不削弱断言（六件套字符串全留宿主，测试零改）
    - **目标文件**：`spec.md §4` 列出的测试
    - **具体改法**：按 `spec.md §3.4`。能留宿主则零改测试。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/save-identity-boot.test.ts tests/game-view-decoupling.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts tests/vfx-theme-and-tray-skins.test.ts`
  - [x] SubTask 4.2: 收编 `WXG-T-1412`，重算并裁剪或删除 `__f5aWiringAnchor`（238→80 条，TS6133 回升法实测）
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：按 `spec.md §3.5`；逐名回声明面核 `private`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 4.3: 收紧 `fileRatchets["game/beads-game.ts"]` 到完工实测（976L / 20,183 tok；键集 42 不变）
    - **目标文件**：`tools/scripts/arch-baseline.json`
    - **具体改法**：只改这一键的 `maxLines`/`maxTokens` 为实测；禁止放宽；默认不增删键。
    - **验证命令**：`pnpm run check:arch && pnpm run check:arch:selftest`

- [x] Task 5: 镜像同步与全量自验
  - [x] SubTask 5.1: `pnpm run framework:sync` 后 `framework:sync:check`；若 `WXG-T-1414` 已改其三文件，再跑一遍 check（写入 4 镜像，check ✓）
    - **目标文件**：本单改动对应的 Cocos 镜像 `.ts`（不含 `.meta`）
    - **具体改法**：官方脚本同步，禁止手改镜像。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`
  - [x] SubTask 5.2: 全量门禁（verify 28/28 PASS；check:split-candidates 已不再列 beads-game.ts）
    - **目标文件**：不适用
    - **具体改法**：`pnpm run verify`；`check:split-candidates` 中 beads 不应再列出 `beads-game.ts`。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
