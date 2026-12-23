# Tasks: Wave D2 · 选珠剥皮序与批量落子热点去分配/降阶

> 关联 Spec：`production/specs/beads-refactor-wave-d2-ops-hotspot-perf/spec.md` ｜ Task ID：`WXG-T-1397`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-d2-ops-hotspot-perf/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 所列权威来源与 `K-055`、`K-067`、`K-258`、`K-045`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复再继续。
3. 严守 `spec.md §4` 硬白名单（零新增 `.ts`、零 `.meta`、不碰 `entities/grid.ts` 与 D1/D3 文件）与 L1–L5 红线（零行为变化、scratch 用 `try/finally` 清理、禁 `Math.random()`）。
4. 按序完成 `## Tasks`，重跑 `bench-beads-phase0.mjs --json` 与 `pnpm run bench:beads:ux03 -- --json`，核对 `attempts`/`ok` 六项计数与基线逐项一致并附前后对比表；运行 `pnpm run framework:sync`、定向单测与 `pnpm run verify`，勾选 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: `planConsumeOrder` 紧凑 scratch 与邻接表重构
  - [x] SubTask 1.1: 用按需扩容模块级 scratch 与紧凑邻接表重写 `planConsumeOrder` 内部实现
    - **目标文件**：`games/beads/src/systems/consume-order.ts`
    - **具体改法**：先保留原版参考断言覆盖，再改造为 `cellToLocal` + `0..n-1` 紧凑索引 + `adjDeg`/`adjList` + 扁平 `DR`/`DC`；`try ... finally` 仅清理 `memberCellIdx[0..n-1]` 对应 `cellToLocal` 槽与 `memberCells[0..n-1]`；每步 Tarjan 只清 `0..n-1`；`precedes` 与 `fl === 0` 兜底严格按 `memberCellIdx`（原始格索引）升序，确保逐颗 100% 等价。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/consume-order.test.ts tests/flight-fx.test.ts`

- [x] Task 2: `planGroupFill` 与 `selectBoardBead` 去分配
  - [x] SubTask 2.1: `planGroupFill` 改用模块级 `DR`/`DC`、`visitStamp` 与 `bfsQueue` FIFO
    - **目标文件**：`games/beads/src/systems/placement.ts`
    - **具体改法**：消除 `Set`、`DELTAS` 嵌套数组与分层 `frontier`/`next` 数组；守卫 `stampCounter >= 0x7fffffff` 与空盘/越界源格。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/place-combo.test.ts tests/board-tap-router.test.ts`
  - [x] SubTask 2.2: `selectBoardBead` 消除 `cells.some(...)` 闭包分配
    - **目标文件**：`games/beads/src/game/beads-game/board-interaction-coordinator.ts`
    - **具体改法**：L276 改零分配 `for` 循环，不改任何其他逻辑与事件。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/consume-order.test.ts tests/board-tap-router.test.ts`

- [x] Task 3: 边界测试、镜像同步与性能前后对照
  - [x] SubTask 3.1: 补充大块/交替/重复/断联与 `planGroupFill` 零串扰断言
    - **目标文件**：`games/beads/tests/consume-order.test.ts`、`games/beads/tests/place-combo.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部边界场景，验证零串扰与输出逐颗一致；禁削弱既有断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/consume-order.test.ts tests/place-combo.test.ts tests/flight-fx.test.ts tests/board-tap-router.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像、跑基准前后对照与全仓门禁
    - **目标文件**：3 份 Cocos 镜像（由 `framework:sync` 自动生成）
    - **具体改法**：确认 `L00016`/`L00029` `highFreqOps.frame.p95` 与 `maxOpMs` 均降 ≥ 30%，且 `attempts`/`ok` 逐项一致。
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/bench-beads-phase0.mjs --json && pnpm run bench:beads:ux03 -- --json && pnpm run verify`

## Task Dependencies

- Task 3 depends on Task 1, Task 2

## 性能前后对照（`[N]` Node 端 · `[R]` 真机/开发者工具留白）

`bench-beads-phase0.mjs --json`（warmup=20 frames=120，单位 ms；同机同 `commit 930b3aa30`）：

| 盘 | `highFreqOps.frame.p95` 前 → 后 | 降幅 | `maxOpMs` 前 → 后 | 降幅 | `attempts` 六项 | `ok` 六项 |
|---|---|---:|---|---:|---|---|
| L00016（32×32） | 2.806 → 1.497 | −46.6% | 6.340 → 2.906 | −54.2% | 229/22/44/26/2/33（一致） | 229/22/44/21/2/1（一致） |
| L00029（48×48） | 1.679 → 0.820 | −51.2% | 4.743 → 2.231 | −53.0% | 234/28/55/33/2/33（一致） | 234/28/55/29/2/1（一致） |

`pnpm run bench:beads:ux03 -- --json`（warmup=30 frames=120，`logic.p50` ms）：

| 盘 | C0 | C1 | C2a | C2b | C3 | C4 |
|---|---|---|---|---|---|---|
| L00016 前 | .005 | .003 | .045 | .048 | .044 | .045 |
| L00016 后 | .012 | .003 | .032 | .039 | .032 | .030 |
| L00029 前 | .002 | .002 | .068 | .072 | .071 | .070 |
| L00029 后 | .002 | .005 | .016 | .015 | .038 | .016 |

`[R]` 真机读数：留白（环境无真机与上传凭据）。

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
