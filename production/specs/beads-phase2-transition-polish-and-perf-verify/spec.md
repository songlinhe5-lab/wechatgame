# Spec: 阶段 2 感官升级包 D2——暖木卷帘进关轻转场、微动效收口与 48×48 全感官终验

- **Feature**: `beads-phase2-transition-polish-and-perf-verify`
- **Task ID**: `WXG-T-1294`（阶段 2 `2.8d-2` 包 D2；收编 `WXG-T-1282` `J4-3` 余项 + `WXG-T-1283` `JV-1` 48×48 满载性能与频闪守卫 + `WXG-T-1284` `JV-2` 2.8 全阶段统一真机终验卡 + 顺收包 D1 `P2-1 / P2-2 / P2-3`）
- **Target**: `games/beads` + `dev/harness` + `tools/scripts`（**零改动** `packages/framework/**`；**零新增 `games/beads/src/**/*.ts`**；**零改动 `systems-index.md §3`**）
- **Orchestration Mode**: 跨域编排子包（动效呈现 / 宿主与 Harness 接线 / 性能压测 / 2.8 统一真机 QA 收口）
- **Base Commit**: `7764064d`
- **Authoritative Sources**:
  - **前置已落库美术资产（直接消费，禁止再改生图）**：`WXG-T-1292` 方案 B `games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/ui_curtain_linen.jpg`（`375×667` RGB 全铺 JPEG，49.2 KB；正本 `games/beads/design/art/final/assets/play/ui_curtain_linen.png`）
  - `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md`（§2 `J4-3` 余项 + `JV-1` / `JV-2`）& `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`
  - `games/beads/design/gdd/systems-index.md` §3.8（零位移屏震 / 闪烁 < 3Hz / `reduceMotion` 退化红线；本单只加呈现层动效常量，**不动 §3**）
  - 知识库必读：`K-052`（动效与玩法时序分层）、`K-249`（固定池槽零分配）、`K-253`（位图双腿可达性）、`K-258`（模块级 scratch 复用）

---

## 1. 背景与收口目标

包 A（`WXG-T-1285`）、包 B（`WXG-T-1286`）、包 C（`WXG-T-1290`）、前置资产批（`WXG-T-1292/1293`）与包 D1（`WXG-T-1291`）均已盲审 PASS。本单作为阶段 2（`2.8`）最后一个工程包，补齐以下 5 项后即可进行 **2.8 全阶段统一真机验证**：

1. **380ms 暖木亚麻卷帘进关轻转场**：消费 `WXG-T-1292` 方案 B `ui_curtain_linen.jpg`（燕麦麻帘 + 拼豆金珠滚边），左右镜像对开 `380ms` 单峰包络（`0→1` ease-out cubic，零往复、非阻塞输入、`reduceMotion` 立即跳过）；平滑遮盖真机切关首帧资源装配毛刺。
2. **取消选中 110ms 缓落归位（`J4-3` 余项①）**：棋盘或托盘已抬起珠取消选中（或静默清空选中且未发生落子/取回）时，复用 `FeedbackFx` 单个预分配落回槽做 `110ms` ease-out 平滑归位，消除瞬切归 0。
3. **托盘扩容 220ms 抽屉展开（`J4-3` 余项②）**：激励扩容 `12→24→48` 时，底板高度经 `220ms` `easeOutBack` 平滑伸展 + 新增行槽位按列左→右错峰淡入弹现（崩溃恢复时跳过动画直接就位）。
4. **顺收包 D1 遗留 P2-1 / P2-2 / P2-3**：
   - `P2-1`：`tools/scripts/serve-harness.mjs` 开放 `/play-assets/` 静态前缀，`dev/harness/main.ts` 补齐 `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` / `curtainLinen` 4 键真图加载；
   - `P2-2`：`CrashSnapshot` 增加可选 `runFlowScore?: number`（`CRASH_VERSION` 维持 `1`，老快照缺省归 `0`），强制杀进程恢复不丢已累计心流落珠分；
   - `P2-3`：顺手修正包 D1 4 处源码注释中的 `v2.26` 笔误为 `v2.27`。
5. **`JV-1` 48×48 全感官压测守卫 + `JV-2` 2.8 统一真机终验卡**：扩展 `tools/scripts/beads-ux03-bench.mjs` 增加 `C4` 全感官满载通道并写自动化守卫单测；产出 `production/qa/beads/phase2-juice-device-acceptance.md` 覆盖包 A–D2 真机多端验收与 Cocos `.meta` 导入核对。

---

## 2. 架构边界与铁律约束

