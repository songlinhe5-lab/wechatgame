# Tasks: Beads AV-01 过关 3 段式「烫熨融合成型」收尾演出

> 关联 Spec：`production/specs/beads-av-01-ironing-finale/spec.md` ｜ Task ID：`WXG-T-1164`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-av-01-ironing-finale/`：
1. 完整阅读 `production/specs/beads-av-01-ironing-finale/{spec,tasks,checklist}.md` 及 Spec 中列出的权威来源与 `K-046/K-052/K-082/K-110/K-114/K-167/K-190/K-243` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope` 及工作区既有脏文件（`games/beads/package.json` 与 4 个 `.meta`）。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、官方 `ui-golden-capture.ts` 重抓 `clear` 帧、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 设计文档先行对齐（`ux-spec.md` 与 `assets-spec.md`）
  - [x] SubTask 1.1: 更新 `games/beads/design/ux/ux-spec.md` §5 过关庆祝时序行
    - **目标文件**：`games/beads/design/ux/ux-spec.md`
    - **具体改法**：将过关庆祝行更新为 3 段式 `1400ms` 烫熨融合成型（0–300ms 复位全景、300–1050ms 助烫纸扫光与无缝融合、1050–1400ms 轻抬定型与星屑；300ms 起可点击快进），D1（`reduceMotion`）注明 `400ms` 静态暖光晕与平滑去缝且随时可跳过；音频标注暂复用既有合成声位（`TODO-AV-02` 替换真采样）。
    - **验证命令**：`pnpm run check:frozen-values`
  - [x] SubTask 1.2: 更新 `games/beads/design/art/specs/assets-spec.md` §1.6.4 `vfx_complete_wave` 指针注
    - **目标文件**：`games/beads/design/art/specs/assets-spec.md`
    - **具体改法**：在 §1.6.4 补充 `WXG-T-1164`（`TODO-AV-01`）双端零新贴图/零 Shader 烫熨融合升级口径（复用 `holeless` mask + `BEAD_CELL → BEAD_PITCH + TILE_BLEED*2` 平滑闭合 + 助烫纸扫光）。
    - **验证命令**：`pnpm run ctx:check`

- [x] Task 2: 动效常量与纯包络数学（`tuning/motion.ts`、`scene-vfx.ts`）
  - [x] SubTask 2.1: 新增 `IRON_*` 常量并更新 `CLEAR_PANEL_DELAY_MS`
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`（如需显式导出再核 `games/beads/src/config/tuning.ts`）
    - **具体改法**：按 `spec.md §3.1` 新增 `IRON_FINALE_MS = 1400`、`IRON_STAGE1_MS = 300`、`IRON_STAGE2_START_MS = IRON_STAGE1_MS`、`IRON_STAGE2_END_MS = 1050`、`IRON_STAGE3_START_MS = IRON_STAGE2_END_MS`、`IRON_STAGE3_END_MS = IRON_FINALE_MS`、`IRON_CELL_FUSE_MS = 120`、`IRON_SKIP_UNLOCK_MS = IRON_STAGE1_MS`、`IRON_REDUCE_MOTION_MS = 400`、`IRON_LIFT_PEAK_SCALE = 1.04`、`IRON_PAPER_BASE_ALPHA = 0.22`、`IRON_PAPER_EDGE_ALPHA = 0.55`、`IRON_SPARKLE_COUNT = 8`、`IRON_STEAM_AUDIO_RATE = 0.65`；保持 `WAVE_MS = 800` 不变；改 `CLEAR_PANEL_DELAY_MS = IRON_FINALE_MS`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tuning.test.ts`
  - [x] SubTask 2.2: 在 `scene-vfx.ts` 新增 `IronFinaleState`、`ironFinaleEnvelope`、`ironCellFuseProgress`
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`
    - **具体改法**：按 `spec.md §3.2` 实现纯函数与零分配 `out` 槽全字段覆写；保留既有 `waveEnvelope` / `waveWindowMs` 供单色提示与旧纯函数测试使用。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts`

