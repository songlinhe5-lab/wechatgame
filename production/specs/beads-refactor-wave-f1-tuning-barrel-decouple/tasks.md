# Tasks: Wave F1 · `config/tuning.ts` barrel 去耦与扇入棘轮

> 关联 Spec：`production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/spec.md` ｜ Task ID：`WXG-T-1410`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`。140 个 importer 只读 barrel import 行；`beads-game.ts` 只读 L1–90；禁止整读宿主全文。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；符号落到声明它的 tuning 叶子文件；`beads-game.ts` 必须退出 barrel；官方扇入 `tuningBarrelFanIn.count ≤ 40`；禁止放宽 `fileRatchets`；禁止改 `BEADS_SLICE_*`；禁手造或暂存 `.meta`。白名单外存量/环境红只报不修（K-243）。开工前先 `git fetch` 对远端（K-183）。本单必须先于 F6 闭合。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前立即核 `git diff --cached --stat`；发现他单文件先 `git restore --staged`；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:arch:selftest`、`pnpm run framework:sync:check` 与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 复测官方扇入并建立符号→叶子文件映射
  - [x] SubTask 1.1: 跑官方分析，确认 importer 名单与签发 140 一致；漂移则停工
    - **目标文件**：无（只读）
    - **具体改法**：`node tools/scripts/analyze-beads-arch.mjs --json`，核对 `tuningBarrelFanIn.count === 140` 与 `spec.md §4` 名单。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['tuningBarrelFanIn']['count'], d['tuningBarrelFanIn']['runtimeCount'])"`
  - [x] SubTask 1.2: 为每个待改写 importer 建立「符号 → 声明叶子文件」表，写入 checklist
    - **目标文件**：`production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/checklist.md`
    - **具体改法**：只读 tuning 子文件 export；多处导出则停工。
    - **验证命令**：无（人工表）

- [x] Task 2: 改写 src importer，宿主必须退出 barrel
  - [x] SubTask 2.1: 按 `spec.md §3.2` 改写 importer，优先保证 `beads-game.ts` L71/L73 退出 barrel
    - **目标文件**：`spec.md §4` 列出的 140 个 `games/beads/src/**` importer
    - **具体改法**：只改 import 行；不改逻辑/数值/符号名。直连会破棘轮的文件可留在 ≤40 名额并登记。
    - **验证命令**：`pnpm run typecheck && node tools/scripts/analyze-beads-arch.mjs --json | python3 -c "import json,sys; d=json.load(sys.stdin); c=d['tuningBarrelFanIn']['count']; print(c); raise SystemExit(0 if c<=40 else 1)"`
  - [x] SubTask 2.2: `pnpm run framework:sync` 同步镜像 `.ts`，不暂存 `.meta`
    - **目标文件**：对应 Cocos 镜像 `.ts`
    - **具体改法**：只跑官方 sync，禁止手改镜像。
    - **验证命令**：`pnpm run framework:sync:check`

- [x] Task 3: 接入扇入棘轮与 selftest
  - [x] SubTask 3.1: `arch-baseline.json` 新增 `tuningBarrelMaxFanIn: 40`；`check-architecture.mjs` 新增计数纯函数、生产 FAIL 与 ≥3 条 selftest
    - **目标文件**：`tools/scripts/arch-baseline.json`、`tools/scripts/check-architecture.mjs`
    - **具体改法**：计数口径对齐 `analyze-beads-arch.mjs`；保持 `7/10/42` 精确断言；新增 `tuningBarrelMaxFanIn !== 40` 精确断言。
    - **验证命令**：`pnpm run check:arch && pnpm run check:arch:selftest`

- [x] Task 4: 全量门禁自验
  - [x] SubTask 4.1: 运行 `pnpm run verify`，确认 **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**，更新 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/checklist.md`
    - **具体改法**：核对暂存面仅含白名单（`K-045`）。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
