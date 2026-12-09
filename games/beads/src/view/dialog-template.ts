/**
 * DialogTemplate — 对话框统一样式模版层（`WXG-T-1217` 包 1A；spec `beads-dialog-template-kit §3.3`）。
 *
 * 三档预设（tall/medium/short）+ 0–3 钮固定布局 + 同源命中 + Q 弹动效 + 路由遮罩声明。
 * 依赖单向无环：`config/tuning/dialog` → `view/dialog-shell` → 本件（⛔ 反向 import）。
 *
 * 红线：
 * - 色值只引 palette / tuning（`§20-2`）；本件零裸 hex / 零 `rgba()`。
 * - `ModalPhase` 形参恒名 `modalState`（`§20-3` 正则禁 `phase/screen/overlay ===`）。
 * - 热路径零分配：布局按 `liveDesignHeight()` 缓存、命中返预冻结常量、绘制复用模块级缓冲；
 *   全子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186），`clip`/`unclip` 与
 *   `setAlpha`/`resetAlpha` 经 `try/finally` 严格配对。
 * - 本包不接任何现有弹窗（迁移归包 2/3）；金样零漂移由「零调用点改动」保证。
 */
import { Easings, nineSliceFx, type BlitFx, type ModalPhase, type RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, dialogShiftY, liveDesignHeight } from '../config/tuning/layout.js';
import {
  DIALOG_BUTTON_ROW,
  DIALOG_MOTION,
  DIALOG_PRESETS,
  DIALOG_SCRIM,
  type DialogButtonCount,
  type DialogMotionPreset,
  type DialogScrimTier,
  type DialogSize,
  type DialogTitleKey,
} from '../config/tuning/dialog.js';
import { TOUCH_MIN } from '../config/tuning/board.js';
import type { BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { drawWoodContentFrame } from './wood-controls.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import {
  dialogTitleFill,
  drawDialogActionButton,
  drawDialogClose,
  drawDialogPlate,
  drawDialogTitle,
} from './dialog-shell.js';

/** 设计空间矩形（y-up，`box.y` = 下缘）。 */
export interface DialogBox { readonly x: number; readonly y: number; readonly w: number; readonly h: number; }
/** 设计空间点。 */
export interface DialogPoint { readonly cx: number; readonly cy: number; }
/** 按钮槽：视觉框 + 同心外扩热区框（命中与绘制同源，§20-4 精神）。 */
export interface DialogButtonSlot { readonly index: number; readonly visual: DialogBox; readonly hit: DialogBox; }
/** 静止态整版布局（`computeDialogLayout` 产物；命中与绘制共用同一引用）。 */
export interface DialogLayout {
  readonly size: DialogSize; readonly plate: DialogBox; readonly titleCenter: DialogPoint;
  readonly closeCenter: DialogPoint | null; readonly closeHit: DialogBox | null;
  readonly content: DialogBox; readonly buttons: readonly DialogButtonSlot[];
}
/** 动效采样（scale/alpha 供面板，scrimAlphaMul 供路由遮罩）。 */
export interface DialogMotionSample { readonly scale: number; readonly alpha: number; readonly scrimAlphaMul: number; }
/** {@link sampleDialogMotion} 的复用写槽（热路径免分配）。 */
export interface MutableDialogMotionSample { scale: number; alpha: number; scrimAlphaMul: number; }
/** {@link dialogFrameGeometry} 的复用写槽（字段与 `ModalFrameGeometry` 同形）。 */
export interface MutableModalFrameGeometry { cx: number; cy: number; x: number; y: number; w: number; h: number; scale: number; }
/** 单颗底部钮（`font` 缺省 = `UI_FONT.label`，与装扮确认同档）。 */
export interface DialogButtonSpec {
  readonly label: string; readonly variant: 'confirm' | 'cancel';
  readonly highlighted?: boolean; readonly pressed?: boolean; readonly font?: string;
}
/** 整版绘制入参（零游戏状态；全部为只读展示数据，L5）。 */
export interface DialogTemplateSpec {
  readonly titleKey: DialogTitleKey; readonly title: string; readonly titleFill?: string;
  readonly closePressed?: boolean; readonly buttons?: readonly DialogButtonSpec[];
  readonly contentFrame?: boolean; readonly clipContent?: boolean;
  readonly modalState?: ModalPhase; readonly progress?: number;
  readonly motion?: DialogMotionPreset; readonly reduceMotion?: boolean;
}
/** 命中结果（预冻结常量，同源同引用）。 */
export type DialogTemplateHit =
  | { readonly kind: 'close' } | { readonly kind: 'button'; readonly index: number }
  | { readonly kind: 'content' } | { readonly kind: 'scrim' };
