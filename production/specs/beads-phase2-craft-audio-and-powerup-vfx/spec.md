# Spec: 阶段 2 感官升级包 C——4 条手作真采样与三道具专属演出

- **Feature**: `beads-phase2-craft-audio-and-powerup-vfx`
- **Task ID**: `WXG-T-1290`（收编 `WXG-T-1279` `TODO-J3-2` + `WXG-T-1281` `TODO-J4-2`）
- **Target**: `games/beads`（含对应 Cocos 镜像 + 音频六方原子批规范文档与生成脚本；**零改动 `packages/framework`**）
- **Orchestration Mode**: `跨域编排子包`（隶属 `WXG-T-1273` 阶段 2 `2.8c` 感官升级四包之包 C；前置依赖 `WXG-T-1286` 包 B 已于 `7a6dec68` 二轮盲审 PASS 收口，本单直接基于 `7a6dec68` 开箱施工）
- **Base Commit**: `7a6dec6826e38b0c977b42892d93186955e8bedc`
- **Authoritative Sources**:
  - 玩法感官规划正本：`production/plans/2026-12-14-beads-gameplay-juice-upgrade.md`（J-D3 / 支柱三 `J3-2` / 支柱四 `J4-2`）
  - 数值与冻结常量真源：`games/beads/design/gdd/systems-index.md`（v2.24 §3.6 道具、§3.8 零位移/≤3Hz、§3.12 音频、§3.16 飞行）
  - 音频规格与生成真源：`games/beads/design/audio/audio-events.md`、`games/beads/design/audio/audio-spec.md`、`my-skills/wxgame-audio-gen/SKILL.md`
  - UX 动效时长真源：`games/beads/design/ux/ux-spec.md §5`
  - 世界观护栏：`games/beads/design/worldview-bible.md`（暖木手作工坊：胡桃木分格盒 / 暖铜熨贴片 / 竹圆筛 / 麦茬毛刷）
  - 知识库必读教训：`K-052`（解环器 Phase A 200ms 属玩法提交时序不可改）、`K-053`（原 `sfx_powerup` 与旧史证保留不删）、`K-174`（派生不二次登记）、`K-190`（冻结表改值须 §3+changelog+落码同批）、`K-243`（存量/环境红只报不修）、`K-245`（多帧快照对比防数组别名）、`K-250`（真机小喇叭下限 ≥250Hz）、`K-251`（真机听检不以 harness 冒充）、`K-258`（热路径预分配槽须同形）

---

## 1. 背景与已拍板口径（2026-12-14 用户全量确认 Q1–Q4 = A）

现役音频与道具反馈存在两处核心手作感断点：① 盘→托取回落进木槽全程静音（`feedback-fx.ts` 对 `FLIGHT_KIND_BOARD_TO_TRAY` 零音频回调），且三件手作道具（熨贴片 / 抖豆筛 / 扫豆刷）共用单条 `sfx_powerup`；② 三件道具生效视觉共用同一道全屏 20° 白光斜扫 `drawSweep`，缺少「6×6 暖铜熨压」「12 颗竹筛微晃跳落」「托盘→盘面麦茬刷流」的专属手作仪式感。

用户已拍板四项硬口径（**执行端不得偏离**）：
- **Q1 = A**：强串行衔接包 B（`WXG-T-1286` 已于 `7a6dec68` 二轮盲审 PASS 合入 `develop`），本单直接锚定 `7a6dec68`、`systems-index.md` 顺延升 **v2.25**（`AUDIO_CLIP_TOTAL 25 → 29` 六方原子批）。
- **Q2 = A**：**授权调用 ElevenLabs Sound Effects API** 生成 4 条新真采样（`sfx_tray_land` / `sfx_powerup_iron` / `sfx_powerup_sieve` / `sfx_powerup_brush`）并经 `gen-sfx.mjs --raw-lowpass --kbps 32` 烧入 `audioAssets.ts`（预计总计 107–112 KB ≤ 120 KB，PCM ≤ 1.2 MB），同时补齐 4 条确定性本地 DSP 配方过 S8 声学门；若执行端无外网或 API 临时失败，允许将 4 条 DSP 22.05kHz 产件先落盘至 `sfx-raw/` 烧入保 S9 闭环，并在 `checklist.md` 与回传中**显式标红 `[R/音频待补采]`**（⛔ 严禁伪称已采云端真采样）。
- **Q3 = A**：**按道具分流取代全屏白扫 + 空类型兼容回退**——真实触发 `windowRestore` / `randomRestore` / `trayRestore` 时各自播放专属手作演出、不再叠旧全屏白光斜扫（防暖木画面过曝）；快照 `powerupFxKind === ''` 且 `sweepProgress > 0` 时保留原 3 层 `drawSweep`（100% 兼容 `tests/scene-vfx.test.ts` 零改动）。
- **Q4 = A**：**盘→托落豆进木槽音 `sfx_tray_land` 克制 1–2 拍 + 材质微调 + 独立隔离**——1–2 颗取回响 1 声（末珠触槽），≥3 颗最多响 2 声（首珠 + 末珠，批内间隔 ≥ `40ms` 防糊声），L2 轻木档（`SFX × 0.72`）随珠面材质微调；**严禁触碰**落子五声音阶游标、`_flightBeatAtMs` 或 `groupLanding` 抑制门。

