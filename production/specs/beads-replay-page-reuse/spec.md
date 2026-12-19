# 回放页全量资源复用与适配重构 Spec

- **Feature**: `beads-replay-page-reuse`
- **Task ID**: `WXG-T-1342`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（仅 `games/beads` 回放页视图/命中/壳层输入与几何）
- **Base Commit**: `b05df872ab4d05a1177050c5f3d021db86adc7a9`
- **Authoritative Sources**:
  - `games/beads/design/ux/bot-replay-spec.md`（回放页交互契约，注：结算入口尺寸漂移以代码/单测 `112×54` 为准，见 Out of Scope）
  - `games/beads/design/gdd/systems-index.md §3`（本单**不改**任何冻结常量）
  - `games/beads/src/view/play-page.ts`（`hudTimerCy`、`drawHollowOutlinedText`、`drawHud`、`drawPlayPage` 现有暖木资源真源）
  - `docs/architecture/control-manifest.md`（L1–L5 与视图层零状态）
  - `games/beads/tests/ui-golden.test.ts`（`play` 11 态金样必须零漂移）

## 1. Why

当前回放页（`games/beads/src/view/replay-page.ts`）采用「调用 `buildBeadsView` 画完整个对局页，再硬铺 `REPLAY_COVER_TOP/BOTTOM` 两块纯色矩形」的反模式，存在以下缺陷：
1. Cocos 上 `hudClock` 容器与位图 UI 层（`BlitLayerUI`）高于根 `Graphics`，矩形遮罩有穿帮风险，且每帧白画整套隐藏 HUD/道具/展开钮；
2. `REPLAY_COVER_TOP`（`y∈[1100,1334]`）与 `PUZZLE_BAND`（`yMax=1120`）重叠 20px；`REPLAY_COVER_BOTTOM`（`y∈[0,260]`）压住 `TRAY_BAND` 下缘（`yMin=216`）与展开态托盘；
3. 未适配 `liveDesignHeight()` / `hudDy` / `safeTop` / `capsuleBottom` / `safeBottom`（底部时间文字 `y=58` 落入 `SAFE_BOTTOM_H=68` 安全区）；
4. 进度条缺滑块且 `_readReplayInput()` 仅响应 `justDown`，不支持拖动 seek；
5. 转场 `dy` 位移与对局页 `shakeS` 变换叠加会露缝；
6. 顶/底控件仍为旧程序化 `paper/wood` 按钮与旧式 `回放 · 第 N 关` 标题，与对局页新暖木体系割裂。

目标（**方案 A · 零新切图全复用**）：去掉遮罩覆盖法，复用对局页全部布局带位与暖木贴图/组件（`MENU_TEXTURES.btnCircle`、`MENU_TEXTURES.hudTimerWood`、`drawHollowOutlinedText`、`WOOD_CONTROL_INK`），只按回放差异替换顶栏内容与底部传输带，**不新增任何图片资产**。

## 2. What Changes

- `games/beads/src/config/tuning/replay-ui.ts`: 新增纯函数 `replayChromeLayout(snap)` 作为绘制（`replay-page.ts`）与命中（`replay-transport.ts`）的**单一几何真源**，按 `hudDy` / `safeTop` / `capsuleBottom` / `safeBottom` 动态计算退出圆钮、状态木牌、关标、传输带（播放/暂停、进度条轨道与热区、倍速、时间标签）位置；标记 `REPLAY_COVER_TOP/BOTTOM` 弃用或移除（视单测引用决定）。
- `games/beads/src/view/play-page.ts`:
  - 为 `drawPlayPage` 增加可选末参 `options?: PlayPageRenderOptions`（默认全关，**对局默认路径逐字节不变**）；
  - 当 `options?.replayMode === true` 时：跳过 `drawHud`、`drawPowerupBand`、`drawExpandButton`、`drawCameraNavigation`、`drawLevelEnterCurtain` 及 `shakeS` 全局变换（避免转场露缝与震屏带偏控件）；背景/棋盘/飞豆/托盘/扫光/连击 VFX 全部原样复用；
  - 导出复用助手 `hudTimerCy`、`drawHollowOutlinedText`（仅加 `export`，不改函数体）。
