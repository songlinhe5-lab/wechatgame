# Tasks: Wave F6 · 切片目录扩编与体量棘轮收紧

> 关联 Spec：`production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/spec.md` ｜ Task ID：`WXG-T-1411`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`。确认 F1 / WXG-T-1410 已闭合后再开工。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：只改 `check-architecture.mjs` 与 `arch-baseline.json`；零改 `games/**` 业务源码与测试；扩编 8 个切片目录；42 条棘轮收到开工实测；`--selftest` 计数保持精确相等；不得宣称 beads 拆分候选清零；不得归档规划。白名单外存量/环境红只报不修（K-243）。开工前 `git fetch`（K-183）。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前立即核 `git diff --cached --stat`；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `pnpm run check:arch`、`pnpm run check:arch:selftest`、`pnpm run check:split-candidates` 与 `pnpm run verify`，更新 `checklist.md` §1–§4。
```

## Tasks

- [ ] Task 1: 确认 F1 闭合后复测切片边与棘轮现值
  - [ ] SubTask 1.1: 确认 `WXG-T-1410` 已闭合，`git fetch` 后记录开工 HEAD
    - **目标文件**：无（只读）
    - **具体改法**：若 F1 未闭合则停工。记录 `tuningBarrelFanIn.count` 应已 ≤ 40。
    - **验证命令**：`git rev-parse HEAD && node tools/scripts/analyze-beads-arch.mjs --json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['tuningBarrelFanIn']['count'])"`
  - [ ] SubTask 1.2: 复扫 8 个新目录的 runtime 同级边与反引宿主；重测 42 条棘轮的行数与 tok
    - **目标文件**：`production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/checklist.md`
    - **具体改法**：把复扫结果与 42 条实测值写入 checklist；发现反引宿主则停工。
    - **验证命令**：`pnpm run check:arch`

- [ ] Task 2: 扩编切片表并收紧棘轮
  - [ ] SubTask 2.1: 按 `spec.md §3.1` 追加 `BEADS_SLICE_DIRS` / `BEADS_SLICE_HOSTS`，嵌套前缀写在短前缀之前
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：9→17 目录；HOSTS 追加 8 条。不改隔离函数的既有放行规则。
    - **验证命令**：`pnpm run check:arch`
  - [ ] SubTask 2.2: 将 42 条 `fileRatchets` 写成 Task 1 实测值；保留 F1 写入的 `tuningBarrelMaxFanIn: 40`
    - **目标文件**：`tools/scripts/arch-baseline.json`
    - **具体改法**：只减不增；不改 `newFileLimits`；键集保持 42 且字典序。
    - **验证命令**：`pnpm run check:arch`

- [ ] Task 3: 同步 selftest 精确计数并补新目录用例
  - [ ] SubTask 3.1: 保持或精确更新 `7/10/42`（或 §3.2 后的新 sibling 计数）；新增新目录隔离用例
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：禁止把精确计数改成 `>`。`FAIL = 0`。
    - **验证命令**：`pnpm run check:arch:selftest`

- [ ] Task 4: 登记拆分候选并全量自验
  - [ ] SubTask 4.1: 跑 `check:split-candidates`，确认 beads 仍列出 `beads-game.ts`；跑 `pnpm run verify`
    - **目标文件**：`production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/checklist.md`
    - **具体改法**：验收记录写「beads 候选未清零，属本次拍板预期」；确认规划文件未被移动。
    - **验证命令**：`pnpm run check:split-candidates && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