/** 内容区回调：收「已换算的内容框 + 整版几何」，子件自取 `frame*`。 */
export type DialogContentDrawer = (builder: RenderModelBuilder, contentGeo: DialogBox, frameGeo: ModalFrameGeometry) => void;

/** 静止态（`open` / `progress >= 1`）唯一引用 ⇒ 恒等帧零漂移零分配（K-186）。 */
export const DIALOG_MOTION_IDLE: DialogMotionSample = Object.freeze({ scale: 1, alpha: 1, scrimAlphaMul: 1 });

/** 全隐态（`closed` / `progress <= 0`）唯一引用。 */
const MOTION_ZERO: DialogMotionSample = Object.freeze({ scale: 0, alpha: 0, scrimAlphaMul: 0 });

const SIZE_INDEX: Readonly<Record<DialogSize, number>> = { tall: 0, medium: 1, short: 2 };
const EMPTY_BUTTONS: readonly DialogButtonSlot[] = Object.freeze([]);

// ─────────────────────────────────────── 布局缓存（按 liveDesignHeight 失效）

let _cacheH = -1;
const _staticCache: (DialogLayout | null)[] = [];
let _ovCache: DialogLayout | null = null;
let _ovKey = -1;
let _ovH = 0;

/** 丢弃全部布局缓存（测试 / 逐机高度切换兜底入口；正常失效由缓存自检完成）。 */
export function resetDialogLayoutCache(): void {
  _cacheH = -1;
  _staticCache.length = 0;
  _ovCache = null;
  _ovKey = -1;
}

