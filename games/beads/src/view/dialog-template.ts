/**
 * DialogTemplate — 对话框统一样式模版层（`WXG-T-1217` 包 1A；spec `beads-dialog-template-kit §3.3`）。
 *
 * 三档预设（tall/medium/short）+ 0–3 钮固定布局 + 同源命中 + Q 弹动效 + 路由遮罩声明。
 * 依赖单向无环：`config/tuning/dialog` → `view/dialog-shell` → 本件（⛔ 反向 import）。
 *
 * `[WXG-T-1220]` 包 2：纯几何（`computeDialogLayout` / `resetDialogLayoutCache` /
 * `hitTestDialogTemplate` 及只读几何类型）已下沉 `config/tuning/dialog.ts`（布局缓存
 * 单源供 `systems/` 与 `view/` 共用）；本件原样 re-export，对外签名 100% 兼容。
 *
 * 红线：
 * - 色值只引 palette / tuning（`§20-2`）；本件零裸 hex / 零 `rgba()`。
 * - `ModalPhase` 形参恒名 `modalState`（`§20-3` 正则禁 `phase/screen/overlay ===`）。
 * - 热路径零分配：布局按 `liveDesignHeight()` 缓存、命中返预冻结常量、绘制复用模块级缓冲；
 *   全子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186），`clip`/`unclip` 与
 *   `setAlpha`/`resetAlpha` 经 `try/finally` 严格配对。
 */
import { Easings, nineSliceFx, type BlitFx, type ModalPhase, type RenderModelBuilder } from '@wxgame/framework';
import {
  DIALOG_MOTION,
  DIALOG_PRESETS,
  DIALOG_SCRIM,
  type DialogBox,
  type DialogLayout,
  type DialogMotionPreset,
  type DialogScrimTier,
  type DialogSize,
  type DialogTitleKey,
} from '../config/tuning/dialog.js';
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

// 纯几何单源已下沉 tuning（WXG-T-1220 包 2），对外签名保持不变。
export {
  computeDialogLayout,
  hitTestDialogTemplate,
  resetDialogLayoutCache,
} from '../config/tuning/dialog.js';
export type {
  DialogBox,
  DialogButtonSlot,
  DialogLayout,
  DialogPoint,
  DialogTemplateHit,
} from '../config/tuning/dialog.js';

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
/**
 * {@link DialogButtonSpec} 的就地写槽（WXG-T-1220 包 2）：动态钮文案 / 按下态弹窗
 * （如 `skin-confirm` 的 buy/equip 两档）需每帧刷新钮行 ⇒ 调用方模块级预分配本槽数组，
 * ⛔ 不在 `update` / 绘制腿里造字面量对象（热路径零分配）。结构上可直接传
 * `DialogTemplateSpec.buttons`（只读视图），语义与 `DialogButtonSpec` 逐字一致。
 */
export interface MutableDialogButtonSpec {
  label: string;
  variant: 'confirm' | 'cancel';
  highlighted: boolean;
  pressed: boolean;
  font: string;
}
/** 整版绘制入参（零游戏状态；全部为只读展示数据，L5）。 */
export interface DialogTemplateSpec {
  readonly titleKey: DialogTitleKey; readonly title: string; readonly titleFill?: string;
  readonly closePressed?: boolean; readonly buttons?: readonly DialogButtonSpec[];
  readonly contentFrame?: boolean; readonly clipContent?: boolean;
  readonly modalState?: ModalPhase; readonly progress?: number;
  readonly motion?: DialogMotionPreset; readonly reduceMotion?: boolean;
}
/** 内容区回调：收「已换算的内容框 + 整版几何」，子件自取 `frame*`。 */
export type DialogContentDrawer = (builder: RenderModelBuilder, contentGeo: DialogBox, frameGeo: ModalFrameGeometry) => void;

/** 静止态（`open` / `progress >= 1`）唯一引用 ⇒ 恒等帧零漂移零分配（K-186）。 */
export const DIALOG_MOTION_IDLE: DialogMotionSample = Object.freeze({ scale: 1, alpha: 1, scrimAlphaMul: 1 });

/** 全隐态（`closed` / `progress <= 0`）唯一引用。 */
const MOTION_ZERO: DialogMotionSample = Object.freeze({ scale: 0, alpha: 0, scrimAlphaMul: 0 });

function clampUnit(v: number): number {
  // `[T-Fix-02]` 非有限值兜底归 0（`NaN` / `±Infinity` ⇒ 零绘制，⛔ 不泄漏 NaN 几何）。
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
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
