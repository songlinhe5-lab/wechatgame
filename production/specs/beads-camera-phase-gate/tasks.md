# Tasks: 相机与盘面触摸的跨相位门禁修复

> 关联 Spec：`production/specs/beads-camera-phase-gate/spec.md` ｜ Task ID：`WXG-T-1156` ｜ Base Commit：`8585c59ff18c80800713f74bc31532714e81e89c`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-camera-phase-gate/`（WXG-T-1156，跨相位门禁缺陷修复）：
1. 完整阅读 `production/specs/beads-camera-phase-gate/spec.md`、`tasks.md`、`checklist.md`，以及 Spec 列出的权威来源（重点 `input-control.md` 第 124 行与 §2.3）和 `K-038` / `K-089` / `K-036` / `K-053` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：只改 `board-camera-controller.ts` 的四处（新增 `_cancelGesture` + `boardHeld` / `sliderHeld` / `releaseTap` 相位门）、新增 `tests/camera-phase-gate.test.ts`、补述 `input-control.md`；Cocos 镜像只能由 `pnpm run framework:sync` 产出。⛔ 改 `tests/board-camera.test.ts`（WXG-T-1155 正在该文件施工）、`input-router.ts`、`beads-game.ts`、框架代码、`.scene/.prefab/.meta`、`systems-index.md §3`；⛔ `Math.random()`。工作区里 `games/beads/package.json` 的未提交改动不属于本单，⛔ 不得 add。
4. 先写测试并确认在 Base Commit 代码上变红（TDD），再改源码转绿；不得为转绿削弱断言。
5. 按依赖顺序完成 Task 1 → 4，每项跑通验证命令再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 先写失败测试（TDD 红）
  - [x] SubTask 1.1: 新建测试文件与本地 helper
    - **目标文件**：`games/beads/tests/camera-phase-gate.test.ts`
    - **具体改法**：在本文件内自建 `gframe` / `gscreen` / `cameraOf` / `gestureOf`（与 `board-camera.test.ts` 同形，⛔ 从该文件 import 或改它）；夹具用 `simpleTestLevel({ cols: 22, rows: 17, time: LEVEL_TIME_MIN, pattern: … })`（同 `bigTestLevel` 写法）；私有读取沿用 `(game as unknown as { _board })` 判例。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts`
  - [x] SubTask 1.2: 写 spec §6 P1–P5，确认在 Base Commit 源码上 P1–P5 均为红
    - **目标文件**：同上
    - **具体改法**：P3 按下点取 `pausePanelLayout('normal')` 中 `id === 'resume'` 的矩形中心，并先断言该点在 `PUZZLE_BAND` 内（前置条件）；P4 取 `failPanelLayout(当前复活可用性)` 中 `id === 'retry'` 的矩形中心，用 `burnToRemaining(h, 0)` 推到 `'game-over'` 后原地抬手；P5 按下点取缩放滑杆轨道（经控制器 `zoomHit(...) === 'track'` 的点）。每条附正向对照腿。把五条在旧代码上的红色输出摘要记入回传报告。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts`（期望：P1–P5 红）

- [x] Task 2: 修源码（转绿）
  - [x] SubTask 2.1: 新增 `_cancelGesture()` 与三处相位门
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：严格按 `spec.md §3`：`_cancelGesture` 只清字段、零分配，⛔ 调 `endGesture`；`boardHeld` 的相位门必须是**第一条语句**（先于 `!snap.isDown` 早退）；`sliderHeld` 非 PLAYING 清 `_zoomSliderDrag` 并返回 false；`releaseTap` 提交条件加 `this._host.playing`。每处加一行 `[WXG-T-1156]` 注释说明“非 PLAYING 相机旁路（input-control 第 124 行）”。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts`（期望：P1–P5 绿）
  - [x] SubTask 2.2: 补 P6–P7 并全绿
    - **目标文件**：`games/beads/tests/camera-phase-gate.test.ts`
    - **具体改法**：P6 走暂停面板「继续」真链回 PLAYING 后重新拖动 / 捏合；P7 断言非 PLAYING 新起触摸与 gliding 跨相位行为与旧代码一致。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts tests/board-camera.test.ts tests/flow-audit-regressions.test.ts`

- [x] Task 3: GDD 补述与镜像
  - [x] SubTask 3.1: `input-control.md` 补述
    - **目标文件**：`games/beads/design/gdd/input-control.md`
    - **具体改法**：第 124 行条目末尾补一句：“**进行中触摸跨相位（v2.18，WXG-T-1156）**：PLAYING 中开始的盘面捏合 / 拖动 / 按住、滑杆拖拽，在相位离开 PLAYING 的首帧即取消（不滑行），之后同一触摸的移动与抬起均不生效，抬起不提交任何点击。”；版本头 v2.16 → **v2.18**；修订表追加 v2.18 行（注明：正文已引用 v2.17 = WXG-T-1151 但修订表未登记，本行顺带记一笔，不补写 v2.17 正文）。按 K-053 只追加、⛔ 删改旧口径。
    - **验证命令**：`pnpm run check:links && node tools/scripts/check-ide-links.mjs`
  - [x] SubTask 3.2: 同步 Cocos 镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`（由脚本产出）
    - **具体改法**：`pnpm run framework:sync`（若沙箱拦截 cocos 目录读写，需提升权限运行，⛔ 手改镜像、⛔ 提交空文件；提交前 `cmp` 源码与镜像一致）
    - **验证命令**：`pnpm run framework:sync:check`

- [x] Task 4: 全量自验
  - [x] SubTask 4.1: 门禁与回归（2026-12-03 实测：beads 全量 2081 passed / 7 skipped / 0 failed，失败集与 Base 逐条一致零新增；typecheck / check:arch / check:frozen-values / check:links / check:tasks 通过；`check:es5spread` 与 `verify` 中 `check:assets` 为**存量红**——两行 spread 在 Base Commit 即存在、孤儿图标与本单零相关，白名单外不修，详见 checklist §3 注记与回传报告）
    - **目标文件**：不适用
    - **具体改法**：beads 全量 vitest 若有失败，须与 Base Commit 失败集逐条对比，证明零新增；`ui-golden` 不应漂移（本单不改渲染）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（必须先见红）
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
