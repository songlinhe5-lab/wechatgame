/**
 * 对话框外壳统一 · 包 A（`WXG-T-1207`）—— 弹窗外壳契约常量（spec `beads-dialog-shell-kit §3.1`）。
 *
 * 本文件只**登记契约**（关闭叉几何 / 标题纹理 key 表 / blit 框），不改任何弹窗绘制调用点；
 * 调用点切换归包 B（`WXG-T-1208` 菜单侧）/ 包 C（`WXG-T-1209` 对局侧）。
 *
 * `[WXG-T-1217]` 包 1A 扩展：三档模版预设 `DIALOG_PRESETS` + 按钮行 / 遮罩 / 动效常量
 * （spec `beads-dialog-template-kit §3.1`；消费面 = `view/dialog-template.ts`）。
 *
 * `[WXG-T-1220]` 包 2：纯几何（静止态布局单源 + 同源命中）与**纯数学动效采样**
 * （`sampleDialogMotion` / `DIALOG_MOTION_IDLE`）自 `view/dialog-template.ts` 下沉本件
 * （spec `beads-dialog-template-menu §2`、`[T-Fix-01]`）——`systems/` / `game/` / `view/`
 * 共用同一份布局与采样单源，并解除 `game → view` 运行时依赖（`L6-direction`）；
 * `view/dialog-template.ts` 原样 re-export，对外签名 100% 兼容。
 *
 * ⛔ 属表现层几何，**不进 `systems-index.md §3`**（判例 K-052：表现层参数不入冻结表）。
 */
import { Easings, type ModalPhase } from '@wxgame/framework';
import { TOUCH_MIN } from './board.js';
import { DESIGN_H, DESIGN_W, dialogShiftY, liveDesignHeight } from './layout.js';
import { PANEL_IN_MS, PANEL_OUT_MS, PANEL_SCRIM_ALPHA, PANEL_SCRIM_RGB, SETTINGS_SCRIM_ALPHA } from './menu.js';
import { LEVEL_DETAIL_TEXTURES } from './level-detail.js';
import { TIMEOUT_GEO, TIMEOUT_TEXTURES } from './timeout-panel.js';

/** 关闭叉统一几何（判例 = 倒计时弹窗 WXG-T-1097：视觉 44² / 热区 ≥56² / 臂 11）。 */
export const DIALOG_CLOSE = {
  /** 视觉方框边长（`drawCloseInset` 的 w = h）。 */
  visual: 44,
  /** 合规热区最小边长（TOUCH_MIN 族；由调用方命中几何单源保证，本入口不发/不改热区）。 */
  hitMin: 56,
  /** ✕ 臂长。 */
  arm: 11,
} as const;

/**
 * 弹窗标题 key。
 *
 * **粒度 = 「一 key 一张静态图」**（纹理字体是静态位图，⛔ 不能表达多档/动态文案）：
 * 凡同一弹窗存在多档文案或渲染期动态文案者，**按档拆键**（如 `clear` 三档 / `finish` 两档 /
 * `skinConfirm` 两档）。扩键须回报，⛔ 不得自行扩联合类型。
 *
 * 菜单侧 11 弹窗（体力不足弹窗**有**标题 `'体力不足'`，由 `skins-content.ts::drawWoodConfirmShell`
 * 与装扮确认**共用**绘制 ⇒ 有 key）：
 * `levelDetail` 关卡详情 ｜ `levelSelect` 选关 ｜ `settings` 设置 ｜ `skins` 装扮馆 ｜
 * `skinConfirmBuy` 确认解锁 ｜ `skinConfirmEquip` 确认穿戴 ｜ `staminaEmpty` 体力不足 ｜
 * `signin` 七日签到 ｜ `gallery` 拼豆展厅 ｜ `memorialCard` 完成纪念卡 ｜ `dailyChallenge` 每日挑战 ｜ `rank` 好友榜
 *
 * 对局侧 6 弹窗 + 放弃确认子框：
 * `pause` 暂停 ｜ `failTimeout` 时间到 ｜ `giveUpConfirm` 确定放弃本关？ ｜
 * `clear` 过关 ｜ `clearZen` 禅意完工 ｜ `clearDaily` 每日通关 ｜
 * `finishAll` 全部通关 ｜ `finishChapter` 本章通关 ｜ `sprintSettle` 冲刺结束 ｜ `buyConfirm` 再用一次？
 * （`[WXG-T-1214]` 包 D §7-②③ 拍板随迁：`finish*` 去 🎊、`buyConfirm` 改静态）
 *
 * 回放结束卡按宿主拆键（`[WXG-T-1222]` 包 3 `spec §3.1` 行 8）：
 * `replayEnd` 回放结束（自己最后一段录像）｜ `demoEnd` 演示结束（机器人代打）
 */
