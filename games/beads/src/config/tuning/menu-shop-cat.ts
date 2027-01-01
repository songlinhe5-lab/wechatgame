// [WXG-T-1372] Wave B1 拆分片：UI 控件 token、镇店三花猫与光效主题/折扣常量（原 `config/tuning/menu.ts`，由 barrel 重导出）。

import { TOUCH_MIN } from './board-tray.js';
import { DESIGN_H } from './layout.js';
import { MENU_PLACEMENT } from './menu-showcase.js';
import { UI_PRESS_SINK } from './menu-textures.js';

/* ── [EP12-S2 · 控件语言] 容器几何 token（2026-10-07 用户裁 P-3=24 同批）──
 * 真源 = `games/beads/design/art/proposals/ui-style-redesign/tokens.md` §2/§3/§4；墨一律读
 * `palette`（wood/card/shadowInk 族）。⛔ 只服务 UI 容器/控件；珠面/格面/托盘槽
 * 属 art-bible §7 不动项零消费。按下态（press）消费面归弹窗批 EP12-S4（playing
 * 无「按住」视觉态）。 */
export const UI_CONTAINER = Object.freeze({
  /** T1 纸面板圆角（**P-3 已裁 = 24**，assets-spec §1.3 口径，代码旧 18 漂移本批收敛）。 */
  radiusPanel: 24,
  /** T2 纸卡圆角（= 在册 `POWERUP_CARD_RADIUS` 同值，消费点直用后者）。 */
  radiusCard: 20,
  /** T3 木主钮圆角（弹窗主钮消费面 = EP12-S4）。 */
  radiusWood: 20,
  /** 通用木面按钮圆角（`view/wood-controls.ts::drawWoodActionButton`；Figma `434:45` 通用按钮 · 9s，
   *  原 wood-controls 模块内硬编码 `BTN_RADIUS = 18` 收口，T-Fix-05）。 */
  radiusWoodAction: 18,
  /** T4 次级木钮/缩放钮圆角（= 在册 `EXPAND_BTN_RADIUS` 同值）。 */
  radiusBtnSmall: 16,
  /** 新 `radius_chip`：LV 纸 chip / 开关 chip（tokens.md §2「新」行）。 */
  radiusChip: 12,
  /** 柔投影垂直偏移（tokens.md §4 `shadow_dy`；既有胶囊两处自有 dy 值不动）。 */
  shadowDy: 3,
  /** T1 纸面板投影 α（art-bible §5）。 */
  shadowAlphaPanel: 0.1,
  /** T2 纸卡投影 α。 */
  shadowAlphaCard: 0.08,
  /** 纸面板/纸卡描边（tokens.md §3 `stroke_panel`，art-bible §4「1px」；既有
   *  缩放钮 lineWidth 2 属 P-1 收编在册态，本批不重开）。 */
  strokePanel: 1,
  /** 木钮顶缘受光线（tokens.md §3 `stroke_sheen`）。 */
  strokeSheen: 1,
  /** 木钮底缘暗线（tokens.md §3 `stroke_wood_base`）。 */
  strokeWoodEdge: 2,
  /** 按下态整体下移（tokens.md §4 `press_dy`；运行时唯一真源 = {@link UI_PRESS_SINK}）。 */
  pressDy: UI_PRESS_SINK,
  /** LV 纸 chip 几何（screens.md S1「LV 纸 chip 96×48」；墨 = panel/panelBorder）。
   *  x = DESIGN_W − 22 − w（右缘对齐既有 22 留白）；仅普通模式呈现（sprint 自有 HUD 块）。 */
  lvChipW: 96,
  lvChipH: 48,
  lvChipRightInset: 22,
} as const);

// ───── [WXG-T-614] 失败弹窗几何整组退役（原 `FAIL_PRIMARY_W` 480 / `FAIL_BUTTON_H` 88 / `FAIL_BUTTON_GAP` 24）─────
// 版式换 Figma「倒计时结束弹窗」木牌稿 ⇒ 两钮各自尺寸（426×154 / 417×137）与牌内相对锚
// 一律住 `tuning/timeout-panel.ts::TIMEOUT_GEO`（绘制与命中同源），本处不再留第二套数字。

