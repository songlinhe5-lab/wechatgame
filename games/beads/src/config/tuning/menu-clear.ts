// [WXG-T-1372] Wave B1 拆分片：通关/结算/暂停面板几何与动效时长（原 `config/tuning/menu.ts`，由 barrel 重导出）。

import { TOUCH_MIN } from './board.js';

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
