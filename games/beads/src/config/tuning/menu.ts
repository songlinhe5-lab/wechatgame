import { ARCS } from '../arcs.js';
import { BEAD_CELL, BEAD_GAP, TOUCH_MIN } from './board.js';
import { DESIGN_H, DESIGN_W, getDevSafeInsets, MENU_TOPBAR_VISUAL_D, SAFE_BOTTOM_H, SAFE_EDGE_MARGIN, SAFE_TOP_H, menuTopbarTop } from './layout.js';
import { BEAD_DRAW_INSET } from './visual.js';

// ─────────────────────────────────────────────────────── §3.6b finish screen
/**
 * S7 通关画面（FINISH）几何。`ux-spec §3.6` 只给「全屏庆祝 + 星级总览（8 关星数和）
 * + 去冲刺 + 重玩第 1 关」一句话，**未给几何** ⇒ 本组是**派生常量**（沿用结算面板
 * 的常量族与设计空间约定），登记于台账。
 */
/** 总览每行高度。 */
export const FINISH_ROW_H = 64;
/** 总览行间距。 */
export const FINISH_ROW_GAP = 12;
/** 总览每行宽度（居中，含标签与 3 颗星）。 */
export const FINISH_ROW_W = 540;
/** 总览星尺寸（小于结算行的 `CLEAR_STAR_SIZE`，8 行竖列需紧凑）。 */
export const FINISH_STAR_SIZE = 34;
/** 总览行内星间距。 */
export const FINISH_STAR_GAP = 8;
/**
 * 总览**逐关**入场步长。`ux-spec §5` 的「逐颗 150ms」是结算行 3 颗的时序；
 * 总览最多 8×3 = 24 颗，逐颗要 3.6s ✗ ⇒ 改为逐关 150ms（8 关 = 1.2s），
 * 同一关的 3 颗同时入场（派生项，登记台账）。
 */
export const FINISH_LEVEL_STEP_MS = 150;
/**
 * S7 作品陈列条（EP12-S7 · screens.md S5「格 ≤160 见方、条宽 ≤560、落在彩带禁飞带外」）。
 * 条落在**总览末行与按钮行之间**的净空带（9 关档 ≈ 104 高 ⇒ 格 ≈ 53）；格边 = min(上限, 宽分, 高分)。
 * 派生版面值，⛔ 不进 §3。
 */
export const FINISH_SHELF = { w: 560, cellMax: 160, gap: 8, pad: 8, margin: 12 } as const;


// ──────────────────── §3.8 S9 暂停面板几何（来源：ux-spec §3.3 线框，本篇不派生）
/** Pause settings gear hit area — a TOUCH_MIN square anchored left in HUD_BAND. */
export const GEAR_HIT_SIZE = TOUCH_MIN;
/** Panel size: 560 × 480 (`panel_dialog`, ux-spec §3.3；结算/过关面板共底板). */
export const PANEL_SIZE = { w: 560, h: 480 } as const;
/**
 * 暂停面板专有高度（**`[WXG-T-1170]` 按 Figma「暂停对话框」`644:71` 位图全还原：462 → 1044**，
 * 木板背景件 581×1044 的自然高；历史 v1.8/WXG-T-934 矢量档 718→364→462 已随位图腿退役）。
 * 不污染共享 `PANEL_SIZE` 560×480（结算/失败面板仍矢量底板）。
 * **避让复核**：稿面牌居中（y-up 145..1189）⇒ 顶缘 1189 < 胶囊区 1214 ✓；底缘 145 全屏遮罩
 * 防偷看语义不变（遮罩仍由路由注入全屏）。
 */
export const PAUSE_PANEL_H = 1044;
/** `[WXG-T-1170]` 暂停面板专有宽度（Figma 木板背景 581；⛔ 不污染共享 `PANEL_SIZE.w` 560）。 */
export const PAUSE_PANEL_W = 581;
/**
 * `[WXG-T-1170]` 暂停面板钮几何（Figma `644:71`）⇒ `[WXG-T-1248]` 方案 A 拍板重档：
 * 继续 / 托管统一 `456×112`、间距 22（总高 246 ≤ 292，与底部双钮 `456` 同宽严丝合缝）；
 * 排布改由 `pause-panel.ts` 按模版内容区**垂直居中**（旧稿面 `topDown` 只留档不再消费）。
 * `titleCyDown: 40` / `subCyDown: 80` = 托管钮主/副行距钮顶（y-down 稿面值，绘制侧换算）。
 */
export const PAUSE_BTN = {
  resume: { w: 456, h: 112, topDown: 379 },
  assist: { w: 456, h: 112, topDown: 521, titleCyDown: 40, subCyDown: 80 },
  small: { w: 192, h: 96, topDown: 647, gap: 16 },
  titleTopDown: 303,
} as const;
/** Scrim over board+tray: rgba(42,46,67,0.5) (ux-spec §3.3). */
export const PANEL_SCRIM_RGB = { r: 42, g: 46, b: 67 } as const;
export const PANEL_SCRIM_ALPHA = 0.5;
/**
 * **设置弹窗**背景遮罩 α（v1.8 起**仅菜单 `settings` overlay** 读取；暂停面板已无设置态，
 * 恒读 `PANEL_SCRIM_ALPHA` 0.5）。
 * ⚠️ **[暂定·待 PT-SKIN-01 真机校准]**：ux §3.3「遮罩」条 v1.46 已将暂停面板的「设置态 α 下调」
 * 作废；本值只保留给菜单设置弹窗，是否继续下调由呈现层另行决定，本文不据此扩射程。
 * **结算 / 失败 / 通关 / 冲刺结算四类面板**继续读 `PANEL_SCRIM_ALPHA` 零改动。
 * **RGB 三通道零改动**（面板侧仍 = `PANEL_SCRIM_RGB`）。 */
export const SETTINGS_SCRIM_ALPHA = 0.3;
/**
 * `[WXG-T-443]` **抬起容差**：「按下 → 抬起」之间手指在同一颗钮上漂出框仍算点中。
 *
 * 88 高的钮在真机 ≡ 44 css px，拇指下飘 10–20 css px 属常态 ⇒ 旧口径（抬手必须**精确**命中
 * 同一个盒）表现为「点上了却没反应」。`[WXG-T-450]` 改**屏幕尺度**：真机手感必须按手指实际
 * 移动量（css px）定，不能按设计 px 定 —— 16 设计 px 在 375 宽机只折 8.3 css px（太紧），
 * 在 430 宽机折 9.2；**12 css px** 与 Android `touch slop` 同量级，各档机型恒定。
 * ⛔ 只对**已登记的那颗钮**做外扩容差，不做跨钮宽容命中（顶栏三钮 pitch = `TOUCH_MIN`，放宽下行面互抢）。
 * 折算在消费点做：`slopDesign = TAP_SLOP_CSS / viewport.fit.scale`（design = css / scale）。
 */
export const TAP_SLOP_CSS = 12;

/** Panel button height — every row honours the TOUCH_MIN control floor (§3.8). */
export const PANEL_BUTTON_H = TOUCH_MIN;
/** Primary button ("继续") width (ux-spec §3.3: 240×88 主钮). */
export const PANEL_PRIMARY_W = 240;
/** Inner horizontal padding inside the panel. */
export const PANEL_PADDING = 20;
/** Vertical gap between panel rows. */
export const PANEL_ROW_GAP = 30;
/** Vertical space reserved above the primary row for the title band. */
export const PANEL_TITLE_BAND_H = 100;

// ─────────── §3.8-companion 结算·过关面板几何（来源：ux-spec §3.4 线框）
// 面板本体复用 `panel_dialog`（560×480）与 `PANEL_PADDING` / `PANEL_ROW_GAP`；
// 只有星与按钮的排布是本面板专有。
/** 每颗星入场的间隔（ms）—— ux-spec §5「结算星入场 逐颗 150ms（150×3）」。 */
export const CLEAR_STAR_STEP_MS = 150;
/** 单颗星的外接直径：`[WXG-T-949]` Figma 过关结算星 96×99（旧 72 已随新版退场）。 */
export const CLEAR_STAR_SIZE = 96;
/** 星与星的水平间隔：星心距 120 − 96 = 24（Figma 255 / 375 / 495）。 */
export const CLEAR_STAR_GAP = 24;

/** `[WXG-T-949]` 结算面板木牌可见区 545×585（Figma `过关结算 269:44`；含四角铆钉与标题凹槽）。 */
export const CLEAR_PANEL_SIZE = { w: 545, h: 585 } as const;
/** 木牌顶边距屏顶的设计 y（Figma 356）⇒ 运行时按 `DESIGN_H − 356 − h` 换算。 */
export const CLEAR_PANEL_TOP_DOWN = 356;
/**
 * `[WXG-T-949]` 结算钮：主 200×106（橙）/ 重玩 124×101 / 次 130×101（奶油）；顶对齐，间隔 17。
 * `[WXG-T-226]` 三钮一行（用户 2026-12-02 裁 A）：Figma 双钮定稿 279/192 缩排，
 * 行宽 200+17+124+17+130 = 488 与原行同界（133..621），其余版面不动。
 */
export const CLEAR_ACTION_W = 200;
export const CLEAR_ACTION_H = 106;
export const CLEAR_RETRY_W = 124;
export const CLEAR_SECONDARY_W = 130;
export const CLEAR_SECONDARY_H = 101;
export const CLEAR_PAIR_GAP = 17;
/** 双钮行左缘 / 底缘（相对木牌左下角，Figma 133 / 84）。 */
export const CLEAR_ROW_LEFT = 133;
export const CLEAR_ROW_BOTTOM = 84;
/** `[WXG-T-949]` 牌内纵向锚（距牌顶）：标题 92 / 星 193.5 / 用时 278.5 / 豆 345。 */
export const CLEAR_TITLE_DY = 92;
export const CLEAR_STARS_DY = 193.5;
export const CLEAR_TIME_DY = 278.5;
export const CLEAR_REWARD_DY = 345;
/** 差距提示行距牌底（Figma 未给 <3★ 态；置于双钮下方 52，避免压住设计的三段节奏）。 */
export const CLEAR_HINT_UP = 52;
/** `[WXG-T-515]` 结算按钮 9-slice 端帽（源纹 px）：木钮 76·46 / 纸钮 52·44。
 *  `[2026-11-21]` v1 纸面板 / 木框端帽随旧背板清理退场（K-053 留痕）。
 *  ⛔ 端帽必须盖住圆角 + 描边 + 内壁装饰；超出部分的边条只允许线性渐变（可拉伸）。 */
export const CLEAR_BTN_SLICE = { capX: 76, capY: 46 } as const;
export const CLEAR_PAPER_BTN_SLICE = { capX: 52, capY: 44 } as const;
/**
 * 结算双钮 9-slice 端帽（源纹 px，2026-11-20）：`ui_btn_clear_next_9s@2x` 554×218 cap 64（主·橙，圆角约 50）、
 * `ui_btn_clear_menu_9s@2x` 384×204 cap 56（次·奶油，圆角约 51）。回放钮 160×96 与次钮 192×101 纵横比不同，
 * 复用次钮底图必须九宫格，否则圆角被压扁。派生脚本 = `design/ai-workflows/derive-clear-btn-9slice.py`。
 */
export const CLEAR_NEXT_SLICE = { capX: 64, capY: 64 } as const;
export const CLEAR_MENU_SLICE = { capX: 56, capY: 56 } as const;
/**
 * `[WXG-T-938]` 设置弹窗按钮 9-slice 端帽（源纹 px）：`ui_btn_settings_9s@2x` = 235×210，
 * 左右端帽各 70（圆角约 45 + 25 净空），中段 95 为**无字木面**（派生自选关「关闭」烘图）。
 * 只横切（⛔ 不传 capY）：设置钮 88 高 < 源 210，纵向走整体等比，端帽同比缩到 ≈29。
 */
