# 《千面拼豆》台面垫 V2.1 主题重构、UI 染色统一与交互式微呼吸 Spec

- **Feature**: `beads-table-mat-v2`
- **Task ID**: `WXG-T-1472`
- **Target**: `beads`（`games/beads/src/` + `games/beads/cocos/assets/scripts/host/` + `games/beads/tests/`，⛔ 零改动 `packages/framework/src/**`）
- **Orchestration Mode**: `跨域编排子包`（Wave 1 / 共 3 波：本单 = 核心工程、UI 染色统一、可见区 4 槽渲染、交互式微呼吸与海报导出修复；Wave 2 = 17 张新 PNG 美术生产 + Cocos 编辑器 `.meta` 签发与旧 109 张磁盘旧图清理；Wave 3 = 装扮馆台面垫「看视频免费试用 1 局」3 钮状态机与广告流接入）
- **Base Commit**: `242732dce71a1fbd6a8361decc6948521d49639a`
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-29-table-mat-v2-breathing-themes.md`（V2.1 定稿版，三项裁决唯一设计真源）
  - `games/beads/design/worldview-bible.md`（§2.1 午后左上统一光照、§4.2 静底红线 `S_hsv <= 0.12 && V >= 0.78`）
  - `games/beads/design/gdd/systems-index.md §3`（§3.1 布局带 `PUZZLE_BAND` / `TRAY_BAND` / `HUD_BAND` / `CAPSULE_AVOID`、§3.8 明度双编码）
  - `docs/architecture/control-manifest.md`（§0 L1–L6、§2 热路径零分配、§3 数据驱动、§20 UI 守则）
  - `docs/architecture/adr/ADR-0029`（`BlitFx` 扩展契约）、`ADR-0030`（`BackBlitLayer` 与 `dirtyGate`）、`ADR-0040`（`contracts/render.ts` 冻结契约）
  - `knowledge/lessons/` 命中条目：`K-045`（隔离并发 WIP 严禁整树 `git add`）、`K-108`/`K-110`（防宿主静默降级与双端字段漏读）、`K-120`（资产与 `.meta` 成对管理）、`K-186`（弹窗缩放同轴换算）、`K-243`（旧构建产物披露口径）、`K-258`（热路径复用槽全字段覆写）
- **上下文读取预算声明**：`2026-12-29-table-mat-v2-breathing-themes.md`（≈4.2k tok）+ `config/skins/{registry,cool-violet,warm-paper,mat-variants}.ts`（≈5.5k tok）+ `view/{table-mat-surface,ui-tint-fx}.ts`（≈4.0k tok）+ `view/play-page/{draw-tray.ts L120-210, hud/widgets.ts}`（≈2.5k tok）+ `view/settings-content*.ts`（≈3.5k tok）+ `ui/poster-export.ts`（≈1.6k tok）+ `cocos/.../host/beads-blit-carrier.ts`（分段读 L230-390、L1110-1260、L1710-1760，≈4.5k tok）+ `cocos/.../BeadsBootstrap.ts`（L145-315，≈3.0k tok）≈ **总 28.8k tok**（远低于 60k 上限；`beads-blit-carrier.ts` / `BeadsBootstrap.ts` 严守按行区间局部读）。

## 1. Why（含阶段 0 域拆分诊断）

一期台面垫（`冷紫灰` / `浅樱亚麻` / `青瓷素布` + A/B/C 三档比选）存在四大短板：① 四套底色均偏清冷素雅、情绪钩子弱且底部 `bl`/`br` 角贴被托盘和道具带遮挡 70%–85%；② `draw-tray.ts` 在非经典 `VfxTheme` 下覆写托盘色，与台面垫 `uiTint` 产生撞色割裂，完成度进度条亦未跟随主题换色；③ 静态桌面缺少有生命感的微呼吸与操作反馈；④ `poster-export.ts` 离屏导出未注入纹理与 `BlitResolver`，导致 5:4 微信分享卡丢失底纹与角饰。

**阶段 0 域拆分结论**：本次 V2.1 横跨「配置色表与渲染视图」「Cocos 宿主微呼吸与海报导出」「美术 17 张切图与编辑器 `.meta`」「装扮馆台面垫试用状态机」四个域。为严控单包风险与 `.meta` 边界，拆分为 3 波：本单（Wave 1）完成全部确定性代码闭环与缺图程序化降级，使贴图入库后零代码即可点亮。

## 2. What Changes

- **色表与配置收口**：更新 `registry.ts` / `cool-violet.ts` / `warm-paper.ts` 的 9 枚静底色表、8 键 `SkinUiTintTokens`（新增 `progressFillTint`）及新版文案；收口 `mat-variants.ts` 为 V2.1 的 18 张纹理清单（3 底纹 + 12 定制可见区贴片 + 3 呼吸精灵）、4 槽可见区配置（`tl`/`tr`/`wl`/`wr`）与交互呼吸纯数据参数表；移除设置页 A/B/C 切换行（保留 `save-schema.ts` 旧字段读取兼容以防旧档崩溃）。
- **局内 UI 染色统一**：`ui-tint-fx.ts` 透出 `progressFillTint` 与底纹 `mulTintFx` 缓存；`draw-tray.ts` 解除 `!theme.isClassic` 托盘覆写分支（托盘外框/内槽恒归台面垫 `uiTint`，同时将文件收进 `≤ 702L` 棘轮）；`hud/widgets.ts` 进度条接入 `uiTint`（默认暖纸逐像素等价旧暖木金）。
- **4 槽可见区渲染与装扮馆缩微实景**：重构 `table-mat-surface.ts`，Layer 1 高白底纹走 `mulTintFx(skin.tokens.background)`，Layer 2 锚定 `tl`/`tr`（避让微信胶囊）与 `wl`/`wr`（盘托腰带左右两翼，宽屏贴外扩翼）；升级 `drawTableMatPreviewSwatch` 为零 `clip` 缩微桌面实景（染色底纹 + 主题微标 + 迷你配套木框/进度条色影 + 动态角标）。
- **Cocos 宿主交互式微呼吸 + 海报导出修复**：`beads-blit-carrier.ts` 切换 V2.1 18 枚纹理注册、`NO_TRIM_TEXTURE_IDS`、`BackAmbient` 固定层与离屏海报纹理注册导出；新增 `games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`（6 槽常驻 `Sprite` 池、30 FPS 步进、查表相位零随机、订阅 `vfx:emit` 驱动 `pulseEnergy` 交互脉冲、接入 `VfxQualityGovernor` 与 `reduceMotion` 熔断）；`BeadsBootstrap.ts` 同步页面显隐与事件脉冲；`games/beads/src/ui/poster-export.ts` 补齐 `textureRegistry` / `createTintBlitResolver` 离屏渲染接线。
- **单测更新与聚焦新增**：同步 `table-mats.test.ts`、`ui-theme-tint.test.ts`、`vfx-theme-and-tray-skins.test.ts`（S3 口径）、`table-mat-abc-variants.test.ts`、`pause-settings.test.ts`，并新增聚焦单测 `games/beads/tests/table-mat-v2-breathing.test.ts`（≤ 400L）。

## 3. 接口、数据与数值契约

### 3.1 静底 9 键与 `SkinUiTintTokens` 8 键色表（全量机械门禁已校验）

- **`games/beads/src/config/skins/registry.ts`**：`SkinUiTintTokens` 新增必填只读键 `readonly progressFillTint: string;`（全量 7 款皮肤补齐，均过 `CR(progressFillTint, woodWellTint) >= 4.5`）：
  - `warm-paper`：`progressFillTint: '#FFD65A'`（`CR=6.51`；与 `WOOD_CONTROL_INK.goldAccent` 一致，保金样零漂移）
  - `sakura-linen`（**樱窗日光**，`tagline: '午后窗光落樱，甜暖治愈手作台'`，`posterStamp: '樱窗日光'`）：
    - 9 静底：`background '#F7E3EA'`, `panel '#FDF5F7'`, `panelBorder '#EAD5DC'`, `slot '#FAF0F3'`, `slotBorder '#E3CCD4'`, `slotDashed '#D6BFC7'`, `cardPressed '#FAF0F3'`, `cardDisabled '#FAF0F3'`, `cardDisabledBorder '#EAD5DC'`
    - 8 `uiTint`：`woodFrameTint '#9B606B'`, `woodWellTint '#6E3F49'`, `btnConfirmTint '#A35666'`, `btnCancelTint '#FCF3F5'`, `woodLinenTint '#F6E6EB'`, `tintLightText '#FFF8F9'`, `tintDarkText '#4A232C'`, `progressFillTint '#F7B0C0'`
  - `cool-violet`（**晴空泡泡**，保留旧 `id: 'cool-violet'` 兼容存档，`label: '晴空泡泡'`，`tagline: '海盐晴空微云，轻盈泡泡慢浮桌'`，`posterStamp: '晴空泡泡'`）：
    - 9 静底：`background '#DFEFFA'`, `panel '#F4FAFE'`, `panelBorder '#D2E2ED'`, `slot '#ECF6FC'`, `slotBorder '#CCDCE6'`, `slotDashed '#C0CFD9'`, `cardPressed '#ECF6FC'`, `cardDisabled '#ECF6FC'`, `cardDisabledBorder '#D2E2ED'`
    - 8 `uiTint`：`woodFrameTint '#487696'`, `woodWellTint '#2E526B'`, `btnConfirmTint '#3D7299'`, `btnCancelTint '#F2F9FD'`, `woodLinenTint '#E3F2FA'`, `tintLightText '#F5FBFF'`, `tintDarkText '#1A364A'`, `progressFillTint '#8DD0F8'`
  - `celadon-cloth`（**林间晴光**，`label: '林间晴光'`，`tagline: '树影斑驳细麻，清新护眼午后桌'`，`posterStamp: '林间晴光'`）：
    - 9 静底：`background '#DCEFD9'`, `panel '#F3FAF2'`, `panelBorder '#CAE0C7'`, `slot '#EAF5E8'`, `slotBorder '#C3D9C0'`, `slotDashed '#B7CCB4'`, `cardPressed '#EAF5E8'`, `cardDisabled '#EAF5E8'`, `cardDisabledBorder '#CAE0C7'`
    - 8 `uiTint`：`woodFrameTint '#4D7B59'`, `woodWellTint '#32573C'`, `btnConfirmTint '#41764F'`, `btnCancelTint '#F2FAF3'`, `woodLinenTint '#E2F1E3'`, `tintLightText '#F5FFF6'`, `tintDarkText '#1D3B24'`, `progressFillTint '#9ED48A'`
  - 二期预留 3 款 `progressFillTint`（保持其余 9+7 键原值不动）：`walnut-light '#F0C37B'`（`CR=7.70`）、`winter-fleece '#B8C4E8'`（`CR=5.75`）、`gingham-linen '#F2C883'`（`CR=5.71`）。

### 3.2 V2.1 资产清单、4 槽可见区与交互呼吸纯数据契约（`config/skins/mat-variants.ts`）

- 保留 `TableMatVariant`、`DEFAULT_MAT_VARIANT`、`isTableMatVariant` 导出（仅供旧存档 `normalizeSettings` 与调用方类型兼容，不再向外暴露 A/B/C 多套视觉切换）。
- **18 枚纹理 ID（`TABLE_MAT_TEXTURES`）**：
  - Layer 1（3）：`tileWarmPaper`（`table-mats/tiles/tile-warm-paper`）、`tileLinenNeutral`（`table-mats/tiles/tile-linen-neutral`）、`tilePaperNeutral`（`table-mats/tiles/tile-paper-neutral`）
  - Layer 2（12 = 3 × 4）：`decorSakuraTl/Tr/Wl/Wr`（`table-mats/corners/sakura-{tl,tr,wl,wr}`）、`decorSkyTl/Tr/Wl/Wr`（`table-mats/corners/sky-{tl,tr,wl,wr}`）、`decorForestTl/Tr/Wl/Wr`（`table-mats/corners/forest-{tl,tr,wl,wr}`）
  - Layer 3（3）：`ambientLightSoft`（`table-mats/ambient/ambient-light-soft`）、`ambientBubble`（`table-mats/ambient/ambient-bubble`）、`ambientPetal`（`table-mats/ambient/ambient-petal`）
- **可见区锚点类型**：`export type MatDecorAnchor = 'tl' | 'tr' | 'wl' | 'wr';`
  - `tl`：贴左上（`x = matX`, `yTop = designH`），宽 `clamp(minSide * 0.34, 240, 290)`，高 `round(w * 0.75)`（256×192 比例），底缘安全钳制 `≥ PUZZLE_BAND.yMax - 20`。
  - `tr`：贴右上肩部（`xRight = matX + matW`），**主动避让微信胶囊**（`CAPSULE_AVOID.yMin = 1214`），顶部锚定至 `min(designH - 100, CAPSULE_AVOID.yMin + 12)` 使主景自然落在 `y ∈ [1060, 1214]` 且不侵入 `PUZZLE_BAND` 核心区。
  - `wl` / `wr`：贴左右边缘（`matX` / `matX + matW - size`），垂直居中于腰带 `y ∈ [TRAY_BAND.yMax (450), PUZZLE_BAND.yMin (560)]`，边长 `clamp(minSide * 0.21, 140, 176)`，避让居中缩放条。
- **交互微呼吸纯函数与数据表**（放在引擎无关 `mat-variants.ts`，便于纯 Node Vitest 断言）：
  - `export type AmbientPulseKind = 'impact' | 'combo' | 'color-wave' | 'victory-finale';`
  - `export function ambientPulseDelta(kind: AmbientPulseKind): number`：`impact → 0.35`、`combo → 0.55`、`color-wave / victory-finale → 1.0`。
  - `export function stepAmbientPulseEnergy(current: number, dtSec: number): number`：指数衰减（半衰期 `0.9s`，`<= 0.005` 归零，钳位 `[0, 1]`）。
  - `export interface TableMatAmbientSlotSpec` & `export function tableMatAmbientPreset(skinId: string): readonly TableMatAmbientSlotSpec[]`：每套付费主题返回 `≤ 6` 个固定槽配置（`textureId`、`zone: MatDecorAnchor`、`phaseRad`、`periodSec ∈ [6, 11]`、`baseAlpha`、`pulseAlphaBoost`、`allowRotate`——泡泡恒 `false`、`pulseOnly?: boolean`），`warm-paper` 与未知 id 返回空冻结数组。

### 3.3 UI 染色统一与海报导出契约

- **`games/beads/src/view/ui-tint-fx.ts`**：`SkinUiTintFxSet` 新增 `readonly matTile: BlitFx;`（`Object.freeze(mulTintFx(skin.tokens.background))`，预建冻结零热路径分配）。
- **`games/beads/src/view/play-page/draw-tray.ts`**：移除 `if (theme.isClassic) { ... } else { ... }` 中覆写托盘外框与内槽的分支，**统一走 `uiTintFxForSkin(snap.skinId)`**（位图就绪走 9-slice + `mulTintFx`；缺图程序化回退同读 `uiFx.tokens.woodFrameTint` / `woodWellTint`）。文件行数必须收敛至 **`≤ 702L`**（守 `arch-baseline.json`）。
- **`games/beads/src/view/play-page/hud/widgets.ts`**：`drawHudProgressBar` 按 `snap.skinId` 读取 `uiTintFxForSkin(snap.skinId).tokens`；当 `snap.skinId === DEFAULT_SKIN_ID` 时保持原有 `WOOD_CONTROL_INK` 常量（保证 `warm-paper` 金样逐像素零漂移）；非默认皮肤时凹槽 `withAlpha(woodWellTint, 0.85)`、边框 `woodFrameTint`、填充条与末端珠 `progressFillTint`、百分比字 `tintDarkText`。
- **`games/beads/src/ui/poster-export.ts`**：
  - 新增导出 `export interface PosterExportRenderOptions { readonly textureRegistry?: TextureRegistry; readonly blitResolver?: BlitResolver; }` 与模块级宿主登记口 `export function setPosterTextureRegistry(registry?: TextureRegistry): void`。
  - `exportPosterImage(model, palette, factory?, options?)` 优先采用 `options?.blitResolver`，其次若 `options?.textureRegistry ?? _hostTextureRegistry` 存在则构造 `createTintBlitResolver(emptyCache, reg, createCanvas)` 注入 `Canvas2DRenderer`；缺省回退旧无纹理路径，绝不抛错。
- **`games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`**（新增宿主模块，`≤ 350L`，⚠ `.ts.meta` 留 `[R]` 待编辑器签发）：
  - 挂在 `BackBlitLayer` 下固定 `BackAmbient`（index 2），预建 6 个常驻 `Sprite` 节点，**禁用 Additive 混合**（统一普通 Alpha），每 2 帧（30 FPS）更新一次。
  - 提供 `syncState(inPlay: boolean, skinId: string, reduceMotion: boolean, lowTierOrMemWarn: boolean, visXMin: number, visXMax: number, designH: number): void`、`onVfxEvent(kind: VfxEventKind): void`、`tick(dtSec: number): void`、`dispose(): void`。
  - 离开 `play`/`replay`、切回 `warm-paper` 时立即 `node.active = false`；`reduceMotion` 或 `tier === 0` 或内存告警时停更并保持 2 枚极淡静态定格。
- **测试与切片契约（`WXG-T-1400`）**：新增单测 `games/beads/tests/table-mat-v2-breathing.test.ts` 严格 `≤ 400L`；`games/beads/src` 所有修改文件直连 `config/tuning/<subfile>.js`，⛔ 新增 `config/tuning.js` barrel 导入；严守 `arch-baseline.json` 棘轮（`draw-tray.ts ≤ 702L`、`table-mat-surface.ts ≤ 500L`、`settings-content.ts ≤ 566L`）。

## 4. 文件变更白名单（Hard Whitelist）

> ⚠ 工作树当前存在并发未提交 WIP（`K-045`），执行端**严禁**改动或暂存白名单外任何文件。

### 允许新增
- `games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`（Cocos 宿主侧交互式微呼吸控制器，`≤ 350L`；`.ts.meta` 留 `[R]`）
- `games/beads/tests/table-mat-v2-breathing.test.ts`（聚焦单测，`≤ 400L`）

### 允许修改
- `games/beads/src/config/skins/registry.ts`
- `games/beads/src/config/skins/cool-violet.ts`
- `games/beads/src/config/skins/warm-paper.ts`
- `games/beads/src/config/skins/mat-variants.ts`
- `games/beads/src/view/ui-tint-fx.ts`
- `games/beads/src/view/table-mat-surface.ts`
- `games/beads/src/view/play-page/draw-tray.ts`
- `games/beads/src/view/play-page/hud/widgets.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/settings-content-text.ts`
- `games/beads/src/view/meta-types.ts`（仅限摘除 `MetaAction` 残留 `'cycle-mat-variant'`）
- `games/beads/src/view/meta-widgets.ts`（仅限摘除残留 `case 'cycle-mat-variant':`）
- `games/beads/src/systems/pause-panel.ts`
- `games/beads/src/game/beads-game.ts`（仅限摘除残留 `case 'cycle-mat-variant':`，仍禁碰 Wave 3 试用 1 局逻辑）
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/ui/poster-export.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅通过 `pnpm run framework:sync` 自动同步上述 `games/beads/src/` 对应镜像件，禁止手改）
- `games/beads/tests/table-mats.test.ts`
- `games/beads/tests/ui-theme-tint.test.ts`
- `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- `games/beads/tests/table-mat-abc-variants.test.ts`
- `games/beads/tests/pause-settings.test.ts`
- `production/specs/beads-table-mat-v2/tasks.md`
- `production/specs/beads-table-mat-v2/checklist.md`