function clampUnit(v: number): number {
  // `[T-Fix-02]` 非有限值兜底归 0（`NaN` / `±Infinity` ⇒ 零绘制，⛔ 不泄漏 NaN 几何）。
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 钮行参数（宽 / 间距），`buttonCount` 越界值按 0 处理（防御式，类型外调用）。 */
function rowParams(buttonCount: DialogButtonCount): { w: number; gap: number; total: number } {
  if (buttonCount === 1) return { w: DIALOG_BUTTON_ROW.one.w, gap: 0, total: DIALOG_BUTTON_ROW.one.w };
  if (buttonCount === 2) return { w: DIALOG_BUTTON_ROW.two.w, gap: DIALOG_BUTTON_ROW.two.gap, total: DIALOG_BUTTON_ROW.two.w * 2 + DIALOG_BUTTON_ROW.two.gap };
  if (buttonCount === 3) return { w: DIALOG_BUTTON_ROW.three.w, gap: DIALOG_BUTTON_ROW.three.gap, total: DIALOG_BUTTON_ROW.three.w * 3 + DIALOG_BUTTON_ROW.three.gap * 2 };
  return { w: 0, gap: 0, total: 0 };
}

function buildDialogLayout(size: DialogSize, buttonCount: DialogButtonCount, showClose: boolean, heightOverride: number | undefined): DialogLayout {
  const preset = DIALOG_PRESETS[size];
  let h = preset.h;
  if (heightOverride !== undefined) { // 合法性已由 `computeDialogLayout` 归一（T-Fix-02）
    // 过小钳位：保 `content.h >= 0`（钮在位时预留 钮高+净距，否则预留底距）。
    const reserve = preset.contentTopInset + (buttonCount > 0
      ? DIALOG_BUTTON_ROW.btnH + DIALOG_BUTTON_ROW.gapFromContent + preset.btnBottomInset
      : preset.contentBottomInsetNoBtn);
    h = heightOverride > reserve ? heightOverride : reserve;
  }
  const w = preset.w;
  const plate: DialogBox = Object.freeze({ x: (DESIGN_W - w) / 2, y: (DESIGN_H - h) / 2 + dialogShiftY(), w, h });
  const titleCenter: DialogPoint = Object.freeze({ cx: plate.x + w / 2, cy: plate.y + h - preset.titleCyFromTop });
  let closeCenter: DialogPoint | null = null;
  let closeHit: DialogBox | null = null;
  if (showClose) {
    const cx = plate.x + w - preset.closeInsetRight;
    const cy = plate.y + h - preset.closeInsetTop;
    closeCenter = Object.freeze({ cx, cy });
    closeHit = Object.freeze({ x: cx - preset.closeHitSize / 2, y: cy - preset.closeHitSize / 2, w: preset.closeHitSize, h: preset.closeHitSize });
  }
  const btnY = plate.y + preset.btnBottomInset;
  const row = rowParams(buttonCount);
  const buttons: DialogButtonSlot[] = [];
  for (let i = 0; i < buttonCount; i += 1) {
    const vx = plate.x + (w - row.total) / 2 + i * (row.w + row.gap);
    const hw = row.w > TOUCH_MIN ? row.w : TOUCH_MIN;
    const hh = DIALOG_BUTTON_ROW.btnH > DIALOG_BUTTON_ROW.hitMinH ? DIALOG_BUTTON_ROW.btnH : DIALOG_BUTTON_ROW.hitMinH;
    buttons.push(Object.freeze({
      index: i,
      visual: Object.freeze({ x: vx, y: btnY, w: row.w, h: DIALOG_BUTTON_ROW.btnH }),
      hit: Object.freeze({ x: vx + (row.w - hw) / 2, y: btnY + (DIALOG_BUTTON_ROW.btnH - hh) / 2, w: hw, h: hh }),
    }));
  }
  const topY = plate.y + h - preset.contentTopInset;
  const botY = buttonCount > 0
    ? btnY + DIALOG_BUTTON_ROW.btnH + DIALOG_BUTTON_ROW.gapFromContent
    : plate.y + preset.contentBottomInsetNoBtn;
  const contentH = topY - botY;
  const content: DialogBox = Object.freeze({
    x: plate.x + preset.contentSideInset,
    y: botY,
    w: w - preset.contentSideInset * 2,
    h: contentH > 0 ? contentH : 0,
  });
  return Object.freeze({
    size, plate, titleCenter, closeCenter, closeHit, content,
    buttons: buttons.length === 0 ? EMPTY_BUTTONS : Object.freeze(buttons),
  });
}

/**
 * 静止态布局（绘制与命中唯一几何源）。同参同引用；`liveDesignHeight()` 变更后自动重建。
 * `heightOverride` 仅短模版拍板用（`DIALOG_SHORT_HEIGHT_CANDIDATES`）；`NaN` / 非正回退预设高。
 */
export function computeDialogLayout(size: DialogSize, buttonCount: DialogButtonCount, showClose = true, heightOverride?: number): DialogLayout {
  const h = liveDesignHeight();
  if (h !== _cacheH) {
    _cacheH = h;
    _staticCache.length = 0;
    _ovCache = null;
    _ovKey = -1;
  }
  const key = SIZE_INDEX[size] * 8 + buttonCount * 2 + (showClose ? 1 : 0);
  // `[T-Fix-02]` 先归一：`NaN` / 非正 ⇒ 回退预设高，与无 override 同走静止态缓存（同参同引用）。
  const override = heightOverride !== undefined && Number.isFinite(heightOverride) && heightOverride > 0 ? heightOverride : undefined;
  if (override === undefined) {
    const hit = _staticCache[key];
    if (hit !== undefined && hit !== null) return hit;
    const built = buildDialogLayout(size, buttonCount, showClose, undefined);
    _staticCache[key] = built;
    return built;
  }
  if (_ovCache !== null && _ovKey === key && _ovH === override) return _ovCache;
  const built = buildDialogLayout(size, buttonCount, showClose, override);
  _ovCache = built;
  _ovKey = key;
  _ovH = override;
  return built;
}

// ─────────────────────────────────────── 动效采样（Q 弹 pop）

/**
 * 采样弹入弹出（spec §3.3-2）。`open` / `progress >= 1` ⇒ `DIALOG_MOTION_IDLE` 原引用；
 * `closed` / `progress <= 0` ⇒ `MOTION_ZERO` 原引用；动态帧传 `out` 则写槽免分配。
 * `reduceMotion` ⇒ 零缩放纯淡入淡出。
 */
export function sampleDialogMotion(modalState: ModalPhase, progress: number, reduceMotion: boolean, out?: MutableDialogMotionSample): DialogMotionSample {
  // `[T-Fix-02]` 非有限进度（`NaN` / `±Infinity`）与 `closed` / `<=0` 同档 ⇒ `MOTION_ZERO`。
  if (modalState === 'closed' || !Number.isFinite(progress) || progress <= 0) return MOTION_ZERO;
  if (modalState === 'open' || progress >= 1) return DIALOG_MOTION_IDLE;
  const t = clampUnit(progress);
  let scale: number;
  let alpha: number;
  let mul: number;
  if (reduceMotion) {
    scale = 1;
    alpha = t;
    mul = t;
  } else if (modalState === 'opening') {
    scale = DIALOG_MOTION.enterScaleFrom + (1 - DIALOG_MOTION.enterScaleFrom) * Easings.easeOutBack(t);
    alpha = t / DIALOG_MOTION.enterAlphaDurationFrac;
    if (alpha > 1) alpha = 1;
    mul = Easings.easeOutQuad(t);
  } else {
    const u = 1 - t;
    const eased = Easings.easeInQuad(u);
    scale = 1 - (1 - DIALOG_MOTION.exitScaleTo) * eased;
    alpha = 1 - eased;
    mul = alpha;
  }
  if (out !== undefined) {
    out.scale = scale;
    out.alpha = alpha;
    out.scrimAlphaMul = mul;
    return out;
  }
  return { scale, alpha, scrimAlphaMul: mul };
}

/** 牌框 → 整体缩放几何（K-186 统一换算器的入参源）；传 `out` 免分配。 */
export function dialogFrameGeometry(plate: DialogBox, scale: number, out?: MutableModalFrameGeometry): ModalFrameGeometry {
  const cx = plate.x + plate.w / 2;
  const cy = plate.y + plate.h / 2;
  const w = plate.w * scale;
  const h = plate.h * scale;
  if (out !== undefined) {
    out.cx = cx;
    out.cy = cy;
    out.x = cx - w / 2;
    out.y = cy - h / 2;
    out.w = w;
    out.h = h;
    out.scale = scale;
    return out;
  }
  return { cx, cy, x: cx - w / 2, y: cy - h / 2, w, h, scale };
}

// ─────────────────────────────────────── 同源命中（预冻结常量）

const HIT_CLOSE: DialogTemplateHit = Object.freeze({ kind: 'close' });
const HIT_CONTENT: DialogTemplateHit = Object.freeze({ kind: 'content' });
const HIT_SCRIM: DialogTemplateHit = Object.freeze({ kind: 'scrim' });
const HIT_BUTTONS: readonly DialogTemplateHit[] = Object.freeze([
  Object.freeze({ kind: 'button', index: 0 }),
  Object.freeze({ kind: 'button', index: 1 }),
  Object.freeze({ kind: 'button', index: 2 }),
]);

function inBox(box: DialogBox, x: number, y: number, pad: number): boolean {
  return x >= box.x - pad && x <= box.x + box.w + pad && y >= box.y - pad && y <= box.y + box.h + pad;
}

/**
 * 命中（静止态布局单源，⛔ 不得用缩放态）：优先序 `close → button(0..N-1) → content → scrim`。
 * `showClose = false` ⇒ 原叉位落 `content`（牌内兜底）。返回值恒为预冻结常量（同参同引用）。
 */
export function hitTestDialogTemplate(layout: DialogLayout, x: number, y: number, pad = 0): DialogTemplateHit {
  if (layout.closeHit !== null && inBox(layout.closeHit, x, y, pad)) return HIT_CLOSE;
  for (let i = 0; i < layout.buttons.length; i += 1) {
    if (inBox(layout.buttons[i].hit, x, y, pad)) return HIT_BUTTONS[i];
  }
  if (inBox(layout.plate, x, y, 0)) return HIT_CONTENT;
  return HIT_SCRIM;
}

// ─────────────────────────────────────── 路由遮罩与位图 fx

/**
 * 路由声明件（配合 `UiRoute.scrimProgress`）：返回可直接铺进 `UiRoute` 的遮罩三字段。
 * `scrimProgress` 传入 ⇒ 遮罩随动效渐变；缺省 ⇒ 恒浓度（normal 0.5 / light 0.3）。
 */
export function dialogRouteScrim(tier: DialogScrimTier = 'normal', scrimProgress?: () => number): {
  readonly scrimRgb: typeof DIALOG_SCRIM.rgb; readonly scrimAlpha: number; readonly scrimProgress?: () => number;
} {
  const scrimAlpha = tier === 'light' ? DIALOG_SCRIM.alpha.light : DIALOG_SCRIM.alpha.normal;
  return scrimProgress === undefined
    ? { scrimRgb: DIALOG_SCRIM.rgb, scrimAlpha }
    : { scrimRgb: DIALOG_SCRIM.rgb, scrimAlpha, scrimProgress };
}

/** 底板九宫格 fx（模块级预构，热路径零分配）；`tall` 整图无拉伸 ⇒ `undefined`。 */
const PLATE_FX: Readonly<Record<DialogSize, BlitFx | undefined>> = {
  tall: undefined,
  medium: nineSliceFx(DIALOG_PRESETS.medium.nineSlice!.capX, DIALOG_PRESETS.medium.nineSlice!.capY),
  short: DIALOG_PRESETS.short.nineSlice !== null
    ? nineSliceFx(DIALOG_PRESETS.short.nineSlice.capX, DIALOG_PRESETS.short.nineSlice.capY)
    : undefined,
};

export function dialogPlateFx(size: DialogSize): BlitFx | undefined {
  return PLATE_FX[size];
}

// ─────────────────────────────────────── 整版绘制

const _motionBuf: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };
const _geoBuf: MutableModalFrameGeometry = { cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 };
const _contentGeoBuf = { x: 0, y: 0, w: 0, h: 0 };