export const SETTINGS_BTN_SLICE = { capX: 70 } as const;
/** 主/副钮宽度：240 + 30 + 240 = 510 ≤ 560 − 2×20（面板内边距）⇒ 可并排落地（通关/冲刺面板）。 */
export const CLEAR_BUTTON_W = PANEL_PRIMARY_W;
export const CLEAR_BUTTON_GAP = 30;

// ── [WXG-T-1222] 包 3 spec §3.2-4：过关结算内容带几何（模版 medium 内容区 456×256，锚 = content 顶下推）。
// ⛔ 旧 `CLEAR_STARS_DY` 等牌内锚常量保留（不删导出），消费点已切本表。
export const CLEAR_CONTENT_BAND = Object.freeze({
  /** 金星直径 / 边距（总宽 76×3 + 16×2 = 260 ≤ 456）。 */
  starSize: 76,
  starGap: 16,
  /** `[WXG-T-1247]` 拱形三星：中星（`i === 1`）中心上抬 10、尺寸 ×1.08（左右两星基准位）。 */
  archLift: 10,
  archScale: 1.08,
  /** 四段行中心距 content 顶：星 58 / 核心评价 126 / 奖励 186 / 辅助提示 248。 */
  starsFromTop: 58,
  timeFromTop: 126,
  rewardFromTop: 186,
  hintFromTop: 248,
  /** `[WXG-T-1315]` 连击加时汇总页脚行中心距 content 顶（hint 行之下、content 底净空内）。 */
  comboBonusFromTop: 278,
  /** `[WXG-T-1247]` 奖励行金豆币 32² 与图文缝 8；缺图腿暖金双环小圆豆币外 / 内半径。 */
  coinSize: 32,
  coinGap: 8,
  coinFallbackR: 16,
  coinFallbackInnerR: 10,
  /** `▶ 2× 领豆` 胶囊：视觉 176×56、热区 176×88（右齐 content 右缘，中心 = 奖例行）。 */
  doubleW: 176,
  doubleVisualH: 56,
  doubleHitH: 88,
  /** 弱化「回放」胶囊 112×54（落内容框右下角：右缘内缩 14、底缘内缩 8，与 `2×` 热区零重叠）。 */
  replayW: 112,
  replayH: 54,
  replayRightInset: 14,
  replayBottomInset: 8,
  /** 回放钮可见时，提示行居中区与回放钮左缘的最小净距。 */
  replayHintGap: 8,
} as const);

/** 过关底三钮宽（对应 `['next', 'retry', 'menu']`）：重玩 106 最窄 < 回主界面 154 < 下一关 178（总宽 178+106+154+2×14 = 466）。 */
export const CLEAR_BUTTON_WIDTHS = Object.freeze([178, 106, 154] as const);

// ── [WXG-T-1247] 包 2 spec §3.2-2：冲刺结算内容带几何（模版 medium 内容区，锚 = content 顶下推）。
export const SPRINT_SETTLE_BAND = Object.freeze({
  /** `NEW BEST` 荣誉彩带槽 200×64，水平居中、中心距 content 顶 40（仅 isNewBest 绘；位图腿图内已烘字）。 */
  badgeW: 200,
  badgeH: 64,
  badgeFromTop: 40,
  /** 主分焦块：值中心距 content 顶 104（`goldAccent` + `detailTitle`）、轻标「本局得分」中心距顶 148。 */
  scoreFromTop: 104,
  scoreLabelFromTop: 148,
  /** 下半双列凹槽子卡 2×202×92、间距 16（总宽 420 ≤ 456）；卡中心距 content 顶 232。 */
  cardW: 202,
  cardH: 92,
  cardGap: 16,
  cardsCenterFromTop: 232,
} as const);

// ── [WXG-T-1247] 包 2 spec §3.2-3：通关画面内容带几何（模版 tall 内容区 509×694）。
// ⛔ 旧 `FINISH_ROW_W` / `FINISH_ROW_H` / `FINISH_ROW_GAP` 保留（不删导出），消费点已切本表。
export const FINISH_CONTENT_BAND = Object.freeze({
  /** 顶部荣誉金月桂环带 240×136（`finishLaurel` 位图腿 / 程序化降级），水平居中、中心距 content 顶 72。 */
  laurelW: 240,
  laurelH: 136,
  // T-Fix-01（P07）：锚距同源约束 —— center ≥ laurelH/2(68) 且 ≥ laurelFallbackR(64)，
  // 环整体落回 content 盒（旧 center 45 ⇒ 底缘 top+28 被 `clipContent: true` 硬裁）。
  laurelCenterFromTop: 72,
  /** 环带下轻字「本章荣耀总览」中心距 content 顶 156（月桂下缘 140 与首行顶 180 之间）；样式 = 19px/500/奶油 80%（`[WXG-T-1323]`，档与墨真源 `ui-theme.finishLaurelSub` / `view-model FINISH_SUB_INK`）。 */
  laurelSubFromTop: 156,
  /** 程序化降级腿：暖金荣誉椭圆环外 / 内半径（≤ laurelCenterFromTop）。 */
  laurelFallbackR: 64,
  laurelFallbackInnerR: 46,
  /** 「共 N / M ★」总星行（= 环心文字）中心距 content 顶 72（与 laurelCenterFromTop 同源）。 */
  totalFromTop: 72,
  /** 星级总览行：宽 476 ≤ 509、单行高 48、行距 8（pitch = 56）；9 行铺满内容区至末行下缘距 content 顶 676。 */
  rowW: 476,
  rowH: 48,
  rowGap: 8,
  rowPitch: 56,
  /** 末行（第 n 关）下缘距 content 顶（9 行占 496px，首行顶 = top − 180，铺满内容区）。 */
  rowsBottomFromTop: 676,
  /**
   * 作品陈列条带域（y-up）：上界 = min(末行下缘, content 底上 188)、下界 = content 底上 8。
   * ⚠ `[P2 追认 2026-12-11 用户裁]`：底部 9 小关陈列架绘制已取消（af34e579）⇒ 本二字段与
   * `finishPanelLayout().shelf` **留作向后兼容**（仅回归探针消费），⛔ 不按死码清理删除。
   */
  shelfTopCapFromBottom: 188,
  shelfBottomFromBottom: 8,
} as const);

// ─────────────────────── 面板动效（来源：ux-spec §5「面板入 / 出 200 / 150」）
/** Panel enter animation duration (ms). */
export const PANEL_IN_MS = 200;
/** Panel exit animation duration (ms). */
export const PANEL_OUT_MS = 150;
/** Enter scale start → 1.0 (ux-spec §5: scale 0.9→1.0). */
export const PANEL_SCALE_FROM = 0.9;

// ══════════════ §3.8 / §3.14 meta 冻结常量镜像（真源：systems-index v1.28） ══════════════

/** §3.8 震动默认值：VIBRATE_DEFAULT = ON（用户 2026-09-18 拍板⑦）。 */
export const VIBRATE_DEFAULT = true;

/** §3.14 体力上限（宽容包 B：8 心）。 */
export const STAMINA_MAX = 8;
/** §3.14 体力恢复速率：8 分钟/心（离线恢复 f(Δt wallClock)，登录时钳上限）。 */
export const STAMINA_REGEN_MIN_MS = 8 * 60 * 1000;
/** §3.14 开局扣心：新局开局/重试各扣 1（PAUSED 恢复与菜单在途续进不重复扣）。 */
export const STAMINA_START_COST = 1;

/**
 * §3.14 **v1.99 改判（用户 2026-11-07 裁定）**：广告加心固定量 **3 → 5**，且
 * **⛔ 不再钳 `STAMINA_MAX`、⛔ 不再「溢出即弃」** —— 上限只约束**自然恢复**，
 * 看广告加心**允许突破上限**（例：6/8 看一次 ⇒ 11/8；满心 8/8 也可看）。
 * 唯一约束 = 日限 {@link HEART_AD_DAILY_LIMIT}。锚点仍**不重置**（不吃掉已累积的恢复进度）。
 *
 * 原 v1.80 口径（WXG-T-351，2026-10-22）：固定 3 颗 + 钳上限 + 溢出即弃 —— **已废**（K-053 留档）。
 * 5 = 8 分钟/心 × 5 = 40 分钟「时间等价」，覆盖一次较长会话的多局消耗。
 */
export const HEART_AD_GAIN = 5;
/**
 * §3.14 v1.80：广告加心**每日上限**（跨日按本地 `YYYY-M-D` 归零）。
 * ⚠ v1.99 起**满心也计次**（因加心可突破上限）⇒ 原「满心不计次」口径作废。
 */
export const HEART_AD_DAILY_LIMIT = 5;

/**
 * §3.14 签到奖励表（MF5 循环制：day cell = claims % 7，断签不清零）。
 * 冻结面只有第 3/5 天各 1 心（溢出即弃）；币数额**不冻结**（playtest 调参位）。
 */
export const SIGNIN_REWARDS: readonly { coins: number; hearts: number }[] = [
  { coins: 20, hearts: 0 },
  { coins: 30, hearts: 0 },
  { coins: 30, hearts: 1 },
  { coins: 40, hearts: 0 },
  { coins: 40, hearts: 1 },
  { coins: 60, hearts: 0 },
  { coins: 100, hearts: 0 },
];

// ─────────────────────── 结算按星发豆（§3.14 获取源「通关首通」落码；用户 2026-10-26 拍板）
/**
 * **首通奖励（按档、每档只发一次）**：索引 = `stars - 1`（1★/2★/3★），普通关 / Boss 关各自一组。
 *
 * ⚠ **发放 = 逐档累计，不是只看本次那一档**（用户 2026-10-26：「每个星级首通的奖励只会发放一次」）：
 * 直接 3★ 首通 ⇒ ★☆☆ 20 + ★★☆ 30 + ★★★ 40 = **90**（Boss 40+60+80 = **180**）；
 * 「先 1★ 后升 3★」⇒ 20 + 70 = 90（⛔ 同样总额，不存在先手生就永久少拿）。
 * 单关首通池上限 = 90 / 180；一章 9 普通 + 1 Boss 全满星 = 810 + 180 = **990**。
 * ⚠ v1.92 曾压到 660（单价减半），用户 2026-10-26 撤回：「~~990 → 660~~ 不需要，或者皮肤价格降低」
 * ⇒ **产出不砍，紧平衡改由皮肤定价达成**（见 §3.14 v1.93）。
 */
export const CLEAR_COIN_FIRST: readonly number[] = [20, 30, 40];
export const CLEAR_COIN_FIRST_BOSS: readonly number[] = [40, 60, 80];
/**
 * **前 3 章学徒期梯次首通豆**（systems-index §3.14 v2.33；WXG-T-1351 落码）：
 * 索引 = `arcIndex`（0 = A00 / 1 = A01 / 2 = A02），每组 `[普通, Boss]`，档位口径同
 * `CLEAR_COIN_FIRST[_BOSS]`（1★/2★/3★ 逐档累进）。A03+ 或未传 `arcIndex` 回退正篇表。
 */