export type DialogTitleKey =
  // 菜单侧 11 弹窗 → 12 key（装扮确认按档拆两键）
  | 'levelDetail' | 'levelSelect' | 'settings' | 'skins'
  | 'skinConfirmBuy' | 'skinConfirmEquip' | 'staminaEmpty'
  | 'signin' | 'gallery' | 'memorialCard' | 'dailyChallenge' | 'rank'
  // `[WXG-T-1265]` 公告弹窗 / 通用提示弹窗 / 残局续玩确认（24 → 27 键）。
  | 'announcements' | 'noticeAlert' | 'resumeConfirm' | 'resetConfirm'
  // 对局侧 6 弹窗 + 放弃确认子框 → 10 key（过关 / 全通关按档拆键）
  | 'pause' | 'failTimeout' | 'giveUpConfirm'
  | 'clear' | 'clearZen' | 'clearDaily'
  | 'finishAll' | 'finishChapter'
  | 'sprintSettle' | 'buyConfirm'
  // 回放结束卡按宿主拆两键（[WXG-T-1222] 包 3）
  | 'replayEnd' | 'demoEnd';

/**
 * 弹窗标题纹理字体 id 表（宿主注册表键；⛔ 不存资产路径，与 `MENU_TEXTURES` 同口径）。
 *
 * `[WXG-T-1210]` **包 D 已退场（用户 2026-12-08 裁定）**：不引入纹理字（包体不可控），
 * 标题恒走系统字缺图腿。纹理接线（22 id + BOX + carrier/harness 登记 + 22 投放件）已回退；
 * 22 张正本 + 出图脚本 + 字族留档 `games/beads/design/`（不入包）。若未来重开纹理路线，
 * 按包 D `production/specs/beads-dialog-title-texture/` 施工记录恢复（实测 BOX：高恒 125，
 * 宽 = 字数×64+32 ⇒ 160/224/288/352/480 五档）。
 */
export const DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>> = {
  levelDetail: '', levelSelect: '', settings: '', skins: '',
  skinConfirmBuy: '', skinConfirmEquip: '', staminaEmpty: '',
  signin: '', gallery: '', memorialCard: '', dailyChallenge: '', rank: '',
  announcements: '', noticeAlert: '', resumeConfirm: '', resetConfirm: '',
  pause: '', failTimeout: '', giveUpConfirm: '',
  clear: '', clearZen: '', clearDaily: '',
  finishAll: '', finishChapter: '',
  sprintSettle: '', buyConfirm: '', replayEnd: '', demoEnd: '',
};

/**
 * 标题纹理 blit 框（宽高），**per-key**：各标题字数不同（3 字「时间到」～ 6 字「确定放弃本关？」+
 * emoji），⛔ 不得共用单一框（共用会让短标题被拉伸 / 留大片透明边）。
 * `w = h = 0` ⇒ 该 key 的纹理腿不可达（缺图腿兜底）。
 *
 * `[WXG-T-1210]` 包 D 退场（用户 2026-12-08 裁定，见 `DIALOG_TITLE_TEXTURES` 注）⇒ 恒 `{0,0}`。
 * 留档实测值（若重开）：高恒 125；宽 = 字数×64 + 32 ⇒ 160（2 字）/ 224（3 字）/ 288（4 字）/
 * 352（5 字）/ 480（7 字）。
 */
