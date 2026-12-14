# Tasks: 阶段 2 感官升级包 C——4 条手作真采样与三道具专属演出

> 关联 Spec：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/spec.md` ｜ Task ID：`WXG-T-1290`（收编 `WXG-T-1279` `TODO-J3-2` + `WXG-T-1281` `TODO-J4-2`）

---

## 执行端启动指令（直接复制粘贴给 Trae / Qoder / Cursor / CodeBuddy）

```text
请严格遵循 `my-skills/wxgame-handoff-exec/SKILL.md` 执行跨 IDE 交接任务包：
- Spec：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/spec.md`
- Tasks：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/tasks.md`
- Checklist：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/checklist.md`

强制纪律：
1. 开工前先核对 `git status` 与当前分支（`develop`，基线 `7a6dec6826e38b0c977b42892d93186955e8bedc`，前置包 B `WXG-T-1286` 已合入），并读完上述三件套。
2. 严守 `spec.md §4` 文件变更白名单与 `§5 Out of Scope`：零改动 `packages/framework/**`、零改动 `beads-game-types.ts`/`sprint.ts`、零新增 `games/beads/src/**/*.ts`、零触碰 `.scene/.prefab/.meta` 与 `cocos/settings/**`、零改动既有 22 条 `sfx-raw/*.mp3` 与金样本/封箱期望值、零碰 `ctx/savings-baseline.json`；若遇本地存量/环境红，按 K-243 只报不修。
3. 音源策略已由用户拍板 Q2=A：已授权调 ElevenLabs（`gen-sfx-cloud.mjs --id sfx_tray_land,sfx_powerup_iron,sfx_powerup_sieve,sfx_powerup_brush`）生成 4 条新采样并经 `gen-sfx.mjs --raw-lowpass --kbps 32` 烧入；同时必须补齐 4 条确定性 DSP 配方过 S8 门。若执行端无外网/API 失败，允许用 22.05kHz DSP 落盘兜底保 S9 通过并在交付中显式标红 `[R/音频待补采]`。
4. 严守 L1–L5、热路径零分配（零对象展开过 `check:es5spread`、零 `Math.random()`、零裸 hex）、K-052（不改解环器 200+80ms 玩法提交时序）、K-190（§3.12 v2.25 六方原子批同批闭环）。
5. 按 Task 1 → Task 6 顺序施工，完成后运行 `pnpm run framework:sync`、定向单测与 `pnpm run verify` 全量门禁，勾清 `tasks.md` / `checklist.md`（保留 §5 盲审收口与真机 `[R]` 项未勾）并回传实测工具调用清单（勿自改 `production/TASKS.md`、`TASKS-DETAIL.md`、`BACKLOG.md` 与 `plans/**`）。
```

---

## 原子任务列表（按依赖拓扑顺序）

### Task 1 · 六方原子批规范文档同步（`AUDIO_CLIP_TOTAL 25 → 29` · v2.25）
- [x] **目标文件**：
  - `games/beads/design/ux/ux-spec.md`
  - `games/beads/design/audio/audio-events.md`
  - `games/beads/design/audio/audio-spec.md`
  - `games/beads/design/gdd/systems-index.md`
  - `games/beads/design/gdd/systems-index-changelog.md`
- **具体改法**：
  1. 按 `spec.md §3.1` 更新 `ux-spec.md §5`「取回入槽」与「道具生效」行（保留「解环器归位 200+120/颗」原值不动）。
  2. 更新 `audio-events.md` §1 新增 4 行（`sfx_tray_land` 140ms / `sfx_powerup_iron` 480ms / `sfx_powerup_sieve` 450ms / `sfx_powerup_brush` 420ms）、计数 `25 → 29`（26 SFX + 3 BGM）、标注 `sfx_powerup` 兜底保留（K-053），同步更新 §3.2 限流与 §4 A05-24。
  3. 更新 `audio-spec.md` §2.2（L2 `sfx_tray_land = SFX×0.72` / L4 三道具音 `SFX×0.95`）与 §4.3 配方表增 4 行。
  4. 升级 `systems-index.md` 头注至 `v2.25 · WXG-T-1290`，将 §3.12 `AUDIO_CLIP_TOTAL` 更新为 `29`（注记先填预算范围，Task 2 烧入后回填真实 base64/PCM 读数）；`systems-index-changelog.md` 追加 v2.25 行。
- **验证命令**：
  - `node tools/scripts/check-ide-links.mjs`

### Task 2 · 4 条手作音效生成、DSP 配方补齐与烧入打包（`J3-2`）
- [x] **目标文件**：
  - `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`
  - `my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs`
  - `games/beads/audio/sfx-raw/sfx_tray_land.mp3`（新增）
  - `games/beads/audio/sfx-raw/sfx_powerup_iron.mp3`（新增）
  - `games/beads/audio/sfx-raw/sfx_powerup_sieve.mp3`（新增）
  - `games/beads/audio/sfx-raw/sfx_powerup_brush.mp3`（新增）
  - `games/beads/audio/sfx-raw/asset-audit.json`
  - `games/beads/src/config/audioAssets.ts`
  - `tools/scripts/audio-audition-report.mjs`
- **具体改法**：
  1. 按 `spec.md §3.2` 在 `gen-sfx.mjs` 扩充 `SFX_TABLE`（22→26）并新增 4 条确定性物理建模 DSP 配方（零 `Math.random()`、柔低通 ≤3800Hz、通过 S8 `CORE_RITUAL` 严苛声学门）；将 L974 `/22` 改为 `/${SFX_TABLE.length}` 并在降码率循环内同步重算 `totalB64`。
  2. 在 `gen-sfx-cloud.mjs` 的 `PROMPTS` 追加 4 条英文提示词（⛔ 禁止改动既有 22 条提示词与已有 22 份 raw 文件）。
  3. 执行云端采样（Q2 = A 已授权）：`node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --id sfx_tray_land,sfx_powerup_iron,sfx_powerup_sieve,sfx_powerup_brush`；若环境无外网/API 失败则按 Q2 = A 生成 22.05kHz DSP 兜底文件落盘并记录 `[R/音频待补采]`。
  4. 执行烧入：`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-lowpass --kbps 32`，核验 base64 总量 ≤ 120 KB、估算 PCM ≤ 1.2 MB、26 条 `asset-audit.json` 全部过 S9 截伤门，并将实测字节数回写 `systems-index.md §3.12`。
  5. 更新 `tools/scripts/audio-audition-report.mjs` L195 汇总文案 `25 = 22 SFX` → `29 = 26 SFX`。
- **验证命令**：
  - `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --dry`

### Task 3 · 运行时音频常量、限流、三道具分流与 `sfx_tray_land` 触槽拍（`J3-2`）
- [x] **目标文件**：
  - `games/beads/src/config/tuning/audio.ts`
  - `games/beads/src/config/audio-voices.ts`
  - `games/beads/src/game/beads-game/game-settings.ts`
  - `games/beads/src/game/beads-game/effects-dispatch.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game.ts`
- **具体改法**：
  1. 按 `spec.md §3.3` 更新 `tuning/audio.ts`（4 个新 `AUDIO_CLIP_*` 常量、`AUDIO_CLIP_TOTAL = 29`、`AUDIO_TRAY_LAND_*` 节拍常量与 `powerupClipForType` 纯函数）。
  2. 在 `audio-voices.ts` 的 `VOICE_TABLE` 新增 4 条合成兜底配方（`sfx_tray_land` `SFX×0.72`；三道具专属音 `SFX×0.95`），经 `withAssets()` 自动挂入 base64 素材。
  3. 在 `game-settings.ts::SFX_MIN_INTERVAL` 登记 `[AUDIO_CLIP_TRAY_LAND]: AUDIO_TRAY_LAND_MIN_INTERVAL`。
  4. 在 `effects-dispatch.ts` 将 `powerup:used` 改为 `sfx(powerupClipForType((payload as { type?: unknown }).type))`（保留空集零发声门与未知类型兜底 `AUDIO_CLIP_POWERUP`）。
  5. 在 `feedback-fx.ts` 新增 `FeedbackFxHost.trayLandBeat?(lastInBatch: boolean): void`、`_trayLandBeatAtMs`（`resetForLevel()` 复位）与 `_fireTrayLandBeat(order, lastInBatch, batchSize)`（1–2 颗仅末珠 1 声；≥3 颗首+末最多 2 声且间隔 ≥40ms；完全隔离落子音阶游标与 `groupLanding`），在 `_stepFlights` 与池满即时落槽两处接入；在 `beads-game.ts` 实现 `trayLandBeat` 材质微调发声（零对象 spread）。
- **验证命令**：
  - `pnpm run check:frozen-values`
  - `pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts tests/audio-dispatch.test.ts tests/effects-dispatch.test.ts`

### Task 4 · 三道具专属演出数据投影与纯包络/渲染落地（`J4-2`）
- [x] **目标文件**：
  - `games/beads/src/systems/powerups.ts`
  - `games/beads/src/config/tuning/motion.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/view/scene-vfx.ts`
  - `games/beads/src/view/play-page.ts`
- **具体改法**：
  1. `powerups.ts`：新增 `PowerupWindowRect` 接口，`PowerupOutcome`（`used` 支）增可选 `windowRect`，由 `densestWindow` 原样透出精确窗口坐标（不改选窗算法）。
  2. `tuning/motion.ts`：新增 `POWERUP_FX_IRON_MS` / `SIEVE_MS` / `BRUSH_MS` 等呈现常量（保持 `SWEEP_MS` / `SOLVER_*` 原值不动）。
  3. `state.ts` & `snapshot-shards.ts`：新增 10 个轻量标量字段（`powerupFxKind/Progress`、`powerupIronRow/Col/Rows/Cols`、`powerupBrushFromSlot/ToRow/ToCol`、`solverPowerupKind`），全部登记进 `FX_SHARD_FIELDS`，初始全 `'' / 0 / -1`。
  4. `feedback-fx.ts` / `beads-game.ts` / `snapshot-projection.ts`：新增 `startPowerupFx`（到点与换关全字段清零、防跨道具串档）与 `registerCellImpact`（供 `_solveMisplaced` 80ms 错峰落座补轻冲击环）；`_applyPowerupUse` 保留 `startSweep()` 并同帧调用 `startPowerupFx`；`_armSolverFx` 记录 `kind` 并经 `projectFxShard` 投影 `solverPowerupKind`。
  5. `scene-vfx.ts`：新增零分配纯函数 `ironPowerupEnvelopeInto`、`sieveRattleOffsetX`、`sieveHopLiftPx`、`brushStreamlinePointInto`（全部零 `Math.random()`、单峰 0 往复、`reduceMotion` 退化）。
  6. `play-page.ts`：预分配模块级 scratch，`drawSweep` 按 `snap.powerupFxKind` 分流（Q3 = A：空串回退原 3 层白扫；`windowRestore` 6×6 暖铜压框 + 框内 45° 热波 + 5 枚蒸汽微粒；`randomRestore` 竹金柔环 + 微星屑，并在 `drawGrid` 中对 `solverPowerupKind === 'randomRestore'` 叠格内 `sieveRattleOffsetX` 微晃与 Phase B `sieveHopLiftPx` 高拱跳落；`trayRestore` 3 束托盘→盘面暖金流线弧 + 4 枚随行光粒）。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts tests/scene-vfx.test.ts tests/solver-vfx.test.ts tests/powerups.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

### Task 5 · 既有单测口径随迁（3 件）与包 C 专项单测新增（1 件）
- [x] **目标文件**：
  - `games/beads/tests/audio-asmr-assets.test.ts`
  - `games/beads/tests/audio-dispatch.test.ts`
  - `games/beads/tests/effects-dispatch.test.ts`
  - `games/beads/tests/craft-audio-and-powerup-vfx.test.ts`（新增）
- **具体改法**：
  1. 同步更新 3 份既有单测中的 25→29 / 22→26、`CORE_RITUAL` 增 4 条新 clip、`SPEC_CLIPS` / `DURATION_CAP_MS` 增 4 项与 `powerup:used` 三道具分流+未知兜底断言（⛔ 禁止删除或弱化既有不变量）。
  2. 新建 `games/beads/tests/craft-audio-and-powerup-vfx.test.ts`，完整覆盖 `spec.md §6` Scenario 1–6（含六方原子批、取回 1/2/6 颗与 `reduceMotion` 节拍及音阶硬隔离、三道具音分流+兜底、6×6 铜框热波蒸汽、抖豆筛微晃+高拱跳落且零屏震、扫豆刷 3 束流线、空类型回退 `drawSweep`、连切道具防串档、`reduceMotion` 退化与静态帧零图元）。
- **验证命令**：
  - `pnpm --filter @wxgame/beads exec vitest run tests/craft-audio-and-powerup-vfx.test.ts tests/audio-asmr-assets.test.ts tests/audio-dispatch.test.ts tests/effects-dispatch.test.ts tests/audio-cadence.test.ts tests/scene-vfx.test.ts tests/solver-vfx.test.ts tests/powerups.test.ts tests/powerups-account.test.ts tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts tests/flight-fx.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

### Task 6 · Cocos 镜像同步与全量门禁自验
- [x] **目标文件**：
  - `games/beads/cocos/assets/scripts/game/**`（自动同步 14 件）
  - `production/specs/beads-phase2-craft-audio-and-powerup-vfx/{tasks,checklist}.md`
- **具体改法**：
  1. 运行 `pnpm run framework:sync` 并核验 `pnpm run framework:sync:check` 通过（确认镜像增量恰为白名单 14 件，零 `.meta` 改动）。
  2. 依次运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run verify` 全量门禁。
  3. 勾选 `tasks.md` 与 `checklist.md`（保留 §5 盲审收口与真机 `[R]` 项未勾），在 `develop` 提交施工 commit 并回传完整工具调用报告表（含 26 条 SFX 实测 base64 KB / PCM KB 与音源来源是否云端真采样）。
- **验证命令**：
  - `pnpm run framework:sync && pnpm run framework:sync:check`
  - `pnpm run verify`

---

## Review Fix Queue

> （占位节：由独立盲审端 `wxgame-handoff-review` 在发现 P0/P1 缺陷时追加 `T-Fix-01..N`，执行端请勿删除本节。）