- [x] Task 3: 相机复位、状态机、快照分片与蒙版时机
  - [x] SubTask 3.1: `BeadsSnapshot` 新增 `ironFused` 并登记至 `FX_SHARD_FIELDS`
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`
    - **具体改法**：按 `spec.md §3.3` 添加 `ironFused: boolean`（初值 `false`）并登记 `'ironFused'` 进 `FX_SHARD_FIELDS`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts`
  - [x] SubTask 3.2: 扩展 `BoardCameraController` 全景复位补间 `'finale'`
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：按 `spec.md §3.4` 扩展 `CameraTweenKind` 含 `'finale'`，实现 `tweenToFit(durationMs)` 与 `snapFinale()`，并在 `_advanceFocus` 允许 `'finale'` 在非 playing 相位推进。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-glide-panorama-fixes.test.ts`
  - [x] SubTask 3.3: 升级 `FeedbackFx` 烫熨时序、音震触发点与快进接口
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`
    - **具体改法**：按 `spec.md §3.5` 扩展 `FeedbackFxHost` 回调，支持正常 `1400ms` / `reduceMotion` `400ms` 时钟、`onWaveBegin`/`onIronSteam`/`onIronDing` 单次触发、`ironFused` 状态、300ms 后（或 D1 下立即）`canSkipWave()`/`skipWave()`、清理复位及快照投影。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts`
  - [x] SubTask 3.4: `BeadsGame`、`PhaseRouteBinder` 与 `BeadsShell` 串联
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/ui/phase-route-binder.ts`、`games/beads/src/game/beads-shell.ts`
    - **具体改法**：按 `spec.md §3.5–3.6` 绑定 `FeedbackFxHost` 回调、进 `level-clear` 清选区并统一 `startWave()`、在 `_routeTap` `level-clear` 实现快进拦截与防穿透、在 `syncPhase` 增加 `clearPanelVisible` 门控避免演出期压上 `clear:scrim`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/phase-route-binder.test.ts tests/beads-shell.test.ts`

- [x] Task 4: 双端烫熨融合渲染实现（`play-page.ts`）
  - [x] SubTask 4.1: 实现静态零漂移门、逐格融合、助烫纸扫光与星屑
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：按 `spec.md §3.7` 在格循环外预分配 `ironState`，于 `snap.waveProgress > 0 || snap.ironFused` 分支完成双臂融合（`holeless` + `hideHole` + `drawInset → 0` + `size → gridPitch + TILE_BLEED * 2` + `boardScale`）、既有 `palette` 暖白助烫纸扫光及黄金角星屑；静态默认帧零分支变化、零新增图元。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-style-seal.test.ts`

- [ ] Task 5: 专项单测、回归对齐、镜像同步与官方金样重抓
  - [x] SubTask 5.1: 新增 `iron-finale.test.ts` 并同步 `scene-vfx.test.ts` / `confetti.test.ts`
    - **目标文件**：`games/beads/tests/iron-finale.test.ts`、`games/beads/tests/scene-vfx.test.ts`、`games/beads/tests/confetti.test.ts`
    - **具体改法**：在 `iron-finale.test.ts` 完整覆盖 `spec.md §6` S1–S4（含 Vector 与 Tint-Blit 双臂断言、`PhaseRouteBinder` 无提前 scrim、300ms 快进防穿透、400ms D1、1×1/48×48 边界、`bead-style-seal` 零漂移及 `COLOR_WAVE_*` 不变）；更新 `scene-vfx.test.ts` 与 `confetti.test.ts` 中绑定旧 `WAVE_MS = 800` / D1 直开面板的断言至新契约。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/scene-vfx.test.ts tests/confetti.test.ts tests/audio-dispatch.test.ts`
  - [x] SubTask 5.2: 同步 Cocos 镜像、官方重抓金样本并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`、`games/beads/tests/__fixtures__/ui-golden.json`
    - **具体改法**：运行 `pnpm run framework:sync`；使用官方 `ui-golden-capture` 脚本重抓并确认仅 `clear` 帧随 fused 盘底更新、其余 10 帧零漂移（禁止手改 JSON）；运行 `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm run verify`。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2, Task 3
- Task 5 depends on Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0] 清除白名单外文件改动并迁移测试**：`games/beads/tests/beads-shell.test.ts`（`+67/-2`）不在 `spec.md §4` 硬白名单内，且未经请求修改。用 `git checkout 31bb03c3 -- games/beads/tests/beads-shell.test.ts` 还原该文件，并将其新增的 `clearPanelVisible` / `PhaseRouteBinder` 相关过关面板延迟显示测试迁移至白名单文件 `games/beads/tests/iron-finale.test.ts`。
- [x] `T-Fix-02` **[P1] 修复金样本悬空锚 `capturedFrom`**：`games/beads/tests/__fixtures__/ui-golden.json`（第 7 行 `"capturedFrom": "0caa9220 · 工作树（WXG-T-298）"`）指向 rebase 前的悬空提交 `0caa9220`。完成 `T-Fix-01` 与 `T-Fix-03` 后，使用官方 `ui-golden-capture` 重新抓取并落盘 `games/beads/tests/__fixtures__/ui-golden.json`，确保 `capturedFrom` 锚定真实可达提交，且仅 `clear` 场景更新、其余 10 场景逐字节零漂移。
- [x] `T-Fix-03` **[P2] 收口热路径分配、斜扫注释与 tint-blit 尺寸断言**：
  1. `games/beads/src/view/play-page.ts:866`：将 `drawGrid()` 内每次调用新建的 `ironState` 对象字面量提取为模块级预分配复用 scratch（类似 `ironStarPts`），消除 `ironOn === false` 与逐帧热路径堆分配。
  2. `games/beads/src/view/play-page.ts:1421`：将注释 `"从左下扫到右上"` 修正为与 `u = x - y`（Y-up 下 `min(x - y)` 到 `max(x - y)`，即左上到右下）一致的描述。
  3. 同步运行 `pnpm run framework:sync` 更新 Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/play-page.ts`。
  4. `games/beads/tests/iron-finale.test.ts:384-408`：在 Cocos tint-blit 臂用例中补充断言融合后盘面珠格 `blit.w`、`blit.h` 均等于 `snap.gridPitch + TILE_BLEED * 2`。
