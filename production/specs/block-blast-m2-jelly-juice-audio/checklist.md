# Checklist: Block Blast M2（果冻 Duangduang 弹簧物理、粒子飘字与 7+1 组离线 PCM 音效）

> 关联：`production/specs/block-blast-m2-jelly-juice-audio/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1512`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `src/core/**`、`systems-index.md §3`、`pnpm-lock.yaml`）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 24.2k tok < 60k）
- [x] 导出类、函数签名、8 组 clip ID 与曲线常量与 `spec.md §3` 一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无拖拽斜切惯性、无静息常驻呼吸、无外部音频文件）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [x] L4/L5：零 `Math.random()`、零 `setTimeout`；热路径 `update` / `buildRenderModel` 零不必要对象分配、零 `exportSave()`
- [x] 脏帧门控（K-102）：桌垫脉冲仅连消触发，衰减 `< 0.005` 归零，静息 `isAnimating() === false`
- [x] `SkinPainter` 独立 `(w, h)` 绘制生效，已消除旧 `Math.min(drawW, drawH)`
- [x] `findNearestMagneticPreview` 已改引 `MAGNET_SNAP_RADIUS_CELLS`

## 3. 测试覆盖与自动化门禁
- [x] 主包内新增外部音频资产 = 0 KB（`BLOCK_BLAST_AUDIO_VOICES` 全部 8 条无 `asset`/`assetFile`）
- [x] 2 份新增聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组场景（未削弱既有断言）
- [x] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [x] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [x] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [x] `pnpm run check:es5spread` 通过
- [x] `pnpm --filter @wxgame/block-blast test` 全绿（无跳过/假绿）
- [x] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1512` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1512` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证

## 5. 执行端备注（待规划端追认）

- 行数约束：`JuiceSystem.ts` 376L（≤420L）、`AudioController.ts` 115L（≤120L）、`m2-juice-physics-pool.test.ts` 261L（≤400L）、`m2-audio-voices-dispatch.test.ts` 206L（≤400L）。
- `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规；全仓既有 5 处 FAIL 全部位于 `games/beads/**`（`BeadsBootstrap.ts` L2-channel-leak 与 4 个 beads 源文件 R-7-size-ratchet），本次改动前已存在且不在白名单内，未触碰。
- 工作树存在执行前既有的 `pnpm-lock.yaml` 未提交改动，非本轮产生、未触碰。
- 新增行为补充（不改变契约）：`JuiceSystem` 额外导出 `onDragEnd()` 以在松手/落块时结束拎起悬停缩放；`onAllClear(boardRect)` 复用飘字池生成「太棒了」；`AudioController` 仅对 2+ 行多消与清盘预约 `light` 延迟补震。
- 未新增外部音频文件，主包音频资产增量 = 0 KB。

### 二次返工（T-Fix-01..04）执行端备注

- 行数更新：`m2-juice-physics-pool.test.ts` 340L（≤400L）、`m2-audio-voices-dispatch.test.ts` 341L（≤400L）；`JuiceSystem.ts` 376L（≤420L）、`AudioController.ts` 115L（≤120L）。
- API 命名对齐：T-Fix 文本中的 `this.styleId` → 实际字段 `this.theme.blockStyle`；`onLinesCleared` → 实际方法 `JuiceSystem.onClear(...)`；`getMatPulseEnergy()` → 实际 getter `matPulseEnergy`；T-Fix-02 要求的 `cancelPieceId = null` 已将字段类型由 `string = ''` 调整为 `string | null = null`。
- T-Fix-01：`updateDragState()` 改为凡 `preview.valid === true` 且 anchor 变化即播 `sfx_snap`（含磁吸命中的 `preview`），无效时复位 `snapActive = false`；单测用 `NodePlatform` 视口 750×1334 真实拖拽验证跨格触发/同格停驻（>55ms 节流窗）不重复/离场回同格再触发。
- T-Fix-02：新增 `cancelTrayIndex`，托盘绘制加 `hiddenByCancel`；`update()` 在 `!juice.cancelReturnActive` 时与 `startRun`/`restartRun`/`refreshTray`/`revive` 一致清理 `cancelTrayIndex/cancelPieceId`；单测以 `resolveSkinTheme().blockStyle.pieceColors[colorId]` 统计槽位矩形内方块色块数，验证回弹期间为 0、结束后恢复。
- T-Fix-03：`if (result.brokeRecord)` 移出消除分支；`result.allClear || result.brokeRecord` 当帧仅触发一次 `'medium'` 触感（否则按原 `clearHaptic`/`placeHaptic`）；单测用 `bestScore=500` + `score=500/runStartBestScore=500` 残局落 `dot_1x1` 验证 `sfx_new_record`、无 `sfx_clear`、score=501、`haptics === ['light','medium']` 与渲染文本「刷新纪录！」。
- T-Fix-04：`pulseEnergy` 注入改为 `Math.min(1, pulseEnergy + MAT_PULSE_IMPULSE)`；连续 5 次 2 行 `onClear` 后断言 `matPulseEnergy <= 1` 且最终 `=== 1`。
- 本轮 7 条收尾门禁均通过：`framework:sync`（block-blast 写入 0/未变 151）→ `sync --check` 一致 → `tsc -p games/block-blast/tsconfig.json --noEmit` PASS → `tsc -p tsconfig.harness.json --noEmit` PASS → `check-frozen-values --game=block-blast` STATUS OK → `check:es5spread` OK（480 文件）→ `pnpm --filter @wxgame/block-blast test` 5 文件 60/60 通过。
- 未触碰 `pnpm-lock.yaml`（既有 M）、`src/core/**`、`systems-index.md`、其他游戏目录与框架源码；未执行 commit / push。