---

## 2. 架构与工程红线

1. **零新增 `games/beads/src/**/*.ts`**、**零改 `packages/framework/**`**、**零改 `beads-game-types.ts`（§4 事件结构不变）**、**零新增贴图/Shader（+0 KB 美术包体）**、**零触碰 `.scene`/`.prefab`/`.meta`**（L1–L3）。
2. **玩法提交时序零改动（K-052）**：解环器 Phase A `SOLVER_HINT_MS = 200ms`、Phase B 错峰 `SOLVER_STAGGER_MS = 80ms`、单颗窗 `SOLVER_PER_BEAD_MS = FILL_POP_MS` 与 `SWEEP_MS = 400ms` 一律保持原值；`trayRestore` 仍同帧 `_execTrayPlan` 提交。
3. **热路径零分配 & ES5 兼容**：所有演出包络 scratch、贝塞尔点槽、顶点缓冲均预分配复用；源码零对象展开（过 `check:es5spread`）、零 `Math.random()`（L4：蒸汽/星屑/微晃相位全确定性黄金角派生）、零裸 hex（复用 `WOOD_CONTROL_INK.goldAccent` / `BEAD_HIGHLIGHT_HEX` / `WOOD_CONTROL_INK.confirmText` / `palette`）。
4. **§3.8 红线与静态帧零漂移**：严守零位移屏震（抖豆筛 `±2px` 为被点名珠格内局部微晃，绝不移动整盘/相机）；所有 α 包络单峰 0 往复（≤3Hz）；`reduceMotion` 全链路提供清晰无形变退化；静态默认帧 0 新增命令（`ui-golden` 13/13 与 `bead-style-seal` 12/12 逐字节零漂移）。

---

## 3. 接口、数据与数值契约

### 3.1 六方原子批文档对齐（`AUDIO_CLIP_TOTAL 25 → 29` · v2.25）

同批更新 5 份规范文档（守 K-190 / A05-24，保证 `check:frozen-values` A/B 面全绿）：
1. **`games/beads/design/ux/ux-spec.md §5`**：
   - 「取回入槽」行音效列由「无」更新为 `sfx_tray_land`（盘→托触槽轻脆木豆声，上限 140ms；1–2 颗 1 拍 / ≥3 颗首+末最多 2 拍）；
   - 「道具生效」行视觉列更新为三道具专属手作演出（熨贴片 6×6 暖铜压框热波 480ms / 抖豆筛预晃+高拱跳落 450ms / 扫豆刷 3 束暖金流线弧 420ms；无类型退回全屏轻扫光 400ms），音效列更新为三道具分流（`sfx_powerup_iron` ≤480ms / `sfx_powerup_sieve` ≤450ms / `sfx_powerup_brush` ≤420ms；`sfx_powerup` 保留作通用兜底）；「解环器归位 200+120/颗」时序零改动。
2. **`games/beads/design/audio/audio-events.md`**：
   - §1 新增 4 行：`sfx_tray_land`（触发源 `FeedbackFx.trayLandBeat`、140ms）、`sfx_powerup_iron`（`powerup:used[windowRestore]`、480ms）、`sfx_powerup_sieve`（`powerup:used[randomRestore]`、450ms）、`sfx_powerup_brush`（`powerup:used[trayRestore]`、420ms）；原 `sfx_powerup` 行标注「兜底/通用工具位保留（K-053）」；总计数 **25 → 29**（26 SFX + 3 BGM）；
   - §3.2 限流分档表登记 `sfx_tray_land`（`AUDIO_TRAY_LAND_MIN_INTERVAL = 0.04` s，与批内 1–2 拍抽稀双保险），三道具专属音一次性事件限流 `0`；§4 A05-24 账目同步为 29。
