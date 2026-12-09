# 对话框统一样式模版 · 包 1A：DialogTemplate 纯工程落码 Spec

- **Feature**: `beads-dialog-template-kit`
- **Task ID**: `WXG-T-1217`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 1A：纯工程落码——三档模版契约、Q 弹动效、统一路由遮罩、单测与 Cocos 镜像；平行子包 1B = WXG-T-1218 beads-dialog-template-preview 专责 Figma 模版页与 Harness 效果预览/截图，文件白名单零交集；包 2 = 菜单侧迁移、包 3 = 对局侧迁移 + 撤内联遮罩 + check:arch 收紧，待 1B 审图定稿短模版高度后开包）`
- **Base Commit**: `f0408146`（拆包锚 `c6d99f05`；⚠ 工作树预存 3 个未跟踪/并发脏件 `games/beads/cocos/assets/themes.meta`、`games/beads/cocos/settings/v2/packages/information.json`、`games/beads/package.json`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - 用户 2026-12-09 三轮拍板：① 长模版对齐 Figma 装扮馆 `434:46`（`ui_dialog_bg_tall` 581×1044）；中模版对齐确认解锁 `434:123`（`ui_dialog_bg_short` 九宫格 549×586 + 内容框 456×256 + 双钮 216×76 间距 24）；短模版复用 `ui_dialog_bg_short` 九宫格压缩（2 行文字 + 底部双钮，先出 Harness 多档高度截图供拍板）；② 右上叉默认显示（可显式关），底部 0/1/2/3 钮固定布局且仅木面 `confirm`/`cancel`（主行动大钮例外 = 时间到「继续」/ 关卡详情「开始」算内容区控件，模版 0 钮）；③ 标题统一 64px + 暖杏金 `#F9D8A7`（`palette.clearTitleInk`）；④ 遮罩仅走路由声明注入、统一画布深蓝灰 `UI_SCRIM.canvas`、浓度常规 0.5 / 轻量 0.3；⑤ 弹入弹出轻弹 Q 弹 `pop`（入 200ms `0.86→1.0` `easeOutBack` + 前半淡入；出 150ms `1.0→0.92` `easeInQuad` + 淡出；`reduceMotion` 退纯淡入淡出零缩放）；⑥ 包 1 不改现有 17 弹窗、金样零漂移。
  - `docs/architecture/control-manifest.md §20`、`ui-architecture-beads.md §4/§7`（迁移期落 `src/view/`，⛔ 不建 `src/ui/kit/`）、`ADR-0037`（`builder.clip` 仅限容器内配对）
  - `games/beads/src/config/tuning/{dialog,level-detail,timeout-panel,menu,board,layout}.ts`（表现层真源，⛔ 不进 `systems-index.md §3`，K-052）
  - `games/beads/src/view/{dialog-shell,modal-frame,wood-controls,ui-theme,palette}.ts`、`games/beads/src/ui/ui-root.ts`、`packages/framework/src/core/{ui/modal-lifecycle,math/curve,bake/nine-slice-fx,render/render-model}.ts`（只读复用）
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-137`/`K-186`/`K-243`/`K-253`/`K-256`

## 1. Why

既有 `DialogShell`（`WXG-T-1207`–`1209`）只收拢了四个零散绘制原语，缺少三档尺寸预设、同源命中、内容区 `clip` 限定、0–3 钮固定布局、弹入弹出动效与路由动态遮罩。本包（**包 1A · 纯工程落码**）建立唯一复用模版层 `DialogTemplate`（零新贴图、零现有弹窗改动、金样零漂移）；Figma 模版页与 Harness 实时预览/750×1334 实图截图拆分至平行包 **包 1B（`WXG-T-1218` `beads-dialog-template-preview`）**，两包文件白名单零交集。此后所有新建对话框均直接复用本模版。

## 2. What Changes

- `games/beads/src/config/tuning/dialog.ts`（改）：增 `DIALOG_PRESETS`（`tall`/`medium`/`short`）、`DIALOG_BUTTON_ROW`、`DIALOG_SCRIM`、`DIALOG_MOTION`、`DIALOG_SHORT_HEIGHT_CANDIDATES`；保留既有导出零破坏。
- `games/beads/src/view/dialog-shell.ts`（改）：`drawDialogPlate` 增可选末参 `fx?: BlitFx`；`drawDialogClose` 增可选末参 `geo?: ModalFrameGeometry`；增 `dialogTitleFill(palette)` 返回 `palette.clearTitleInk`。既有调用逐字节零变化。
- `games/beads/src/view/dialog-template.ts`（增）：实现 `computeDialogLayout`（带 `liveDesignHeight()` 缓存）、`hitTestDialogTemplate`、`sampleDialogMotion`、`dialogFrameGeometry`、`dialogRouteScrim`、`dialogPlateFx`、`drawDialogTemplate`。单向无环：`config/tuning/dialog` → `view/dialog-shell` → `view/dialog-template`。
- `games/beads/src/ui/ui-root.ts`（改）：`UiRoute` 增可选 `scrimProgress?: () => number`，`UiRoot.draw` 乘以 `clamp01(scrimProgress())`（缺省恒 1、`<=0` 跳过容器）。
- `games/beads/src/index.ts`（改）：导出 `config/tuning/dialog`、`view/dialog-shell`、`view/dialog-template`。
- `games/beads/tests/dialog-template.test.ts`（增）：覆盖 `§6` 全部场景；`games/beads/cocos/assets/scripts/game/**` 经 `pnpm run framework:sync` 自动镜像。

## 3. 接口、数据与数值契约

> ⛔ 新常量属表现层不进 `§3`（K-052）；色值仅引 `palette`/`tuning` 禁裸 hex/RGB（`§20-2`）；`view/dialog-template.ts` 禁出现 `phase`/`screen`/`overlay` 与 `===`/`!==` 组合（`check:arch §20-3` 正则），`ModalPhase` 形参一律命名 `modalState`。

### 3.1 `games/beads/src/config/tuning/dialog.ts`（扩展）

```ts
export type DialogSize = 'tall' | 'medium' | 'short';
export type DialogScrimTier = 'normal' | 'light';
export type DialogButtonCount = 0 | 1 | 2 | 3;
export type DialogButtonVariant = 'confirm' | 'cancel';
export type DialogMotionPreset = 'pop' | 'none';

export interface DialogNineSliceSpec { readonly capX: number; readonly capY: number; }
export interface DialogPresetSpec {
  readonly size: DialogSize;
  readonly w: number; readonly h: number;
  readonly textureId: string;
  readonly nineSlice: DialogNineSliceSpec | null;
  readonly titleCyFromTop: number;
  readonly closeInsetRight: number; readonly closeInsetTop: number; readonly closeHitSize: number;
  readonly contentSideInset: number; readonly contentTopInset: number;
  readonly contentBottomInsetNoBtn: number; readonly btnBottomInset: number;
  readonly defaultContentFrame: boolean;
}

export const DIALOG_BUTTON_ROW = Object.freeze({
  btnH: 76, hitMinH: TOUCH_MIN, gapFromContent: 24,
  one: Object.freeze({ w: 280 }),
  two: Object.freeze({ w: 216, gap: 24 }),    // 总宽 456 = 中/短内容框宽
  three: Object.freeze({ w: 146, gap: 14 }),  // 总宽 466 ≤ 549
} as const);

/** 短模版（549×404）专用无拉伸木牌纹理 id（`ui_dialog_bg_short_compact@2x.png`，Cocos 生产资产经 `beads-blit-carrier.ts` 登记）。 */
export const DIALOG_SHORT_TEXTURE = 'bitmap__ui_dialog_bg_short_compact';