### 明确禁止触碰
- ⛔ `packages/framework/src/**`（零改动 `@frozen-contract ADR-0040`、`BlitCommand`、`RenderModelBuilder`、`Canvas2DRenderer`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）及 `games/beads/cocos/assets/textures/table-mats/**`（归 Wave 2 美术与编辑器批）
- ⛔ `games/beads/src/view/skins-content/confirm-page.ts`、`meta-action-coordinator.ts`（台面垫试用 1 局归 Wave 3；`beads-game.ts` 仅允许摘除 `case 'cycle-mat-variant':` 单行）
- ⛔ `games/breakout/**`、`games/beads/design/gdd/systems-index.md §3`、`games/beads/src/view/palette.ts`（色表锁冻结）

## 5. Out of Scope（明确不做）

- ❌ 17 张新版 PNG 美术生产、Cocos 编辑器 `.meta` 签发与磁盘 109 张旧 `table-mats/` PNG 清理（归 Wave 2，本单全部贴图经 `menuBitmapReady` 走安全程序化降级）。
- ❌ 装扮馆台面垫确认弹窗「看视频免费试用 1 局」3 钮状态机与广告流改造（归 Wave 3 独立单）。
- ❌ 给 `BlitCommand` / `BlitOptions` 新增 `flipX` / `flipY` 或修改 `packages/framework/src/**`。
- ❌ 修改二期预留 3 款（`walnut-light` / `winter-fleece` / `gingham-linen`）的静底色表、定价与爷爷条款（仅补 `progressFillTint` 通过类型与 AA 门禁）。

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 正常主路径 — 色表门禁与 8 键 `uiTint` 统一
- **WHEN** 运行 `table-mats.test.ts` 与 `ui-theme-tint.test.ts` 并渲染穿戴 `sakura-linen` / `cool-violet`（晴空泡泡）/ `celadon-cloth`（林间晴光）+ 非经典 `VfxTheme`（`window-sakura`）的对局页
- **THEN** 3 套新版付费主题全部 27 枚静底键通过 `S_hsv <= 0.12 && V >= 0.78`，全部 7 款皮肤的 8 键 `uiTint`（含 `progressFillTint` vs `woodWellTint`）通过 WCAG 2.1 AA `>= 4.5:1`；托盘外框/内槽与完成度进度条均跟随台面垫 `uiTint`，零 `VfxTheme` 托盘覆写。