export const CLEAR_COIN_FIRST_BY_ARC: readonly (readonly [readonly number[], readonly number[]])[] = [
    [[10, 15, 20], [20, 30, 40]],
    [[15, 20, 25], [30, 40, 50]],
    [[15, 25, 35], [30, 50, 70]],
];
/** 按章取首通豆档位表；`arcIndex` 缺省 / A03+ 回退冻结正篇 `CLEAR_COIN_FIRST[_BOSS]`。 */
export function firstClearCoinTable(
    arcIndex: number | undefined,
    isBoss: boolean,
): readonly number[] {
    if (arcIndex !== undefined && arcIndex >= 0 && arcIndex < CLEAR_COIN_FIRST_BY_ARC.length) {
        return CLEAR_COIN_FIRST_BY_ARC[arcIndex][isBoss ? 1 : 0];
    }
    return isBoss ? CLEAR_COIN_FIRST_BOSS : CLEAR_COIN_FIRST;
}
/** **复刷奖励**（已通关过）：普通 / Boss。用户 2026-10-26：「每盘奖励还是恢复到 5/10」。 */
export const CLEAR_COIN_REPLAY_NORMAL = 5;
export const CLEAR_COIN_REPLAY_BOSS = 10;
/**
 * **超日上限后的安慰奖**（普通 / Boss）—— ⛔ 不清零（用户 2026-10-26 拍板「柔和，非硬顶」），
 * 但只有 1/2，且结算页必须写明「今日复刷已达上限」，否则玩家看不出为什么变少。
 */
export const CLEAR_COIN_REPLAY_CAPPED_NORMAL = 1;
export const CLEAR_COIN_REPLAY_CAPPED_BOSS = 2;
/**
 * 复刷日上限 = 签到日均 `320 / 7 ≈ 45.7` 取整 **45**（用户 2026-10-26 拍板「与签到一致」）。
 * 普通关 5🪙 ⇒ 9 盘到顶；Boss 10🪙 ⇒ 4.5 盘。按本地日期键（`dateKey`）归零，与签到同口径。
 */
export const CLEAR_COIN_REPLAY_DAILY_CAP = 45;

/**
 * §3.14 买心阶梯价（钱包 A 包）。**不冻结**——待 playtest 调参（systems-index
 * §3.14 明文「阶梯价不冻结」）；第 n 次购买（当日计数）取 `ladder[min(n, len-1)]`。
 *
 * @deprecated §3.14 v1.80（WXG-T-351）：豆子买心**下线**（改纯广告加心），
 * `MetaState.buyHeart()` 降为内部 API、UI 不得接 ⇒ 本常量**保留不删**（§3.14 明写），
 * 仅供 `MetaState.heartPrice` 与单测、旧调用；值本身仍未冻结 `[待 playtest]`
 * （判例 `SPRINT_K_CURVE`）。
 */
export const HEART_PRICE_LADDER: readonly number[] = [50, 100, 200];

/**
 * 皮肤买断价（§3.7 v1.83「外观 = 金币买断」，用户 2026-10-23 令「换皮肤也用豆子吧」）。
 * 形状先例 = {@link BEAD_STYLE_LABELS}（按 skinId 建表），⛔ 不拿注册序当下标
 * （注册序 = 玩家可见循环序，随手 append 会同时改价格 ⇒ 双错）。
 *
 * **未列入本表的 skinId = 不可购买**（`MetaState.buySkin` 直接拒），而非 0 价免费 ⇒
 * 新肤入注册表时必须同批在此加一档，否则玩家侧表现为「买不了」而不是「白送」。
 * 默认肤不靠本表获得，走存档初值 `ownedSkinIds = [DEFAULT_SKIN_ID]`（⛔ 不回收）。
 *
 * ⚠ 数值仍为 `[提案·Q3 待拍板]`，**不入 §3 冻结**（判例 `SPRINT_K_CURVE`：先落 tuning 可调参位）。
 * 150 = 提案 §4.1 首档（按 P1 稳态 ≈116🪙/天 = 约 1.3 天结余）；⚠ 但 P1 产出腿未落码，
 * 当下唯一产出 = 签到 ≈45.7🪙/天（§6.1）⇒ 实际到达第 3–4 天，需随首通币/每日任务一起看读数。
 *
 * `[WXG-T-1330]` 第 2–3 周台面垫 5 款买断价（`[非冻结·playtest 可调参位]`；正本 =
 * `star-economy-and-retention.md §17.2`）：250 / 350 / 450 / 500 / 600，入序与注册表索引 2..6 对齐。
 */
export const SKIN_PRICES_COINS: Readonly<Record<string, number>> = Object.freeze({
  'cool-violet': 150,
  'sakura-linen': 250,
  'celadon-cloth': 350,
  'walnut-light': 450,
  'winter-fleece': 500,
  'gingham-linen': 600,
});

/**
 * 装扮馆卡外框高（**WXG-T-363** · ux-spec v1.25 §3.8）。版面派生值 ⇒ ⛔ 不进 §3
 * （判例同 `SETTINGS_GRID` / `LEVELS_*`）。
 * 300 = 卡面两行内容（`skins-content` 的 2×40 行高 + 2×24 内缩 + 12 行距 = 152）
 * + 148 余量（留给真美术预览图位 `[待 art]`）。
 */
export const SKINS_CARD_H = 240;
/**
 * 卡顶缘自木牌顶缘下缩（ux-spec v1.57 §3.8）：复用 581×1044 关卡详情木牌后，
 * 190 避开顶部「装扮馆」牌匾槽，两行 300 高卡仍留出充足底边距。
 */
export const SKINS_CARD_TOP_INSET = 190;

// 2026-10-13 用户裁定第二批：底部次级行（签到 / 设置纸钮）**整行退役** ⇒
// `MENU_SECONDARY_W` / `MENU_ROW_GAP` / `MENU_SECONDARY_GAP` 三常量零消费者已删
//（设置改左上顶栏圆钮，签到待信箱实装；`menu-architecture §5.1/§5.1b` 留档，需重建时读那里）。
// **第十四批静态锚（`MENU_TITLE_Y`/`MENU_SLOGAN_Y`/`MENU_PRIMARY_Y`/`MENU_VERSION_Y`）已随
// [WXG-T-280] 锚定档唯一整体退场**（零生产消费者；历史坐标与推导读 git 史 / 落地单 §6）。

/** 橱窗高（含楣，v3.3 裁定**恒定不拉伸**）。 */
export const MENU_CASE_H = 871;

/**
 * 走马灯裁切区 = 橱窗白底。`ui_showcase_frame` 白卡：x197、宽 361，距柜顶 168、高 527。
 * `[WXG-T-602]` **v1 白卡几何留档**：⛔ 不再驱动走马灯槽宽——v2 视图的相邻页间距与
 * 裁切都取 `MENU_V2.clip.w`(457)，继续用 361 会让吸附终点与对页摆位差 96px ⇒ 结束帧跳变。
 * 槽宽唯一真源 = `MENU_V2.clip.w`（`menu-carousel.ts` / `main-menu-presenter.ts` 共读）。
 */
export const MENU_CLIP = { x: 197, yOff: 168, w: 361, h: 527 } as const;
/**
 * `[WXG-T-566]` 通关飘带 / 未开启大锁 / 进行中沙漏**已全部退场**（用户 2026-11-02 裁：
 * 状态由「作品灰度 + 柜灯」表达，⛔ 不往玻璃上贴纸）。
 * `MENU_SEAL` 仅保留 `inset`（选关墙锁定格的角标内缩复用，见 `meta-widgets.ts`）；
 * `MENU_LOCK_D` / `MENU_PROGRESS` 随三章一并删除（⛔ 别为历史留死常量）。
 */
export const MENU_SEAL = { w: 101, h: 140, inset: 12 } as const;
/**
 * 走马灯手感。`flickPxPerMs` / `endFollow` / `snapMs` 是临时值，真机验收后回填落地单 §8。
 * ponytail: 到头只乘一个系数、松手用一条三次曲线，别先加弹簧。
 * `[WXG-T-602]` 顿挫修复：`snapMs` ~~180~~ → **240**（easeOutCubic 在 180ms 内初速
 * 3·450/180 = 7.5 px/ms，远快于手指 ≈1–2 px/ms ⇒ 松手猛窜）；曲线改**渐入渐出**
 * （`easeInOutCubic`，端点导数 0）⇒ 起步与收尾都连续。旧值划线留档（K-053）。
 */
export const MENU_CAROUSEL = {
  tapPx: 10,
  pageFrac: 0.3,
  flickPxPerMs: 0.6,
  endFollow: 0.35,
  snapMs: 240,
} as const;
/** 状态徽标 64² @x[538,602]，窗内偏移顶 y=142（玻璃区右上角、内缩 12；三态图形资产待裁 ⇒ 程序化占位）。 */
export const MENU_BADGE = { x: 538, yOff: 142, d: 64 } as const;
/**
 * `[WXG-T-566]` 走马灯三态（用户 2026-11-02 裁「都是用大关 PNG，只是全灰、部分灰、全彩的区别」）。
 * `[WXG-T-916]` 2026-11-12 用户改裁：**未开启 = 锁图占位**（参考选关锁格，不画大关图）
 * ⇒ 本档「磨砂玻璃 + 半透明灰」叠加管线**退场、当前无生产消费方**（K-053 留档；力场能力仍在
 * framework `frostFx`，⛔ 勿按本档恢复未开启态）。
 * - 推关 ⇒ **竖向揭彩**（`grayWipe`：彩色自下而上，比例 = `done/total`，柔带见
 *   {@link MENU_GRAY_WIPE}）；⚠ 2026-11-20 起橱窗改 boss 关珠面缩略 ⇒ 揭彩腿**退役**，
 *   推关 = `beadGrayInksFor` 整体置灰；
 * - 通关 / 满星 ⇒ 不传 fx（全彩）。
 * ⛔ 不得把推关改回固定 0.55 整图灰（用户明确改为「从下到上的彩色 mask」）。
 * 档位口径 = `_arcState`（未开启 = 无小关解锁，
 * ⛔ 不用 `done === 0` 判：首关已解锁未通关也算「正在推关」）。
 */
export const MENU_FROST = { radius: 8, gray: 0.3 } as const;
/**
 * `[WXG-T-567]` 锁形 Sprite 配置。`[WXG-T-916]` 起 = **未开放大关的橱窗占位主体**
 * （不再叠在磨砂作品上；`locked` 态不画大关图）。锁形尺寸 = 展示作品框宽 × 比例。
 */
/**
 * `[WXG-T-579]` 满星态珠圈框：**显示边长 = 作品框宽 × 本比例**（两条作品腿共用，故不钉死像素）。
 * 推导 = 设计稿「中空区占框宽 0.695」× 花心占作品框 2/3 ⇒ 框宽 ≈ 360 / 0.695 ≈ 518（原分母 540 = 已退役的 v1 图位 `MENU_BOSS_ART_D`）。
 * ⚠ 该 518 已是主包能容的极限（pal-256 53.5 KB）；再往上就得上 `themes` 分包。
 */
export const MENU_FULLSTAR_FRAME = { k: 518 / 540 } as const;
export const MENU_LOCKED_ICON = {
    /** 锁形纹理 id（= `MENU_TEXTURES.lock`）。 */
    textureId: 'bitmap__menu_lock',
    /**
     * `[WXG-T-917]` art 定版（2026-11-12）：锁宽 = 作品框宽 × 0.45（锁 146×198 @ 325 框宽）。
     * 占玻璃可视高（374）53%、四周留白 88–90 ⇒ 唯一主体但不读作 CTA；旧 0.30 是叠在
     * 模糊作品上的徽标比例，锁图占位后嫌小。
     */
    scale: 0.45,
    /**
     * `[WXG-T-578]` 纹理宽高比（Figma v2 拼豆锁 192×260 @2x ⇒ 0.7385）。
     * 出图按宽 × 1/aspect 求高，⛔ 不许拉成正方形（旧 128² 白盘锁时代是方形槽位，已不适用）。
     */
    aspect: 192 / 260,
} as const;
/**
 * `[WXG-T-566]` 竖向揭彩交界柔带**总高度占作品高度的比例**（0.08 @ 340px ≈ 27px）。
 * 硬度上限 = 相邻小关进度差（章内 8–10 关 ⇒ 每档 ≈ 10–12%），柔带略窄于档距才能看出台阶。
 * ⚠ **退役（2026-11-20）**：主菜单橱窗改固定样式展示腿（`drawShowcaseFace`：基色填充 +
 * 按进度自下而上置灰，用户令「取消纹理展示 / 用基色填充代替」）⇒ 揭彩腿随位图腿整条退场，
 * 本常量**当前无生产消费方**（K-053 留档；framework `grayWipeFx` 能力不动）。
 */
