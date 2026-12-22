# Tasks: Wave B3 — `crash-snapshot-io.ts` 消除临时 `new BeadGrid` 与 Tray 直写

> 关联 Spec：`production/specs/beads-refactor-wave-b3-crash-snapshot-io/spec.md` ｜ Task ID：`WXG-T-1374` ｜ Base Commit：`2cc1591f8e4d9e1bd1728442250d686d432ad17b`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-b3-crash-snapshot-io/`（WXG-T-1374）：
1. 完整阅读 `production/specs/beads-refactor-wave-b3-crash-snapshot-io/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §4/§8 B3 行，以及命中的 `K-045` / `K-224` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：仅改 `entities/grid.ts`、`entities/tray.ts`、`crash-snapshot-io.ts`（+ 自动同步镜像）与 `tests/in-level-snapshot.test.ts`；⛔ 严禁触碰 `beads-game.ts`、`save-schema.ts`、`games/beads/package.json`（K-045）或任何 `.meta`。
4. 按序完成 `## Tasks`，跑通 `framework:sync`、定向单测与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [ ] Task 1: 在实体层下沉 `countFillableCells` 与 `Tray.restoreSlots`
  - [ ] SubTask 1.1: `entities/grid.ts` 新增零分配纯函数 `countFillableCells`
    - **目标文件**：`games/beads/src/entities/grid.ts`
    - **具体改法**：导出 `countFillableCells(pattern: readonly string[]): number`，与 `BeadGrid` 构造器口径完全一致（`ch !== 'x' && ch !== '.'`），空数组/空行返 `0`。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: `entities/tray.ts` 新增 `restoreSlots` 唯一写口
    - **目标文件**：`games/beads/src/entities/tray.ts`
    - **具体改法**：先 `while (this.capacity < slots.length && this.expand()) {}`，再覆盖 `0..this._slots.length - 1`，有效色号置 `'holding'`，其余/尾部残留槽/原 `'selected'` 一律复位 `'free' / 0`。
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 2: 改造 `crash-snapshot-io.ts` 并同步镜像
  - [ ] SubTask 2.1: 替换 2 处 `new BeadGrid` 与 Tray 直写循环
    - **目标文件**：`games/beads/src/game/beads-game/crash-snapshot-io.ts`
    - **具体改法**：L137/L146 改调 `countFillableCells` 并清理未用 `BeadGrid` import；L296–303 改调 `h.tray.restoreSlots(snapshot.traySlots);`。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] Task 3: 补测试断言与全量自验
  - [ ] SubTask 3.1: 扩展 `tests/in-level-snapshot.test.ts` 并跑门禁
    - **目标文件**：`games/beads/tests/in-level-snapshot.test.ts`、`production/specs/beads-refactor-wave-b3-crash-snapshot-io/checklist.md`
    - **具体改法**：补充 `countFillableCells` 等价性、`restoreSlots` 扩容/短快照清尾/清选中态/非法色号降级/超 48 槽不抛错、以及源码门禁（无 `new BeadGrid(` / `slot.state =` / `slot.colorIdx =`）；核对无越界文件后勾选 `checklist.md`。
    - **验证命令**：`pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/in-level-snapshot.test.ts tests/save-schema.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