/** 短模版定稿牌高（2026-12-09 用户拍板统一 404，废除 380/440 候选）。 */
export const DIALOG_SHORT_HEIGHT_CANDIDATES = Object.freeze([404] as const);

export const DIALOG_PRESETS: Readonly<Record<DialogSize, DialogPresetSpec>> = Object.freeze({
  tall: Object.freeze({
    size: 'tall', w: 581, h: 1044,
    textureId: LEVEL_DETAIL_TEXTURES.dialogBg, nineSlice: null,
    titleCyFromTop: 110, closeInsetRight: 40, closeInsetTop: 59, closeHitSize: TOUCH_MIN,
    contentSideInset: 36, contentTopInset: 196, contentBottomInsetNoBtn: 54, btnBottomInset: 54,
    defaultContentFrame: false,
  }),
  medium: Object.freeze({
    size: 'medium', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.h, // 549×586
    textureId: TIMEOUT_TEXTURES.plaque, nineSlice: TIMEOUT_GEO.slice, // capX 120 / capY 300
    titleCyFromTop: TIMEOUT_GEO.title.cyDown, // 92
    closeInsetRight: 46, closeInsetTop: 46, closeHitSize: DIALOG_CLOSE.hitMin, // 56
    contentSideInset: 46.5, contentTopInset: 140, // 内容宽 456、有钮高 256（内距 140/90/46 经用户 2026-12-09 拍板微调，非 Figma 434:126 逐像素）
    contentBottomInsetNoBtn: 64, btnBottomInset: 90,
    defaultContentFrame: true,
  }),
  short: Object.freeze({
    size: 'short', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.hRetryOnly, // 定稿 404
    textureId: DIALOG_SHORT_TEXTURE, nineSlice: null, // 专用无拉伸整牌位图，不走九宫格
    titleCyFromTop: TIMEOUT_GEO.title.cyDown, // 92
    closeInsetRight: 46, closeInsetTop: 46, closeHitSize: DIALOG_CLOSE.hitMin,
    contentSideInset: 46.5, contentTopInset: 140, // 404 档有钮内容高 74
    contentBottomInsetNoBtn: 56, btnBottomInset: 90,
    defaultContentFrame: false,
  }),
});