- **L1**：零新增/编辑 `.scene` / `.prefab` / `.meta`（`ui_curtain_linen.jpg` 原样拷入 `cocos/assets/textures/`，`.jpg.meta` 留待本地 Cocos Creator 自动导入生成）；零新增 `games/beads/src/**/*.ts`。
- **L2 / L3**：零改动 `packages/framework/**`；`games/beads/src` 无 `import 'cc'`。
- **L4 / L5**：零 `Math.random()`；`buildRenderModel()` 纯只读；全部新动效状态驻留 `FeedbackFx` 并登记于 `FX_SHARD_FIELDS`。
- **零金样漂移**：11 态 UI 金样夹具（`wxg-t-298-ui-golden.json`）与 `bead-style-seal` 12/12 **全部零漂移，禁止修改夹具期望值**。`ui-golden-scenes.ts` 仅 `play` 态沿 `WXG-T-314` 先例推过 `LEVEL_ENTER_CURTAIN_MS` 取静息帧。
- **热路径零分配 & §3.8 红线**：所有新槽位构造期预分配、源码零非数组 spread（过 `check:es5spread`）、零裸 hex；全员单峰包络 0 往复，所有振荡周期 ≤ `1.5Hz`（< 3Hz）；`reduceMotion` 全链路优雅退化。

---

## 3. 接口、数据与数值契约

### 3.1 呈现层常量与纹理键（不进 `systems-index §3`）

- `games/beads/src/config/tuning/dialog.ts` — `DIALOG_CONTENT_TEXTURES` 新增 1 键（共 15 键）：
  - `curtainLinen: 'bitmap__ui_curtain_linen'`
- `games/beads/src/config/tuning/motion.ts` 新增（经 `config/tuning.ts` 导出）：
  - `LEVEL_ENTER_CURTAIN_MS = 380`（进关卷帘对开时长，ms）
  - `DESELECT_DROP_MS = 110`（取消选中缓落时长，ms）
  - `TRAY_EXPAND_MS = 220`（托盘扩容抽屉展开时长，ms）

### 3.2 零分配纯函数（`games/beads/src/view/scene-vfx.ts`）

1. `curtainSlideFraction(progress: number, reduceMotion: boolean): number`：`reduceMotion` 或越界 `<= 0` / `>= 1` 返 `1`（已完全打开），窗内 `(0,1)` 返 ease-out cubic `1 - (1 - p)^3`。
2. `curtainOverlayAlpha(progress: number, reduceMotion: boolean): number`：`reduceMotion` 或 `progress <= 0 || progress >= 1` 返 `0`；`p < 0.75` 返 `1`；`0.75..1` 线性淡出到 `0`。
3. `deselectDropLiftRatio(progress: number, startLiftRatio: number, reduceMotion: boolean): number`：`reduceMotion` 或 `progress <= 0 || progress >= 1` 或 `startLiftRatio <= 0` 返 `0`；窗内返 `clamp01(startLiftRatio) * (1 - p)^2`（ease-out 归位）。
4. `trayExpandDisplayHeight(fromH: number, toH: number, progress: number, reduceMotion: boolean): number`：`reduceMotion` 或 `progress <= 0 || progress >= 1` 返 `toH`；窗内以柔和 `easeOutBack`（超调系数 `c1 = 1.1`、结果钳不低于 `min(fromH, toH)`）从 `fromH` 插值至 `toH`。
5. `trayExpandRowAlpha(row: number, fromRows: number, col: number, progress: number, reduceMotion: boolean): number`：`reduceMotion` 或 `progress <= 0 || progress >= 1 || fromRows <= 0 || row < fromRows` 返 `1`；新增行按列左→右错峰（`delay = clamp01(col / 12) * 0.35`）在剩余窗口内从 `0→1` 线性淡入。

### 3.3 快照分片、FX 状态与触发契约

- `games/beads/src/game/state.ts` & `games/beads/src/game/snapshot-shards.ts`（全部登记进 `FX_SHARD_FIELDS`，默认初值中性 ⇒ 静态帧零命令）：
  - `curtainProgress: number`（`0..1`，`0` = 未播 / 已结束）
  - `deselectDropKind: number`（`0 = none | 1 = board | 2 = tray`）
  - `deselectDropRow: number`（默认 `-1`）
  - `deselectDropCol: number`（默认 `-1`）
  - `deselectDropSlot: number`（默认 `-1`）
  - `deselectDropLift: number`（`0..1`，默认 `0`）
  - `trayExpandProgress: number`（`0..1`，`0` = 未播 / 已结束）
  - `trayExpandFromRows: number`（默认 `0`）