3. **`games/beads/design/audio/audio-spec.md`**：
   - §2.2 L2 新增 `sfx_tray_land`（`SFX × 0.72 = 0.302`），L4 新增三道具专属音（`SFX × 0.95 = 0.399`）；§4.3 配方表增 4 行。
4. **`games/beads/design/gdd/systems-index.md`**（头注升 **v2.25 · WXG-T-1290**）：
   - §3.12 `AUDIO_CLIP_TOTAL` = **`29`**（26 SFX + 3 BGM），补记 v2.25 四条手作采样与烧入实测 base64/PCM 读数；其余 §3.12 冻结常量（含 v2.24 `0.060 s` / `5` 拍）**零改动**。
5. **`games/beads/design/gdd/systems-index-changelog.md`**：末尾追加 **v2.25** 变更行。

### 3.2 音频生成管线与素材入库（`J3-2` · Q2 = A）

1. **`my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`**：
   - `SFX_TABLE` 由 22 → **26** 条，末尾追加 4 项：
     - `{ id: 'sfx_tray_land', capMs: 140, targetMs: 130, desc: '木/塑豆落进胡桃木分格盒温润「咔嗒-哒」' }`
     - `{ id: 'sfx_powerup_iron', capMs: 480, targetMs: 460, desc: '熨贴片暖铜轻压理顺「嚓—嗡」+ 末音轻「叮」' }`
     - `{ id: 'sfx_powerup_sieve', capMs: 450, targetMs: 430, desc: '竹圆筛轻摇撒豆灵动「沙沙-嗒嗒」' }`
     - `{ id: 'sfx_powerup_brush', capMs: 420, targetMs: 400, desc: '细密麦茬毛刷顺滑拂过木盘「唰—叮」' }`
   - `RECIPES` 同步补充 4 条确定性物理建模 DSP 配方（零 `Math.random()`、起音 ≥2.5ms、G 大调、柔低通 ≤3800Hz），确保 4 条均通过 `audio-asmr-assets.test.ts` S8 `CORE_RITUAL` 严苛声学门（`>4kHz ≤ 5%` 且 `>2.5kHz ≤ 18%`）。
   - 修复 L974 硬编码 `/22` 为 `/${SFX_TABLE.length}`，并在 L987 降码率重试循环内按重试结果重算 `totalB64`（防跳过或无效重编）。
2. **`my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs`**：
   - `PROMPTS` 追加 4 条英文提示词（遵循既定教训：含 `clearly audible, dry close recording, no music`，控制时长守 120 KB 预算）：
     - `sfx_tray_land` (`seconds: 0.5`)：`warm wooden bead dropping into a walnut wood compartment tray, crisp short clack click, clearly audible, dry close recording, no music`
     - `sfx_powerup_iron` (`seconds: 0.8`)：`warm copper iron pressing gently onto wooden craft beads, soft brief steam whoosh followed by a tiny warm chime in G major, clearly audible, dry close recording, no music`
     - `sfx_powerup_sieve` (`seconds: 0.8`)：`small woven bamboo sieve shaking craft beads softly, crisp rattling beads settling into wood tray, clearly audible, dry close recording, no music`
     - `sfx_powerup_brush` (`seconds: 0.8`)：`soft straw bristle craft brush sweeping smoothly across wooden bead board ending with a gentle warm sparkle chime, clearly audible, dry close recording, no music`
3. **烧入与 S9 红线**：
   - 优先执行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --id sfx_tray_land,sfx_powerup_iron,sfx_powerup_sieve,sfx_powerup_brush` 生成 4 份 `games/beads/audio/sfx-raw/<id>.mp3`，随后执行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-lowpass --kbps 32` 写入 `audioAssets.ts`（26 条）与 `asset-audit.json`（26 条）。
   - 硬门：base64 总量 ≤ `120 KB`、估算 PCM ≤ `1,258,291 B`（1.2 MB）、S8 全 26 条 PASS、S9 截伤门全 26 条 PASS（`outMs ≥ 0.9×srcMs`、`peak ≥ -20dBFS`、`rms ≥ -34dBFS`、`sr === 22050`）。
   - 若执行端无外网或 API 不可用：按 Q2 = A 用本脚本 DSP 轨为缺失的 4 条产出 22.05kHz `sfx-raw/<id>.mp3` 再走 `--raw-lowpass --kbps 32` 烧入保 S9 通过，并在 `checklist.md` 与回传中**显式标红 `[R/音频待补采]`**。