export const DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>> = {
  levelDetail: { w: 0, h: 0 }, levelSelect: { w: 0, h: 0 }, settings: { w: 0, h: 0 }, skins: { w: 0, h: 0 },
  skinConfirmBuy: { w: 0, h: 0 }, skinConfirmEquip: { w: 0, h: 0 }, staminaEmpty: { w: 0, h: 0 },
  signin: { w: 0, h: 0 }, gallery: { w: 0, h: 0 }, memorialCard: { w: 0, h: 0 },
  dailyChallenge: { w: 0, h: 0 }, rank: { w: 0, h: 0 },
  announcements: { w: 0, h: 0 }, noticeAlert: { w: 0, h: 0 }, resumeConfirm: { w: 0, h: 0 }, resetConfirm: { w: 0, h: 0 },
  pause: { w: 0, h: 0 }, failTimeout: { w: 0, h: 0 }, giveUpConfirm: { w: 0, h: 0 },
  clear: { w: 0, h: 0 }, clearZen: { w: 0, h: 0 }, clearDaily: { w: 0, h: 0 },
  finishAll: { w: 0, h: 0 }, finishChapter: { w: 0, h: 0 },
  sprintSettle: { w: 0, h: 0 }, buyConfirm: { w: 0, h: 0 },
  replayEnd: { w: 0, h: 0 }, demoEnd: { w: 0, h: 0 },
};

// ───────────────────────────────────────── [WXG-T-1217] 包 1A · DialogTemplate 契约

/** 三档模版尺寸：长（装扮馆 434:46 同形）/ 中（确认解锁 434:123）/ 短（同图九宫格压缩）。 */
export type DialogSize = 'tall' | 'medium' | 'short';
/** 遮罩浓度档：常规 0.5 / 轻量 0.3。 */
export type DialogScrimTier = 'normal' | 'light';
/** 底部按钮数固定布局（0–3）。 */
export type DialogButtonCount = 0 | 1 | 2 | 3;
/** 底部钮仅木面两档（主行动大钮 = 内容区控件，不占本行）。 */
export type DialogButtonVariant = 'confirm' | 'cancel';
/** 弹入弹出动效预设；`none` = 直通（等价 reduceMotion 的纯淡入淡出由消费方传参）。 */
export type DialogMotionPreset = 'pop' | 'none';

/** 九宫格端帽（源纹理像素，`nineSliceFx` 口径）。 */
export interface DialogNineSliceSpec { readonly capX: number; readonly capY: number; }

/** 单档模版几何（设计 px，y-up 由消费方换算；锚全部相对牌缘）。 */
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

/**
 * 底部按钮行（spec §3.1）：高 76、与内容框净距 24；热区同心外扩至 `TOUCH_MIN`。
 * 两钮总宽 456 = 中/短内容框宽；三钮总宽 466 ≤ 549。
 */
export const DIALOG_BUTTON_ROW = Object.freeze({
  btnH: 76, hitMinH: TOUCH_MIN, gapFromContent: 24,
  one: Object.freeze({ w: 280 }),
  two: Object.freeze({ w: 216, gap: 24 }),
  three: Object.freeze({ w: 146, gap: 14 }),
} as const);

/** 短模版（549×404）专用无拉伸木牌纹理 id（`ui_dialog_bg_short_compact@2x.png`）。 */
export const DIALOG_SHORT_TEXTURE = 'bitmap__ui_dialog_bg_short_compact';

/** 短模版定稿牌高（统一为单档 404，549×404）。 */
export const DIALOG_SHORT_HEIGHT_CANDIDATES = Object.freeze([404] as const);