export const MENU_GRAY_WIPE = { soft: 0.08 } as const;

// `[2026-11-20 · WXG-T-1006] MENU_SHOWCASE_CELL_SEAM = 1` ⚠ **已删除（2026-12-12 · WXG-T-1256）**：
// 用户令「主界面珠面绘制与 boss 详情页一致」⇒ 橱窗改走 `drawBeadFace` 并吃详情页同款
// `BEAD_GAP`（旧缝 ×2 = 2 = `BEAD_GAP` ⇒ 块边逐字节不漂移），本常量无消费方（K-053 留档）。
/**
 * `[2026-11-23 · WXG-T-1036]` 橱窗豆面**上下呼吸位**（设计 px，每边）：contain-fit 的有效高度
 * 从 `showcaseFrameBox.h` 减去 `2×本值` ⇒ 整幅缩一圈且仍在框内两轴居中。
 * 缘由：T-1035 描边骑在剪影边线上、外缘越内容区约 1.4px；内容顶原本贴玻璃裁切顶、底贴台面
 * 接触线 ⇒ 顶被裁、底压台面亮缘读作悬浮。3px 留出描边外扩 + 1px 余量（用户 B 裁「上下各缩小
 * 2–3px」）。⛔ 水平不动（两侧离玻璃内腔本就有余量）。派生版面值，不进 §3。
 */
export const MENU_SHOWCASE_BREATH = 3;
export const MENU_V2 = {
  /**
   * 招牌整图 549×**361** @(**101, 0**)：板体 549×243 在图内下方（`y=118..361`），上方 118 是绳，
   * 绳顶正好接屏顶 ⇒ 坐标图上该框的绿色标线首行即 `y=0`。
   * 2026-11-07 绳加长 24（正本 674→722 图 px，见 `signboard-rope-extend.py`）：原 337 / 绳 94。
   */
  sign: { x: 101, y: 0, w: 549, h: 361 },
  /** 开始钮 378×179（「开始」二字已烘进图 ⇒ 起点页不再叠 `ctaLabel`）。 */
  cta: { x: 186, y: 1051, w: 378, h: 179 },
  prev: { x: 18, y: 605, w: 110, h: 116 },
  next: { x: 625, y: 605, w: 109, h: 116 },
  /** 橱窗展品框 325×314（作品按 325² 居中画；锁 = 0.30 宽 ≈ 97.5，与坐标图 95.3 同档）。 */
  art: { x: 212, y: 530, w: 325, h: 314 },
  /** 玻璃区裁切（走马灯滑动边界）：左 150 / 右 607 = 背板实测玻璃内腔（2026-11-20 八改：左缘不压木框倒角）。 */
  clip: { x: 150, y: 470, w: 457, h: 434 },
  /** 通关章 90×89.5（玻璃右上角）。 */
  seal: { x: 545, y: 405, w: 90, h: 90 },
  /**
   * 资源条**条体实测框**（背板已烘条体 + 两端图标）：x219..538 / y353..388
   * （`ui_menu_backdrop@2x.png` 逐行逐列扫，2026-11-07）。
   * 原 `225,342,305,46` 是 Figma 图标节点反推值，比实拍**高 11、窄 14** ⇒ 文本垂直居中会偏高。
   * ⛔ 换背板必须同批重扫；本框只服务资源条绘制（零热区）。
   */
  bar: { x: 219, y: 353, w: 319, h: 35 },
  /** 木牌两行文字框（牌体已烘进背板，⛔ 不再贴 `ui_showcase_plate`）。两框中心 x 同为 375。 */
  plateTitle: { x: 313, y: 901, w: 124, h: 42 },
  plateSub: { x: 330, y: 950, w: 90, h: 17 },
} as const;

/**
 * `[WXG-T-601]` 橱窗大图 256² 的**实际内容包围盒**（源 px，alpha 逐行实测 2026-11-07）：
 * `l9-boss-mandala-256` = (37,31,219,211)、`photo32-smoke-boss-256` = (41,32,215,210)。
 * 取**较宽**的 mandala 做统一口径（smoke 放大后略窄 7px/侧，⛔ 不会溢出台面）。
 * 原图四周留白（尤其底部 45px）若连透明边一起铺框 ⇒ 图案视觉底缘悬空约 61px，
 * 落在不了背板烘好的圆台上（台面椭圆后缘 835 / 高光 848-850 / 前缘 852，接触线 = 展品框底 844）。
 */
export const MENU_ARC_ART_CONTENT = { x: 37, y: 31, w: 182, h: 180 } as const;
/** 橱窗大图源边长（OPEN_ARCS 两枚均 256²）。 */
export const MENU_ARC_ART_SRC = 256;
// ⚠ 以上两枚 **退役（2026-11-20）**：主菜单橱窗改固定样式展示腿（`drawShowcaseFace`：基色填充
// + 进度置灰，用户令「取消纹理展示 / 用基色填充代替」）⇒ 大关位图腿退场，本组**当前无生产消费方**（K-053 留档；
// 大关纹理仍保留给过关结算陈列条等其它消费面）。

/**
 * `[WXG-T-953]` **橱窗装裱层**（M1 背衬暗角 / M3 压边内框 / M4 上缘受光线）。
 * `[WXG-T-1006 四改 · 2026-11-20]` M2 底缘接触影退场（用户：「滑动时托盘上有个暗色纹理条」）：
 * 三条半透明暗带随页平移会扫过圆台 ⇒ 整件删除，`contact` 常量同步移除（留档值见规格 §3.2）。
 * 正本：`design/art/specs/menu-showcase-mount-spec.md`。
 * 沿用「展品本体 = 豆面」口径：本组只补「陈列感」，⛔ 不改图案画法、不新增位图。
 * 全部为**派生版面值**（⛔ 不进 §3 冻结）；真机目检后只回填 α / 圆角，⛔ 动边宽顺序。
 *
 * ⚠ 锚点 = **实际绘制包围盒**（玻璃顶 ↔ 台面、以 art 中心居中，两条腿都 ≈ `avail` 见方），
 * ⛔ 不是名义 `MENU_V2.art` 325×314：位图腿按内容 bbox 182/180 × avail ≈ 378 宽、
 * 程序化腿 `area = avail` = 374，都会越出名义框 26–60px ⇒ 按名义框画会把暗角/压边
 * 画进珠面（规格 §1/§3 已按实测改正）。
 */
export const MENU_MOUNT = {
  /**
   * M1 背衬暗角：四边各三档内缩带（外→内），α 逐档叠加（峰值 12%）；
   * 左右带上下各让出外带宽 ⇒ 四角不叠 α。边宽上限 10（不得 ≥ 实际珠径 11.7）。
   */
  vignette: {
    bands: [
      { w: 10, alpha: 0.03 },
      { w: 6, alpha: 0.04 },
      { w: 2, alpha: 0.05 },
    ],
    radius: 8,
  },
  /**
   * `[WXG-T-1034]` M3 压边 / M4 受光线**退场**（用户 2026-11-23：「可能不需要这个框」；
   * 空槽边界职责归 `drawDashedSocket`）。`outset` 保留为纯几何参数：
   * `showcaseFrameBox`（豆面 contain-fit 目标框 + `open-levels` 热区）沿用 8px 外扩。
   */
  press: { outset: 8 },
} as const;

/**
 * **橱窗木牌第二行的胶囊底**（设计稿
 * `art/final/prototypes/menu-design-baseline-cat-topbar-final-slotbar-20261102.png`）。
 *
 * 稿实测：胶囊 `x311..440 / y951..976`（`130×26`，深棕 `#89491C`）。拆册件
 * `art/specs/menu-plate-text-control-spec.md §2` 在册值也是 `130×26 · r13 · cx 374`。
 *
 * **宽 130 照旧**（与 `plateCx` 居中完全吻合）；**高 33 → 27**（`[WXG-T-599]`）。
 *
 * 演进：`26`（`WXG-T-596` 首次程序化补底）→ `33`（`WXG-T-597` A 档：次行被锁在 28，只能加厚胶囊把
 * 「字身 ÷ 胶囊高」拉回稿的 0.72，得 0.76）→ **`27`**（用户 2026-11-07 判「字号有点大」⇒ 次行
 * 40→34 / 28→22 同批缩，胶囊按同一比值回落到 `22×0.88 / 0.72 = 26.9 ≈ 27`，实得 **0.72** ✓ 与稿一致）。
 * 牌高预算因此从「关名 30 + 胶囊 33 = 63 / 85」回到 **关名 30 + 胶囊 27 = 57 / 85（67%）**，留白更接近稿。
 * ⛔ 别再为贴 §2 的 26 去把 27 再削 —— 27 已经是 0.72 定义式的解；也 ⛔ 别回头加厚。
 *
 * ⚠ **来源腿改判（B 甲 → 乙）**：拆册件裁定「随新牌位图**烘焙**」，但**现役 v2 背板里并没有
 * 这层胶囊**（`ui_menu_backdrop@2x.png` 牌面是空的），而本批不重出图 ⇒ 只能先**程序化补底**
 * （`builder.rect` + `radius`，同文件先例 = `drawResourceBar` 的圆角条）。⛔ 背板一旦补烘
 * 这层底，这里必须同批删掉，否则会叠出双层深木。
 */
export const MENU_PLATE_PILL = { w: 130, h: 27 } as const;
/**
 * `[WXG-T-585]` 高屏档（H > 1334）屏底补带色 = 背板**最底 40 行桌面实测均值** `(194,128,66)`。
 * ⛔ 不进 palette（那是 UI token 表，`ui-warm-paper-tokens` 守「零新 hex」）；本值是背板取色，
 * 与图同源，换背板必须同批重取。
 */
export const MENU_V2_DESK_FILL = '#C28042';
/**
 * `[WXG-T-585]` **整张扩图档**（用户 2026-11-06 裁「甲」）：Figma `2:98 背景` 已扩成
 * `750×1750 @0,-208`，即上下各 `MENU_V2_BG_EXPAND = 208` 设计 px。
 * 整图一次 blit 覆盖全部机型（框底 = `H − topPad − (E + 1334)`），图内元素屏位恒为
 * `topPad + 原 y` ⇒ `MENU_V2.*` 全部 y 读数零改动。
 * ⚠ 中间 1334 设计 px 必须硬拷回现役原背板（贴回三步，区外 maxdiff=0），只取上下扩展区。
 */
export const MENU_V2_BG_EXPAND = 208;
export const MENU_V2_BG_H = DESIGN_H + 2 * MENU_V2_BG_EXPAND;
/** `[WXG-T-585]` v2 背板内顶栏钮**顶缘** y（坐标图读数 `29:9 14:134`，自背板顶量）。 */
export const MENU_V2_TOPBAR_Y = 134;