4. **`tools/scripts/audio-audition-report.mjs`**：L195 汇总行文案由 `AUDIO_CLIP_TOTAL = 25 = 22 SFX + 3 BGM` 同步为 `29 = 26 SFX + 3 BGM`。

### 3.3 运行时音频配置、限流与派发（`J3-2` · Q4 = A）

1. **`games/beads/src/config/tuning/audio.ts`**：
   - 新增 4 常量：`AUDIO_CLIP_TRAY_LAND = 'sfx_tray_land'`、`AUDIO_CLIP_POWERUP_IRON = 'sfx_powerup_iron'`、`AUDIO_CLIP_POWERUP_SIEVE = 'sfx_powerup_sieve'`、`AUDIO_CLIP_POWERUP_BRUSH = 'sfx_powerup_brush'`；
   - 更新 `AUDIO_CLIP_TOTAL = 29`；
   - 新增取回触槽节拍常量：`AUDIO_TRAY_LAND_MIN_INTERVAL = 0.04`（40ms 批内间隔地板）、`AUDIO_TRAY_LAND_MAX_BEATS = 2`、`AUDIO_TRAY_LAND_DUAL_MIN_COUNT = 3`、`AUDIO_TRAY_LAND_FIRST_RATE = 0.98`、`AUDIO_TRAY_LAND_LAST_RATE = 1.04`；
   - 新增纯函数：`export function powerupClipForType(type: unknown): string`（`'windowRestore' → AUDIO_CLIP_POWERUP_IRON`、`'randomRestore' → AUDIO_CLIP_POWERUP_SIEVE`、`'trayRestore' → AUDIO_CLIP_POWERUP_BRUSH`、其余兜底 `AUDIO_CLIP_POWERUP`）。
2. **`games/beads/src/config/audio-voices.ts`**：
   - `VOICE_TABLE` 新增 4 条合成兜底配方（`withAssets()` 自动挂入对应 base64 素材）：
     - `[AUDIO_CLIP_TRAY_LAND]`：`bus: 'sfx'`, `durationMs: 140`, `gain: AUDIO_BUS_GAIN_SFX * 0.72`；
     - `[AUDIO_CLIP_POWERUP_IRON]`：`bus: 'sfx'`, `durationMs: 480`, `gain: AUDIO_BUS_GAIN_SFX * 0.95`；
     - `[AUDIO_CLIP_POWERUP_SIEVE]`：`bus: 'sfx'`, `durationMs: 450`, `gain: AUDIO_BUS_GAIN_SFX * 0.95`；
     - `[AUDIO_CLIP_POWERUP_BRUSH]`：`bus: 'sfx'`, `durationMs: 420`, `gain: AUDIO_BUS_GAIN_SFX * 0.95`。
3. **`games/beads/src/game/beads-game/game-settings.ts`**：
   - `SFX_MIN_INTERVAL` 新增 `[AUDIO_CLIP_TRAY_LAND]: AUDIO_TRAY_LAND_MIN_INTERVAL`（0.04s）；三道具专属音一次性事件不限流（`0`）。
4. **`games/beads/src/game/beads-game/effects-dispatch.ts`**：
   - `bus.on('powerup:used', (payload) => ...)`：保留 `affectedCells` 空集零发声门，改调 `sfx(powerupClipForType((payload as { type?: unknown }).type))`（三道具各自发专属音，旧测试/未知类型兜底 `AUDIO_CLIP_POWERUP`）。