### Scenario S2: 正常主路径 — 4 槽真实可见区避让与零 `clip` 缩微预览
- **WHEN** 在 16:9（`750×1334`）、19.5:9（`750×1624`）、4:3 宽屏（`visXMin = -125, visXMax = 875`）下渲染对局桌面与装扮馆 `drawTableMatPreviewSwatch`
- **THEN** Layer 1 携带 `mulTintFx(skin.tokens.background)`；Layer 2 发射 4 枚 `tl`/`tr`/`wl`/`wr`（全部 `back: true`），`tr` 主体严格低于微信胶囊底缘或避让胶囊区、`wl`/`wr` 锚定在 `y ∈ [450, 560]` 腰带两翼、`PUZZLE_BAND` 中心区域零侵入；`drawTableMatPreviewSwatch` 零 `clip`/`unclip` 且包含配套木框/进度条缩影。

### Scenario S3: 正常主路径 — 交互微呼吸脉冲与衰减
- **WHEN** `BackAmbientController` 收到 `impact` / `combo` / `color-wave` / `victory-finale` 事件并按 `dt` 步进
- **THEN** `pulseEnergy` 按 `0.35 / 0.55 / 1.0` 递增钳位 `[0, 1]` 并以半衰期 `0.9s` 平滑衰减归零；泡泡槽恒不旋转；所有相位与轨迹确定性零 `Math.random()`。