export const DIALOG_SCRIM = Object.freeze({
  rgb: PANEL_SCRIM_RGB, // { r: 42, g: 46, b: 67 }
  alpha: Object.freeze({ normal: PANEL_SCRIM_ALPHA, light: SETTINGS_SCRIM_ALPHA }), // 0.5 / 0.3
} as const);

export const DIALOG_MOTION = Object.freeze({
  enterMs: PANEL_IN_MS, exitMs: PANEL_OUT_MS, // 200 / 150
  enterScaleFrom: 0.86, exitScaleTo: 0.92, enterAlphaDurationFrac: 0.5,
} as const);
```

### 3.2 `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/ui/ui-root.ts`（扩展）

- `drawDialogPlate(builder, palette, x, y, w, h, textureId?, fx?: BlitFx): void`：仅当 `fx !== undefined` 才传 `{ fx }`，缺省保持 5 参 `builder.blit` 逐字节不变。
- `drawDialogClose(builder, palette, cx, cy, pressed, geo?: ModalFrameGeometry): void`：`geo` 省略或 `geo.scale === 1` 逐字节不变；缩放期按 `frameLen(geo, DIALOG_CLOSE.visual/arm)` 缩放。
- `dialogTitleFill(palette: BeadsPalette): string`：返回 `palette.clearTitleInk`。
- `UiRoute.scrimProgress?: () => number`：`UiRoot.draw` 中 `p = route.scrimProgress ? clamp01(route.scrimProgress()) : 1`，`alpha = route.scrimAlpha * p`，`alpha > 0` 才发 `{route.name}:scrim`。

### 3.3 `games/beads/src/view/dialog-template.ts`（新增）

```ts
export interface DialogBox { readonly x: number; readonly y: number; readonly w: number; readonly h: number; }
export interface DialogPoint { readonly cx: number; readonly cy: number; }
export interface DialogButtonSlot { readonly index: number; readonly visual: DialogBox; readonly hit: DialogBox; }
export interface DialogLayout {
  readonly size: DialogSize; readonly plate: DialogBox; readonly titleCenter: DialogPoint;
  readonly closeCenter: DialogPoint | null; readonly closeHit: DialogBox | null;
  readonly content: DialogBox; readonly buttons: readonly DialogButtonSlot[];
}
export interface DialogMotionSample { readonly scale: number; readonly alpha: number; readonly scrimAlphaMul: number; }
export interface MutableDialogMotionSample { scale: number; alpha: number; scrimAlphaMul: number; }
export interface MutableModalFrameGeometry { cx: number; cy: number; x: number; y: number; w: number; h: number; scale: number; }
export interface DialogButtonSpec {
  readonly label: string; readonly variant: DialogButtonVariant;
  readonly highlighted?: boolean; readonly pressed?: boolean; readonly font?: string;
}
export interface DialogTemplateSpec {
  readonly titleKey: DialogTitleKey; readonly title: string; readonly titleFill?: string;
  readonly closePressed?: boolean; readonly buttons?: readonly DialogButtonSpec[];
  readonly contentFrame?: boolean; readonly clipContent?: boolean; // 默认 true
  readonly modalState?: ModalPhase; readonly progress?: number;    // 默认 'open' / 1
  readonly motion?: DialogMotionPreset; readonly reduceMotion?: boolean;
}
export type DialogTemplateHit =
  | { readonly kind: 'close' } | { readonly kind: 'button'; readonly index: number }
  | { readonly kind: 'content' } | { readonly kind: 'scrim' };