5. **`games/beads/src/game/beads-game/feedback-fx.ts` & `games/beads/src/game/beads-game.ts`**（`sfx_tray_land` 触槽拍）：
   - `FeedbackFxHost` 新增可选回调：`trayLandBeat?(lastInBatch: boolean): void`。
   - `FeedbackFx` 新增私有标量 `_trayLandBeatAtMs = Number.NEGATIVE_INFINITY`（`resetForLevel()` 复位）；在 `_stepFlights`（及 `_pushFlight` 池满即时退化分支）中当 `f.kind === FLIGHT_KIND_BOARD_TO_TRAY` 触底时调 `_fireTrayLandBeat(f.order, f.lastInBatch, f.batchSize)`：
     - `batchSize < AUDIO_TRAY_LAND_DUAL_MIN_COUNT`（1–2 颗）：仅 `lastInBatch` 触发 1 次 `trayLandBeat(true)`；
     - `batchSize >= AUDIO_TRAY_LAND_DUAL_MIN_COUNT`（≥3 颗）：首颗（`order === 0`）触发 `trayLandBeat(false)` 并记 `_trayLandBeatAtMs = this._pulseClock`；末颗（`lastInBatch`）仅当 `this._pulseClock - this._trayLandBeatAtMs >= AUDIO_TRAY_LAND_MIN_INTERVAL * 1000` 时触发 `trayLandBeat(true)` 并更新 `_trayLandBeatAtMs`（若 `reduceMotion` 下同帧齐落 ⇒ 40ms 门自动去重为恰 1 声，零同帧双响！）；
     - **硬隔离**：绝不修改 `_beatCursor*`、`_placeScaleBase`、`_flightBeatAtMs`、`groupLanding` 或 `onPlaceBatchLanded`。
   - `beads-game.ts` `FeedbackFxHost.trayLandBeat(lastInBatch)`：
     - 读 `const profile = resolveBeadMaterialFeedback(self._settings.values.beadStyle);`
     - 调用 `self._sfx(AUDIO_CLIP_TRAY_LAND, { rate: applyMaterialAudioRate(lastInBatch ? AUDIO_TRAY_LAND_LAST_RATE : AUDIO_TRAY_LAND_FIRST_RATE, profile.place.rateMul), volume: applyMaterialVolume(profile.place.volumeMul), minInterval: lastInBatch ? 0 : AUDIO_TRAY_LAND_MIN_INTERVAL })`。

### 3.4 三道具专属手作演出（`J4-2` · Q3 = A）

1. **`games/beads/src/systems/powerups.ts`**：
   - 新增导出接口：`export interface PowerupWindowRect { readonly row: number; readonly col: number; readonly rows: number; readonly cols: number; }`；
   - `PowerupOutcome` 的 `kind: 'used'` 支追加可选字段 `readonly windowRect?: PowerupWindowRect`（仅 `windowRestore` 携带，由 `densestWindow` 已算得的 `{ row: bestR0, col: bestC0, rows: wh, cols: ww }` 原样透出，不改窗口选取算法与 tie-break）。
2. **`games/beads/src/config/tuning/motion.ts`**（纯呈现层常量，保持 `SWEEP_MS`/`SOLVER_*` 原值不动）：
   - `POWERUP_FX_IRON_MS = 480`、`POWERUP_IRON_PRESS_MS = 160`、`POWERUP_IRON_PRESS_SCALE = 1.08`、`POWERUP_IRON_FILL_ALPHA = 0.16`、`POWERUP_IRON_WAVE_ALPHA = 0.22`、`POWERUP_IRON_STEAM_COUNT = 5`、`POWERUP_IRON_STEAM_RISE_PX = 18`；
   - `POWERUP_FX_SIEVE_MS = 450`、`POWERUP_SIEVE_RATTLE_PX = 2`、`POWERUP_SIEVE_RATTLE_CYCLES = 2`、`POWERUP_SIEVE_HOP_PX = 14`、`POWERUP_SIEVE_SPARKLE_COUNT = 4`；
   - `POWERUP_FX_BRUSH_MS = 420`、`POWERUP_BRUSH_STRANDS = 3`、`POWERUP_BRUSH_MOTE_COUNT = 4`。
3. **`games/beads/src/game/state.ts` & `games/beads/src/game/snapshot-shards.ts`**：
   - `BeadsSnapshot` 新增 10 个轻量标量特效片字段（全部登记进 `FX_SHARD_FIELDS`，`createInitialSnapshot` 初始全 `'' / 0 / -1`，静态默认帧零变动）：
     `powerupFxKind` (`'' | PowerupType`)、`powerupFxProgress`、`powerupIronRow`、`powerupIronCol`、`powerupIronRows`、`powerupIronCols`、`powerupBrushFromSlot`、`powerupBrushToRow`、`powerupBrushToCol`、`solverPowerupKind` (`'' | 'windowRestore' | 'randomRestore'`)。