// ─────────── 主界面落位（用户 2026-11-06 三条裁）：背景居中 / 招牌贴安全区 / CTA 贴安全区
// `[WXG-T-587]` 2026-11-07 **切生产**：原 `?v3=1` dev 档（`MENU_V3_BAKED` + `MENU_V3_TOPPAD_SCALE`）
// 转正 ⇒ 开关与两个测具 setter 删除，代码只剩这一条落位。旧名 `MENU_V3` 已改 `MENU_PLACEMENT`
// （「v3」是开发期的档位编号，留在生产码里只会让人以为还有别的档）。
export const MENU_PLACEMENT = {
    /**
     * **统一避让距离 = 12**（用户 2026-11-06 裁：「左右上四个按钮离开胶囊底线一定距离，
     * 招牌面板顶部也离安全区 top 这么多距离」）⇒ 两处共读这一枚常量，⛔ 不许各自钉值后漂移。
     * 消费点：① 招牌板体顶 = `st + safeGap`；② 顶栏四钮顶 = `cap + safeGap`。
     * 取值沿用上一轮已调大的 12（原顶栏 8、板体 4 均作废；基准分别是 `st` / `cap`，⛔ 不混用）。
     */
    safeGap: 12,
    /**
     * **图内绳高**（图顶 → 板体上沿）= 118，招牌整图 549×361 的 `y=118..361` 是板体。
     * 2026-11-07 加长 24 设计 px（原 94，正本 674→722 图 px，见 `signboard-rope-extend.py`）：
     * 原绳高只够 SE/Android/21:9 三档贴顶，X-14 / 灵动岛 / 16 Pro Max 各留 12 / 21 / 10 px 悬空。
     * 口径沿用 2026-11-06 逐行重扫（`y≤85` 每行 ~80 图 px 宽 = 两绳；其下棕色宽 >400 图 px = 板体）。
     * `signTop = boardTop − boardOff` = 整图顶（绳顶）；**允许为负** = 绳顶出屏被裁
     * （加长段的用途就是让深档够长、浅档多余部分裁掉，⛔ 不再拿绳高当板体顶下限）。
     * ⛔ 换招牌图必须同批重扫本值，⛔ 不要按「图高 − 板体高」反推。
     */
    boardOff: 118,
    /**
     * **板体顶距屏顶的下限 = 94**（与绳高解耦，2026-11-07 拆分）。
     * 版面语义：浅安全区档（SE st=40 / Android 60 / 21:9 60）`st + safeGap` 只有 52~72，
     * 若照此落位招牌会离柜体太远；94 是 2026-11-06 起调好的版面读数，⛔ 不随绳长变。
     * ⇒ 浅档 `signTop` 为负（绳顶出屏 24），深档（st≥82）由 `st + safeGap` 接管。
     */
    minBoardTop: 94,
    /**
     * CTA 底距**底安全区上缘** = **104**（用户 2026-11-06 裁：拿 SE 档的距离作为全档统一值）。
     * 反推 = SE `H=1334, sb=0, CTA 底 1230` ⇒ `1334 − 0 − 1230 = 104`；
     * 该 1230 是坐标图读数，CTA 顶 1051 盖进柜底 1058 共 7 px（概念图口径）。
     * 全档统一后 SE 结果不变（仍是 1230），其余档 CTA 上移 72 px。
     */
    ctaGap: 104,
    /** 橱窗（柜体）在背板内 353..1058。 */
    caseH: 705,
    /** 招牌整图高（含绳）：2026-11-07 绳加长 24 ⇒ 337 → 361，与 `MENU_V2.sign.h` 同源。 */
    signH: 361,
    ctaH: 179,
} as const;
/**
 * **主界面落位（生产档 · 用户 2026-11-06 三条裁 · `[WXG-T-587]` 2026-11-07 转正）**：
 * 1. **背景图居中展示** ⇒ `topPad = max(0, (H−1334)/2)`，上下补带等量（原 `?pad=` 观感测具已删）；
 * 2. **CTA 独立贴底** ⇒ `ctaBottom = H − sb − 104`（104 = SE 档实测距底安全区，
 *    用户 2026-11-06 裁「其他都保持这个距离」）；SE 自然回到 1230 ⇒ CTA 顶 1051
 *    盖进柜底 1058 共 7 px（概念图口径），⛔ 不再有档位特例；
 * 3. **招牌独立贴顶** ⇒ `boardTop = max(st + safeGap, minBoardTop=94)`：板体顶避开 safe top 线
 *    safeGap px，浅档由 94 兜底；`signTop = boardTop − 绳高118` **可为负**（绳顶出屏被裁，
 *    2026-11-07 加长后浅档 −24 / 深档 −3~−14，全档绳顶都够到屏顶、零悬空）；
 *    ⚠ 加长的收益正体现在深档：原 94 时 X-14 / 灵动岛 / 16 Pro Max 各留 12/21/10 px 悬空；
 *    ⚠ 「绳子完整不跑到屏幕外」这条旧约束已作废（它会把浅档板体推低 24 ⇒ 压橱窗顶）；
 * 4. **顶栏四钮** ⇒ `topbarTop = max(signTop + 134, cap + safeGap)`：常规跟招牌，
 *    胶囊深的档由 `cap` 接管 ⇒ 右上两枚不压进原生胶囊区。
 *
 * 招牌与 CTA 都是独立件（背板只含墙/柜/桌面场景）⇒ 它们与背板**不锁相对位置**，
 * 这正是「背景居中」与「两端贴安全区」能同时成立的前提。
 * `bandTop/bandBottom/gap` 只作**诊断读数**（招牌底 ↔ CTA 顶这条带扣掉柜体高的余量），⛔ 不驱动落位。
 */
export function menuPlacement(H: number, st: number, cap: number, sb: number): {
    readonly signTop: number; readonly boardTop: number; readonly ctaBottom: number;
    readonly topbarTop: number; readonly topPad: number;
    readonly bandTop: number; readonly bandBottom: number; readonly gap: number;
} {
    const C = MENU_PLACEMENT;
    // 板体顶 = max(safe top + safeGap, minBoardTop)；`signTop` 可为负 = 绳顶出屏被裁。
    // 拆两枚常量的原因：绳高（118）只服务「绳顶够不够到屏顶」，下限（94）只服务版面；
    // 合成一枚会把浅档板体推低 24 ⇒ SE 招牌底 361 压住橱窗顶 353（实测 gap −7.5）。
    const boardTop = Math.max(st + C.safeGap, C.minBoardTop);
    const signTop = boardTop - C.boardOff;
    const ctaBottom = H - sb - C.ctaGap;
    // 顶栏四钮：常规跟招牌（图内 y=134），但必须**避开胶囊底 + safeGap**（与板体同一枚距离）。
    // 高胶囊档由 `cap` 接管 ⇒ 右上两枚（日历 / 装扮）不会压进原生胶囊区。
    const topbarTop = Math.max(signTop + MENU_V2_TOPBAR_Y, cap + C.safeGap);
    const bandTop = signTop + C.signH;
    const bandBottom = ctaBottom - C.ctaH;
    const topPad = Math.max(0, Math.round((H - DESIGN_H) / 2));
    return { signTop, boardTop, ctaBottom, topbarTop, topPad, bandTop, bandBottom,
        gap: (bandBottom - bandTop - C.caseH) / 2 };
}
/** 从 `MenuAnchors` 直取落位（胶囊底 = `H − btTopY − SAFE_EDGE_MARGIN`）。 */
export function menuPlacementFromAnchors(H: number, st: number, btTopY: number, sb: number): ReturnType<typeof menuPlacement> {
    return menuPlacement(H, st, H - btTopY - SAFE_EDGE_MARGIN, sb);
}
/** 背板垂直落位的**单一真源**：geo 与 `drawMenuBackdrop` 共读，⛔ 两边各算一次。 */
export function menuBackdropTopPad(H: number, st: number, btTopY: number, sb: number): number {
    return menuPlacementFromAnchors(H, st, btTopY, sb).topPad;
}
/** 位图腿的目标绘制尺寸（源图 @2x/高清 ⇒ 按屏上框重缩，落地单 §5「接线时按目标尺寸重缩」）。 */
/** 顶栏图标：`ui_icon_*` 画布与圆底同为 160² ⇒ 与圆同尺寸 80 绘制（字形自带留白，旧 40 会把字形缩到 ≈24）。 */
export const MENU_TOPBAR_ICON_D = MENU_TOPBAR_VISUAL_D;
/**
 * `[WXG-T-585]` baked 腿资源条**文本内缩距条体端缘 = 28**。
 * = 背板已烘图标宽 20（红心 x219..239 / 拼豆白环 x517..538，实测自 `ui_menu_backdrop@2x.png`）
 * + 图标与数值的间隙 8。⛔ 换背板必须同批重扫这两段。
 */
export const MENU_BAR_BAKED_LABEL_INSET = 28;
/** 顶栏钮视觉直径复用在册 `MENU_TOPBAR_VISUAL_D`；热区左缘复用 `MENU_TOPBAR_X`。 */

/**
 * 菜单位图 `textureId` 组（WXG-T-280 全量位图化，用户裁定；⚠ 资源条无条体资产 ⇒
 * 维持程序化 plaque，仅 coin/stamina 两 icon 走位图，落地单 §3）。
 * src 只存 id，⛔ 不存资产路径（bundle/path 属宿主：harness `main.ts` 注册表 /
 * Cocos `beads-blit-carrier.ts::BITMAP_ASSETS`）。后缀选型 = 宿主约定，不入本表。
 */
