# Tasks: Wave D1 · 快照网格脏标与相机单遍导航缓存

> 关联 Spec：`production/specs/beads-refactor-wave-d1-snapshot-nav-perf/spec.md` ｜ Task ID：`WXG-T-1396`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-d1-snapshot-nav-perf/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 所列权威来源与 `K-100`、`K-101`、`K-245`、`K-258`、`K-045`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复再继续。
3. 严守 `spec.md §4` 硬白名单（零新增 `.ts`、零 `.meta`、不碰 `beads-game.ts` 与 D2/D3 文件）与 L1–L5 红线（热路径零分配、禁 `Math.random()`、`projectPlayShard` 保持单行签名且行末 `{`）。
4. 按序完成 `## Tasks`，先跑改动前 `[N]` 基线或引用 `spec.md §1` 基线，完成后重跑 `bench-beads-phase0.mjs --json` 与 `pnpm run bench:beads:ux03 -- --json` 留证前后对比表，运行 `pnpm run framework:sync`、定向单测与 `pnpm run verify`，勾选 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: `BeadGrid` 写版本号与扁平索引读口
  - [ ] SubTask 1.1: 为 `BeadGrid` 添加 `_version`、`get version()`、`cellAt(flatIndex)`
    - **目标文件**：`games/beads/src/entities/grid.ts`
    - **具体改法**：构造期 `_version = 1`；仅在 `fill()`、`retrieve()`、`setBead()`（值真变）、`clearCell()` 实际改盘分支执行 `this._version++`；新增 `cellAt(flatIndex: number): GridCell | undefined { return this._cells[flatIndex]; }`；不动 `collectMisplacedGroup`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/board-camera.test.ts`

- [ ] Task 2: `projectPlayShard` 网格脏标缓存
  - [ ] SubTask 2.1: 按 `WeakMap<SnapshotPlay, GridCacheEntry>` 实现未脏跳过全盘拷贝
    - **目标文件**：`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **具体改法**：保持 `projectPlayShard` **单行签名且行末 `{`**；未脏时复用 `prev.emptyColorMask` 并跳过 `cellsNeeded` 循环；脏时用 `src.grid.cellAt(i)!` 更新 `s.cells[i]` 并原地覆写缓存槽；`s.emptyColorMask = emptyColorMask;` 保持在分支外无条件写出。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/ui-golden.test.ts`

- [ ] Task 3: `BoardCameraController` 单遍离屏箭头与导航脏键缓存
  - [ ] SubTask 3.1: 合并 `_refreshOffscreenArrow` 双遍扫描为单遍，保留空格优先于挡路豆语义
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：带内遇 `empty` 立即 `return`；带内遇 `blocker` 仅置 `blockerInBand = true`（严禁提前 `return`）；循环后优先指向 `empty`，其次在 `!blockerInBand` 时指向 `blocker`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts`
  - [ ] SubTask 3.2: 在 `refreshNavigation()` 增加 11 项标量脏键早退缓存
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：`grid.version === undefined` 或 `idleCount > 0` 视为脏；`!playing` 与 `resetForLevel()` 复位 `_navValid = false`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts`

- [ ] Task 4: 回归测试、镜像同步与性能前后对照
  - [ ] SubTask 4.1: 补齐 `grid.version`、快照缓存命中/失效、单遍箭头三态（含「带内挡路豆 + 屏外空格」）与 mock 兼容单测
    - **目标文件**：`games/beads/tests/snapshot-shards.test.ts`、`games/beads/tests/board-camera.test.ts`
    - **具体改法**：严禁削弱既有断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/board-camera.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 4.2: 同步 Cocos 镜像、跑基准前后对照与全仓门禁
    - **目标文件**：3 份 Cocos 镜像（由 `framework:sync` 自动生成）
    - **具体改法**：执行 `pnpm run framework:sync`；运行基准并确认 `idle.snapshot p50` 降 ≥ 50%、`cameraNav.snapshot p50` 降 ≥ 40%；将实测 JSON 关键行贴入交付报告。
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/bench-beads-phase0.mjs --json && pnpm run bench:beads:ux03 -- --json && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