/** 三档模版预设（用户 2026-12-09 三轮拍板；数值真源 = spec §3.1）。 */
export const DIALOG_PRESETS: Readonly<Record<DialogSize, DialogPresetSpec>> = Object.freeze({
  tall: Object.freeze({
    size: 'tall', w: 581, h: 1044,
    textureId: LEVEL_DETAIL_TEXTURES.dialogBg, nineSlice: null,
    titleCyFromTop: 110, closeInsetRight: 46.5, closeInsetTop: 43, closeHitSize: TOUCH_MIN,
    contentSideInset: 36, contentTopInset: 196, contentBottomInsetNoBtn: 54, btnBottomInset: 54,
    defaultContentFrame: false,
  }),
  medium: Object.freeze({
    size: 'medium', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.h,
    textureId: TIMEOUT_TEXTURES.plaque, nineSlice: TIMEOUT_GEO.slice,
    titleCyFromTop: TIMEOUT_GEO.title.cyDown,
    closeInsetRight: 46.5, closeInsetTop: 43, closeHitSize: DIALOG_CLOSE.hitMin,
    contentSideInset: 62.5, contentTopInset: 140,
    contentBottomInsetNoBtn: 54, btnBottomInset: 54,
    defaultContentFrame: true,
  }),
  short: Object.freeze({
    size: 'short', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.hRetryOnly,
    textureId: DIALOG_SHORT_TEXTURE, nineSlice: null,
    titleCyFromTop: TIMEOUT_GEO.title.cyDown,
    closeInsetRight: 46.5, closeInsetTop: 43, closeHitSize: DIALOG_CLOSE.hitMin,
    contentSideInset: 62.5, contentTopInset: 140,
    contentBottomInsetNoBtn: 54, btnBottomInset: 54,
    defaultContentFrame: false,
  }),
});

/** 路由遮罩（统一画布深蓝灰；浓度常规 = 面板档、轻量 = 设置档）。 */
export const DIALOG_SCRIM = Object.freeze({
  rgb: PANEL_SCRIM_RGB,
  alpha: Object.freeze({ normal: PANEL_SCRIM_ALPHA, light: SETTINGS_SCRIM_ALPHA }),
} as const);

/** Q 弹动效（入 = 面板进场时长、出 = 退场时长；缩放端值见 spec §3.1）。 */
export const DIALOG_MOTION = Object.freeze({
  enterMs: PANEL_IN_MS, exitMs: PANEL_OUT_MS,
  enterScaleFrom: 0.86, exitScaleTo: 0.92, enterAlphaDurationFrac: 0.5,
} as const);

// ───────────────────────────────────────── [WXG-T-1220] 包 2 · 纯几何单源

/** 设计空间矩形（y-up，`box.y` = 下缘）。 */
export interface DialogBox { readonly x: number; readonly y: number; readonly w: number; readonly h: number; }
/** 设计空间点。 */
export interface DialogPoint { readonly cx: number; readonly cy: number; }
/** 按钮槽：视觉框 + 同心外扩热区框（命中与绘制同源，§20-4 精神）。 */
export interface DialogButtonSlot { readonly index: number; readonly visual: DialogBox; readonly hit: DialogBox; }
/** 静止态整版布局（{@link computeDialogLayout} 产物；命中与绘制共用同一引用）。 */
export interface DialogLayout {
  readonly size: DialogSize; readonly plate: DialogBox; readonly titleCenter: DialogPoint;
  readonly closeCenter: DialogPoint | null; readonly closeHit: DialogBox | null;
  readonly content: DialogBox; readonly buttons: readonly DialogButtonSlot[];
}
/** 命中结果（预冻结常量，同源同引用；见 {@link hitTestDialogTemplate}）。 */
export type DialogTemplateHit =
  | { readonly kind: 'close' } | { readonly kind: 'button'; readonly index: number }
  | { readonly kind: 'content' } | { readonly kind: 'scrim' };