export const MENU_TEXTURES = {
  /**
   * `[WXG-T-587]` 2026-11-07 **v1 老件整批删键出包**（用户令「删那 12 枚零消费位图」）：
   * `logo`(ui_menu_logo 960×772) / `caseFrame`(ui_showcase_frame) / `plate`(ui_showcase_plate) /
   * `cta`+`ctaPressed`(ui_btn_start_9s 九宫件) / `btnArrow`+`btnArrowPressed`(圆底) /
   * `iconArrowLeft`+`iconArrowRight`(矢量向标) / `iconCoin`+`iconStamina`(条体图标) /
   * `ctaLabel`(艺术字) —— 切 v2 后全部零消费者，资产与本表一并下线（≈414.7 KB）。
   * 现存 `beam` 仍是「背板缺失 ⇒ 程序化降级腿」的绘制件，⛔ 不可跟着删
   *（`pot` 已随 `[WXG-T-1022]` 用户裁定退场）。
   */
  signboard: 'bitmap__menu_signboard',
  ctaV2: 'bitmap__menu_cta_v2',
  btnCircle: 'bitmap__menu_btn_circle',
  iconSettings: 'bitmap__menu_icon_settings',
  /**
   * 喇叭（在册语义 = 公告，切图规格 B2）。[WXG-T-493] 起**零消费者**：该枚自 WXG-T-365
   * 被借去顶替装扮馆入口，本批装扮馆换上真图标 `iconSkins` ⇒ 本键不再被任何画法引用。
   * [WXG-T-494] 去向已裁（用户四案拍板「甲」）= **不入顶栏**，公告改作信封（消息中心）
   * 弹窗内的一类内容 ⇒ 本枚保留 = 将来「公告条目」图标的候选件（规格正本 `ux-spec §3.8` + `§8 U19`）。
   * [WXG-T-496] 归类澄清：图形 = **扩音喇叭（megaphone，带两道声波）**，中文游戏语境读作
   * 「公告 / 广播」，**⛔ 不作音量 / 静音开关**（设置内音效开关现为文字钮 `音效 开/关`）；
   * 将来若需音量类图标，**另绘扬声器**，⛔ 复用本枚（同图两义 = 玩家误读源）。
   */
  // `[WXG-T-1013]` 投放件 `ui_icon_sound.png` 已出包（零消费、Bundle 整目录入包会白占
  // 2.9 KB + warmup 预装载）；**键保留**为候选件 id 与旧文案债留档，⛔ 宿主不再登记。
  iconSound: 'bitmap__menu_icon_sound',
  // `[WXG-T-581]` 信封 `iconMail` **已删键出包**：`[WXG-T-497]` 起签到钮改挂 `iconCalendar`
  // （用户 2026-10-29 裁「信封替换成日历 / 礼盒」）⇒ 本枚零消费者，长期占包 2.1 KB。
  // 消息中心（公告 / 奖励邮件）方向见 `ux-spec §8 U19`，入口暂缓；真要做时图仍在
  // `design/art/final/assets/menu/icons/`，按 §5 预算流程重新入包。
  /**
   * `[WXG-T-497]` 签到 / 每日奖励（顶栏右上第一枚）：日历 + 对勾切图（规格 **B10**）。
   * 用户 2026-10-29 裁：原信封语义（消息中心）与「签到」错位 ⇒ 换专用日历形。
   */
  iconCalendar: 'bitmap__menu_icon_calendar',
  /** `[WXG-T-488]` 好友榜（顶栏左上第二枚）。缺 ⇒ 空圆底（⛔ 不自造替代图形）。 */
  iconRank: 'bitmap__menu_icon_rank',
  /** `[WXG-T-493]` 装扮馆（顶栏右下第二枚）= 衣架 + 圆领小衫切图，闭 WXG-T-365 的 `[待 UI 设计]`。 */
  iconSkins: 'bitmap__menu_icon_skin',
  /** 橱窗翻页钮共享圆木底板（110×116）+ 抠图左右箭头，高亮态由 normal 图程序化实现。 */
  arrowBg: 'bitmap__menu_arrow_bg',
  arrowIconLeft: 'bitmap__menu_arrow_icon_left',
  arrowIconRight: 'bitmap__menu_arrow_icon_right',
  /** `[WXG-T-585]` 通关章 90×89.5（玻璃右上），`[WXG-T-566]` 退场后本批按 v2 坐标图复位。 */
  seal: 'bitmap__menu_seal',
  /**
   * Figma v2 拼豆锁（`47:19`）；消费者两处：选关墙锁定格 + 橱窗锁定态。
   * `[WXG-T-578]` 旧 `frame`（沙漏圆牌）/ `seal`（通关飘带）两键**已删** —— 源码零消费者，
   * 只在测试里当负断言的空靶子；Cocos 两件一并出包（省 43.5 KB 主包）。
   */
  lock: 'bitmap__menu_lock',
  /**
   * `[WXG-T-579]` Figma v2 金色珠圈装裱框（`46:21`），**满星态**专用。缺 ⇒ 不画框（⛔ 不自造替代）。
   * ⚠ 只有 1x（518²，pal-256 53.5 KB）—— `@2x` 需 ≈158 KB，超出主包余量。
   */
  arcRing: 'bitmap__menu_arc_ring',
  /** `[WXG-T-585]` Figma 整张扩图（750×1750 设计 / @2x 1500×3500）；就绪即走一次 blit 覆盖全机型，缺图回落程序化底。 */
  backdropFull: 'bitmap__menu_backdrop_expanded',
  // `[2026-11-21]` v1 结算背板三键（木纹标题牌 / 9-slice 木框 / 纸面板）已清理出包；
  // `[WXG-T-581]` 更早的 `woodFrame` 亦已删键出包（历史留痕 K-053）。
  /**
   * `[P0 静态温暖 · 2026-10-30]` 左上斜射光束（400×650 RGBA 白，alpha 峰值 0.857）。
   * 用 alpha 承载提亮强度而非用低 alpha 叠色 —— bg_base 241 → 253 只有 14 级，
   * alpha 低于 0.1 的白几乎提不动（实测 0.06 只变 0.8/255）。缺 ⇒ 该层缺席。
   * `[WXG-T-587]` 曾与陶盆同为「背板缺失 ⇒ 程序化降级腿」绘制件（⛔ 不可跟着删）；
   * `[WXG-T-1022]` 用户裁定陶盆「没用」连腿清理退场，beam 为缺图腿唯一氛围件保留。
   */
  beam: 'bitmap__menu_beam',
  // `[2026-11-21]` v1 结算背板三键（木纹标题牌 / 9-slice 木框 / 纸面板）已清理出包；
  // `[WXG-T-581]` 更早的 `woodFrame` 亦已删键出包（历史留痕 K-053）。
  /** `[WXG-T-515]` 纸次钮 9-slice（设置页缺图腿共用 ⇒ 保留）。 */
  btnPaper: 'bitmap__ui_btn_paper_9s',
  /**
   * `[WXG-T-949]` 结算·过关面板新版四件（Figma `过关结算 269:44`，2026-11-15）：
   * 整张木牌 545×585（含四角铆钉 / 标题凹槽 / 自带阴影）、金星 96×99、
   * 主钮 279×106、次钮 192×101。`[2026-11-21]` board / star 已投放并由宿主登记 ⇒ 恒走位图腿。
   */
  clearPanelBoard: 'bitmap__ui_clear_panel_board',
  clearStar: 'bitmap__ui_clear_star',
  clearNextBtn: 'bitmap__ui_btn_clear_next',
  clearMenuBtn: 'bitmap__ui_btn_clear_menu',
  /**
   * `[WXG-T-1170]` 暂停面板位图四件（Figma `暂停对话框 644:71` · 抠图层 `644:72`，2026-12-04
   * REST `img --scale 2` 节点导出）：木板背景 581×1044（含标题凹槽 / 四角铆钉）、
   * 橙色继续钮 400×128、奶油托管钮 400×112、奶油小钮 192×96（重玩 / 回菜单共用）。
   * 母版 `design/art/final/assets/menu/pause/`；缺图腿 = 纸面板 + 纯色圆角钮（同 timeout 口径）。
   */
  pauseBoard: 'bitmap__ui_pause_board',
  pauseBtnResume: 'bitmap__ui_btn_pause_resume',
  pauseBtnAssist: 'bitmap__ui_btn_pause_assist',
  pauseBtnSmall: 'bitmap__ui_btn_pause_small',
  /**
   * `[WXG-T-938]` 设置弹窗按钮底板：自选关页「关闭」烘图（`ui_level_select_close@2x`）派生的
   * **无字**厚木 9-slice（235×210，capX 70）。用户令「设置页面的按钮不是选关页面的按钮设计」。
   */
  btnSettings: 'bitmap__ui_btn_settings_9s',
  /**
   * `[WXG-T-1337]` 主菜单侧钮族厚木切图（无字单张；320×216 @2x = 280×176 钮体 + 四边 20px 阴影留白）。
   * 四枚侧钮（看演示/展厅/每日/公告）共用，按下态走程序化高亮叠层（与 CTA/顶栏圆钮同口径），文字恒系统字。
   */
  btnSideWood: 'bitmap__ui_btn_side_wood_normal',
  /**
   * 通用对话框关闭叉按钮（单张 108×108 @2x = 88×88 钮体 + 四边 10px 阴影留白；按下态走程序化叠层）。
   */
  btnDialogClose: 'bitmap__ui_btn_dialog_close',
  /**
   * 设置项 cell（Figma `设置页面` 抠图层 · 设置项cell，2026-11-14 从 Figma REST 原图导出）：
   * 图标 ≈ 97×103 ~ 113×115 RGBA，开关 168×95 RGBA。宿主未注册 ⇒ 缺图腿（不画图标 / 程序化开关）。
   */
  settingsIconMusic: 'bitmap__settings_icon_music',
  settingsIconSound: 'bitmap__settings_icon_sound',
  settingsIconMotion: 'bitmap__settings_icon_motion',
  settingsIconVibrate: 'bitmap__settings_icon_vibrate',
  settingsToggleOn: 'bitmap__settings_toggle_on',
  settingsToggleOff: 'bitmap__settings_toggle_off',
  /** 通用对话框 9-slice 纹理（Figma 434:45 通用按钮·9s + 448:52 内容背景框·9s；高亮态由 Normal 图程序化合成）。 */
  btnConfirm9s: 'bitmap__ui_btn_confirm_9s',
  btnCancel9s: 'bitmap__ui_btn_cancel_9s',
  contentBox9s: 'bitmap__ui_content_box_9s',
  /** 方案 D 对局页暖木作坊纹理（Figma `321:36`：底槽外/内 9s、道具卡 9s、闹钟木牌常态/告急）。 */
  trayOuter9s: 'bitmap__ui_tray_outer_9s',
  trayInner9s: 'bitmap__ui_tray_inner_9s',
  powerupCard9s: 'bitmap__ui_powerup_card_9s',
  hudTimerWood: 'bitmap__ui_hud_timer_wood',
  hudTimerUrgent: 'bitmap__ui_hud_timer_urgent',
} as const;

/**
 * 按下态整体下沉量（设计 px；art-bible-proposal §4 / §T7「按下 = y+2 位移」，y-up ⇒ 绘制减此值）。
 * `reduceMotion` ⇒ 不位移、只换面（accessibility D1 同族）。
 */
export const UI_PRESS_SINK = 2;

/** CTA pressed 源纹的台面下移量（源 px，menu-showcase-asset-spec §5.1「逐列下移 D=16」）⇒ 文案随台面同比下沉。 */
export const MENU_CTA_PRESSED_D = 16;
/** CTA 源纹高（源 px，同上 200×240）。 */
export const MENU_CTA_SRC_H = 240;

/**
 * `[WXG-T-1265]` 主菜单「公告」纸钮几何（spec §3.4）：与 {@link DAILY_MENU_BTN}（`daily-challenge.ts`）
 * 严格左右镜像 —— 左侧留边 24、`140×88 ≥ TOUCH_MIN` ⇒ 热区与视觉同对象；
 * 落位 `y = ctaBox.y + h + gapY`（看演示 `demoBox` 正上方），推导腿在 `view/meta-layout.ts::anchoredGeoV2`。
 */
export const ANNOUNCEMENTS_MENU_BTN = { x: 24, gapY: 8, w: 140, h: 88 } as const;

/**
 * `[WXG-T-1265]` 公告弹窗内容带几何（spec §3.4，`drawAnnouncementsPage` 单屏卡片行）：
 * `maxRows` = 单屏渲染上限（= 裁剪上限，与 `cloud-sync.ANNOUNCEMENTS_MAX_ITEMS` 同值，
 * 视图侧不 import game 层 ⇒ 本常量给绘制腿）；`rowGap` = 卡片纵向间隙（设计 px）；
 * `[T-Fix-01]` `maxRowH` = 单卡行高上限（设计 px）——少条（1–4）时卡片不撑满整窗，
 * 行高 = `min((content.h − rowGap·(n−1)) / n, maxRowH)`。
 */
export const ANNOUNCEMENTS_PANEL = { maxRows: 10, rowGap: 12, maxRowH: 130 } as const;

/** {@link menuAnchors} 入参（全部**屏幕逻辑 px / dp**，接口原值；宿主无该接口时传 **`null`** ⇒ 兜底）。 */
export interface MenuAnchorsInput {
  /** `safeArea.top`（dp）；**0 = 合法值**（非刘海机）；`null`（web/node 无接口）⇒ `SAFE_TOP_H` 兜底。 */
  readonly safeTopDp: number | null;
  /** `PlatformInfo.capsuleBottomDp`；`null`/≤0 ⇒ 顶栏走 `MENU_TOPBAR_TOP_FALLBACK`。 */
  readonly capsuleBottomDp: number | null;
  /** `PlatformInfo.safeAreaBottom`（= windowH − safeArea.bottom，dp，**窗口底基准** · WXG-T-447）；0 = 无 Home 条；`null` ⇒ `SAFE_BOTTOM_H`。 */
  readonly safeBottomDp: number | null;
  /** `getWindowInfo().windowWidth`（dp）⇒ 换算系数 k = 750/它；≤0 ⇒ k 无效全走兜底。 */
  readonly windowWidthDp: number;
  /** 系高 H（设计 px）= Viewport **动态档实际值**（宽恒定 ⇒ 逐机 1334~1630）；≤0 ⇒ `DESIGN_H`。 */
  readonly designHeight: number;
}