- `games/beads/src/view/view-model.ts`: 为 `buildBeadsView` 增加可选末参 `options?: PlayPageRenderOptions` 透传给 `drawPlayPage`；`options?.replayMode === true` 时跳过结算彩带/相位横幅/买确认。
- `games/beads/src/view/replay-page.ts`:
  - 移除 `REPLAY_COVER_TOP` / `REPLAY_COVER_BOTTOM` 硬遮罩与旧式 `drawButton('paper'/'wood')` 传输控件；
  - 改用 `buildBeadsView(..., { replayMode: true })`；
  - 顶栏左：复用 `MENU_TEXTURES.btnCircle`（缺图回退暖木圆底），叠返回箭头矢量（`WOOD_CONTROL_INK.confirmText`）；
  - 顶栏中：复用 `MENU_TEXTURES.hudTimerWood`（缺图回退暖木胶囊）显示来源与状态（如 `演示 · 回放中` / `上一局 · 已暂停` / `已结束`）；
  - 顶栏下：复用 `drawHollowOutlinedText` 展示 `回放 · 第X-X关 大关名 小关名`（无大关归属回退 `回放 · 第 N 关`）；
  - 底部传输带：锚在 `POWERUP_BAND` 槽位（且底缘抬出 `safeBottom` 安全区，绝不压 `TRAY_BAND` 下缘）；左「播放/暂停圆木钮（`btnCircle` 或暖木圆底 + ▶/⏸）」、中「暖木轨道 + 填充 + 圆形滑块 + 居中 `已播 / 总长`（或静态 `定位中…`）」、右「倍速暖木钮（`1x/2x/4x`）」；
  - `drawReplayEndBar` 原样保留（`drawDialogTemplate('short', 2, false)` 零改动）。
- `games/beads/src/systems/replay-transport.ts`: `hitReplayPage` 新增可选参数 `layout?: ReplayChromeLayout`（缺省用基准档 `replayChromeLayout()`，保持旧单测兼容），确保真机 `hudDy/safeBottom` 偏移后热区与绘制严格同源。
- `games/beads/src/game/beads-shell.ts`: `_readReplayInput()` 支持**拖动 seek**（记录 `_replaySeeking: boolean`；`justDown` 命中 `'seek'` 开启拖动，`isDown` 期间持续按指针 x 映射进度条比例更新 `player.seek(...)` 并刷新静态 `定位中…` 提示，`justUp` 或 `!isDown` 结束拖动；淡出中吞掉全部输入）；`tapReplay` 透传当前快照算出的 `replayChromeLayout`。
- `games/beads/tests/replay-page.test.ts`: 补齐长屏/安全区动态布局同源断言、进度条拖动 seek 断言、以及回放页渲染命令中不含 `REPLAY_COVER_TOP/BOTTOM` 硬遮罩与包含暖木复用命令的断言。

## 3. 接口、数据与数值契约

- **导出符号与签名**：
  - `games/beads/src/view/play-page.ts`:
    - `export interface PlayPageRenderOptions { readonly replayMode?: boolean; }`
    - `export function drawPlayPage(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette, inks: BeadInks, zoomControlsVisible: boolean, options?: PlayPageRenderOptions): void`
    - `export function hudTimerCy(snap: BeadsSnapshot): number`
    - `export function drawHollowOutlinedText(builder: RenderModelBuilder, cx: number, cy: number, text: string, font: string): void`
  - `games/beads/src/view/view-model.ts`:
    - `export function buildBeadsView(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette, inks: BeadInks, options?: PlayPageRenderOptions): void`
  - `games/beads/src/config/tuning/replay-ui.ts`:
    - `export interface ReplaySafeMetrics { readonly hudDy: number; readonly safeTop: number; readonly capsuleBottom: number; readonly safeBottom: number; }`
    - `export interface ReplayChromeLayout { readonly exitRect: ReplayRect; readonly statusCy: number; readonly levelInfoY: number; readonly playRect: ReplayRect; readonly speedRect: ReplayRect; readonly progressHit: ReplayRect; readonly progressTrack: ReplayRect; readonly timeLabelY: number; }`
    - `export function replayChromeLayout(m?: ReplaySafeMetrics): ReplayChromeLayout`
      - 基准档（无参或全 0）：`exitRect` / `statusCy` 与 `drawHud` 的 `gearCx/gearCy`、`hudTimerCy` 对齐；底部传输带底缘 `>= Math.max(SAFE_BOTTOM_H, m.safeBottom)`（若 `m.safeBottom > 0` 按 `m.safeBottom + 8` 抬起，否则落回 `POWERUP_BAND.yMin` 附近且时间文字恒在安全区之上；不高于 `TRAY_BAND.yMin = 216`）。
      - 仍保留 `REPLAY_EXIT_RECT` / `REPLAY_PLAY_RECT` / `REPLAY_SPEED_RECT` / `REPLAY_PROGRESS_HIT` / `REPLAY_PROGRESS_TRACK` 基准常量（由 `replayChromeLayout()` 派生或保持向后兼容，确保旧调用方/测试零破坏）。
  - `games/beads/src/systems/replay-transport.ts`:
    - `export function hitReplayPage(x: number, y: number, ended: boolean, layout?: ReplayChromeLayout): ReplayHit`