### Scenario S4: 正常主路径 — 海报离屏导出纹理与染色接线
- **WHEN** 向 `exportPosterImage` 传入 `textureRegistry`（或经 `setPosterTextureRegistry` 注入）与模拟 `OffscreenCanvasFactory`
- **THEN** 离屏 `Canvas2DRenderer` 收到带 `createTintBlitResolver` 的配置并实际消费台面垫 `blit` + `mulTintFx` 命令，不再静默跳过。

### Scenario S5: 边界 / 空状态 — 默认暖纸零漂移、无图降级与设置页收口
- **WHEN** 穿戴 `warm-paper` 进入对局/海报，或在位图未就绪（`menuBitmapReady === false`）下渲染任意付费主题，或打开设置弹窗
- **THEN** `warm-paper` 对局与进度条保持原暖木金零漂移、零呼吸节点激活；付费主题缺图时安全走无框程序化降级零抛错；设置页不再展示 `cycle-mat-variant` 行，而旧存档含 `matVariant: 'b'` 时 `normalizeSettings` 仍无损解析不报错。

### Scenario S6: 异常 / 降级状态 — 页面泄漏隔离与低端机熔断
- **WHEN** 切离对局页（进入主菜单/展厅/选关），或开启 `reduceMotion`，或 `VfxQualityGovernor` 降至 `tier === 0` / 触发内存告警
- **THEN** 离局时 `BackAmbient` 立即 `active = false` 零渲染泄漏；`reduceMotion` / `tier === 0` / 内存告警时立即停更 `tick`（零每帧节点写入），保留极淡静态定格。