/**
 * 逐机输入解算产物。
 *
 * `[WXG-T-585]` 2026-11-07 切生产后**只留四件**：v2 版面是坐标图绝对坐标，全部件位置由
 * `MENU_V2` + `menuBackdropTopPad(H, btTopY, st, sb)` 定 ⇒ 输入侧只剩「屏高 / 上下安全区 /
 * 顶栏钮顶」需要逐机算。v1 的 gap/sign/case/cta 链式字段（`zone` / `gapTop` / `gapBot` /
 * `signTopY` / `signBotY` / `barTopY` / `caseTopY` / `caseBotY` / `ctaTopY` / `ctaBotY` /
 * `caseCenterY`）已随 `anchoredGeoV1` 一并删除，⛔ 不要按旧文档再补回来。
 * 输出已翻成视图设计空间（**y 向上**、原点左下）。
 */
export interface MenuAnchors {
  readonly H: number;
  /** 顶隙换算后的 st（设计 px，裸换算）。 */
  readonly st: number;
  /** 底 inset（设计 px，裸换算）。 */
  readonly sb: number;
  /** 顶栏钮**顶缘**（y-up）= H − bt，bt = cap+4（走 `menuTopbarTop`，+4 只此一处）。 */
  readonly btTopY: number;
}

/**
 * 输入 → 逐机四件（**纯函数**：只接五个数，不 import cc/wx/DOM ⇒ Node 可测，L2/L3）。
 *
 * 接口优先语义沿用 v1.75（判例 K-124）：接口在场就只信接口，⛔ 不 `max` 静态宏。
 * ⚠ 与 `safeEdgeInset` 的一处**有意差异**：顶/底 inset 的 **0 是合法接口值**（非刘海机顶隙 0/
 * 无 Home 条机底隙 0，落地单 §4 SE・Android 两档即此），只有 `null`（宿主读不到接口）才走兜底；
 * 胶囊底维持旧口径（真值恒 > 0，适配层已把脏值归一 `null`）。
 * ⚠ **裸换算**（`round(dp×k)`）：本函数内 ⛔ 不 +`SAFE_EDGE_MARGIN`
 * （唯一例外 = bt，经 `menuTopbarTop` 自带 +4，与落地单 `bt = cap + 4` 同值不双加）。
 */
export function menuAnchors(input: MenuAnchorsInput): MenuAnchors {
  const { safeTopDp, capsuleBottomDp, safeBottomDp, windowWidthDp, designHeight } = input;
  const k = windowWidthDp > 0 ? DESIGN_W / windowWidthDp : 0;
  // dev 测具（harness `?st=&cap=&sb=`）优先：真机接口的 safeArea 在浏览器里读不到，
  // 不注入则 6 档机型全走兜底、胶囊差异看不出来。宿主/单测不注入 ⇒ 下面三行逐字不变。
  const dev = getDevSafeInsets();
  const st = dev ? dev.st : (safeTopDp !== null && safeTopDp >= 0 && k > 0 ? Math.round(safeTopDp * k) : SAFE_TOP_H);
  const sb = dev ? dev.sb : (safeBottomDp !== null && safeBottomDp >= 0 && k > 0 ? Math.round(safeBottomDp * k) : SAFE_BOTTOM_H);
  const H = designHeight > 0 ? designHeight : DESIGN_H;
  const bt = dev ? dev.cap + SAFE_EDGE_MARGIN : menuTopbarTop(capsuleBottomDp, windowWidthDp);
  // 翻 y-up（原点左下）
  return { H, st, sb, btTopY: H - bt };
}


// ─────────── 作品墙（EP12-S6 §5.1 L1「木框橱窗」；主菜单与 `levels` overlay **共用**同一组几何
//             ⇒ 陈列序与格口径单源。旧 `meta-view::levelsLayout()` 内 `cols=4/cellSize=120/gap=22`
//             三枚字面即本组常量（§3.0 D-1「沿用实装值零新常量」的落点）。
/** 作品墙列数（`wall_capacity` 派生项之一；EP13-FU-1 · tls §3 v1.3 由 4 收到 **3** ⇒ 与现池 9 关恰满）。 */
export const WALL_COLS = 3;
/** 作品墙行数（9 关现状 = 单层墙，⛔ 轮播/分带归 S6 Out）。 */
export const WALL_ROWS = 3;
/** 作品格边长（≥ `TOUCH_MIN` 88 ⇒ 热区达标）。 */
export const WALL_CELL = 120;
/** 作品格间距。 */
export const WALL_GAP = 22;
/**
 * 一屏作品格容量 = `wall_capacity`（§3.0 D-1 实装值 12）。**容量语义（EP13-S2 起）**：
 * 墙集合 = 本大关清单（`arcs.ts::levelRefs` 展开）⇒ 本值只封**单大关清单**的展示上限；
 * 清单短于容量的槽由视图读成 `undefined` ⇒ 空槽、零事件；清单超容量本版 ⛔ 不实现分页
 * （`tls §8.2 TODO-2`：本版 9 ≤ 12 不触发 Q12）。
 */
export const WALL_CAPACITY = WALL_COLS * WALL_ROWS;
/** 木框内衬（纸底边缘 → 网格外沿），线框 22（与 `WALL_GAP` 同档，非新数值）。 */
export const WALL_FRAME_INSET = 22;
/**
 * 主菜单网格**上沿** y（= 第 1 行作品格的**上边**；本设计空间 y 向上，`meta-view::pushWallCells`
 * 由此逐行下推）。橱窗框带由它派生：
 * 顶 = `WALL_GRID_TOP + WALL_FRAME_INSET` = **920**，底 = 顶 −（墙高 404 + 2×INSET）= **472**。
 * ⚠ `[待实测]` 回填偏差登记：`menu-architecture §5.1` 建议橱窗带 y∈[540,940]（高 400），而
 * 墙高实算 `3×120 + 2×22 = 404` **放不下内衬** ⇒ 本批按「框带 ≥ 墙高 + 2×INSET」实算取
 * [472,920]（顶 −20、底 −68）；主钮顶 448 与框底 472 间隙 24，slogan 底（968−14）与框顶 920 间隙 34。
 */
export const WALL_GRID_TOP = 898;
/** 空槽虚线段长（`§5.4`「未解锁 = 虚线空槽（既有语言）」；同 `view-model::drawDashedRect` 的 6/4 判例值）。 */
export const WALL_SLOT_DASH = 6;
/** 空槽虚线间隔（同上；⚠ 与 `view-model` 私有实现的 6/4 **同值不同源**，归并需授权 ⇒ 本批不越界改该文件）。 */
export const WALL_SLOT_DASH_GAP = 4;

// ─────────── 走马灯小卡常量组（`CAROUSEL_W/H/THUMB_N/THUMB_AREA/TEXT_BAND`）已随白卡退场
//   （`[WXG-T-281]` 用户裁定：走马灯中间只展示 Boss 图、未通关置灰、点图进选关 ⇒
//   menu-architecture §1.3「单卡进度展示」被本裁覆盖；卡位/热区 = `anchoredGeo.bossBox`，历史坐标读 git 史）。


// ─────────── 招牌珠拼 `beadText` 档（EP12-S6 · 子单 T-2B · WXG-T-269-S6）
//   正本 = `games/beads/design/art/specs/menu-wall-signage-spec.md`（林绘澄 T-1）**§1.4 档公式重算 / §1.5 位表档 /
//          §0.4 珠面地板三口径 / §0.7 新常量落点**；版面口径 = `menu-architecture.md §5.3`（该节预登记
//          `SIGN_*` 命名 ⇒ 本组同名，回写行见 T-1 §6.4）。
// ⛔ **不进 `systems-index §3`**（菜单屏不在 §3.1 带表 ⇒ 零 §3 变更；art-owned 版面派生值，
//   判例同 `DIFFICULTY`（`Object.freeze` 组）与 `PAUSE_PANEL_H` / 本文件 `MENU_*`·`WALL_*`（`const` 冻结）
//   —— 本组沿用 `WALL_*` 同族 **flat `SIGN_*` 命名**，以便与 T-1 §0.7 建议名逐字对齐、零第二口径）。
// 不变式（T-1 §1.4，本组的**存在理由**）：令 `n·d = 120` ⇒ 总宽 `5.5·n·d = 660`、单字框 `120×120`、
//   字间 `(n/2)·d = 60` **皆与 `n` 无关** ⇒ 升档对版面零扰动，代价全落在 `d` 与珠数 `n²` 上。
/**
 * 字模阵边长 `n`（位表 = `n×n` 布尔方阵，真源 `config/sign-glyphs.ts`）。
 * **10** = 主理人裁定档（8×8 经 T-1 §1.3 判「行预算不足 + 三类结构损失」不可辨 ⇒ 升档落用户预授权）。
 */
export const SIGN_MATRIX_N = 10;
/**
 * 招牌珠距 `d`（= 字模格距，设计 px）。**12** 是「守宽上限」与「口径 B 地板下限」**恰好重合**的唯一一档
 * （`d_max = ⌊702 / (5.5·10)⌋ = 12 = d_min(B)`，T-1 §1.4 注 2）⇒ 既无放大余地也无缩小的余地（除非换 `n`）。
 * ⚠ 验收③ 的「`d ∈ [10,15]`」由 {@link signPitchFor} 的档换算式覆盖（`n=8→15`、`n=10→12`、`n=12→10` 破地板）。
 */
export const SIGN_BEAD_PITCH = 12;
/** 字间 / 单字框 之比（`menu-wall-signage-spec §0.5`「字间 = 半字宽」⇒ 120×0.5 = 60）。 */
export const SIGN_GLYPH_GAP_RATIO = 0.5;
/**
 * 总宽系数（T-1 §1.4 重算式）：`总宽 = 4·n·d + 3·(n/2)·d = 5.5·n·d`；`n=8` 时退化 = 原 §5.3 的 `44d`。
 * ⇒ 由 {@link signPitchFor} 反解上界 `d ≤ 702 / (5.5·n)`。
 */
export const SIGN_WIDTH_COEF = 5.5;
/** 屏边距（`tokens.md §4` `space_screen_edge` = **24**，在册值 ⇒ 可用宽 `750 − 2×24 = 702`）。 */
export const SIGN_PAGE_EDGE = 24;
/** 珠面地板（T-1 §0.4 的 ≥8 下界；主理人裁**口径 B = 真几何**为准、A 为对照）。 */
export const SIGN_FACE_FLOOR = 8;
/**
 * 真几何内缩比（口径 B）：`1 − 2·BEAD_DRAW_INSET / BEAD_CELL` = **26/30 ≈ 0.8667**。
 * ⚠ 与 `drawFilledBead` 的等比内缩通道**同一条算式**（`bead-render.ts` `inset = drawInset·outer/BEAD_CELL`）
 *   ⇒ 传 `targetColorIdx` 即吃到它，本值不是新引入的尺子（`tuning.ts:67–72` 现装注）。
 * ⚠ T-1 §0.4 表内「珠面恒 = 0.733 × 外缘」= `BEAD_DRAW_INSET` **改 4→2 之前**的遗留读数；
 *   现值 26/30 与 §3.2 实测表（32.9 / 19.1 / 8.67）逐档吻合 ⇒ 差异列入回写清单（交主理人中转 art）。
 */
