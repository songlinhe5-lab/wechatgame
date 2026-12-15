/**
 * DialogTemplate — 对话框统一样式模版层（`WXG-T-1217` 包 1A；spec `beads-dialog-template-kit §3.3`）。
 *
 * 三档预设（tall/medium/short）+ 0–3 钮固定布局 + 同源命中 + Q 弹动效 + 路由遮罩声明。
 * 依赖单向无环：`config/tuning/dialog` → `view/dialog-shell` → 本件（⛔ 反向 import）。
 *
 * `[WXG-T-1220]` 包 2：纯几何（`computeDialogLayout` / `resetDialogLayoutCache` /
 * `hitTestDialogTemplate` 及只读几何类型）与纯数学动效采样（`sampleDialogMotion` /
 * `DIALOG_MOTION_IDLE` 及采样类型，`[T-Fix-01]`）已下沉 `config/tuning/dialog.ts`（布局
 * 缓存单源供 `systems/` 、`game/` 与 `view/` 共用）；本件原样 re-export，对外签名 100% 兼容。
 *
 * 红线：
 * - 色值只引 palette / tuning（`§20-2`）；本件零裸 hex / 零 `rgba()`。
 * - `ModalPhase` 形参恒名 `modalState`（`§20-3` 正则禁 `phase/screen/overlay ===`）。
 * - 热路径零分配：布局按 `liveDesignHeight()` 缓存、命中返预冻结常量、绘制复用模块级缓冲；
 *   全子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186），`clip`/`unclip` 与
 *   `setAlpha`/`resetAlpha` 经 `try/finally` 严格配对。
 */
import { nineSliceFx, type BlitFx, type ModalPhase, type RenderModelBuilder } from '@wxgame/framework';
import {
  DIALOG_MOTION_IDLE,
  DIALOG_PRESETS,
  DIALOG_SCRIM,
  sampleDialogMotion,
  type DialogBox,
  type DialogLayout,
  type DialogMotionPreset,
  type DialogMotionSample,
  type DialogScrimTier,
  type DialogSize,
  type DialogTitleKey,
  type MutableDialogMotionSample,
} from '../config/tuning/dialog.js';
import type { BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { drawWoodContentFrame, LEADING_ICON_DEFAULT_SIZE } from './wood-controls.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import {
  dialogTitleFill,
  drawDialogActionButton,
  drawDialogClose,
  drawDialogPlate,
  drawDialogTitle,
} from './dialog-shell.js';

// 纯几何与纯数学动效采样单源已下沉 tuning（WXG-T-1220 包 2），对外签名保持不变。
export {
  computeDialogLayout,
  hitTestDialogTemplate,
  resetDialogLayoutCache,
  sampleDialogMotion,
} from '../config/tuning/dialog.js';
export { DIALOG_MOTION_IDLE } from '../config/tuning/dialog.js';
export type {
  DialogBox,
  DialogButtonSlot,
  DialogLayout,
  DialogMotionSample,
  DialogPoint,
  DialogTemplateHit,
  MutableDialogMotionSample,
} from '../config/tuning/dialog.js';

/** {@link dialogFrameGeometry} 的复用写槽（字段与 `ModalFrameGeometry` 同形）。 */
export interface MutableModalFrameGeometry { cx: number; cy: number; x: number; y: number; w: number; h: number; scale: number; }
/**
 * 单颗底部钮（`font` 缺省 = `UI_FONT.label`，与装扮确认同档）。
 *
 * `variant` = **木面两档配色**（`confirm` 金面浅字 / `cancel` 浅面深字），⛔ 不表达左右槽位：
 * 档位按**钮的语义**分配（金面只给「肯定 / 推进」那枚，退出 / 取消留浅面），
 * 单钮行无肯定语义时可为纯浅 ⇒ 判据与现状注记见 `docs/architecture/ui-architecture-beads.md §8-⑧`。
 * `disabled`（`[WXG-T-1222 后续]`）= 不可用态，缺省即按钮可用；为真时入口顶掉金面走弱化浅面
 * ⇒ 调用方 ⛔ 不必再按可用与否写 `variant` 三元（同规则单源在 `wood-controls.ts`）。
 */