export type DialogContentDrawer = (builder: RenderModelBuilder, contentGeo: DialogBox, frameGeo: ModalFrameGeometry) => void;

export const DIALOG_MOTION_IDLE: DialogMotionSample;
export function computeDialogLayout(size: DialogSize, buttonCount: DialogButtonCount, showClose?: boolean, heightOverride?: number): DialogLayout;
export function resetDialogLayoutCache(): void;
export function sampleDialogMotion(modalState: ModalPhase, progress: number, reduceMotion: boolean, out?: MutableDialogMotionSample): DialogMotionSample;
export function dialogFrameGeometry(plate: DialogBox, scale: number, out?: MutableModalFrameGeometry): ModalFrameGeometry;
export function hitTestDialogTemplate(layout: DialogLayout, x: number, y: number, pad?: number): DialogTemplateHit;
export function dialogRouteScrim(tier?: DialogScrimTier, scrimProgress?: () => number): {
  readonly scrimRgb: typeof DIALOG_SCRIM.rgb; readonly scrimAlpha: number; readonly scrimProgress?: () => number;
};
export function dialogPlateFx(size: DialogSize): BlitFx | undefined;
export function drawDialogTemplate(builder: RenderModelBuilder, palette: BeadsPalette, layout: DialogLayout, spec: DialogTemplateSpec, drawContent?: DialogContentDrawer): void;
```

**实现硬约束**：
1. **y-up 坐标**：`plate` 水平居中、垂直居中叠 `dialogShiftY()`；`titleCenter.cy = plate.y + plate.h - preset.titleCyFromTop`；`closeCenter` 距右/顶 `closeInsetRight/Top`，`closeHit` 边长 `closeHitSize`；按钮行 `btnY = plate.y + preset.btnBottomInset`、高 76，热区同心外扩至 `TOUCH_MIN = 88`；`content` 顶 `plate.y + plate.h - contentTopInset`、底为有钮时 `btnY + 76 + 24` / 无钮时 `plate.y + contentBottomInsetNoBtn`，`h = Math.max(0, topY - botY)`。
2. **动效公式**：`closed` 或 `progress <= 0` ⇒ `{0, 0, 0}`；`open` 或 `progress >= 1` ⇒ 返回 `DIALOG_MOTION_IDLE` 原引用；`reduceMotion` ⇒ `scale = 1, alpha = t, scrimAlphaMul = t`；`opening` ⇒ `scale = 0.86 + 0.14 * Easings.easeOutBack(t)`、`alpha = min(1, t / 0.5)`、`scrimAlphaMul = Easings.easeOutQuad(t)`；`closing`（`u = 1 - t`）⇒ `scale = 1 - 0.08 * Easings.easeInQuad(u)`、`alpha = scrimAlphaMul = 1 - Easings.easeInQuad(u)`。
3. **零分配与异常安全**：`computeDialogLayout` 按 `liveDesignHeight()` 缓存；`hitTestDialogTemplate` 恒用静止态布局且返回预冻结常量；`drawDialogTemplate` 复用模块级 `_motionBuf`/`_geoBuf`/`_contentGeoBuf`，所有子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；`clip`/`unclip` 与 `setAlpha`/`resetAlpha` 均经 `try/finally` 严格配对。

## 4. 文件变更白名单（Hard Whitelist · 与包 1B 零交集）

### 允许新增
- `games/beads/src/view/dialog-template.ts`
- `games/beads/tests/dialog-template.test.ts`
- `games/beads/cocos/assets/scripts/game/view/dialog-template.ts`（仅 `pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/view/dialog-shell.ts`
- `games/beads/src/ui/ui-root.ts`
- `games/beads/src/index.ts`
- `games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell,ui/ui-root,index}.ts`（仅 `pnpm run framework:sync` 同步）
- `production/specs/beads-dialog-template-kit/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ `dev/harness/**` 与 `tools/scripts/**`（已拆至平行包 1B `WXG-T-1218` `beads-dialog-template-preview`，严禁越界触碰）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）及工作树预存脏件（`themes.meta`、`information.json`、`games/beads/package.json`）
- ⛔ 任何既有 17 个弹窗视图/布局/路由文件与金样本夹具 `wxg-t-298-ui-golden.json`
- ⛔ `systems-index.md §3`、`packages/framework/src/**`、`games/breakout/**`、任何新图片/字体资产入库

