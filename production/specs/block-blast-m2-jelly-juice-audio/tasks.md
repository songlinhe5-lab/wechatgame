# Tasks: Block Blast M2（果冻 Duangduang 弹簧物理、粒子飘字与 7+1 组离线 PCM 音效）

> 关联 Spec：`production/specs/block-blast-m2-jelly-juice-audio/spec.md` ｜ Task ID：`WXG-T-1512`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 在 `/Users/stephenhe/Development/wechatgame-block-blast` 执行任务 `production/specs/block-blast-m2-jelly-juice-audio/`：
1. 完整阅读 `production/specs/block-blast-m2-jelly-juice-audio/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-012 / K-052 / K-102 / K-110` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette.ts` / `config/skins/**`、禁止 `Math.random()` 与 `setTimeout`）；不得触碰 `src/core/**`、`systems-index.md §3`、`pnpm-lock.yaml` 与 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm --filter @wxgame/block-blast test`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 表现曲线配置、7+1 组 BD-51 离线 PCM 配方与 `AudioController`
  - [x] SubTask 1.1: 新增 `juice-tuning.ts` 与 `audio-voices.ts`
    - **目标文件**：`games/block-blast/src/config/juice-tuning.ts`、`games/block-blast/src/config/audio-voices.ts`
    - **具体改法**：按 `spec.md §3.1` 与 `§3.2` 导出全部纯表现层参数与 8 组离线 PCM 配方（零 `assetFile` / 零外部音频文件）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [x] SubTask 1.2: 新增 `AudioController.ts`
    - **目标文件**：`games/block-blast/src/juice/AudioController.ts`
    - **具体改法**：按 `spec.md §3.3` 实现五声音阶静态 `rate × style.audioRateMul` 变调、多消同帧叠加 `sfx_clear_overtone`、`sfx_snap` 节流、以及纯 `update(dt)` 驱动的定长 2 槽延迟补震器（≤120 行，禁 `setTimeout`）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [x] Task 2: 全对象池 `JuiceSystem.ts` 与 `SkinPainter.ts` 扩展
  - [x] SubTask 2.1: 新增 `JuiceSystem.ts`（全定长预分配对象池）
    - **目标文件**：`games/block-blast/src/juice/JuiceSystem.ts`
    - **具体改法**：按 `spec.md §3.4` 实现 64 格面积守恒欠阻尼弹簧 + 4 邻格延迟传导、3 槽错峰入场、48 粒子池、8 飘字池、24 彩屑池、取消弹回、顿帧/微震/波纹/扫光、连消桌垫脉冲（`< 0.005` 归零停帧）与 `reducedMotion` 门控（≤420 行，热路径零分配、零 `Math.random()`）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [x] SubTask 2.2: 扩展 `SkinPainter.ts` 支持独立 `(w, h)` 与桌垫脉冲
    - **目标文件**：`games/block-blast/src/view/SkinPainter.ts`
    - **具体改法**：按 `spec.md §3.5` 新增 `drawStyledBlockCellRect`（圆角/底影/顶光/微几何按 `Math.min(w, h)` 限幅），`drawStyledBlockCell` 薄转发；`drawMatCorners` 增加可选 `pulseEnergy = 0`
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [x] Task 3: `BlockBlastGame` 7 阶段视听震动接线与收口
  - [x] SubTask 3.1: 接入 `audioVoices`、`JuiceSystem`、`AudioController` 并收口 `MAGNET_SNAP_RADIUS_CELLS`
    - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`、`games/block-blast/src/index.ts`
    - **具体改法**：按 `spec.md §3.6` 暴露 `readonly audioVoices = BLOCK_BLAST_AUDIO_VOICES`、替换旧 `popAnim`/`clearFlash`、使用 `drawStyledBlockCellRect` 渲染落块、补拖拽投影与悬停放大/拎起弹动、满行微颤、新增 `setReducedMotion()`、魔数 `0.72` 改引 `MAGNET_SNAP_RADIUS_CELLS`，并从 `index.ts` 导出新增模块
    - **验证命令**：`pnpm --filter @wxgame/block-blast test`

- [x] Task 4: 聚焦单测、Cocos 镜像同步与门禁自验
  - [x] SubTask 4.1: 新增 2 份聚焦单测（各 ≤ 400L）
    - **目标文件**：`games/block-blast/tests/m2-juice-physics-pool.test.ts`、`games/block-blast/tests/m2-audio-voices-dispatch.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 6 组正常/边界/异常场景（弹簧守恒、邻格延迟、48 粒子硬上限、顿帧微震、脉冲归零停帧、8 组配方零 `assetFile`、五声音阶/同帧双播/节流、纯 `update(dt)` 延迟补震、静音拦截、`reducedMotion` 与越界安全）
    - **验证命令**：`pnpm --filter @wxgame/block-blast test`
  - [x] SubTask 4.2: 同步 Cocos 镜像并跑通全套门禁
    - **目标文件**：`games/block-blast/cocos/assets/scripts/game/**`（由脚本生成）
    - **具体改法**：执行 `pnpm run framework:sync` 并逐项验证
    - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm run check:es5spread && pnpm --filter @wxgame/block-blast test`

## Task Dependencies

- Task 2 可与 Task 1 并行推进
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P1] 修复常规有效格悬停不触发 `sfx_snap` 的逻辑缺陷**
  - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`（L1357–L1375）、`games/block-blast/tests/m2-audio-voices-dispatch.test.ts`（同步 Cocos 镜像）
  - **具体修改要求**：
    1. 当前 `updateDragState()` 仅在 `if (snapped)` 分支内调用 `this.audioCtrl.playSnap(...)`，而 `snapped` 只在 `core.preview()` 失败后走磁吸兜底 `findNearestMagneticPreview()` 时才非空，导致玩家正常在棋盘合法格间滑动拖拽时 `sfx_snap` 全程静音。
    2. 改为：凡 `preview.valid === true` 时，只要 `!this.snapActive || preview.anchorRow !== this.snapRow || preview.anchorCol !== this.snapCol`，即更新 `this.snapActive = true; this.snapRow = preview.anchorRow; this.snapCol = preview.anchorCol;` 并调用 `this.audioCtrl.playSnap(this.styleId)`；当 `!preview.valid` 时复位 `this.snapActive = false`。
    3. 在 `m2-audio-voices-dispatch.test.ts` 补单测：验证直接合法落格悬停并跨格移动时会触发 `sfx_snap`，同格停驻不重复播放，滑出合法区后再回到同格可再次触发。
  - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm --filter @wxgame/block-blast test`

- [x] **T-Fix-02 [P1] 修复无效落子回弹期间手牌槽位出现「双影重影」的渲染 Bug**
  - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`（L825–L875、L1277–L1292）、`games/block-blast/tests/m2-juice-physics-pool.test.ts`（同步 Cocos 镜像）
  - **具体修改要求**：
    1. 当前无效落子后 `this.activeDrag` 立即置 `null`，导致托盘槽位 `hiddenByDrag` 变为 `false` 并立刻静态绘出该方块，同时 `this.juice.cancelReturnActive` 又在空中再绘出一个回弹方块，120ms 内出现双影；且回弹结束后 `this.cancelPieceId` 未清理。
    2. 新增私有字段 `private cancelTrayIndex = -1;`：在触发 `this.juice.onCancelReturn(...)` 时记录 `this.cancelTrayIndex = drag.trayIndex`；在 `update()` 中当 `!this.juice.cancelReturnActive` 以及 `startRun` / `refreshTray` / `revive` 时重置 `this.cancelTrayIndex = -1; this.cancelPieceId = null;`。
    3. 托盘绘制循环中增加 `const hiddenByCancel = this.juice.cancelReturnActive && this.cancelTrayIndex === i;`，仅在 `!hiddenByDrag && !hiddenByCancel` 时绘制静态托盘方块。
    4. 补单测验证无效落子回弹期间（`0 < t < 120ms`），该手牌不会同时出现在静态槽位与回弹飞行层，回弹结束后正常恢复槽位显示。
  - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm --filter @wxgame/block-blast test`

- [x] **T-Fix-03 [P1] 修复无消除破纪录漏播彩带/扫光/音效及 `allClear`/`brokeRecord` 中等震动契约缺口**
  - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`（L1306–L1333）、`games/block-blast/tests/m2-audio-voices-dispatch.test.ts`（同步 Cocos 镜像）
  - **具体修改要求**：
    1. 当前 `if (result.brokeRecord)` 误嵌套在 `if (result.clearedCells.length > 0)` 内部，导致纯落子加分突破 `runStartBestScore` 时完全漏掉 `juice.onNewRecord(...)`、`audioCtrl.playNewRecord(style)` 与震动反馈。
    2. 将 `if (result.brokeRecord)` 移出 `if (result.clearedCells.length > 0)` 块外，确保任何落子只要 `result.brokeRecord === true` 必触发破纪录动效与 `sfx_new_record`。
    3. 对齐 `mvp-prd.md §4.2` 阶段 7：落子结果若命中 `result.allClear || result.brokeRecord`，当帧触感升级为 `this.services?.haptic?.('medium')`（与常规落子/消除触感合并去重，避免同帧双震）。
    4. 补单测验证「非消除落子直接破纪录」时 `sfx_new_record` 被播放、`getRecordSweepProgress() >= 0`、`particles.length > 0` 且触发 `'medium'` haptic。
  - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm --filter @wxgame/block-blast test`

- [x] **T-Fix-04 [P1] 为 `JuiceSystem` 的 `matPulseEnergy` 补齐 `1.0` 上限封顶**
  - **目标文件**：`games/block-blast/src/juice/JuiceSystem.ts`（L138）、`games/block-blast/tests/m2-juice-physics-pool.test.ts`（同步 Cocos 镜像）
  - **具体修改要求**：
    1. 对齐 `spec.md §3.4`（"向 `matPulseEnergy` 注入 `+0.45` 封顶 `1.0`"），将 `this.pulseEnergy += MAT_PULSE_IMPULSE;` 改为 `this.pulseEnergy = Math.min(1, this.pulseEnergy + MAT_PULSE_IMPULSE);`，防止连续高连击叠加导致底垫四角光晕 alpha > 1 过曝。
    2. 在 `m2-juice-physics-pool.test.ts` 补充连续多次触发 `onLinesCleared(>=2)` 后 `getMatPulseEnergy() <= 1` 的硬断言。
  - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && ./node_modules/.bin/tsc -p tsconfig.harness.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm run check:es5spread && pnpm --filter @wxgame/block-blast test`
