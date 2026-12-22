# Tasks: Wave B1 — 超长 `config/tuning` 四子文件分片拆分

> 关联 Spec：`production/specs/beads-refactor-wave-b1-tuning-split/spec.md` ｜ Task ID：`WXG-T-1372` ｜ Base Commit：`2cc1591f8e4d9e1bd1728442250d686d432ad17b`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-b1-tuning-split/`（WXG-T-1372）：
1. 完整阅读 `production/specs/beads-refactor-wave-b1-tuning-split/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §1.2/§8 B1 行，以及命中的 `K-045` / `K-224` / `K-255` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单与两个防坑红线：
   - ⚠️ `DIFFICULTY = Object.freeze(...)` 必须原样留在 `config/tuning/gameplay.ts` 本体内（`tests/difficulty.test.ts:140` 正则强断言）。
   - ⛔ 严禁触碰 `config/tuning.ts`、`games/beads/tests/**`、`games/beads/package.json`（K-045）或任何 `.meta`（新子片 `.meta` 留 `[R]`，K-255）。
4. 按序拆分 4 文件并保证每新片 ≤5,500 tok、零环、原 4 文件保薄重导出桶；跑通 `pnpm run framework:sync`、定向单测、`analyze-beads-arch.mjs --json` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 拆分 `menu.ts` 与 `motion.ts`
  - [x] SubTask 1.1: 将 `config/tuning/menu.ts` 拆为语义子片 `menu-*.ts`（每片 150–400L / ≤5.5k tok）
    - **目标文件**：`games/beads/src/config/tuning/menu.ts`、新增 `menu-*.ts`
    - **具体改法**：原文件改为薄 `export * from './menu-*.js'` 重导出桶；确保无循环依赖、无数值改动。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 将 `config/tuning/motion.ts` 拆为语义子片 `motion-*.ts`（每片 150–400L / ≤5.5k tok）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`、新增 `motion-*.ts`
    - **具体改法**：原文件改为薄 `export * from './motion-*.js'` 重导出桶；确保无循环依赖、无数值改动。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 拆分 `gameplay.ts` 与 `board.ts`
  - [x] SubTask 2.1: 将 `config/tuning/gameplay.ts` 拆为语义子片 `gameplay-*.ts`（保留 `DIFFICULTY` 本体）
    - **目标文件**：`games/beads/src/config/tuning/gameplay.ts`、新增 `gameplay-*.ts`
    - **具体改法**：**`DIFFICULTY = Object.freeze(...)` 必须留在 `gameplay.ts` 本体内**（满足 `difficulty.test.ts:140`），其余按语义拆出为 `gameplay-*.ts` 并在 `gameplay.ts` 薄重导出。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts`
  - [x] SubTask 2.2: 将 `config/tuning/board.ts` 拆为语义子片 `board-*.ts`（每片 150–400L / ≤5.5k tok）
    - **目标文件**：`games/beads/src/config/tuning/board.ts`、新增 `board-*.ts`
    - **具体改法**：原文件改为薄 `export * from './board-*.js'` 重导出桶；保持外部直引兼容。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync && pnpm run framework:sync:check`

- [x] Task 3: 全量校验与自验
  - [x] SubTask 3.1: 校验子片体量上限、零环、冻结值门禁、定向单测与 `verify`
    - **目标文件**：`production/specs/beads-refactor-wave-b1-tuning-split/checklist.md`
    - **具体改法**：断言新增 `{menu,motion,gameplay,board}-*.ts` 全部 `estTokens <= 5500` 且 `cycles.length === 0`；核对无越界文件与 `.meta` 变动，勾选 `checklist.md`。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); const bad=d.files.filter(f=>/^config\/tuning\/(menu|motion|gameplay|board)-.*\.ts$/.test(f.file)&&f.estTokens>5500); console.log('cycles:',d.cycles.length,'oversized:',bad); if(d.cycles.length!==0||bad.length>0) process.exit(1);" && pnpm run check:arch && pnpm run check:frozen-values && pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts tests/meta-menu-wall.test.ts tests/thumb-outline.test.ts tests/phase3-final-assembly.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（可并行编辑，统一校验前需两步均完成）
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
