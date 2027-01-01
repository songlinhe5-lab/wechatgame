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

- [ ] Task 1: 表现曲线配置、7+1 组 BD-51 离线 PCM 配方与 `AudioController`
  - [ ] SubTask 1.1: 新增 `juice-tuning.ts` 与 `audio-voices.ts`
    - **目标文件**：`games/block-blast/src/config/juice-tuning.ts`、`games/block-blast/src/config/audio-voices.ts`
    - **具体改法**：按 `spec.md §3.1` 与 `§3.2` 导出全部纯表现层参数与 8 组离线 PCM 配方（零 `assetFile` / 零外部音频文件）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 1.2: 新增 `AudioController.ts`
    - **目标文件**：`games/block-blast/src/juice/AudioController.ts`
    - **具体改法**：按 `spec.md §3.3` 实现五声音阶静态 `rate × style.audioRateMul` 变调、多消同帧叠加 `sfx_clear_overtone`、`sfx_snap` 节流、以及纯 `update(dt)` 驱动的定长 2 槽延迟补震器（≤120 行，禁 `setTimeout`）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [ ] Task 2: 全对象池 `JuiceSystem.ts` 与 `SkinPainter.ts` 扩展
  - [ ] SubTask 2.1: 新增 `JuiceSystem.ts`（全定长预分配对象池）
    - **目标文件**：`games/block-blast/src/juice/JuiceSystem.ts`
    - **具体改法**：按 `spec.md §3.4` 实现 64 格面积守恒欠阻尼弹簧 + 4 邻格延迟传导、3 槽错峰入场、48 粒子池、8 飘字池、24 彩屑池、取消弹回、顿帧/微震/波纹/扫光、连消桌垫脉冲（`< 0.005` 归零停帧）与 `reducedMotion` 门控（≤420 行，热路径零分配、零 `Math.random()`）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 2.2: 扩展 `SkinPainter.ts` 支持独立 `(w, h)` 与桌垫脉冲
    - **目标文件**：`games/block-blast/src/view/SkinPainter.ts`
    - **具体改法**：按 `spec.md §3.5` 新增 `drawStyledBlockCellRect`（圆角/底影/顶光/微几何按 `Math.min(w, h)` 限幅），`drawStyledBlockCell` 薄转发；`drawMatCorners` 增加可选 `pulseEnergy = 0`
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [ ] Task 3: `BlockBlastGame` 7 阶段视听震动接线与收口
  - [ ] SubTask 3.1: 接入 `audioVoices`、`JuiceSystem`、`AudioController` 并收口 `MAGNET_SNAP_RADIUS_CELLS`
    - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`、`games/block-blast/src/index.ts`
    - **具体改法**：按 `spec.md §3.6` 暴露 `readonly audioVoices = BLOCK_BLAST_AUDIO_VOICES`、替换旧 `popAnim`/`clearFlash`、使用 `drawStyledBlockCellRect` 渲染落块、补拖拽投影与悬停放大/拎起弹动、满行微颤、新增 `setReducedMotion()`、魔数 `0.72` 改引 `MAGNET_SNAP_RADIUS_CELLS`，并从 `index.ts` 导出新增模块
    - **验证命令**：`pnpm --filter @wxgame/block-blast test`

- [ ] Task 4: 聚焦单测、Cocos 镜像同步与门禁自验
  - [ ] SubTask 4.1: 新增 2 份聚焦单测（各 ≤ 400L）
    - **目标文件**：`games/block-blast/tests/m2-juice-physics-pool.test.ts`、`games/block-blast/tests/m2-audio-voices-dispatch.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 6 组正常/边界/异常场景（弹簧守恒、邻格延迟、48 粒子硬上限、顿帧微震、脉冲归零停帧、8 组配方零 `assetFile`、五声音阶/同帧双播/节流、纯 `update(dt)` 延迟补震、静音拦截、`reducedMotion` 与越界安全）
    - **验证命令**：`pnpm --filter @wxgame/block-blast test`
  - [ ] SubTask 4.2: 同步 Cocos 镜像并跑通全套门禁
    - **目标文件**：`games/block-blast/cocos/assets/scripts/game/**`（由脚本生成）
    - **具体改法**：执行 `pnpm run framework:sync` 并逐项验证
    - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm run check:es5spread && pnpm --filter @wxgame/block-blast test`

## Task Dependencies

- Task 2 可与 Task 1 并行推进
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
