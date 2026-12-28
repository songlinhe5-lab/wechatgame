# Tasks: 四道具 GPU 原生粒子与 Shader 爆发特效及 VfxLab 接入

> 关联 Spec：`production/specs/beads-powerup-gpu-vfx-burst/spec.md` ｜ Task ID：`WXG-T-1455`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-powerup-gpu-vfx-burst/`（前置确认 WXG-T-1454 已完成）：
1. 完整阅读 `production/specs/beads-powerup-gpu-vfx-burst/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、Cocos 相对导入无 `.js` 后缀、禁止裸 `wx.`、禁止 `Math.random()`、禁止 `cc_spriteTexture`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run cocos:check`、`pnpm run check:es5spread`、定向 vitest，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 扩展光效事件契约、方案 1 配色表与玩法层发射
  - [x] SubTask 1.1: 扩展 `vfx-events.ts`（`VfxPowerupKind` / `PowerupGpuPalette` / `resolvePowerupGpuPalette` / `fillPowerupVfxEvent` + 5 字段）
    - **目标文件**：`games/beads/src/config/vfx-events.ts`、`games/beads/src/systems/vfx-quality-governor.ts`
    - **具体改法**：按 `spec.md §3.1` 实现方案 1 锁定色板与复用填充工具；核对 `VfxQualityGovernor` 对 `powerup-sweep` 的 P1 抢占、T3–T0 降级、400ms 互斥与 `reduceMotion` 口径。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-quality-governor.test.ts`
  - [x] SubTask 1.2: 四道具生效同帧发射 `VFX_EVENT_BUS_TOPIC` 单向事件（零分配复用槽）
    - **目标文件**：`games/beads/src/game/beads-game/powerup/smart-exec.ts`、`games/beads/src/game/beads-game/powerup/hourglass-flow.ts`、`games/beads/src/game/beads-game/powerup-coordinator.ts`（按需）
    - **具体改法**：使用预分配 `VfxEmitEvent` 槽，在 `windowRestore` / `randomRestore` / `trayRestore` / `hourglass` 生效同帧经 `services.events` 发射 `kind: 'powerup-sweep'`（沙漏/扫豆刷/筛/熨贴按 `spec.md §3.2` 填参）；严守 `powerup-coordinator.ts` 棘轮不反弹。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync`

- [x] Task 2: Cocos GPU 四道具爆发切片、导演接入、宿主退让联动与 VfxLab
  - [x] SubTask 2.1: 新建 `powerup-gpu-fx.ts` 并接入 `vfx-director.ts`
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`、`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
    - **具体改法**：按 `spec.md §3.3` 复用 `vfx-common` 4 个既有 Shader 与导演预热定长池实现四道具爆发动画（零 `.js` 后缀、零裸 `wx.`、零 `Math.random()`、零 `cc_spriteTexture`、零局内 `instantiate`）；`vfx-director.ts` 增加 `get isReady(): boolean` 并在 `emit` 薄转发 `powerup-sweep`。
    - **验证命令**：`pnpm run cocos:check`
  - [x] SubTask 2.2: `BeadsBootstrap.ts` 最小订阅转发与 `VfxLabController` 四道具一键触发
    - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`、`games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
    - **具体改法**：`BeadsBootstrap` 订阅 `VFX_EVENT_BUS_TOPIC` 转发至导演并提供只读 `gpuPowerupVfxActive`（注：`renderPlayPage` 透传需扩白名单 `play-binding.ts` / `beads-shell.ts`，已在 checklist 登记待规划端追认）；`VfxLabController` 新增 `[熨贴片]` / `[抖豆筛]` / `[扫豆刷]` / `[定格沙漏]` 4 个按钮联动双主题与慢放/档位压测。
    - **验证命令**：`pnpm run cocos:check`

- [x] Task 3: 聚焦单测、静态门禁与镜像同步
  - [x] SubTask 3.1: 新增 `powerup-gpu-vfx-events.test.ts`（≤ 400L）
    - **目标文件**：`games/beads/tests/powerup-gpu-vfx-events.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 5 场景（方案 1 矩阵、零分配复用、四道具真链发射、T3–T0 与 400ms 互斥、`reduceMotion` 退化、Cocos 壳层静态规范门禁）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-events.test.ts tests/vfx-quality-governor.test.ts tests/vfx-gpu-foundation-static.test.ts`
  - [x] SubTask 3.2: 镜像同步与全静态门禁自验
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（脚本生成）
    - **具体改法**：确认零 `.js` 后缀违例、零新增裸 `wx.`、`powerup-gpu-fx.ts.meta` 标注 `[R]` 待 Cocos 编辑器签发。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check && pnpm run check:es5spread`

## Task Dependencies

