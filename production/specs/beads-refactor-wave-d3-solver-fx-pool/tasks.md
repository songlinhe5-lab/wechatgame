# Tasks: Wave D3 · 解环器队列定长池零分配改造

> 关联 Spec：`production/specs/beads-refactor-wave-d3-solver-fx-pool/spec.md` ｜ Task ID：`WXG-T-1398`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-d3-solver-fx-pool/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 所列权威来源与 `K-249`、`K-258`、`K-045`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复再继续。
3. 严守 `spec.md §4` 硬白名单（零新增 `.ts`、零 `.meta`、不碰 `beads-game.ts` / `powerup-coordinator.ts` 与 D1/D2 文件）与 L1–L5 红线（`arm()` 内零 `new Array` / 零对象字面量分配，禁 `Math.random()`）。
4. 按序完成 `## Tasks`，跑通 `pnpm run framework:sync`、定向单测、`pnpm run bench:beads:ux03 -- --json` 与 `pnpm run verify`，勾选 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: `SolverFxController` 定长池原地复用改造
  - [x] SubTask 1.1: 将 `_queue` 替换为构造期预分配 `_slot` + `_active` 标志
    - **目标文件**：`games/beads/src/game/beads-game/solver-fx-queue.ts`
    - **具体改法**：5 个数组构造期一次性 `.fill(-1)`；`arm()` 清上轮 `cellRows/Cols[n..prevCount-1]` 与 `landRows/Cols/Steps[0..prevLandCount-1]` 残留后原地覆写并置 `_active = true`；`arm([])` 早退不改状态；`reset()` / 非 `playing` / 完成仅置 `_active = false`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts tests/powerup-upgrade-and-flow-aura.test.ts`

- [x] Task 2: 池复用与残留清零单测补齐
  - [x] SubTask 2.1: 新增引用复用、满→短残留清理与 `arm([])` 守卫断言
    - **目标文件**：`games/beads/tests/solver-vfx.test.ts`
    - **具体改法**：断言连续 `arm()` 复用同一 `SolverFxQueue` 与 5 数组引用（`toBe`），满容量 + `recordSolverLand` 后短 `arm()` 尾槽与 `land*` 全归 `-1`，`arm([])` 不破坏既有 `_active`/`_slot`。禁削弱既有断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/ui-golden.test.ts`

- [x] Task 3: 镜像同步与全仓自验
  - [x] SubTask 3.1: 同步 Cocos 镜像、跑 `bench:beads:ux03` 与全仓门禁
    - 实测：`framework:sync` 写入 2（本单 `solver-fx-queue.ts` 镜像 + 并发会话 D1 的 `entities/grid.ts` 镜像）、未变 368；`framework:sync:check` 复跑通过。
    - 实测：`bench:beads:ux03 -- --json`（warmup=30 frames=120）L00016/C4 view p50=0.212ms logic p50=0.039ms；L00029/C4 view p50=0.377ms logic p50=0.017ms；SYN-32/C4 view p50=0.424ms；SYN-48/C4 view p50=0.488ms。
    - 实测：`verify` 复跑 27 PASS / 1 WARN（`check:split-candidates` 观察项）/ 0 FAIL / 0 SKIP；本单定向 3 文件 68/68 全绿。
    - **目标文件**：`games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts`（`framework:sync` 自动同步）
    - **具体改法**：确认零 `new Array` 残留在 `arm()` 内并记录基准数据。
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run bench:beads:ux03 -- --json && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