4. **`games/beads/src/game/beads-game/feedback-fx.ts`、`beads-game.ts` & `snapshot-projection.ts`**：
   - `FeedbackFx` 新增 `startPowerupFx(kind: PowerupType, params?: { readonly ironRect?: PowerupWindowRect; readonly brushFromSlot?: number; readonly brushToRow?: number; readonly brushToCol?: number }): void`（按 `kind` 选窗长 `POWERUP_FX_IRON_MS / SIEVE_MS / BRUSH_MS`，到点自动清零 `_powerupFxKind = ''`、`_powerupFxElapsedMs = -1` 与全部锚点为 `-1 / 0`，防跨道具串档；`resetForLevel()` 同步清零）；
   - `FeedbackFx` 新增 `registerCellImpact(row: number, col: number, colorIdx: number): void`（写 1 条 `tier = 0` 冲击环，供 `_solveMisplaced` 80ms 错峰落座时使用、不撞 `armPlace` 120ms 重启门）；
   - `beads-game.ts::_applyPowerupUse`：保持 `this._fx.startSweep()`（守 `scene-vfx.test.ts` 端到端 `sweepProgress` 断言），同帧调用 `this._fx.startPowerupFx(outcome.type, ...)`（`windowRestore` 传 `ironRect: outcome.windowRect`；`trayRestore` 算 `traySlots` 均值槽位与 `affectedCells` 均值行列传 `brushFromSlot/brushToRow/brushToCol`；`randomRestore` 不传锚点）；`_armSolverFx(outcome.affectedCells, outcome.type)` 记录 `kind: 'windowRestore' | 'randomRestore'`；`_solveMisplaced` 归位成功格调 `this._fx.registerCellImpact(row, col, colorIdx)`；
   - `snapshot-projection.ts::projectFxShard`：`SolverFxProjection` 增 `readonly kind?: 'windowRestore' | 'randomRestore'`，投影 `s.solverPowerupKind = src.solverFx?.kind ?? ''`。
5. **`games/beads/src/view/scene-vfx.ts` & `games/beads/src/view/play-page.ts`**（零分配纯函数 + 程序化渲染）：
   - `scene-vfx.ts` 新增 4 个零分配纯函数（全单峰 0 往复、零 `Math.random()`）：
     - `export interface IronPowerupEnvelope { pressScale: number; frameAlpha: number; fillAlpha: number; waveProgress: number; waveAlpha: number; steamProgress: number; }`
     - `export function ironPowerupEnvelopeInto(progress: number, reduceMotion: boolean, out: IronPowerupEnvelope): void`
     - `export function sieveRattleOffsetX(solverElapsedMs: number, cellIndex: number, reduceMotion: boolean): number`（仅 `0 < t < SOLVER_HINT_MS` 生效，`reduceMotion` 恒 `0`，严格落 `[-POWERUP_SIEVE_RATTLE_PX, +POWERUP_SIEVE_RATTLE_PX]`）
     - `export function sieveHopLiftPx(popProgress: number, reduceMotion: boolean): number`（`reduceMotion` 恒 `0`，抛物单峰 `POWERUP_SIEVE_HOP_PX * 4 * p * (1 - p)`）
     - `export function brushStreamlinePointInto(t: number, strand: number, x0: number, y0: number, x1: number, y1: number, out: { x: number; y: number }): void`
   - `play-page.ts`（全部复用模块级 scratch，零裸 hex）：
     - `drawSweep(builder, snap)` 分流（Q3 = A）：
       - `snap.powerupFxKind === ''`：维持原 3 层 `sweepQuad` 绘制（零改动兼容 `scene-vfx.test.ts`）；
       - `snap.powerupFxKind === 'windowRestore'`：绘 6×6 暖铜圆角压框（`WOOD_CONTROL_INK.goldAccent` + 暖光底 `α ≤ 0.16`，`1.08×→1.00×` 贴合）+ 框内裁切 45° 暖热波 polygon（`α ≤ 0.22`）+ 5 枚黄金角确定性蒸汽微粒上飘（`reduceMotion` 退化为静态 1.00× 暖金柔框）；
       - `snap.powerupFxKind === 'randomRestore'`：在 `solverCell*` 点名格绘暖竹金柔环，并在 Phase B 落座窗绘 4 枚确定性微星屑（`reduceMotion` 退化为纯静态柔环）；配合 `drawGrid` 中 `snap.solverPowerupKind === 'randomRestore'` 对 Phase A 点名珠施加 `draft.liftX`（`sieveRattleOffsetX` 局格微晃、零屏震）与对 Phase B 落座珠施加 `draft.lift`（`sieveHopLiftPx` 高拱跳落）；
       - `snap.powerupFxKind === 'trayRestore'`：自 `traySlotPos(snap.powerupBrushFromSlot)` 扫向棋盘 `(powerupBrushToRow, powerupBrushToCol)` 格心的 3 束暖金流线弧段 + 4 枚随行微粒（与托→盘飞行珠队列同拍；`reduceMotion` 退化为目标簇一瞬静态柔金环）。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增（5 件）