- `games/beads/src/game/beads-game/feedback-fx.ts`：
  - 新增 `armLevelEnterCurtain()`（置 `_curtainElapsedMs = 0`，`step` 推进至 `LEVEL_ENTER_CURTAIN_MS` 归 `-1`）；
  - 新增 `armDeselectDrop(kind: 1 | 2, rowOrSlot: number, col: number, startLiftRatio: number)`（单槽覆写，推进至 `DESELECT_DROP_MS` 归 `-1`；若 `startLiftRatio <= 0` 不激活）；
  - 新增 `armTrayExpand(fromRows: number)`（记录 `fromRows`，推进至 `TRAY_EXPAND_MS` 归 `-1`）；
  - `resetForLevel()` 与 `clearComboPresentations()` 完整复位上述 3 组字段（零跨关/零封箱残留）。
- `games/beads/src/game/beads-game.ts` & `games/beads/src/game/beads-shell.ts`：
  - `BeadsGame` 公开 `armLevelEnterCurtain(): void`（非 `reduceMotion` 时调 `this._fx.armLevelEnterCurtain()`）；
  - 进关卷帘触发点：`BeadsShell._startLevel` / `_startDaily` / `_startZen` 切进对局装配后，以及 `BeadsGame.nextLevel()` / `retryLevel()` 装配后调用 `armLevelEnterCurtain()`；`init()` 与裸 `goToLevel()` **不触发**（保证测试/单帧夹具洁净）；
  - 取消选中缓落触发点：
    - `_clearTraySelection()`（当此前存在已选托盘槽且非紧接落子消费时，按当前选中槽与 `liftProgress` 调 `armDeselectDrop(2, slot, -1, liftProgress)`；落子成功后清除选中不播缓落）；
    - 盘面锚取消/换选（不伴随取回/直填消费时，若此前 `_boardSelected` 非空且 `liftProgress > 0`，调 `armDeselectDrop(1, prev.row, prev.col, liftProgress)`）；
  - 托盘抽屉展开触发点：`expandTray(animate = true)` 在 `this._tray.expand()` 前记 `prevRows = Math.ceil(this._tray.capacity / TRAY_COLS)`，扩容成功且 `animate && !reduceMotion` 时调 `this._fx.armTrayExpand(prevRows)`；`CrashSnapshotIO.apply()` 恢复扩容态传 `animate = false`（或通过 `tray.expand()` 已有路径本就不触发动画）。

### 3.4 视图渲染契约（`games/beads/src/view/play-page.ts`）

1. **进关亚麻卷帘 `drawLevelEnterCurtain(builder, snap)`**：置于 `drawPlayPage` 最末层（盖过盘面与 HUD，仅 `snap.curtainProgress > 0 && !snap.reduceMotion` 时绘制）：
   - `slide = curtainSlideFraction(snap.curtainProgress, snap.reduceMotion)`，`alpha = curtainOverlayAlpha(...)`，`alpha <= 0` 早退；
   - `halfW = DESIGN_W / 2`，`fullH = DESIGN_H + snap.hudDy + snap.capsuleBottom`，`offset = halfW * slide`；
   - 左半帘 `x = -offset, w = halfW, h = fullH`；右半帘 `x = halfW + offset, w = halfW, h = fullH`（右帘通过水平镜像/程序化对称中缝饰条与左帘居中闭合）；
   - 双腿渲染（K-253）：`menuBitmapReady(DIALOG_CONTENT_TEXTURES.curtainLinen)` 时左帘 `blit(curtainLinen, ...)`、右帘 `blit(curtainLinen, ..., flipX)`（若 `BlitCommand` 无 `flipX` 则对称绘制双帘 + 中缝金珠滚边条，⛔ 不改动 `framework` 渲染契约！）；缺图走程序化暖燕麦亚麻底 + 垂褶淡纹 + 中缝暖金饰条，零裸 hex。
2. **取消选中 110ms 缓落**：
   - 盘面珠绘制（`drawGrid`）：若该格非当前选中但满足 `snap.deselectDropKind === 1 && snap.deselectDropRow === r && snap.deselectDropCol === c && snap.deselectDropLift > 0 && !snap.reduceMotion`，对其应用衰减后的 `lift = SELECT_LIFT_PX * liftScale * snap.deselectDropLift` 与 `liftX`；
   - 托盘珠绘制（`drawTray`）：若该槽非当前选中但满足 `snap.deselectDropKind === 2 && snap.deselectDropSlot === idx && snap.deselectDropLift > 0 && !snap.reduceMotion`，对其应用衰减后的 `lift = SELECT_LIFT_PX * snap.deselectDropLift` 与 `liftX`。