- **数值与色板真源**：
  - 复用 `MENU_TEXTURES.btnCircle`、`MENU_TEXTURES.hudTimerWood`、`WOOD_CONTROL_INK`（`games/beads/src/config/wood-palette.ts`）、`TIMER_CAPSULE`、`MENU_TOPBAR_X`、`MENU_TOPBAR_VISUAL_D`、`MENU_PLACEMENT`、`POWERUP_BAND`、`SAFE_BOTTOM_H`、`UI_FONT`。
  - ⛔ 禁止新增图片切图，禁止新增裸 hex 色值。
  - ⛔ 热路径（`renderReplayPage` / `replayChromeLayout`）注意零不必要对象分配（可在壳层/视图复用静态 buf 或仅在 `renderReplayPage` 轻量使用，严禁在 `update/step` 内 `new` 集合）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（零新增业务文件、零新增图片资产）

### 允许修改
- `games/beads/src/config/tuning/replay-ui.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/view-model.ts`
- `games/beads/src/view/replay-page.ts`
- `games/beads/src/systems/replay-transport.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/tests/replay-page.test.ts`
- `production/specs/beads-replay-page-reuse/tasks.md`
- `production/specs/beads-replay-page-reuse/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/core/**`（L2）
- ⛔ `games/*/src` 新增 `import 'cc'`（L3）
- ⛔ `games/beads/src/config/tuning/` 下非 `replay-ui.ts` 的冻结常量、`systems-index.md §3`
- ⛔ `games/beads/tests/fixtures/wxg-t-298-ui-golden.json`（默认 `play` 路径零改动，金样必须零漂移）
- ⛔ `games/breakout/` 或其他游戏目录

## 5. Out of Scope（明确不做）

- ❌ 不新增或修改任何 PNG/JPG 切图资产（零新切图）。
- ❌ 不修改 `drawReplayEndBar` 的弹窗模版（`WXG-T-1247` 已对齐暖木凹槽）。
- ❌ 不修改结算页回放入口按钮尺寸（`112×54` 保持不变，文档漂移可后续统一修订）。
- ❌ 不改动回放录制/解码格式与 `ReplayPlayer` 同步重演机制（仍保持静态 `定位中…` 250ms 提示）。
- ❌ 不改 `games/beads/cocos/assets/**` 镜像（除非仓库已有同步脚本且由用户明确要求）。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（全复用无遮罩）
- **WHEN** 进入回放页（`bot-demo` 或 `own-last`），渲染一帧 `renderReplayPage`
- **THEN** 调用 `buildBeadsView(..., { replayMode: true })`；不发出 `REPLAY_COVER_TOP/BOTTOM` 整幅底色覆盖矩形；不调用 `drawHud` / `drawPowerupBand` / `drawExpandButton` / `drawCameraNavigation` / `drawLevelEnterCurtain`；顶栏左退出、顶栏中状态牌、顶栏下镂空关标（`第X-X关 大关名 小关名`）与底部传输带均使用暖木色板与现有贴图键渲染；播完正常展示 `drawReplayEndBar`。

### Scenario: 长屏与安全区动态适配
- **WHEN** 传入非零安全区指标（如 `hudDy = 120, safeTop = 44, capsuleBottom = 160, safeBottom = 96`）
- **THEN** `replayChromeLayout` 将退出钮与状态牌随顶部安全区移动、底部传输带与时间文字底缘抬至安全区之上；`hitReplayPage(..., layout)` 对同组按钮中心返回正确命中，对基准旧坐标不再误命中。

### Scenario: 进度条点击与拖动 seek
- **WHEN** 指针在 `progressHit` 内 `justDown`，随后保持 `isDown` 横向拖动至 75% 位置，再 `justUp`
- **THEN** 拖动期间持续调用 `player.seek(...)` 更新播放进度至 ≈75% 并显示静态 `定位中…` 提示；`justUp` 后结束拖动，再在进度条外移动不误触 seek；淡出转场中拖动/点击全部吞掉。

### Scenario: 边界 / 空快照 / 无效录像
- **WHEN** `src.snapshot === null`（无效录像）或 `model.durationMs === 0` 或 `model.progress` 越界（`<0` / `>1`）
- **THEN** 不抛错、安全降级（进度条滑块钳位到 `[0, 1]`，时间显示 `00:00 / 00:00`，标题回退 `回放 · 第 N 关`）。

### Scenario: 对局页金样零漂移
- **WHEN** 运行 `ui-golden.test.ts` 与 `replay-page.test.ts`
- **THEN** 全部 13/13 金样断言与回放页全部断言通过，零基准修改。