export const SIGN_FACE_RATIO = (BEAD_CELL - 2 * BEAD_DRAW_INSET) / BEAD_CELL;
/** 口径 B（真几何）下满足地板的最小 `d`（`(d−2)·26/30 ≥ 8 ⇒ d ≥ 11.23 ⇒ 12`）。 */
export const SIGN_PITCH_MIN_B = 12;
/** 口径 A（§5.3 字面 `d − BEAD_GAP`）下的最小 `d`（= 10）；仅作对照列，⛔ 不作落码判据。 */
export const SIGN_PITCH_MIN_A = 10;
/** 旧 §5.3 大档上限（`n=8` 时 `d = 15`；亦即验收③区间的上端）。 */
export const SIGN_PITCH_MAX = 15;
/** 回落档字模阵（T-1 §3.8 回退序 **5**：性能不达标时招牌回落 `8×8`，省 343 命令，代价 = 不可辨性回归）。 */
export const SIGN_FALLBACK_MATRIX_N = 8;
/**
 * 招牌珠色索引（S0 硬约束③ ⇒ **既有珠色**，走 `beadInksFor`/`endpointOf` 通道，⛔ 不取 UI token）。
 * **0 = art 未定值**（T-1 §1.7 明文「本轮不写死」，索引待 `[待真机]` 观感裁定后由回写单定）
 *   ⇒ 视图侧按该节给出的**建议口径**确定性派生 = 「demo 十色中 `relativeLuminance` 最高的一档」；
 *   art 回写填 `1..10` 后即覆盖派生（一行改值、无第二通道）。⛔ 不得在此填十六进制。
 */
export const SIGN_INK_IDX = 0;
/** 单字外接框边长 = `n·d`（= **120**，与 `WALL_CELL` 同值但**不同语义**，勿互推）。 */
export const SIGN_GLYPH_BOX = SIGN_MATRIX_N * SIGN_BEAD_PITCH;
/** 字间 = `(n/2)·d`（= **60**；不变式下与 `n` 无关）。 */
export const SIGN_GLYPH_GAP = SIGN_GLYPH_BOX * SIGN_GLYPH_GAP_RATIO;
/** 招牌总宽 = `5.5·n·d`（= **660** ≤ {@link SIGN_AVAIL_W} 702 ⇒ 守宽上限）。 */
export const SIGN_TOTAL_W = SIGN_WIDTH_COEF * SIGN_MATRIX_N * SIGN_BEAD_PITCH;
/** 可用宽 `W_avail = DESIGN_W − 2·space_screen_edge`（= **702**）。 */
export const SIGN_AVAIL_W = DESIGN_W - 2 * SIGN_PAGE_EDGE;

/**
 * 档换算（T-1 §1.4 上界反解）：给定字模阵 `n` ⇒ **守版面宽度上限**的 `d = ⌊W_avail / (5.5·n)⌋`，
 * 并钳进验收③区间 `[SIGN_PITCH_MIN_A, SIGN_PITCH_MAX]`。纯函数、零分配。
 */
export function signPitchFor(n: number): number {
  const raw = Math.floor(SIGN_AVAIL_W / (SIGN_WIDTH_COEF * n));
  return Math.min(SIGN_PITCH_MAX, Math.max(SIGN_PITCH_MIN_A, raw));
}
/** 口径 B（真几何，**主理人裁定的地板口径**）：`face = (d − BEAD_GAP) × 26/30`。 */
export function signFaceB(d: number): number {
  return (d - BEAD_GAP) * SIGN_FACE_RATIO;
}
/** 口径 A（`menu-architecture §5.3` 字面）：`face = d − BEAD_GAP`；仅对照，⛔ 不作判据。 */
export function signFaceA(d: number): number {
  return d - BEAD_GAP;
}
/** 该字模阵在口径 B 下是否可行（`d = signPitchFor(n)` ⇒ 面 ≥ {@link SIGN_FACE_FLOOR}）。 */
export function signTierOk(n: number): boolean {
  return signFaceB(signPitchFor(n)) >= SIGN_FACE_FLOOR;
}

// ─────────── 作品格珠拼缩略档（EP12-S6 · 子单 T-2B；正本 = `menu-wall-signage-spec` §3.1/§3.2/§3.3/§3.4）
//   主理人裁定：**案乙**（缩略区 84、现装占位几何不动）+ **5×5 主色块聚合** + **单格 ≤ 25 珠硬判据**。
//   同 `SIGN_*` 纪律：art-owned 派生版面值，⛔ 不进 §3。
/**
 * 缩略字模阵 `n`（**5** = 推荐档）。档上限由案乙的 84 区收到 **7**（面 8.67 压线；8×8 的 7.37 越地板，
 * T-1 §3.4）⇒ 回退杠杆（§3.8 序 2/3）走 **5 → 4 → 3**，⛔ 不越 7。
 */
export const THUMB_MATRIX_N = 5;
/** 缩略区顶内缩（格顶 → 缩略区顶，= 8；T-1 §3.4 案乙，值标 `[待实测]`）。 */
export const THUMB_TOP_INSET = 8;
/** 格底文字带（星位所在，= 28；⚠ 编号已随 T-2B「缩略 + 星」退场 ⇒ 本带只承载星 ⇒ 差值登记回写清单）。 */
export const THUMB_STAR_BAND = 28;
/** 缩略区边长 = `WALL_CELL − THUMB_TOP_INSET − THUMB_STAR_BAND`（= **84**，由三件派生 ⇒ 无第二份可漂移读数）。 */
export const THUMB_AREA = WALL_CELL - THUMB_TOP_INSET - THUMB_STAR_BAND;
/**
 * 单格珠数**硬上限** = `THUMB_MATRIX_N²`（= **25**，T-1 §3.3「K-6 关键输入，请作为判据入册」）。
 * ⚠ 本上限只押在 `n²`、与关卡规模**解耦**（聚合规则自动兜住 L10+ 的大盘）⇒ 这正是本规则的性能安全性来源，
 *   `tests/menu-thumb-primitives.test.ts` 以「任意 pattern ⇒ 珠数 ≤ 25」的构造反例正面钉住。
 */
export const THUMB_BEADS_MAX = THUMB_MATRIX_N * THUMB_MATRIX_N;

// ─────────── 选关版面（`[WXG-T-503]` 改判回弹窗；正本 = `design/ux/level-select-page-layout.md` v0.7 §2）
//   弹窗 600×720 内 3×3 格 = **`WALL_CELL`(120) / `WALL_GAP`(22)**（与作品墙同一套，⛔ 不造第二套格径），
//   缩略 = `THUMB_AREA`(84)；返回 240×88 @ 板底 +50。
//   ⚠ 原整页档 `LEVELS_CELL/GAP/GRID_*/THUMB_AREA/BACK_*/NAV_*` 已随 WXG-T-503 退场（ADR-0032 D5 改判）。

/**
 * `[WXG-T-271 / ADR-0031 DEC=C′]` boss 关缩略**静态位图**映射（`level.id` → `textureId`）。
 *
 * 命中**且**宿主已装载该 `textureId` ⇒ `drawLevelThumb` 发**一条** `blit` 将原图按面铺满缩略区；
 * 未命中 / 未就绪 ⇒ 逐字节回退程序化缩略（§19「未命中一律矢量回退」）。
 * ⛔ src 不存 Cocos 资产路径（bundle/path 属宿主 `beads-blit-carrier.ts`）；
 * `BeadsLevelRaw` 不带 `kind`（boss 只在生成期排序标）⇒ 映射按显式 `id` 键，新 boss 关追加条目。
 * EP13-S4：键/图**按大关表派生**（每行 `levelRefs` 末区间 `to` = 该大关收尾关，图 = 行内 `textureId`）；
 * 旧码硬取首行 `OPEN_ARCS[0]` ⇒ 多过大关时后几行会错用首关图，已消除。
 * `[WXG-T-1023]` 两章 `showcase` 已按用户裁定退场（themes 运行时副本删除）⇒ 本表**当前为空**；
 * 未来配位图展品 = 章文件加回 `showcase` + 重生成 + 投放 themes 副本（机制零改动接回）。
 */
export const BOSS_THUMB_TEXTURES: Readonly<Record<number, string>> = (() => {
  const map: Record<number, string> = {};
  for (const arc of ARCS) {
    const last = arc.levelRefs[arc.levelRefs.length - 1];
    if (last !== undefined && arc.textureId !== undefined) map[last[1]] = arc.textureId;
  }
  return Object.freeze(map);
})();
/**
 * `[WXG-T-1023]` **boss 关号键集**（各大关收尾关，1-based）——与展品映射**解耦**：
 * `isBossLevelId` / 结算发豆分档只认章结构（`levelRefs` 末关），不依赖该章是否配位图展品。
 * 旧实现经 {@link BOSS_THUMB_TEXTURES} 派生，展品退场会把 boss 关判定一并清空（断发豆分档）。
 */
export const BOSS_LEVEL_IDS: Readonly<Record<number, true>> = (() => {
  const map: Record<number, true> = {};
  for (const arc of ARCS) {
    const last = arc.levelRefs[arc.levelRefs.length - 1];
    if (last !== undefined) map[last[1]] = true;
  }
  return Object.freeze(map);
})();
/**
 * boss 关判定（`levelId` = **1-based 关号** = 某大关收尾关）。
 *
 * 与 {@link BOSS_LEVEL_IDS} **同源派生**（同一份 `ARCS.levelRefs` 末区间）——
 * ⛔ 不新建第二份 boss 真源：`BeadsLevelRaw` 本就不带 `kind`（boss 只在生成期排序标）。
 * 用途 = 结算发豆分档（Boss 关首通 40/60/80、复刷 10/2；普通关 20/30/40、5/1）。
 */
export function isBossLevelId(levelId: number): boolean {
  return Object.prototype.hasOwnProperty.call(BOSS_LEVEL_IDS, levelId);
}

/**
 * `[WXG-T-923]` 关号 → 所属大关区间 `[from, to]`（1-based，含两端）；未命中 ⇒ `undefined`。
 * 与 {@link isBossLevelId} 同源（`ARCS.levelRefs`），供通关画面「本章总览」取行范围；
 * ⛔ 不写死关号、⛔ 不在生成物 `arcs.ts` 里加手写函数（会被 `levels:sync` 覆盖）。
 */
export function arcRangeOfLevel(levelId: number): readonly [number, number] | undefined {
  for (const arc of ARCS) {
    const first = arc.levelRefs[0]?.[0];
    const last = arc.levelRefs[arc.levelRefs.length - 1]?.[1];
    if (first !== undefined && last !== undefined && levelId >= first && levelId <= last) {
      return [first, last];
    }
  }
  return undefined;
}

/** 回退档序（§3.8 序 2/3 预置杠杆，逐级触发、不并行）。 */
export const THUMB_TIERS: readonly number[] = Object.freeze([5, 4, 3]);
/** 虚线空槽档回退（§3.8 序 4：空格改 48 档格径 ⇒ 48 条 line/格 降为 20 条）。 */
export const WALL_SLOT_FALLBACK_CELL = 48;

/** 缩略格距 = `THUMB_AREA / n`（5 档 = **16.8**，与 T-1 §3.2 实测表同值）。 */
export function thumbPitchFor(n: number): number {
  return THUMB_AREA / n;
}
/** 缩略珠的**绘制外缘**（喂给 `drawFilledBead` 的 `size`）= `d − BEAD_GAP` ⇒ 面 = 外缘 × 26/30 = 口径 B。 */
export function thumbOuterFor(n: number): number {
  return thumbPitchFor(n) - BEAD_GAP;
}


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
export const TIMER_CAPSULE = { w: 220, h: 64, radius: 32 } as const;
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
 * Wave 4 程序化光效主题与托盘皮肤买断价（[非冻结·playtest 可调参位]，同 `SKIN_PRICES_COINS` 先例）。
 * 总池 = 350 + 500 + 700 + 900 = 2450 豆；默认档 `classic` 走存档初值免费拥有。
 */
export const VFX_THEME_PRICES_COINS: Readonly<Record<string, number>> = Object.freeze({
    'warm-wood-origin': 350,
    'window-sakura': 500,
    'celadon-ripple': 700,
    'gold-stardust': 900,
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