3. **托盘扩容 220ms 抽屉展开（`drawTray`）**：
   - 仅当 `snap.trayExpandProgress > 0 && snap.trayExpandFromRows > 0 && snap.trayExpandFromRows < unlockedRows && !snap.reduceMotion` 时生效（静态帧 `trayExpandProgress === 0` 逐字节走旧式）：
   - 底板（外框/内框）高度按 `trayExpandDisplayHeight(fromLay.panelH, lay.panelH, snap.trayExpandProgress, false)` 向上展开（底缘 `panelBottom` 锚定不动）；
   - 新增行（`row >= snap.trayExpandFromRows`）槽位与珠子按 `trayExpandRowAlpha(row, snap.trayExpandFromRows, col, snap.trayExpandProgress, false)` 错峰淡入（alpha < 0.02 时跳过）。

### 3.5 P2-1 / P2-2 与 `JV-1` / `JV-2` 契约

- **P2-1（Cocos + Harness 双腿 4 键齐全）**：
  - `beads-blit-carrier.ts::BITMAP_ASSETS` 追加 `[DIALOG_CONTENT_TEXTURES.curtainLinen]: { path: 'ui_curtain_linen' }`；
  - `tools/scripts/serve-harness.mjs` 追加 `{ prefix: '/play-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'play') }`；
  - `dev/harness/main.ts::MENU_FILE` 追加 4 键指向 `/play-assets/{ui_combo_plaque_wood_9s,ui_combo_plaque_gold_9s,ui_badge_new_best,ui_curtain_linen}.png`。
- **P2-2（`CrashSnapshot.runFlowScore`）**：
  - `CrashSnapshot` 新增可选 `readonly runFlowScore?: number`（`CRASH_VERSION` 保持 `1`）；`parseCrashSnapshot` 缺失/非法降级 `0`，有限数向下取整钳 `[0, SETTLE_SCORE_MAX]`；`CrashSnapshotIO.capture/apply` 透传 `BeadsGame._runFlowScore`。
- **`JV-1`（`tools/scripts/beads-ux03-bench.mjs` 增 `C4` 全感官满载）**：
  - 在 `CHANNELS` 追加 `'C4'`，在 `C3` 基础上同时激活 16 槽冲击环 + 4 槽 Lv4 飘字 + Lv4 Fever 盘缘 + 4 槽飞钟 + 计时弹跳 + 托盘展开中点 + 取消缓落 + 卷帘中点，测量 `SYN-48x48` 120 帧耗时与命令数；专项单测验证 `C4` 帧渲染零抛错、命令数有界、`ShellPerfProbe` 60fps 稳态合约、所有振荡周期 ≤ `1.5Hz`。
- **`JV-2`（`production/qa/beads/phase2-juice-device-acceptance.md`）**：
  - 统一覆盖阶段 2 全部 6 批（包 A / B / C / D0 / D1 / D2）真机多端验收项：Cocos `.meta` 导入核对（4 张新图）、7 条新 ElevenLabs SFX 真机小喇叭听感、短震舒适度、无广告位 12 槽托盘点选、四阶递减心流与关卡分滚动、380ms 亚麻卷帘 / 110ms 缓落 / 220ms 抽屉展开、`reduceMotion` 全关停、世界观五问护栏。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增（3 件，零新增 `games/beads/src/**/*.ts`，零新增 `.meta`）
- `games/beads/cocos/assets/textures/ui_curtain_linen.jpg`（自 `games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/ui_curtain_linen.jpg` 原样拷入）
- `games/beads/tests/phase2-transition-polish-and-perf.test.ts`
- `production/qa/beads/phase2-juice-device-acceptance.md`

### 允许修改
- **源码（最多 14 件，由 `pnpm run framework:sync` 自动同步对应 Cocos 镜像，零新增 `src/*.ts`）**：
  - `games/beads/src/config/tuning/dialog.ts`
  - `games/beads/src/config/tuning/motion.ts`
  - `games/beads/src/config/tuning/gameplay.ts`（仅 P2-3 注释）
  - `games/beads/src/game/save-schema.ts`（仅 P2-3 注释）
  - `games/beads/src/systems/clear-panel.ts`（仅 P2-3 注释）
  - `games/beads/src/game/crash-snapshot.ts`
  - `games/beads/src/game/beads-game/crash-snapshot-io.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/beads-shell.ts`
  - `games/beads/src/view/scene-vfx.ts`
  - `games/beads/src/view/play-page.ts`
