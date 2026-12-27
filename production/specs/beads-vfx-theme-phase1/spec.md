# 装扮馆光效主题（`VfxTheme`）一期可感升级 Spec

- **Feature**: `beads-vfx-theme-phase1`
- **Task ID**: `WXG-T-1447`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `d5026b573a24e832bbd176947d312dfab6e2129c`
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-theme-system-design.md`（全案设计与一期/二期演进真源）
  - `games/beads/src/config/vfx-themes.ts`（`VfxTheme` 注册表与 S1 色彩红线唯一真源）
  - `games/beads/src/config/tuning/menu-shop-cat.ts`（`VFX_THEME_PRICES_COINS` 定价真源，本单不改价）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源，本单零改动）
  - `knowledge/lessons/` 命中教训：`K-045`（并发脏件只暂存本单文件）、`K-046`（工作树领号防撞）、`K-169`/`K-172`（台账列与详情标题格式）、`K-243`（存量红只报不修）、`K-258`（热路径预分配槽位同形）
- **上下文读取预算声明**：
  - `games/beads/src/config/vfx-themes.ts`（169L，≈ 2.5k tok）
  - `games/beads/src/view/play-page.ts`（232L，≈ 3.5k tok）
  - `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`（276L，≈ 4.2k tok）
  - `games/beads/src/view/play-page/draw-tray.ts`（681L，仅读非经典底槽绘制段，≈ 4.0k tok）
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`（586L，仅读 `drawTimeBonusFlies`，≈ 2.0k tok）
  - `games/beads/src/view/play-page/draw-powerup-band.ts`（499L，仅读 `drawSweep`，≈ 2.0k tok）
  - `games/beads/src/view/scene-vfx/finale-and-confetti.ts`（471L，仅读 `drawFinaleFireworks`，≈ 3.5k tok）
  - `games/beads/src/view/skins-content/{theme-cards,confirm-page}.ts` + `skins-content.ts`（合计 ≈ 11.0k tok）
  - `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（仅读 `vfx-tray` 分支，≈ 3.0k tok）
  - `games/beads/src/view/toast-view.ts` + `games/beads/src/ui/ui-root.ts`（290L，≈ 4.0k tok）
  - 合计必读 ≈ **39.7k tok**（远低于 60k 上限；`tests/vfx-theme-and-tray-skins.test.ts` 1,613L 按需局部检索 S1/S2/S6 相关段落，不整读）。

> **工作树并发态说明（K-045 / K-243）**：当前仓库工作树存在先序未提交改动（珠面样式与装扮馆卡片高度调整，含 `bead-styles/*`、`skins-geometry.ts` 等），且已知存在与本单无关的存量测试失败（`bead-style-settings.test.ts` 4 例、`beads-shell.test.ts` 3 例）。执行端须严守本单白名单、只报不修存量红、提交时仅暂存本单白名单文件。

## 1. Why

当前装扮馆光效（`vfx-tray`）虽已打通存档与买卖通路，但局内体感过弱：高频落子仅画细圆环与极小圆点（且 900 豆「金箔星尘」甚至禁用落子星屑）、道具扫光/加时飞钟/通关礼花未接入主题、「暖木原韵（350 豆）」与默认「经典原木」9 色完全撞色、装扮馆卡片未展示特效形态且缺少买卖反馈，另伴随余额不足点击确认购买时 Toast 不可见的交互缺陷。一期在不引入任何新 PNG/音频资产的前提下，固化面向二期零破坏的 5 通道 `VfxTheme` 契约，并把高频落子与全链路高潮特效做到「换上即有明显体感」。

## 2. What Changes

- `games/beads/src/config/vfx-themes.ts`：升级 5 通道 `VfxTheme` 类型契约（含二期预留可选字段）；为 5 套主题补齐 `impactStyle`、`tagline`、`colorWaveBurst`、`finaleTintRatio`；修正 `warm-wood-origin` 暖琥珀色板消除撞色。
- `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`：`drawImpactEffects` 按 `theme.impactStyle` 差异化绘制（双暖晕 / 旋转椭圆樱瓣 / 错拍双圈水波 / 旋转四角星芒，均复用模块级 `polygon` 缓冲零分配）；恢复 `gold-stardust` 落子星屑；单色齐备爆发改读 `theme.colorWaveBurst`；烫熨拍 4 星屑开放给全部非经典主题；补齐 `reduceMotion` 静态降级。
- `games/beads/src/view/play-page.ts`、`draw-powerup-band.ts`、`draw-combo-vfx.ts`、`scene-vfx/finale-and-confetti.ts`、`draw-tray.ts`：透传 `theme` 至 `drawSweep`、`drawTimeBonusFlies`、`drawFinaleFireworks`（预分配零分配配色缓冲）；增强非经典程序化托盘的顶部内凹阴影与底缘柔光。
- `games/beads/src/view/skins-content/{theme-cards,confirm-page}.ts`、`skins-content.ts`、`game/beads-shell/meta-action-coordinator.ts`：卡片右上按 `impactStyle` 绘专属光效微标；确认页展示 `theme.tagline` 并统一入口文案为「光效」；补齐 `vfx-tray` 购买/穿戴音效与成功 Toast。
- `games/beads/src/view/toast-view.ts`、`games/beads/src/ui/ui-root.ts`（按实查结果最小修复）：修复确认弹窗打开时余额不足 warning Toast 不显示的层级/显隐或坐标问题。
- `games/beads/tests/vfx-theme-phase1-effects.test.ts`（新增 ≤400L）：覆盖 5 套色板去重、4 种 `impactStyle` 指令流形态断言、全链路接通、`reduceMotion` 降级、装扮馆反馈与余额不足 Toast 回归。
- 同步 `games/beads/cocos/assets/scripts/game/**` 对应镜像（通过 `node tools/scripts/sync-framework-to-cocos.mjs`）。

## 3. 接口、数据与数值契约

### 3.1 导出类型与契约（`games/beads/src/config/vfx-themes.ts`）

```ts
export type VfxImpactStyle =
    | 'classic'
    | 'amber-bloom'
    | 'sakura-petal'
    | 'water-ripple'
    | 'gold-glint';

export interface VfxColorWaveBurstSpec {
    readonly maxMs: number;
    readonly starCount: number;
}

export interface VfxTrayVisualSpec {
    readonly outerTextureKey?: string;
    readonly innerTextureKey?: string;
}

export interface VfxFlightTrailSpec {
    readonly style: 'none' | 'warm-glow' | 'petal-drift' | 'water-drop' | 'gold-dust';
    readonly maxParticles: number;
}

export interface VfxAudioAccentSpec {
    readonly impactOverlayKey?: string;
    readonly comboOverlayKey?: string;
}
```

`VfxTheme` 保留全部现有字段（含 `stardustFlashOnly` / `stardustFlashMaxMs` 向后兼容）并新增：
- `readonly tagline: string`
- `readonly impactStyle: VfxImpactStyle`
- `readonly colorWaveBurst: VfxColorWaveBurstSpec`
- `readonly finaleTintRatio: number`
- `readonly trayVisual?: VfxTrayVisualSpec`（二期预留，一期省略）
- `readonly flightTrail?: VfxFlightTrailSpec`（二期预留，一期省略）
- `readonly audioAccent?: VfxAudioAccentSpec`（二期预留，一期省略）

### 3.2 锁定主题参数与色板真源

- **仅 `warm-wood-origin` 色板调整为**（已验过 S1 门禁）：
  - `trayOuterFrame: '#A85A34'`、`trayOuterBorder: '#6E341A'`、`trayOuterHighlight: '#D68E64'`
  - `trayInnerWell: '#F4EAE1'`（`S_hsv = 0.078 ≤ 0.12`）
  - `traySlotRing: '#522714'`、`ink: '#4E2312'`（`CR ≈ 11.7:1 ≥ 4.5:1`）
  - `vfxAccent: '#E8A068'`（`S_hsv = 0.552 ≤ 0.60`）
  - `vfxGlow: '#F5C49B'`、`vfxSecondary: '#DB9560'`
- **5 套主题新字段锁表**：
  - `classic`：`impactStyle: 'classic'`，`tagline: '经典木纹底槽与原版光效'`，`colorWaveBurst: { maxMs: 0, starCount: 0 }`，`finaleTintRatio: 0`
  - `warm-wood-origin`：`impactStyle: 'amber-bloom'`，`tagline: '琥珀底槽 · 暖金双晕落子与琥珀礼花'`，`colorWaveBurst: { maxMs: 0, starCount: 0 }`，`finaleTintRatio: 0.55`
  - `window-sakura`：`impactStyle: 'sakura-petal'`，`tagline: '樱木底槽 · 落子樱瓣飘散与樱粉礼花'`，`colorWaveBurst: { maxMs: 0, starCount: 0 }`，`finaleTintRatio: 0.65`
  - `celadon-ripple`：`impactStyle: 'water-ripple'`，`tagline: '青瓷底槽 · 落子双圈涟漪与碧波扫光'`，`colorWaveBurst: { maxMs: 0, starCount: 0 }`，`finaleTintRatio: 0.65`
  - `gold-stardust`：`impactStyle: 'gold-glint'`，`tagline: '鎏金底槽 · 四角星芒落子与齐备星尘'`，`colorWaveBurst: { maxMs: GOLD_STARDUST_FLASH_MAX_MS, starCount: 6 }`，`finaleTintRatio: 0.7`

### 3.3 渲染签名扩展（均带可选 `theme?: VfxTheme` 保向后兼容）
- `games/beads/src/view/play-page/draw-powerup-band.ts`: `export function drawSweep(builder: RenderModelBuilder, snap: BeadsSnapshot, theme?: VfxTheme): void`
- `games/beads/src/view/play-page/draw-combo-vfx.ts`: `export function drawTimeBonusFlies(builder: RenderModelBuilder, snap: BeadsSnapshot, theme?: VfxTheme): void`
- `games/beads/src/view/scene-vfx/finale-and-confetti.ts`: `export function drawFinaleFireworks(builder: RenderModelBuilder, snap: BeadsSnapshot, theme?: VfxTheme): void`

### 3.4 门禁与切片契约
- `classic` 及未知 `vfxThemeId` 100% 走既有代码分支（S2 逐字节零漂移）。
- U1 急迫红框与 M2 青瓷冻框优先级严格高于主题盘缘光晕（S4）。
- 所有新增逻辑禁止裸 hex（白名单外）、禁止 `Math.random()`、禁止 `import 'cc'`、禁止热路径新建数组/对象（`polygon` 顶点与礼花配色表均使用模块级预分配缓冲）。
- 新增测试独立建文件 `games/beads/tests/vfx-theme-phase1-effects.test.ts`（≤ 400L），不向 1,613 行的 `vfx-theme-and-tray-skins.test.ts` 堆砌新场景；不新增 `config/tuning.js` barrel 导入。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/vfx-theme-phase1-effects.test.ts`

### 允许修改
- `games/beads/src/config/vfx-themes.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/play-page/draw-tray.ts`
- `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
- `games/beads/src/view/play-page/draw-combo-vfx.ts`
- `games/beads/src/view/play-page/draw-powerup-band.ts`
- `games/beads/src/view/scene-vfx/finale-and-confetti.ts`
- `games/beads/src/view/skins-content/theme-cards.ts`
- `games/beads/src/view/skins-content/confirm-page.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/src/view/toast-view.ts`（仅当余额不足 Toast 根因在此文件时改动）
- `games/beads/src/ui/ui-root.ts`（仅当余额不足 Toast 根因在此文件时改动）
- `games/beads/tests/vfx-theme-and-tray-skins.test.ts`（仅允许适配因 `gold-stardust` 恢复落子星屑或 `warm-wood-origin` 去撞色而失效的既有断言，禁止削弱核心门禁）
- 上述 `games/beads/src/**` 对应的 `games/beads/cocos/assets/scripts/game/**` 镜像文件（由 `sync-framework-to-cocos.mjs` 生成）
- `production/specs/beads-vfx-theme-phase1/tasks.md`
- `production/specs/beads-vfx-theme-phase1/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ 任何 PNG/音频美术资源文件（一期严守 0 新资产）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量、`VFX_THEME_PRICES_COINS` 定价、`SAVE_VERSION` / `META_SAVE_VERSION`
- ⛔ `packages/framework/src/**` 与 `games/breakout/**`
- ⛔ 工作树中既有的并发未提交改动文件（如 `bead-styles/*`、`skins-geometry.ts` 等）

## 5. Out of Scope（明确不做）

- ❌ 二期专属 9-slice 托盘手绘纹理（樱木/青瓷/金箔/琥珀 PNG）
- ❌ 二期飞行珠轻尾迹粒子（`drawFlights` 暂不加尾迹）
- ❌ 二期主题专属叠加音效（风铃/水滴/金箔清响）与装扮馆确认页实时动态试看盒
- ❌ 光效收集印章成就、激励视频「试用 1 局」
- ❌ 修改光效定价、折扣券规则或存档版本号
- ❌ 修复本单之外的既有存量测试红（`bead-style-settings.test.ts` / `beads-shell.test.ts`）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 正常主路径 — 4 套非经典主题高频落子形态可辨
- **WHEN** 玩家分别穿戴 `warm-wood-origin`、`window-sakura`、`celadon-ripple`、`gold-stardust` 并触发落子冲击（`impactTimer > 0`、`reduceMotion = false`）
- **THEN** 4 套主题各自输出对应 `impactStyle` 的差异化指令集（`amber-bloom` 双圆环、`sakura-petal` 多边形花瓣、`water-ripple` 错拍双圈水波、`gold-glint` 旋转四角星多边形 + 星屑），且与 `classic` 渲染流明显不同。

### Scenario 2: 正常主路径 — 高潮全链路与装扮馆闭环
- **WHEN** 穿戴非经典主题触发道具扫光（`drawSweep`）、连击加时飞钟（`drawTimeBonusFlies`）、烫熨拍 4（`ironStage === 4`）、通关礼花（`drawFinaleFireworks`），或在装扮馆购买/穿戴光效
- **THEN** 4 处高潮均消费主题色板；装扮馆卡片绘制对应 `impactStyle` 微标、确认页显示 `theme.tagline`、购买与穿戴触发音效与成功 Toast。

### Scenario 3: 边界 / 空状态 / 降级 — 经典零漂移与 `reduceMotion`
- **WHEN** 穿戴 `classic` 或传入空/未注册 `vfxThemeId`
- **THEN** 渲染指令流与改造前逐字节一致（S2 零漂移）；当 `reduceMotion === true` 时非经典落子不输出旋转/散射多边形与星屑，仅保留柔和单环；当 `colorWaveBurst.maxMs === 0` 或耗时 `> 300ms` 时色波爆发输出 0 命令。

### Scenario 4: 异常 / 交互拦截 — 豆子不足点击确认购买
- **WHEN** 玩家豆子余额小于商品价格，在装扮馆确认弹窗点击「确认购买」
- **THEN** 不扣豆、不解锁、不静默无反应，在弹窗之上清晰显示 warning Toast「豆子不足，还差 X 豆」。