- 本单强依赖 `WXG-T-1454` 与 `WXG-T-1452`
- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] T-Fix-01 [P0] 修复 `powerup-gpu-vfx-events.test.ts` TS2345 类型编译错误并同步规范 Bootstrap 回调签名
  - **目标文件**：`games/beads/tests/powerup-gpu-vfx-events.test.ts:41`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts:186`
  - **修改要求**：`EventBus<EventMap>.on(VFX_EVENT_BUS_TOPIC, ...)` 回调参数类型为 `unknown`，将 `tests/powerup-gpu-vfx-events.test.ts:41` 的 `(ev: VfxEmitEvent) => { emitted.push({ ...ev }); }` 改为 `(payload) => { emitted.push({ ...(payload as VfxEmitEvent) }); }`；同步将 `BeadsBootstrap.ts:186` 改为 `(payload: unknown) => { ... if (d && d.isReady) d.emit(payload as VfxEmitEvent); }`，消除 `pnpm run typecheck` 唯一报错。
  - **验证命令**：`pnpm run typecheck && pnpm run cocos:check`

- [x] T-Fix-02 [P1] 打通 `gpuPowerupVfxActive` 最终一跳退让透传与导演启动期提前预热（已获规划端追认扩白名单）
  - **目标文件**：`games/beads/src/ui/play-binding.ts`、`games/beads/src/view/view-model.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`、`games/beads/tests/powerup-gpu-vfx-events.test.ts`、`games/beads/cocos/assets/scripts/game/**`（经 `framework:sync` 同步）
  - **修改要求**：
    1. `play-binding.ts`：新增模块级常量 `const GPU_VFX_ACTIVE_OPTS: PlayPageRenderOptions = Object.freeze({ gpuPowerupVfxActive: true });`，将 `renderPlayPage(play, builder, gpuPowerupVfxActive = false)` 改为透传 `gpuPowerupVfxActive ? GPU_VFX_ACTIVE_OPTS : undefined` 给 `buildBeadsView`（热路径零分配）。
    2. `view-model.ts:70`：将 `if (replayMode)` 改为 `if (replayMode || options?.gpuPowerupVfxActive === true)` 透传 `options` 给 `drawPlayPage`（不得提前 `return`，保留 `drawConfetti`/`drawBanners`/`drawBuyConfirm`；默认 `options === undefined` 仍走 5 参调用保金样零漂移）。
    3. `beads-shell.ts`：`BeadsShellOptions` 新增 `readonly isGpuPowerupVfxActive?: () => boolean;`，`_bindPlayRoutes` 改为 `play: (b) => renderPlayPage(this.play, b, options.isGpuPowerupVfxActive?.() === true)`；⚠ 严守 `check:arch` 棘轮（当前 895L / 上限 895L & 15,031 tok），精简 1–2 行冗余注释确保 `beads-shell.ts` **0 新增违例**。
    4. `BeadsBootstrap.ts`：`createGame()` 传入 `isGpuPowerupVfxActive: () => this.gpuPowerupVfxActive`；在 `createPlugins` 的 `onInit(ctx)` 中主动调用一次 `self._ensureVfxDirector()` 提前预热（避免玩家每局首秀必落 2D 兜底），且在 `isReady === false` 时安全回退 2D。
    5. `tests/powerup-gpu-vfx-events.test.ts`：补充 1 条纯 Node 断言验证 `renderPlayPage(game, builder, true)` / `BeadsShell({ isGpuPowerupVfxActive: () => true })` 真正抑制 2D 道具爆发图元，而 `false` 时完整保留 2D 爆发图元（`Scenario 5` 闭环）。
    6. 运行 `pnpm run framework:sync` 同步 `cocos/assets/scripts/game/**` 镜像。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-events.test.ts tests/powerup-v2-aiming-and-smart-vfx.test.ts`（`check:arch` 中确认本单全部白名单文件含 `beads-shell.ts` 为 0 新增违例）

- [x] T-Fix-03 [P1] 修复 `trayRestore` 格号/像素坐标系混用 Bug 并补齐 Scenario 1 四道具全量真链单测
  - **目标文件**：`games/beads/src/game/beads-game/powerup/smart-exec.ts:276-288`、`games/beads/tests/powerup-gpu-vfx-events.test.ts:116-144`、`games/beads/cocos/assets/scripts/game/**`（经 `framework:sync` 同步）
  - **修改要求**：
    1. `smart-exec.ts:280-281` 当前把格行列号 `toCol/toRow`（`1..12`）写入 `toX/toY`，但 `powerup-gpu-fx.ts:184-185` 将非零 `toX/toY` 当作设计像素坐标（`0..750 × 0..1334`）映射，导致扫豆刷流光全部打向屏幕左上角。改为 `toX: 0, toY: 0`（保留 `anchorRow: toRow, anchorCol: toCol`，与 `windowRestore`/`randomRestore` 及 `spec.md §3.2` 对齐，由导演缺省落盘面中心或几何解析）。
    2. 在 `tests/powerup-gpu-vfx-events.test.ts` 的 Scenario 1 真链用例中补齐 `trayRestore`（构造托盘持珠 + 空格棋盘，触发 `trayRestore` 锚定施放），断言收到 1 次 `kind: 'powerup-sweep'`、`powerupKind === 'trayRestore'`、`durationMs === 560`、`beadCount > 0`、`toX === 0 && toY === 0`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-events.test.ts tests/powerup-v2-aiming-and-smart-vfx.test.ts`

- [x] T-Fix-04 [P2] 精简 `vfx-director.ts` 至 ≤ 480L 并为 `randomRestore` `radiusPx` 增加格/像素双单位护栏
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`、`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts:157`
  - **修改要求**：`vfx-director.ts` 当前 488L（未越 500L 硬红线但超出 `spec.md §2` 的 `≤ 480L` 8 行），压缩多余空行/短函数至 `≤ 480L`；`powerup-gpu-fx.ts:157` 将 `ev.radiusPx * 1.1` 改为支持格半径与像素半径双单位护栏（如 `const scaleBase = ev.radiusPx > 20 ? ev.radiusPx / 48 : ev.radiusPx * 1.1;`），防止后续传入设计像素时恒被钳死在 `6.0`。
  - **验证命令**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-director.ts && pnpm run cocos:check && pnpm run check:es5spread`