// ───── [WXG-T-256 · 用户 2026-10-05 拍板] §1.7 容器板 / §1.8 背景层常量整组退役 ─────
//
// 原 `PLATE_OUTSET` / `PLATE_RADIUS` / `PLATE_SHADOW_DY` / `PLATE_SHADOW_ALPHA` /
// `GLOW_BAND_ALPHAS` / `GLOW_BAND_OUT_MAX` / `GLOW_BAND_RADIUS_SCALE` /
// `PLATE_STICKER_OUTSET` / `BG_DEPTH_ALPHA` / `BG_LIFT_RECT` / `BG_CORE_RECT`
// 随 `drawPuzzlePlate` / `drawBackgroundLayers` 同批删除（⛔ 不留空转常量）。
// 现口径 = 统一单层底色 `palette.background`；正本 = ADR-0030 §5.2 裁②′ 与
// `assets-spec §1.7/§1.8` 退役条。**非 systems-index §3 冻结数值**（原组亦属反馈/呈现层参数）。

// art-bible §6 HUD：倒计时白胶囊（F7①）+ 设置 8 齿齿轮（F7②）。
/** `[2026-12-25]` 顶栏时钟木牌：h 64 → 52（对齐微信胶囊高度与木牌原生修长比例）。 */
export const TIMER_CAPSULE = { w: 220, h: 52, radius: 26 } as const;
/** 顶栏单行垂直中心（闹钟胶囊与左上暂停钮共用）：真机安全区下紧贴 safeTop 下方，静态回落齿轮基线。 */
export function hudTopRowCy(hudDy: number, safeTop = 0, capsuleBottom = 0): number {
  if (safeTop > 0 || capsuleBottom > 0) {
    const screenH = DESIGN_H + hudDy + capsuleBottom;
    return screenH - (safeTop > 0 ? safeTop : 0) - MENU_PLACEMENT.safeGap - TIMER_CAPSULE.h / 2;
  }
  return DESIGN_H + hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
}
/** 胶囊投影偏移 (0,−2) / α 0.10。 */
export const TIMER_CAPSULE_SHADOW_DY = 2;
export const TIMER_CAPSULE_SHADOW_ALPHA = 0.1;
/** 时钟图标外径（环 Ø36 3px，针同色）。 */
export const CLOCK_ICON_DIA = 36;
/** 齿轮：Ø48 = hub r13 + 8 齿线 r13→r21 线宽 6 + 中心孔 r5（F7②）。 */
export const GEAR_TEETH = 8;
export const GEAR_HUB_R = 13;
export const GEAR_TEETH_R0 = 13;
export const GEAR_TEETH_R1 = 21;
export const GEAR_TEETH_W = 6;
export const GEAR_HOLE_R = 5;

// ─────────── [WXG-T-1332 · P3-C2] 镇店三花猫「咪豆」非冻结配置常量（spec §3.1）
// ⛔ 本组不进 systems-index §3 冻结表（首期非冻结参数，playtest 可调参位）；
// 正本 = design/art/specs/shop-cat-spec.md §2 与 worldview-bible.md §2.2。
export type ShopCatStyleSet = 'style2' | 'style5';
/** 双套定稿资产档（`style2` 扁平矢量Q萌 / `style5` 磨砂潮玩Q版，P3-A2 已落库）。 */
export const SHOP_CAT_STYLE_SETS = Object.freeze(['style2', 'style5'] as const);
/** 默认外观档（首期出厂）。 */
export const SHOP_CAT_DEFAULT_STYLE_SET: ShopCatStyleSet = 'style2';
/** 首期 3 个核心姿态（闲置轮换池；`tilt_inspect`/`celebrate`/`wait_door` 为事件/归来态）。 */
export const SHOP_CAT_PRIMARY_POSES = Object.freeze(['sunbathe', 'nap', 'pounce_bead'] as const);
/** 每日首摸奖励豆数（「叼来一颗小豆 +5」）。 */
export const SHOP_CAT_PET_REWARD_COINS = 5;
/** 气泡文案字数上限（含标点/符号，按码点计；`worldview-bible §2.2` ≤12 字）。 */
export const SHOP_CAT_BUBBLE_MAX_CHARS = 12;
/** 每会话最多冒气泡次数（克制表达：会话级频控）。 */
export const SHOP_CAT_MAX_BUBBLES_PER_SESSION = 1;
/** 闲置轮换间隔下界（秒）。 */
export const SHOP_CAT_IDLE_MIN_SEC = 5;
/** 闲置轮换间隔上界（秒）。 */
export const SHOP_CAT_IDLE_MAX_SEC = 10;
/** 临时事件态（`tilt_inspect`/`celebrate`/`pounce_bead`）驻留时长（秒）。 */
export const SHOP_CAT_EVENT_HOLD_SEC = 2.5;
/** 离线归来「门口等你」门限（小时；冷启动判一次）。 */
export const SHOP_CAT_WAIT_DOOR_HOURS = 24;
/** 咪豆短句表（全条满足 `Array.from(text).length <= SHOP_CAT_BUBBLE_MAX_CHARS`）。 */
export const SHOP_CAT_BUBBLES = Object.freeze({
  petReward: '叼来一颗小豆 +5',
  petGreeting: '喵~ 暖呼呼的',
  waitDoor: '等你回来拼豆啦',
  newWork: '新作品好漂亮',
  celebrate: '这幅画真好看！',
  nap: '暖洋洋的…',
} as const);

