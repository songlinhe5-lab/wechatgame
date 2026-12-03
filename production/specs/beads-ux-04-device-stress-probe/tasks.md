# Tasks: TODO-UX-04 · 真机大倍率触控采样率与 ShellPerfProbe 压测仪表与取证规程

> 关联 Spec：`production/specs/beads-ux-04-device-stress-probe/spec.md` ｜ Task ID：`WXG-T-1163` ｜ Base Commit：`cfaf7758cf29a17c4705d370de124c5ab685ef36`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-ux-04-device-stress-probe/`：
1. 完整阅读 `production/specs/beads-ux-04-device-stress-probe/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-036` / `K-051` / `K-089` / `K-144` / `K-183` / `K-193` / `K-225` / `K-243` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁 Math.random()）；严禁触碰 `packages/framework/src/contracts/**`、`wechat.ts`、`.scene/.prefab/.meta`、两份金样/封箱夹具、并发单 `play-page.ts` 及工作区并发脏文件（`games/beads/package.json` 与两枚未跟踪 `.ts.meta`）。
4. 存量/环境红纪律（K-243）：跑全仓门禁若遇白名单外的存量/环境 FAIL，一律只记录回报，严禁顺手修改白名单外源码或删除资产。
5. 按 Task 1 → Task 2 → Task 3 → Task 4 顺序推进，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run ctx:build`、`pnpm run typecheck`、`pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check`、`pnpm run cocos:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 框架层 `InputManager` 新增零分配原生触控事件计数器
  - [x] SubTask 1.1: 在 `packages/framework/src/core/input/input-manager.ts` 增加 `moveEventCount` 只读 getter（`move` 命中主/副指递增 1，`reset()` 归零；不动 `InputSnapshot` 与 `contracts/`）
    - **目标文件**：`packages/framework/src/core/input/input-manager.ts`
    - **具体改法**：按 `spec.md §3.1` 新增 `_moveEventCount` 标量与 `get moveEventCount(): number`，在 `push` 的 `case 'move'` 命中 `_ownerId` 或 `_id2` 时自增 1，在 `reset()` 归 0。
    - **验证命令**：`pnpm run check:contracts && pnpm --filter @wxgame/framework exec vitest run tests/core/input-manager.test.ts`
  - [x] SubTask 1.2: 补齐 `packages/framework/tests/core/input-manager.test.ts` 覆盖 `spec.md §6` S1
    - **目标文件**：`packages/framework/tests/core/input-manager.test.ts`
    - **具体改法**：覆盖单帧 4 次同指 `move`、无主陌生 id `move` 忽略、双指捏合主/副指累计、`reset()` 归零及既有 `InputSnapshot` 零回归。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/input-manager.test.ts`

- [x] Task 2: `BeadsGame` / `ShellPerfProbe` / `BeadsShell` 补齐压测采集会话与 `__ux04` 调试柄
  - [x] SubTask 2.1: 在 `games/beads/src/game/beads-game.ts` 新增零分配只读 getter `get gliding(): boolean`
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：`get gliding(): boolean { return this._board.glideSpeed > 0; }`（紧邻 `get dragging()`）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 在 `games/beads/src/diagnostics/shell-perf-probe.ts` 扩展正交压测会话与单行抄录格式化函数
    - **目标文件**：`games/beads/src/diagnostics/shell-perf-probe.ts`
    - **具体改法**：
      - 严格保持既有 `sampleFrame` / `motionLine` / `applyToDebugState` / `DRAG_LINE_LINGER_FRAMES` 行为不变；
      - 按 `spec.md §3.3` 实现 `StressSampleInput`、`StressSummary`、`formatStressLine`、`startStress`、`sampleStressFrame`、`recordHaptic`（16 槽定长环形时间戳缓存，零分配计算 250ms 滑窗峰值 Hz）、`stopStress`、`lastStressSummary`、`stressActive`；
      - 妥善处理 0 帧、`frameMs <= 0`/`NaN`、超 600 帧与 `moveEventCount` 回退保护（绝不产生 `NaN`/`Infinity`/负 Hz）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/drag-window-probe.test.ts tests/beads-diagnostics-plugins.test.ts`
  - [x] SubTask 2.3: 在 `games/beads/src/game/beads-shell.ts` 接入压测采样、短震观测与 `globalThis.__ux04`（受 `debugAllowed` 门控）
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：
      - 按 `spec.md §3.4` 在 `init()`（仅 `this._debugAllowed`）挂载 `globalThis.__ux04`，`dispose()` 清理；
      - 在 `buildRenderModel`（`this.play.debugInfo && frameMs > 0`）仅读一次 `const snap = this.play.snapshot`，在 `probe.stressActive` 时调用 `sampleStressFrame`（用 `snap.gridLeft`、`snap.camZoom`、`snap.flightCount`、`this.play.dragging`、`this.play.gliding`、`(this._services?.input as { readonly moveEventCount?: number } | undefined)?.moveEventCount ?? 0`）；
      - 在既有 `haptic:trigger` 回调的 `vibrateOn` 派发支，仅当 `this.play.debugInfo && this._perfProbe?.stressActive` 时调用 `this._perfProbe.recordHaptic(this._clock())`（不改动任何震动派发逻辑）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/drag-window-probe.test.ts tests/beads-diagnostics-plugins.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [x] SubTask 2.4: 运行 `pnpm run framework:sync` 自动同步全部 5 份 Cocos 镜像并验证
    - **目标文件**：`spec.md §4` 列明的 5 份 Cocos 镜像（自动生成）
    - **具体改法**：运行 `pnpm run framework:sync`，⛔ 禁止手工修改镜像。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run cocos:check`

- [x] Task 3: 新增确定性模拟单测（覆盖 `spec.md §6` S2–S4）
  - [x] SubTask 3.1: 编写 `games/beads/tests/ux04-stress-probe.test.ts`
    - **目标文件**：`games/beads/tests/ux04-stress-probe.test.ts`
    - **具体改法**：覆盖 S2（大倍率 120Hz 触控 + 惯性滑行 + 32 槽飞行 + 高频短震 + 48ms 尖刺判定 + `formatStressLine` 单行格式 + `vibrateOn=false` 零短震计数）、S3（未启动/0 帧/700 帧超窗/非法 `frameMs`/`moveEventCount` 回退）、S4（`debugAllowed: false` 无 `__ux04`、`dispose()` 清理、`debugInfo: false` 零实例化）；⛔ 禁止 `Math.random()`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux04-stress-probe.test.ts tests/drag-window-probe.test.ts tests/beads-diagnostics-plugins.test.ts`

- [x] Task 4: 落盘真机压测执行规程与空白回填表并过全量门禁
  - [x] SubTask 4.1: 撰写 `production/qa/beads/ux04-device-stress-protocol.md`
    - **目标文件**：`production/qa/beads/ux04-device-stress-protocol.md`
    - **具体改法**：
      - 按 `spec.md §6` S5 写明设备矩阵（iOS + Android 微信小游戏真机）、构建/预览前置与解除条件、大倍率（`zoom ≥ 1.5` / `2.0`）三组标准压测场景（`S-GLIDE` 惯性急停、`S-FLIGHT` 32 槽飞行+惯性叠加、`S-HAPTIC` 高频短震+飞行叠加）；
      - 给出 `__ux04.start/stop/line` 操作法与微信真机免日志抄录指引、通过/预警/失败判据表（对齐 `judgeMotionJudder` 与 `render-perf-device-baseline.md §14`）；
      - 所有实测数据格严格留 `[待真机回填]`，并显式标注真机取证当前 `BLOCKED` 原因（无物理真机与上传私钥）；文件远低于 8,000 tokens（B 门零豁免）。
    - **验证命令**：`pnpm run ctx:build && pnpm run ctx:check`
  - [x] SubTask 4.2: 全量自验并勾选 `checklist.md`
    - **目标文件**：`production/specs/beads-ux-04-device-stress-probe/checklist.md`
    - **具体改法**：依次跑 `pnpm run typecheck`、`pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run framework:sync:check`、`pnpm run cocos:check`、`pnpm --filter @wxgame/framework exec vitest run`、`pnpm --filter @wxgame/beads exec vitest run` 与 `pnpm run verify`，核对白名单与并发脏文件未误加。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 当前无待修复项。
