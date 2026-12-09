/**
 * 对话框外壳统一 · 包 A（`WXG-T-1207`）—— 弹窗外壳契约常量（spec `beads-dialog-shell-kit §3.1`）。
 *
 * 本文件只**登记契约**（关闭叉几何 / 标题纹理 key 表 / blit 框），不改任何弹窗绘制调用点；
 * 调用点切换归包 B（`WXG-T-1208` 菜单侧）/ 包 C（`WXG-T-1209` 对局侧）。
 *
 * `[WXG-T-1217]` 包 1A 扩展：三档模版预设 `DIALOG_PRESETS` + 按钮行 / 遮罩 / 动效常量
 * （spec `beads-dialog-template-kit §3.1`；消费面 = `view/dialog-template.ts`）。
 *
 * ⛔ 属表现层几何，**不进 `systems-index.md §3`**（判例 K-052：表现层参数不入冻结表）。
 */
import { TOUCH_MIN } from './board.js';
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
 */
export type DialogTitleKey =
  // 菜单侧 11 弹窗 → 12 key（装扮确认按档拆两键）
  | 'levelDetail' | 'levelSelect' | 'settings' | 'skins'
  | 'skinConfirmBuy' | 'skinConfirmEquip' | 'staminaEmpty'
  | 'signin' | 'gallery' | 'memorialCard' | 'dailyChallenge' | 'rank'
  // 对局侧 6 弹窗 + 放弃确认子框 → 10 key（过关 / 全通关按档拆键）
  | 'pause' | 'failTimeout' | 'giveUpConfirm'
  | 'clear' | 'clearZen' | 'clearDaily'
  | 'finishAll' | 'finishChapter'
  | 'sprintSettle' | 'buyConfirm';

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
  pause: '', failTimeout: '', giveUpConfirm: '',
  clear: '', clearZen: '', clearDaily: '',
  finishAll: '', finishChapter: '',
  sprintSettle: '', buyConfirm: '',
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
  pause: { w: 0, h: 0 }, failTimeout: { w: 0, h: 0 }, giveUpConfirm: { w: 0, h: 0 },
  clear: { w: 0, h: 0 }, clearZen: { w: 0, h: 0 }, clearDaily: { w: 0, h: 0 },
  finishAll: { w: 0, h: 0 }, finishChapter: { w: 0, h: 0 },
  sprintSettle: { w: 0, h: 0 }, buyConfirm: { w: 0, h: 0 },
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
    titleCyFromTop: 110, closeInsetRight: 40, closeInsetTop: 59, closeHitSize: TOUCH_MIN,
    contentSideInset: 36, contentTopInset: 196, contentBottomInsetNoBtn: 54, btnBottomInset: 54,
    defaultContentFrame: false,
  }),
  medium: Object.freeze({
    size: 'medium', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.h,
    textureId: TIMEOUT_TEXTURES.plaque, nineSlice: TIMEOUT_GEO.slice,
    titleCyFromTop: TIMEOUT_GEO.title.cyDown,
    closeInsetRight: 46, closeInsetTop: 46, closeHitSize: DIALOG_CLOSE.hitMin,
    contentSideInset: 46.5, contentTopInset: 140,
    contentBottomInsetNoBtn: 64, btnBottomInset: 90,
    defaultContentFrame: true,
  }),
  short: Object.freeze({
    size: 'short', w: TIMEOUT_GEO.plate.w, h: TIMEOUT_GEO.plate.hRetryOnly,
    textureId: DIALOG_SHORT_TEXTURE, nineSlice: null,
    titleCyFromTop: TIMEOUT_GEO.title.cyDown,
    closeInsetRight: 46, closeInsetTop: 46, closeHitSize: DIALOG_CLOSE.hitMin,
    contentSideInset: 46.5, contentTopInset: 140,
    contentBottomInsetNoBtn: 56, btnBottomInset: 90,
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