// ─────────── [WXG-T-1334 · P3-B2] 咪豆 6 键纹理与 4 场景几何（spec §3.1）
// ⛔ 本组不进 `MENU_TEXTURES`（避免 `check:cocos-mask` 误扫未打包测试项）。
export const SHOP_CAT_TEXTURES = Object.freeze({
  style2Sunbathe: 'bitmap__cat_style2_sunbathe',
  style2Nap: 'bitmap__cat_style2_nap',
  style2Pounce: 'bitmap__cat_style2_pounce',
  style5Sunbathe: 'bitmap__cat_style5_sunbathe',
  style5Nap: 'bitmap__cat_style5_nap',
  style5Pounce: 'bitmap__cat_style5_pounce',
} as const);

/** 咪豆 4 场景几何单源（`menu` 主界面 y-down；`poster` 640×512 y-up）。 */
export const SHOP_CAT_SCENE_BOXES = Object.freeze({
  menu: { x: 18, yDown: 866, w: 128, h: 128 },
  menuBubble: { x: 18, yDown: 812, w: 196, h: 44 },
  signin: { w: 160, h: 88, insetRight: 0, insetBottom: 24 },
  galleryEmpty: { w: 144, h: 144, insetRight: 8, insetBottom: 12 },
  poster: { x: 486, y: 24, w: 120, h: 120 }, // 640×512 y-up: 512 - 368 - 120 = 24
} as const);

// ─────────── [WXG-T-1357 · spec §2.2] 光效主题买断价与 S12 良工 9 折券常量
/**
 * `[WXG-T-1459]` 一期 GPU 光效主题买断价：仅保留旗舰主题 `window-sakura`（500 豆）；
 * 默认档 `classic` 免费拥有；旧 3 套程序化主题已下线。
 */
export const VFX_THEME_PRICES_COINS: Readonly<Record<string, number>> = Object.freeze({
    'window-sakura': 500,
});

/** S12 良工阶门槛：累计解锁手艺印章数 ≥ 8 自动幂等发放 1 张装扮 9 折券。 */
export const STAMP_CRAFTSMAN_THRESHOLD = 8;
/** S12 良工装扮 9 折券折率（实付 = Math.floor(price * 0.90)）。 */
export const STAMP_DISCOUNT_RATE = 0.9;
/** S12 装扮 9 折券持有上限（防异常存档溢出）。 */
export const STAMP_DISCOUNT_TICKET_MAX = 99;

/** 纯函数：计算装扮买断实付豆数（不适用/非正数时安全回落）。 */
export function discountedCosmeticPrice(price: number, useTicket: boolean): number {
    if (!Number.isFinite(price) || price <= 0) return 0;
    const base = Math.floor(price);
    return useTicket ? Math.floor(base * STAMP_DISCOUNT_RATE) : base;
}