const SIZE_INDEX: Readonly<Record<DialogSize, number>> = { tall: 0, medium: 1, short: 2 };
const EMPTY_BUTTONS: readonly DialogButtonSlot[] = Object.freeze([]);

// 布局缓存（按 liveDesignHeight 失效）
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

/** 钮行参数（宽 / 间距），`buttonCount` 越界值按 0 处理（防御式，类型外调用）。 */
function rowParams(buttonCount: DialogButtonCount): { w: number; gap: number; total: number } {
  if (buttonCount === 1) return { w: DIALOG_BUTTON_ROW.one.w, gap: 0, total: DIALOG_BUTTON_ROW.one.w };
  if (buttonCount === 2) return { w: DIALOG_BUTTON_ROW.two.w, gap: DIALOG_BUTTON_ROW.two.gap, total: DIALOG_BUTTON_ROW.two.w * 2 + DIALOG_BUTTON_ROW.two.gap };
  if (buttonCount === 3) return { w: DIALOG_BUTTON_ROW.three.w, gap: DIALOG_BUTTON_ROW.three.gap, total: DIALOG_BUTTON_ROW.three.w * 3 + DIALOG_BUTTON_ROW.three.gap * 2 };
  return { w: 0, gap: 0, total: 0 };
}

function buildDialogLayout(
  size: DialogSize,
  buttonCount: DialogButtonCount,
  showClose: boolean,
  heightOverride: number | undefined,
  customWidths?: readonly number[],
): DialogLayout {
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
  const gap = customWidths ? (buttonCount === 3 ? DIALOG_BUTTON_ROW.three.gap : buttonCount === 2 ? DIALOG_BUTTON_ROW.two.gap : 0) : row.gap;
  let total = row.total;
  if (customWidths) {
    total = gap * (buttonCount > 1 ? buttonCount - 1 : 0);
    for (let i = 0; i < buttonCount; i += 1) total += customWidths[i] ?? row.w;
  }
  const buttons: DialogButtonSlot[] = [];
  let cursorX = plate.x + (w - total) / 2;
  for (let i = 0; i < buttonCount; i += 1) {
    const bw = customWidths ? (customWidths[i] ?? row.w) : row.w;
    const vx = cursorX;
    cursorX += bw + gap;
    const hw = bw > TOUCH_MIN ? bw : TOUCH_MIN;
    const hh = DIALOG_BUTTON_ROW.btnH > DIALOG_BUTTON_ROW.hitMinH ? DIALOG_BUTTON_ROW.btnH : DIALOG_BUTTON_ROW.hitMinH;
    buttons.push(Object.freeze({
      index: i,
      visual: Object.freeze({ x: vx, y: btnY, w: bw, h: DIALOG_BUTTON_ROW.btnH }),
      hit: Object.freeze({ x: vx + (bw - hw) / 2, y: btnY + (DIALOG_BUTTON_ROW.btnH - hh) / 2, w: hw, h: hh }),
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

/** 定制不等宽底钮行布局（供过关三钮等差异化宽度弹窗单源使用，调用方自持缓存）。 */
export function computeCustomRowDialogLayout(size: DialogSize, widths: readonly number[], showClose = true): DialogLayout {
  const count = (widths.length <= 3 ? widths.length : 3) as DialogButtonCount;
  return buildDialogLayout(size, count, showClose, undefined, widths);
}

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

// ───────────────────── [WXG-T-1220] 包 2 · 纯数学动效采样（`[T-Fix-01]` 下沉）

/** 动效采样（scale/alpha 供面板，scrimAlphaMul 供路由遮罩）。 */
export interface DialogMotionSample {
  readonly scale: number;
  readonly alpha: number;
  readonly scrimAlphaMul: number;
}
/** {@link sampleDialogMotion} 的复用写槽（热路径免分配）。 */
export interface MutableDialogMotionSample {
  scale: number;
  alpha: number;
  scrimAlphaMul: number;
}

/** 静止态（`open` / `progress >= 1`）唯一引用 ⇒ 恒等帧零漂移零分配（K-186）。 */
export const DIALOG_MOTION_IDLE: DialogMotionSample = Object.freeze({ scale: 1, alpha: 1, scrimAlphaMul: 1 });

/** 全隐态（`closed` / `progress <= 0`）唯一引用。 */
const MOTION_ZERO: DialogMotionSample = Object.freeze({ scale: 0, alpha: 0, scrimAlphaMul: 0 });

function clampUnit(v: number): number {
  // `[T-Fix-02]` 非有限值兜底归 0（`NaN` / `±Infinity` ⇒ 零绘制，⛔ 不泄漏 NaN 几何）。
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * 采样弹入弹出（spec §3.3-2）。`open` / `progress >= 1` ⇒ `DIALOG_MOTION_IDLE` 原引用；
 * `closed` / `progress <= 0` ⇒ `MOTION_ZERO` 原引用；动态帧传 `out` 则写槽免分配。
 * `reduceMotion` ⇒ 零缩放纯淡入淡出。
 */
export function sampleDialogMotion(
  modalState: ModalPhase,
  progress: number,
  reduceMotion: boolean,
  out?: MutableDialogMotionSample,
): DialogMotionSample {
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

// ───────────────────── [WXG-T-1246] 对话框中间内容区轻量装饰纹理 id 表

/**
 * 对话框中间内容区轻量装饰纹理 id 表（宿主注册键；包 1 登记菜单 4 键 + 全游统一看广告标 `adIcon`，
 * 包 2 `[WXG-T-1247]` 追加对局 3 键，包 3 `[WXG-T-1248]` 追加 P01 暂停方案 A 3 键）。
 *
 * spec `beads-dialog-content-menu §3.2` / `beads-dialog-content-play §3.1` /
 * `beads-detail-pause-assist §3.2`；投放映射
 * （`cocos-ready/*.png` → `cocos/assets/textures/detail/*.png`，包 1+2 共 7 枚合计 112.7 KB、
 * 包 3 追加 3 枚合计 32.0 KB ≤ 150 KB 预算）
 * 与 harness 路径见同节。全部经 `menuBitmapReady(...)` 门控并带同几何程序化降级腿（K-253）。
 */
export const DIALOG_CONTENT_TEXTURES = Object.freeze({
  memorialSeal: 'bitmap__ui_memorial_seal',
  dailyPouch: 'bitmap__ui_daily_pouch',
  staminaHeartEmpty: 'bitmap__ui_stamina_heart_empty',
  rankEmptyCat: 'bitmap__ui_rank_empty_cat',
  /** 全游统一「看广告」图标（方案 1 暖木胶片放映标，128² @2x / 4.0 KB pal-256；覆盖全游 6 处）。 */
  adIcon: 'bitmap__ui_icon_ad',
  // ── [WXG-T-1247] 包 2 · 对局侧 3 键（spec `beads-dialog-content-play §3.1`）：
  /** P05 过关结算奖励行金豆币（@1x `56×56`；缺图腿程序化暖金双环小圆豆币）。 */
  clearBeadCoin: 'bitmap__ui_clear_bead_coin',
  /** P06 冲刺结算 NEW BEST 荣誉彩带（@1x `220×78`；缺图腿暖金双层彩带胶囊 + 28px 固定字）。 */
  sprintNewBest: 'bitmap__ui_sprint_new_best',
  /** P07 通关画面顶部荣誉金月桂环带（@1x `194×150`；缺图腿程序化暖金荣誉椭圆环标）。 */
  finishLaurel: 'bitmap__ui_finish_laurel',
  // ── [WXG-T-1248] 包 3 · P01 暂停方案 A 3 键（spec `beads-detail-pause-assist §3.2`）：
  /** P01 继续主钮底（@1x `456×112`；缺图腿暖琥珀木质圆角药丸）。 */
  pauseResumeBg: 'bitmap__ui_pause_resume_bg',
  /** P01 托管按钮底（@1x `456×112`；缺图腿奶油枫木金边圆角药丸）。 */
  pauseAssistBg: 'bitmap__ui_pause_assist_bg',
  /** P01 继续钮左侧播放小标（@1x `34×42`；缺图腿程序化象牙白三角；托管左标复用 `adIcon` 净省 3.0 KB）。 */
  pausePlayIcon: 'bitmap__ui_pause_play_icon',
  // ── [WXG-T-1291 · spec §3.5-8] 包 D1 暖木演出 3 键（直接消费 WXG-T-1292 `cocos-ready/` 原件）：
  /** Lv2 铜牌飘字 & Lv1–Lv2 心流胶囊底板（`ui_combo_plaque_wood_9s.png`，9-slice；缺图腿程序化暗胡桃木圆角底框）。 */
  comboPlaqueWood: 'bitmap__ui_combo_plaque_wood_9s',
  /** Lv3/Lv4 锻金宽匾飘字 & Lv3–Lv4 心流胶囊底板（`ui_combo_plaque_gold_9s.png`，9-slice；缺图腿程序化锻金框 + 多层 α 光晕）。 */
  comboPlaqueGold: 'bitmap__ui_combo_plaque_gold_9s',
  // `[WXG-T-1428 · spec §3.3]` 连击 4 档牌面（`@2x` 9-slice；annex 见 `hint-feedback-art-spec §7.1`；缺图走高保真程序化降级腿）。
  comboPlaqueLv1Wood: 'bitmap__ui_combo_plaque_lv1_wood_9s',
  comboPlaqueLv2Bronze: 'bitmap__ui_combo_plaque_lv2_bronze_9s',
  comboPlaqueLv3Gold: 'bitmap__ui_combo_plaque_lv3_gold_9s',
  comboPlaqueLv4Molten: 'bitmap__ui_combo_plaque_lv4_molten_9s',
  /** 结算木牌「新纪录」徽章底图（`ui_badge_new_best.png`，右侧缎带叠 `新纪录` 文字；缺图腿程序化锻金胶囊）。 */
  newBestBadge: 'bitmap__ui_badge_new_best',
  /** `[WXG-T-1294 · spec §3.1]` 进关亚麻卷帘（`ui_curtain_linen.jpg`，375×667 全铺；缺图腿程序化暖燕麦亚麻）。 */
  curtainLinen: 'bitmap__ui_curtain_linen',
  // ── [WXG-T-1443 · 版式 D Batch 2] 展厅/印章册 5 件（母版 `final/assets/detail/`，合计 60 KB）。
  galleryFrameCard: 'bitmap__ui_gallery_frame_card',
  gallerySlotEmpty: 'bitmap__ui_gallery_slot_empty',
  stampCardUnlocked9s: 'bitmap__ui_stamp_card_unlocked_9s',
  stampCardLocked9s: 'bitmap__ui_stamp_card_locked_9s',
  stampSealUnlocked: 'bitmap__ui_stamp_seal_unlocked',
  // ── [WXG-T-1446 · 版式 D 终稿还原] 纪念卡胶囊与证书框 4 件（母版 `final/assets/detail/`，待编辑器签发 `.meta`）。
  galleryPillActive9s: 'bitmap__ui_gallery_pill_active_9s',
  galleryPillOwned9s: 'bitmap__ui_gallery_pill_owned_9s',
  galleryPillDark9s: 'bitmap__ui_gallery_pill_dark_9s',
  galleryCertPanel9s: 'bitmap__ui_gallery_cert_panel_9s',
  // ── [WXG-T-1446 · Nano Banana 3] G04 竖版海报洞洞板底与燕尾金缎带 2 件（待编辑器签发 `.meta`）。
  posterBgPegboard: 'bitmap__ui_poster_bg_pegboard',
  posterRibbonGold: 'bitmap__ui_poster_ribbon_gold',
} as const);