export interface DialogButtonSpec {
  readonly label: string; readonly variant: 'confirm' | 'cancel';
  readonly highlighted?: boolean; readonly pressed?: boolean; readonly font?: string;
  readonly disabled?: boolean;
  /** [WXG-T-1246] 可选前置图标（宿主纹理键；缺省 `undefined` ⇒ 逐字节零影响，K-253 门控在绘制层）。 */
  readonly leadingIcon?: string;
  /** 前置图标边长（设计 px，绘制前经 `frameLen` 缩放；缺省走 `LEADING_ICON_DEFAULT_SIZE`）。 */
  readonly leadingIconSize?: number;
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
  /** 不可用态（缺省 = 可用）；写槽侧只在真有禁用态的钮上赋值。 */
  disabled?: boolean;
  /** [WXG-T-1246] 可选前置图标（宿主纹理键；缺省 `undefined` ⇒ 逐字节零影响）。 */
  leadingIcon?: string;
  /** 前置图标边长（设计 px，绘制前经 `frameLen` 缩放）。 */
  leadingIconSize?: number;
}
/**
 * `[WXG-T-1222 后续 · §20-1 收口]` **特化钮**写槽 = 与底钮行同款通用木面钮，但位置不走
 * `computeDialogLayout` 的等分槽（如结算的「回放」居内容框右下角、「2× 领豆」右齐内容带）。
 * 坐标为**设计空间**矩形（y-up 下缘锚），由 kit 统一 `frame*` 换算 ⇒ 页面侧 ⛔ 不再直调
 * 四件套（§20-1）；`visible = false` ⇒ 整条不绘（热区侧由 systems 同门自守）。
 */
export interface DialogExtraButtonSpec extends MutableDialogButtonSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
}
/** 整版绘制入参（零游戏状态；全部为只读展示数据，L5）。 */
export interface DialogTemplateSpec {
  readonly titleKey: DialogTitleKey; readonly title: string; readonly titleFill?: string;
  readonly closePressed?: boolean; readonly buttons?: readonly DialogButtonSpec[];
  readonly extraButtons?: readonly DialogExtraButtonSpec[];
  readonly contentFrame?: boolean; readonly clipContent?: boolean;
  readonly modalState?: ModalPhase; readonly progress?: number;
  readonly motion?: DialogMotionPreset; readonly reduceMotion?: boolean;
}
/** 内容区回调：收「已换算的内容框 + 整版几何」，子件自取 `frame*`。 */
export type DialogContentDrawer = (builder: RenderModelBuilder, contentGeo: DialogBox, frameGeo: ModalFrameGeometry) => void;

// ────────────────────────────── 动效（采样单源已下沉 tuning）与整版几何

/**
 * 全隐态唯一引用（`[T-Fix-01]`：采样与静止/全隐冻结常量已下沉 `config/tuning/dialog.ts`，
 * 本常量取同一对象引用，供 `motion === 'none'` 腿零分配短路）。
 */
const MOTION_ZERO: DialogMotionSample = sampleDialogMotion('closed', 0, false);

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
    // `[WXG-T-1222 后续 · §20-1 收口]` 特化钮（内容腿同款、非底钮行）：四件套只在 kit 内绘，
    // 时序紧接内容腿 ⇒ 与页面侧自绘的命令流逐字等价（金样零漂移，判据见 §12 登记）。
    const extras = spec.extraButtons;
    if (extras !== undefined) {
      for (let i = 0; i < extras.length; i += 1) {
        const e = extras[i]!;
        if (!e.visible) continue;
        drawDialogActionButton(
          builder,
          frameX(geo, e.x), frameY(geo, e.y), frameLen(geo, e.w), frameLen(geo, e.h),
          e.label, frameFont(geo, e.font), e.variant,
          e.highlighted, e.pressed, spec.reduceMotion === true, e.disabled === true,
          e.leadingIcon, e.leadingIcon !== undefined ? frameLen(geo, e.leadingIconSize ?? LEADING_ICON_DEFAULT_SIZE) : undefined,
        );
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
          b.highlighted === true, b.pressed === true, spec.reduceMotion === true, b.disabled === true,
          b.leadingIcon, b.leadingIcon !== undefined ? frameLen(geo, b.leadingIconSize ?? LEADING_ICON_DEFAULT_SIZE) : undefined,
        );
      }
    }
  } finally {
    if (faded) builder.resetAlpha();
  }
}