- `games/beads/audio/sfx-raw/sfx_tray_land.mp3`
- `games/beads/audio/sfx-raw/sfx_powerup_iron.mp3`
- `games/beads/audio/sfx-raw/sfx_powerup_sieve.mp3`
- `games/beads/audio/sfx-raw/sfx_powerup_brush.mp3`
- `games/beads/tests/craft-audio-and-powerup-vfx.test.ts`（包 C 专项单测，覆盖 §6 Scenario 1–6）

### 允许修改
1. **六方原子批规范文档（5 件）**：
   - `games/beads/design/gdd/systems-index.md`
   - `games/beads/design/gdd/systems-index-changelog.md`
   - `games/beads/design/audio/audio-events.md`
   - `games/beads/design/audio/audio-spec.md`
   - `games/beads/design/ux/ux-spec.md`
2. **音频生成脚本与审计产物（4 件）**：
   - `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`
   - `my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs`
   - `games/beads/audio/sfx-raw/asset-audit.json`
   - `tools/scripts/audio-audition-report.mjs`
3. **源码（14 件，零新增 `games/beads/src/**/*.ts`）**：
   - `games/beads/src/config/tuning/audio.ts`
   - `games/beads/src/config/tuning/motion.ts`
   - `games/beads/src/config/audio-voices.ts`
   - `games/beads/src/config/audioAssets.ts`
   - `games/beads/src/systems/powerups.ts`
   - `games/beads/src/game/state.ts`
   - `games/beads/src/game/snapshot-shards.ts`
   - `games/beads/src/game/beads-game/game-settings.ts`
   - `games/beads/src/game/beads-game/effects-dispatch.ts`
   - `games/beads/src/game/beads-game/feedback-fx.ts`
   - `games/beads/src/game/beads-game/snapshot-projection.ts`
   - `games/beads/src/game/beads-game.ts`
   - `games/beads/src/view/scene-vfx.ts`
   - `games/beads/src/view/play-page.ts`
4. **Cocos 镜像（由 `pnpm run framework:sync` 自动同步上述 14 件）**：
   - `games/beads/cocos/assets/scripts/game/**` 对应 14 个 `.ts` 文件（⛔ 不得手工新增或编辑 `.meta`）
5. **既有单测口径随迁（3 件，仅随迁 25→29 / 22→26 与三道具分流，⛔ 禁削弱覆盖）**：
   - `games/beads/tests/audio-asmr-assets.test.ts`
   - `games/beads/tests/audio-dispatch.test.ts`
   - `games/beads/tests/effects-dispatch.test.ts`
6. **交接包回填与索引（执行端仅勾选）**：
   - `production/specs/beads-phase2-craft-audio-and-powerup-vfx/tasks.md`
   - `production/specs/beads-phase2-craft-audio-and-powerup-vfx/checklist.md`
   - `ctx/index.json`（仅 pre-commit 自动重建时随动）