- **宿主、Harness 与压测脚本（4 件）**：
  - `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
  - `tools/scripts/serve-harness.mjs`
  - `dev/harness/main.ts`
  - `tools/scripts/beads-ux03-bench.mjs`
- **随迁测试（仅按契约同步，严禁削弱断言、严禁改金样夹具）**：
  - `games/beads/tests/ui-golden-scenes.ts`（仅 `play` 态推进越过 `LEVEL_ENTER_CURTAIN_MS`）
  - `games/beads/tests/dialog-content-menu.test.ts`
  - `games/beads/tests/dialog-content-play.test.ts`
  - `games/beads/tests/crash-snapshot.test.ts`（按需）
- **交接进度（2 件）**：
  - `production/specs/beads-phase2-transition-polish-and-perf-verify/tasks.md`
  - `production/specs/beads-phase2-transition-polish-and-perf-verify/checklist.md`

### ⛔ 严禁触碰
- `packages/framework/**`
- 任何 `.scene` / `.prefab` / `.meta` 与 `games/beads/cocos/settings/**`
- `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`（零改 §3）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 与 `bead-style-seal` 夹具（全部 11 态 + 12 封箱零漂移）
- 任何音频资产（`sfx-raw/*`、`audioAssets.ts`、`audio-voices.ts`）与 `games/beads/src/systems/sprint.ts`

---

## 5. Out of Scope

- 不改动 `packages/framework` 的 `BlitCommand` 接口（右帘对称绘制用现有 `blit`/程序化饰条实现，不加 `flipX` 字段）
- 不改动阶段 3/4 任务（单关好友榜面板、激励广告位正式接单、微信提审上传）
- 真机实际扫码跑完 `phase2-juice-device-acceptance.md` 归交付后的 **2.8 统一真机验证**（标 `[R]`，不阻塞代码盲审）

---

## 6. 验收场景（WHEN / THEN）

1. **S1 · 380ms 暖木亚麻卷帘进关转场与双腿/退化**：
   - WHEN 从 `BeadsShell` 进入普通/每日/禅意关，或通过 `nextLevel()` / `retryLevel()` 切关；THEN `curtainProgress` 在 `0..380ms` 内单峰推进至归 `0`，窗内渲染左右对称暖木亚麻卷帘（位图就绪走 `curtainLinen` blit，缺图走程序化暖亚麻），不阻塞对局点击，到点后 0 图元残留；`reduceMotion = true` 时跳过卷帘直接 0 图元。
2. **S2 · 110ms 取消选中缓落（棋盘 & 托盘）**：
   - WHEN 选中棋盘或托盘珠抬起后取消选中（未落子/未取回）；THEN `deselectDropKind` 置 `1` 或 `2`、`deselectDropLift` 在 `110ms` 内平滑由原抬起量衰减至 `0` 后归 `0`；落子成功清除选中不触发缓落；`reduceMotion = true` 直接归 0。
3. **S3 · 220ms 托盘扩容抽屉展开**：
   - WHEN `expandTray()` 将托盘从 1 行扩至 2 行（或 2→4 行）；THEN `trayExpandProgress` 在 `220ms` 内推进，`trayExpandDisplayHeight` 由旧高度平滑插值至新高度、新增行按列错峰淡入，到点归 `0` 与静态帧逐字节一致；崩溃恢复与 `reduceMotion` 跳过动画。
4. **S4 · P2-1 双宿主 4 键齐全 & P2-2 崩溃恢复保留 `_runFlowScore`**：
   - WHEN 检查 `DIALOG_CONTENT_TEXTURES`（15 键）；THEN `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` / `curtainLinen` 在 `beads-blit-carrier.ts` 与 `dev/harness/main.ts` 均完整登记，且 `check:assets` 0 孤儿 0 断链 0 死登记；
   - WHEN 局内累计 `_runFlowScore = 2400` 后触发崩溃写入再恢复；THEN 恢复后 `_runFlowScore === 2400`；载入不含 `runFlowScore` 的老 v1 崩溃快照降级为 `0` 且不丢档。
5. **S5 · `JV-1` 48×48 全感官压测与 §3.8 频闪守卫**：
   - WHEN 运行 `beads-ux03-bench.mjs`（含 `C4` 全感官满载）与专项单测；THEN `SYN-48x48` `C4` 零抛错、命令数与帧耗时稳定有界、全套振荡周期 ≤ `1.5Hz`（< 3Hz）、`ShellPerfProbe` 稳态合约通过。
6. **S6 · 全仓金样零漂移与 `verify` 26/26**：
   - WHEN 运行 `pnpm run framework:sync:check`、`ui-golden.test.ts`、`bead-style-seal.test.ts` 与 `pnpm run verify`；THEN 11 态 UI 金样与 12 封箱 **0 漂移**，26/26 全绿，且 `phase2-juice-device-acceptance.md` 已就绪供 2.8 统一真机验证。