## 5. Out of Scope（明确不做）

- ❌ Figma 模版页、Harness 预览页与 750×1334 实图截图（已拆至平行包 1B `WXG-T-1218` `beads-dialog-template-preview`）
- ❌ 迁移现有 17 个弹窗至 `DialogTemplate`、撤除内联 `drawModalScrim` 或改现有路由遮罩（归包 2/3）
- ❌ 收紧 `check-architecture.mjs §20-1` 强制走 `drawDialogTemplate`（归包 3 迁移完成后）
- ❌ 新增或修改任何背景板 PNG 贴图；提前建 `games/beads/src/ui/kit/` 目录

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 三档预设几何、内容限定与布局缓存（正常主路径）
- **WHEN** 调用 `computeDialogLayout('tall', 0/2)`、`('medium', 2)`、`('short', 2)`
- **THEN** `tall` `581×1044`（内容宽 509、0 钮高 794 / 2 钮高 694 距钮顶 24）；`medium` `549×586`（内容框 `456×256` 顶距 140、双钮 `216×76` 距 24 离底 90）；`short` `549×404`（内容宽 456 高 74、双钮热区高 88、叉热区 `56²` 与内容零重叠）；同参返同一引用，`setLiveDesignHeight` 变更后重建。

### Scenario 2: 0/1/2/3 钮、叉显隐与同源命中
- **WHEN** 构造 0/1/2/3 钮及 `showClose = true | false` 布局并调 `hitTestDialogTemplate`
- **THEN** `showClose = false` 无关闭热区且不发叉图元、点击原叉位返 `content`；`showClose = true` 命中优先序为 `close → button(0..N-1) → content → scrim`；3 钮宽 146 距 14 无重叠；多次命中返回同引用常量。

### Scenario 3: Q 弹动效、K-186 整体缩放与减弱动效退化
- **WHEN** 采样 `open(1)`、`opening(0.5/0.67/1)`、`closing(0.5/0)`、`closed(0)` 与 `reduceMotion=true` 并绘制
- **THEN** `open` 返回 `DIALOG_MOTION_IDLE` 同引用且 `frameFont` 返原串；`opening(0.67)` 过冲 `1.0 < scale < 1.04`、`t=0.5` 时 `alpha=1`；`closing` 收敛至 `scale=0.92, alpha=0`；`reduceMotion=true` 恒 `scale===1`；缩放期全部子件坐标与字号同轴满足 `cx + (orig - cx) * scale`。

### Scenario 4: 统一路由遮罩与动态渐变
- **WHEN** `UiRoute` 配 `dialogRouteScrim('normal', () => p)` 与 `dialogRouteScrim('light')` 经 `UiRoot.draw` 渲染
- **THEN** 发平级前置 `{name}:scrim` 容器、色值 `UI_SCRIM.canvas`；`p=0.5` 发 `alpha=0.25`，`p=0` 不发容器；缺省 `scrimProgress` 时 `light=0.3` / `normal=0.5`，既有路由零变。

### Scenario 5: 位图腿（九宫格）/ 缺图腿兜底 + 暖杏金标题
- **WHEN** 位图已注册与未注册两态调用 `drawDialogTemplate`
- **THEN** 已注册：`tall` 发 `blit(dialogBg)` 无 `fx`，`medium` 发 `blit(plaque, { fx })`（`capX=120, capY=300`），`short` 发 `blit(DIALOG_SHORT_TEXTURE)` 无 `fx`（专用无拉伸整牌位图），不叠双投影；未注册回退 `drawPaperPanel`；缺省 `titleFill === palette.clearTitleInk`。

### Scenario 6: 边界、越界输入与异常安全
- **WHEN** ① `closed`/`progress<=0`；② `heightOverride` 为 `NaN` / `0` / `100`；③ `drawContent` 抛错；④ `buttons` 长度不匹配
- **THEN** ① 零命令零回调；② `NaN`/非正回退预设高、过小钳位保 `content.h >= 0`；③ 抛错后 `unclip()` 与 `resetAlpha()` 仍成对执行；④ 安全按 `Math.min` 截断无越界。

### Scenario 7: 金样零漂移与 Cocos 镜像一致
- **WHEN** 跑全量门禁、`ui-golden.test.ts` 与 `framework:sync:check`
- **THEN** `ui-golden.test.ts` 13/13 绿且夹具零改动；Cocos 镜像与 `games/beads/src` 完全同步；`verify` 全绿。