### 严格禁止触碰
- ⛔ `packages/framework/**`、`games/breakout/**`、`games/beads/src/game/beads-game-types.ts`、`games/beads/src/systems/sprint.ts`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件与 `games/beads/cocos/settings/**`
- ⛔ 任何金样本 / 封箱夹具期望值（`tests/fixtures/**`、`tests/seal-fixture.ts`）与 `ctx/savings-baseline.json`
- ⛔ 既有 22 条已验收的 `games/beads/audio/sfx-raw/*.mp3`（⛔ 不重生成旧 22 条，只新增 4 条！）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md` 与 `production/plans/**`（留待盲审 PASS 后由盲审端统一核销）
- ⛔ 本地存量红或环境红一律**只报不修**（K-243）

---

## 5. Out of Scope（本单明确不做）

- 清色奖秒 `+Xs` 飞钟弹跳、取消选中缓落、托盘扩容抽屉展开、结算星屑/豆数滚动（属**包 D** `WXG-T-1282`）。
- 48×48 全开感官性能压测与真机体感听觉盲测（属**包 D** `WXG-T-1283/1284`）。
- 重新生成或修改既有 22 条 `sfx-raw/*.mp3` 与 3 首 BGM。
- 任何新位图/贴图/Shader 引入或修改道具价格、次数、冷却、算法规则。

---

## 6. 验收场景（WHEN / THEN）

1. **Scenario 1（六方原子批 25→29 与 S8/S9/预算硬门）**：
   - **WHEN** 校验 `AUDIO_CLIP_TOTAL`、`SFX_TABLE`、`AUDIO_ASSETS`、`VOICE_TABLE`、`SPEC_CLIPS`、`asset-audit.json` 与 `check:frozen-values`；
   - **THEN** 全部对齐为 **29 clip（26 SFX + 3 BGM）**，A05-24 双向闭包无孤儿；base64 总量 ≤ `120 KB`、估算解码 PCM ≤ `1,258,291 B`；S8 声学门全 26 条 PASS（含 4 新 clip 通过 `CORE_RITUAL` `>4kHz ≤ 5%` & `>2.5kHz ≤ 18%`）；S9 截伤门全 26 条 PASS（`outMs ≥ 0.9×srcMs` / `peak ≥ -20dBFS` / `rms ≥ -34dBFS` / `sr === 22050`）；`check:frozen-values` A/B 面零漂移。
2. **Scenario 2（`sfx_tray_land` 盘→托 1–2 拍节拍、材质微调与硬隔离）**：
   - **WHEN** 分别执行 1 颗、2 颗、6 颗盘→托整组取回（正常态与 `reduceMotion=true`），并随后立刻落子；
   - **THEN** 1 颗与 2 颗取回均恰响 **1 声** `sfx_tray_land`（`lastInBatch` 触槽帧）；6 颗取回最多响 **2 声**（首珠 + 末珠，间隔 ≥ `40ms`）；`reduceMotion=true` 下同帧齐落去重为恰 **1 声**；不同珠面材质（`facet-4` vs `jelly`）透传不同 `rate/volume`；全程**零改变**落子五声音阶基准/游标、**零阻塞**并发落子或 `groupLanding`。
3. **Scenario 3（三道具音频分流与未知类型兜底）**：
   - **WHEN** 分别触发 `powerup:used` 的 `windowRestore`、`randomRestore`、`trayRestore`、`unknown` 与 `affectedCells: []`；
   - **THEN** 分别派发 `sfx_powerup_iron`、`sfx_powerup_sieve`、`sfx_powerup_brush`、`sfx_powerup`（兜底）与零发声（空集静默），且 `hapticKindFor('powerup:used') === 'medium'` 不变。
4. **Scenario 4（熨贴片 `windowRestore` 6×6 铜框热波与蒸汽微粒）**：
   - **WHEN** 触发 `windowRestore` 并推进渲染帧（`t = 80ms / 240ms / 480ms`），对比 `reduceMotion = false / true`；
   - **THEN** `outcome.windowRect` 精确给出 `min(6,rows) × min(6,cols)` 窗口；`powerupFxKind === 'windowRestore'` 且不绘旧全屏白光斜扫；`80ms` 框体处于 `1.08→1.00` 压合态、`240ms` 出现 45° 热波 polygon（`α ≤ 0.22`）与 5 枚蒸汽微粒、`480ms` 到点自清全字段归零；`reduceMotion` 仅保留静态 1.00× 暖金柔框，零形变零热波零微粒。
5. **Scenario 5（抖豆筛 `randomRestore` 微晃高拱跳落 + 扫豆刷 `trayRestore` 暖金流线弧）**：
   - **WHEN** 分别触发 `randomRestore`（观测 Phase A `t=100ms` 与 Phase B 落座帧）和 `trayRestore`（观测 `t=160ms` 与 `t=420ms`）；
   - **THEN** `randomRestore` Phase A 点名珠产生格内局部 `|dx| ≤ 2px` 微晃（整盘/相机零位移，`reduceMotion` 为 0）、Phase B 落座珠叠加抛物线跳落 `lift ∈ [0, 14]` 与微星屑，且玩法提交帧与 `SOLVER_HINT_MS/STAGGER_MS` 完全不变；`trayRestore` 自托盘均值槽心向盘面均值格心绘制 3 束暖金流线弧段与随行光粒（`reduceMotion` 退化为目标簇静态柔环），`420ms` 到点自清。
6. **Scenario 6（旧 `drawSweep` 兼容、防串档与全量金样/封箱零漂移）**：
   - **WHEN** 传入 `powerupFxKind === '' && sweepProgress === 0.5`；或连点两个不同道具（如熨贴片中途切扫豆刷）；或跑静态默认帧与全量金样/封箱；
   - **THEN** 空类型回退原 3 层 `drawSweep`（`tests/scene-vfx.test.ts` 100% 绿）；切换道具时旧道具锚点完全清零无串档；`ui-golden` **13/13** 与 `bead-style-seal` **12/12** 逐字节零漂移。