/**
 * 整版绘制：底板（位图腿含九宫格 fx / 缺图腿纸面板）→ 标题（暖杏金缺省）→ 右上叉 →
 * 内容框（`contentFrame`，缺省随预设）→ `drawContent`（`clipContent` 缺省开裁切）→ 底部 0–3 钮。
 * 全子件过 `frame*` 同轴换算（K-186）；`alpha <= 0` ⇒ 零命令零回调；`clip`/`setAlpha` 经
 * `try/finally` 配对（异常亦不泄漏裁切栈）。
 */
export function drawDialogTemplate(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  layout: DialogLayout,
  spec: DialogTemplateSpec,
  drawContent?: DialogContentDrawer,
): void {
  // `[T-Fix-01]` `motion === 'none'` ⇒ 跳过补间：`closed` 仍零命令，其余相位恒取静止态 IDLE。
  const m = spec.motion === 'none'
    ? (spec.modalState === 'closed' ? MOTION_ZERO : DIALOG_MOTION_IDLE)
    : sampleDialogMotion(spec.modalState ?? 'open', spec.progress ?? 1, spec.reduceMotion === true, _motionBuf);
  if (m.alpha <= 0) return;
  const preset = DIALOG_PRESETS[layout.size];
  const geo = dialogFrameGeometry(layout.plate, m.scale, _geoBuf);
  // `[T-Fix-02 · P2]` 仅淡变帧才占组 alpha（静止帧连 `setAlpha` 调用都免，稳态零开销）。
  const faded = m.alpha < 1;
  if (faded) builder.setAlpha(m.alpha);
  try {
    drawDialogPlate(builder, palette, geo.x, geo.y, geo.w, geo.h, preset.textureId, dialogPlateFx(layout.size));
    drawDialogTitle(
      builder, palette,
      frameX(geo, layout.titleCenter.cx), frameY(geo, layout.titleCenter.cy),
      spec.titleKey, spec.title, spec.titleFill ?? dialogTitleFill(palette), geo,
    );
    if (layout.closeCenter !== null) {
      drawDialogClose(builder, palette, frameX(geo, layout.closeCenter.cx), frameY(geo, layout.closeCenter.cy), spec.closePressed === true, geo);
    }
    const c = layout.content;
    _contentGeoBuf.x = frameX(geo, c.x);
    _contentGeoBuf.y = frameY(geo, c.y);
    _contentGeoBuf.w = frameLen(geo, c.w);
    _contentGeoBuf.h = frameLen(geo, c.h);
    if (spec.contentFrame ?? preset.defaultContentFrame) {
      drawWoodContentFrame(builder, _contentGeoBuf.x, _contentGeoBuf.y, _contentGeoBuf.w, _contentGeoBuf.h);
    }
    if (drawContent !== undefined) {
      if (spec.clipContent ?? true) {
        builder.clip(_contentGeoBuf.x, _contentGeoBuf.y, _contentGeoBuf.w, _contentGeoBuf.h);
        try {
          drawContent(builder, _contentGeoBuf, geo);
        } finally {
          builder.unclip();
        }
      } else {
        drawContent(builder, _contentGeoBuf, geo);
      }
    }
    const buttons = spec.buttons;
    if (buttons !== undefined) {
      const n = buttons.length < layout.buttons.length ? buttons.length : layout.buttons.length;
      for (let i = 0; i < n; i += 1) {
        const b = buttons[i];
        const slot = layout.buttons[i];
        drawDialogActionButton(
          builder,
          frameX(geo, slot.visual.x), frameY(geo, slot.visual.y),
          frameLen(geo, slot.visual.w), frameLen(geo, slot.visual.h),
          b.label, frameFont(geo, b.font ?? UI_FONT.label), b.variant,
          b.highlighted === true, b.pressed === true, spec.reduceMotion === true,
        );
      }
    }
  } finally {
    if (faded) builder.resetAlpha();
  }
}
