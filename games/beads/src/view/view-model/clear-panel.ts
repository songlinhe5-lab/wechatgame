/**
 * Beads view-model — 过关面板与星光（`#region clear-panel`）。
 *
 * Wave C3 · `WXG-T-1382` pure-refactor：从 `view-model.ts` 原样迁入，
 * 行为、几何、渲染命令流零变化。
 * 依赖红线：⛔ 不 import `../view-model.js`；⛔ 不 import `dialog-shell`；
 * ⛔ 零裸 hex（暖木色经 `WOOD_CONTROL_INK` 取）。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { DAILY_CHALLENGE_BASE_COINS, DAILY_STREAK_MILESTONES } from '../../config/tuning/daily-challenge.js';
import { tierSecondsFor } from '../../config/tuning/gameplay.js';
import { DESIGN_W } from '../../config/tuning/layout.js';
import { CLEAR_CONTENT_BAND, CLEAR_STAR_STEP_MS } from '../../config/tuning/menu-clear.js';
import { MENU_TEXTURES } from '../../config/tuning/menu-textures.js';
import { CLEAR_ROLL_MS, CLEAR_STAR_SPARK_COUNT } from '../../config/tuning/motion-flight.js';

import type { BeadsSnapshot } from '../../game/state.js';
import {
  CLEAR_PANEL_TITLE,
  DAILY_CLEAR_PANEL_TITLE,
  ZEN_CLEAR_PANEL_TITLE,
  clearArtisanOrderLabel,
  clearComboBonusLabel,
  clearComboLabel,
  clearPanelLabel,
  clearDialogFrame,
  clearPanelLayout,
} from '../../systems/clear-panel.js';
import { formatScore } from '../../systems/sprint-settle.js';
import { STAR_GOLD, withAlpha, type BeadsPalette } from '../palette.js';
import {
  drawDialogTemplate,
  type DialogBox,
  type DialogExtraButtonSpec,
  type MutableDialogButtonSpec,
} from '../dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT, estimateLabelWidth } from '../wood-controls.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { UI_FONT, bodyFont, formatDurationCn } from '../ui-theme.js';
import { starPointsInto } from '../shape-utils.js';
import { rollDisplayInt } from '../scene-vfx.js';

// ── 暖木色别名（spec §2.1：零裸 hex，直取 WOOD_CONTROL_INK；模块级预派生 ⇒ 热路径零分配）。
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;

/** `[WXG-T-1270]` 从容一局结算提示行（`§3.5 v2.23`；导出供专项测试对拍，⛔ 测试外只读）。 */
export const CALM_SETTLE_HINT = '从容一局 · 封顶1★';

// ─────────────────────────────────── S7 结算·过关面板（ux-spec §3.4）

/**
 * `[WXG-T-947]` 结算面板星形点列 scratch（5 角 × 2 = 10 点）。
 * 用 `number[]` 保持 double 精度（`RenderModel.vertices` 是 Float64Array ⇒ 与旧写法逐字节同值）；
 * `builder.polygon` 建令当刻即拷贝（ADR-0024）⇒ 同一块可连续复用于 4 层 / 3 颗星。
 */
const CLEAR_STAR_POINTS: number[] = new Array(20).fill(0);
/** `[WXG-T-1291]` 结算星屑 4 角星点列 scratch（4 角 × 2 = 8 点；建令拷贝 ⇒ 可连续复用）。 */
const CLEAR_SPARK_POINTS: number[] = new Array(8).fill(0);
/** `[WXG-T-1291 · spec §3.5-6]` 普通关关卡总分 / 难度倍率副行 / 新纪录印章字体与文案。 */
/** 第三层级辅助提示字号（24px 温和弱化，largeText 时升至 30px）。 */
const CLEAR_HELPER_FONT = '24px sans-serif';
const CLEAR_HELPER_LARGE_FONT = '30px sans-serif';
/** `[WXG-T-1315]` 连击奖励总加时页脚行字号（22px，largeText 时 27px；落在 hint 行之下）。 */
const CLEAR_COMBO_BONUS_FONT = '22px sans-serif';
const CLEAR_COMBO_BONUS_LARGE_FONT = '27px sans-serif';
const CLEAR_NEW_BEST_FONT = 'bold 17px sans-serif';
const CLEAR_NEW_BEST_LABEL = '新纪录';
/** 新纪录切图内缎带区中心相对整图宽度的比例（左侧红章约占 36%，缎带 36%..100%）。 */
const CLEAR_NEW_BEST_RIBBON_CENTER_RATIO = 0.66;
/** `[WXG-T-947]` 布局查询的两种选项（模块级常量 ⇒ 热路径不逐帧建对象）。 */
const CLEAR_OPTS_NORMAL = { lastLevel: false } as const;
const CLEAR_OPTS_LAST = { lastLevel: true } as const;

/**
 * `[WXG-T-1190]` 每日首通奖励原因行（`clearCoins.reason` 派生）：按发豆额反推
 * 里程碑（`coins − base = bonus` ⇒ 命中 `DAILY_STREAK_MILESTONES` ⇒ 「第N日加赠」）。
 * 非里程碑额 ⇒ 只报「每日首通」。
 */
function dailyClearReasonText(coins: number): string {
  const bonus = coins - DAILY_CHALLENGE_BASE_COINS;
  if (bonus <= 0) return '每日首通';
  for (const ms of DAILY_STREAK_MILESTONES) {
    if (ms.bonusCoins === bonus) return `每日首通 · 第${ms.day}日加赠`;
  }
  return '每日首通';
}

/** `[WXG-T-1222]` 包 3：过关底三钮复用写槽（`[0..2]` 与命中同源 `dlg.buttons[0..2]`）。 */
const CLEAR_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 底三钮 id 序（与 `CLEAR_BTN_BUF` 槽位一一对应）。 */
const CLEAR_ROW_IDS = ['next', 'retry', 'menu'] as const;
/**
 * `[WXG-T-1222 后续 · §20-1 收口]` 两张特化钮写槽（回放 / 2× 领豆）：几何与可见门每帧刷进
 * kit 的 `extraButtons`，⛔ 页面侧不再直调 `drawDialogActionButton`（热路径零分配）。
 */
const CLEAR_EXTRA_BUF: DialogExtraButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.cell, x: 0, y: 0, w: 0, h: 0, visible: false },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, x: 0, y: 0, w: 0, h: 0, visible: false },
];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _clearSnap: BeadsSnapshot | null = null;
let _clearPalette: BeadsPalette | null = null;
let _clearLayout: ReturnType<typeof clearPanelLayout> | null = null;

/** 过关内容腿（`T-Fix-02`：经槽位转发既有 `drawClearContent`）。 */
function drawClearContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  drawClearContent(b, _clearSnap as BeadsSnapshot, _clearPalette as BeadsPalette, _clearLayout as ReturnType<typeof clearPanelLayout>, geo);
}

/**
 * 结算·过关面板（`[WXG-T-1222]` 包 3 spec §3.2-4，前版 `ux-spec §3.4` v1.58 `[WXG-T-949]`）：
 * 整版切 `drawDialogTemplate('medium', 3, false)` —— 底板（medium 木牌）/ 标题（暖杏金 64px）
 * / 底三钮（146×76 木面族）全归模版；内容腿（星 / 用时 / `+N 豆`+`2×` 胶囊 / 差距提示 /
 * 临时回放钮）全过 `frame*` 同轴换算（K-186），星级入场节奏仍取自快照。
 * 遮罩由路由平级前置 `{clear}:scrim` 容器注入（本容器零内联，T-1097 判例）。
 *
 * 几何/文案/动作全在 `systems/clear-panel.ts`（与命中测试同源）；本函数只画。
 */
export function drawClearPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.clearPanelVisible) return;
  for (let i = 0; i < CLEAR_ROW_IDS.length; i += 1) {
    const id = CLEAR_ROW_IDS[i]!;
    CLEAR_BTN_BUF[i]!.label = clearPanelLabel(id, snap.clearLastLevel, snap.mode);
    CLEAR_BTN_BUF[i]!.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _clearSnap = snap;
  _clearPalette = palette;
  _clearLayout = clearPanelLayout(snap.clearLastLevel ? CLEAR_OPTS_LAST : CLEAR_OPTS_NORMAL);
  // 特化钮两枚：可见门与命中侧同门（无录像 / 无 2× 额度 ⇒ `visible=false` 整条不绘，
  // 隐藏时不拼文案 = 零分配）；坐标取 `clearPanelLayout` 的 buttons[3] / [4]（与热区同源）。
  const extra0 = CLEAR_EXTRA_BUF[0]!;
  extra0.visible = snap.clearReplayAvailable;
  if (extra0.visible) {
    const rr = _clearLayout.buttons[3]!.rect;
    extra0.label = clearPanelLabel('replay', snap.clearLastLevel, snap.mode);
    extra0.pressed = snap.pressedButton === 'replay';
    extra0.x = rr.xMin;
    extra0.y = rr.yMin;
    extra0.w = rr.xMax - rr.xMin;
    extra0.h = rr.yMax - rr.yMin;
  }
  const extra1 = CLEAR_EXTRA_BUF[1]!;
  extra1.visible = snap.clearDoubleAvailable;
  if (extra1.visible) {
    const bandBtn = _clearLayout.buttons[4]!.rect;
    extra1.pressed = snap.pressedButton === 'double-coins';
    // `[WXG-T-1247]` 统一广告标（spec §3.2-1）：`adIcon` 位图就绪 ⇒ 去 `▶ ` 兼容前缀 + 前置
    // `adIcon`（28px 设计档，kit 内经 `frameLen` 同比换算 K-186）；缺图腿保留 `'▶ 2× 领豆'`
    // 兼容既有单测。写槽每帧复位防跨帧残留（包 1 `skins-content` 判例同型）。
    const adReady = menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon);
    extra1.label = adReady ? '2× 领豆' : clearPanelLabel('double-coins', snap.clearLastLevel, snap.mode);
    extra1.leadingIcon = adReady ? DIALOG_CONTENT_TEXTURES.adIcon : undefined;
    extra1.leadingIconSize = adReady ? 28 : undefined;
    // 视觉 56 高居中于 88 热区（spec §3.2-4）。
    extra1.x = bandBtn.xMin;
    extra1.y = bandBtn.yMin + (CLEAR_CONTENT_BAND.doubleHitH - CLEAR_CONTENT_BAND.doubleVisualH) / 2;
    extra1.w = CLEAR_CONTENT_BAND.doubleW;
    extra1.h = CLEAR_CONTENT_BAND.doubleVisualH;
  }
  drawDialogTemplate(
    builder,
    palette,
    clearDialogFrame(),
    {
      // [WXG-T-1189] 禅意完工态标题（Q3=A）；[WXG-T-1190] 每日通关态标题；普通/冲刺逐字不变。
      titleKey: snap.mode === 'zen' ? 'clearZen' : snap.mode === 'daily' ? 'clearDaily' : 'clear',
      title: snap.mode === 'zen' ? ZEN_CLEAR_PANEL_TITLE : snap.mode === 'daily' ? DAILY_CLEAR_PANEL_TITLE : CLEAR_PANEL_TITLE,
      // `[WXG-T-1247]`（spec §3.2-1）：9s 暗胡桃木聚光内容框开框；`clipContent: false` 保持
      //（不裁切回放钮与星级弹跳）。
      contentFrame: true,
      clipContent: false,
      modalState: snap.clearPanelModalState,
      progress: snap.clearPanelProgress,
      reduceMotion: snap.reduceMotion,
      buttons: CLEAR_BTN_BUF,
      extraButtons: CLEAR_EXTRA_BUF,
    },
    drawClearContentLeg,
  );
}

/**
 * 过关面板内容腿（模版回调）：星 / 禅意·每日·普通三档文案行 / 发豆 /
 * 临时回放钮（内容框右下角）/ `2×` 领豆胶囊（右齐 content）。全部坐标与字号经
 * `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
 */
function drawClearContent(
  b: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  layout: ReturnType<typeof clearPanelLayout>,
  geo: ModalFrameGeometry,
): void {
  const band = CLEAR_CONTENT_BAND;
  // 回放钮落内容框右下角时，提示行改在「内容框左缘 → 回放钮左缘 − 净距」区间居中，避免长提示被钮压住。
  const replayReserve = snap.clearReplayAvailable ? band.replayRightInset + band.replayW + band.replayHintGap : 0;
  const hintCx = replayReserve > 0 ? (layout.content.xMin + layout.content.xMax - replayReserve) / 2 : DESIGN_W / 2;
  // 星级：金星位图 76 直径档（逐颗入场 + 弹跳缩放）；缺图 ⇒ 程序化五角星（旧腿）。
  // `[WXG-T-1247]` 拱形三星（spec §3.2-1）：中星（`i === 1`）中心上抬 `archLift 10` 且尺寸
  // 微放大 `×archScale 1.08`（y-up ⇒ 上抬 = +y），左右两星保持基准高度与尺寸。
  const hasStar = menuBitmapReady(MENU_TEXTURES.clearStar);
  const starR = (band.starSize / 2) * 0.92;
  // `[WXG-T-1291 · spec §3.5-6]` 最新落地星的弹跳进度（与 `ResultPanelClock.popScale` 同式：
  // 第 i 颗在 `i × CLEAR_STAR_STEP_MS` 入场，`CLEAR_STAR_STEP_MS` 内 0→1）。
  const latestStar = snap.clearStarsShown - 1;
  const starPopProgress =
    latestStar >= 0 && snap.clearPanelAgeMs > 0
      ? (snap.clearPanelAgeMs - latestStar * CLEAR_STAR_STEP_MS) / CLEAR_STAR_STEP_MS
      : 0;
  for (let i = 0; i < snap.clearStarsShown; i++) {
    const scale =
      i === snap.clearStarsShown - 1 && !snap.reduceMotion ? snap.clearStarPopScale : 1;
    if (scale <= 0) continue;
    const arch = i === 1 ? band.archScale : 1;
    const cx = layout.starX[i]!;
    const cy = layout.starsY + (i === 1 ? band.archLift : 0);
    if (i === latestStar && starPopProgress > 0 && starPopProgress < 1 && !snap.reduceMotion) {
      drawClearStarSparks(b, geo, cx, cy, band.starSize, starPopProgress);
    }
    if (hasStar) {
      const w = band.starSize * arch * scale;
      const h = w * (99 / 96);
      b.blit(MENU_TEXTURES.clearStar, frameX(geo, cx - w / 2), frameY(geo, cy - h / 2), frameLen(geo, w), frameLen(geo, h));
      continue;
    }
    const r = starR * arch * scale;
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy), frameLen(geo, r + 5), 5, 90), {
      fill: withAlpha(STAR_GOLD, 0.16),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy - 3), frameLen(geo, r), 5, 90), {
      fill: withAlpha(palette.shadowInk, 0.28),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy), frameLen(geo, r), 5, 90), {
      fill: STAR_GOLD,
      stroke: withAlpha(palette.shadowInk, 0.55),
      lineWidth: frameLen(geo, 2),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy + 2), frameLen(geo, r * 0.55), 5, 90), {
      fill: withAlpha(palette.panel, 0.55),
    });
  }

  // 用时 / 豆 / 差距提示（spec §3.2-4：content 顶下 114 / 176 / 232 三段节奏）。
  // `[WXG-T-1247]`（spec §3.2-1）：9s 暗胡桃木聚光框内统一高对比 —— 主行（作品名 / 用时）
  // 奶油白 `WOOD_CONTENT_TEXT`、副行（无压完工 / 品质分 / 差距提示）暖金 `GOLD_ACCENT`，
  // 深投影单源 `TEXT_SHADOW_DARK`（⛔ `palette.clearTextInk` / 裸 shadowInk 投影退场）。
  const critLevel = snap.finishLevels[snap.levelIndex];
  // `[WXG-T-1189 · TODO-MT-03]` 禅意完工态（Q3=A）：星循环与 `+N 豆` 随 `clearStarsShown=0`、
  // `clearCoins=0` 天然退场；此处只把「用时/差距提示」换成作品名 + 无压完工副文。
  if (snap.mode === 'zen') {
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.starsY), critLevel ? critLevel.name : snap.levelName, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), '无压烫熨完工', {
      fill: GOLD_ACCENT,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (snap.mode === 'daily' && critLevel) {
    // `[WXG-T-1190 · TODO-MT-04]` 每日结算（Q1=A）：用时 + 品质分（`score` 槽复用投影，
    // 用户 2026-12-06 裁定零新增快照字段）；⛔ 「再快N秒」差距提示（非主线评价）。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(Math.floor(elapsedRaw))}`, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), `品质分 ${snap.score}`, {
      fill: GOLD_ACCENT,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (critLevel) {
    // 第一焦点（核心评价）：未达 3★ 以「用时 1分12秒」为主；已达 3★（普通关且有分）以「得分 14,949」为主 + 右侧「新纪录」印章。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    const elapsed = Math.floor(elapsedRaw);
    const showScorePrimary = snap.mode === 'normal' && snap.clearStars >= 3 && snap.clearScore > 0;
    if (showScorePrimary) {
      const rolledScore = rollDisplayInt(snap.clearScore, snap.clearPanelAgeMs, CLEAR_ROLL_MS, snap.reduceMotion);
      const scoreCx = snap.clearIsNewBest
        ? layout.content.xMin + (layout.newBestBadge.xMin - layout.content.xMin) / 2
        : DESIGN_W / 2;
      b.text(frameX(geo, scoreCx), frameY(geo, layout.timeY), `得分 ${formatScore(rolledScore)}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.clearTime),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
      });
      if (snap.clearIsNewBest) {
        const badge = layout.newBestBadge;
        const bx = frameX(geo, badge.xMin);
        const by = frameY(geo, badge.yMin);
        const bw = frameLen(geo, badge.xMax - badge.xMin);
        const bh = frameLen(geo, badge.yMax - badge.yMin);
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.newBestBadge)) {
          b.blit(DIALOG_CONTENT_TEXTURES.newBestBadge, bx, by, bw, bh);
          b.text(bx + bw * CLEAR_NEW_BEST_RIBBON_CENTER_RATIO, by + bh / 2, CLEAR_NEW_BEST_LABEL, {
            fill: WOOD_CONTROL_INK.walnutInset,
            font: frameFont(geo, CLEAR_NEW_BEST_FONT),
            align: 'center',
            baseline: 'middle',
          });
        } else {
          b.rect(bx, by, bw, bh, { fill: AMBER_TAB_TOP, radius: bh / 2 });
          b.rect(bx, by, bw, bh, {
            stroke: GOLD_ACCENT,
            lineWidth: frameLen(geo, 2),
            radius: bh / 2,
          });
          b.text(bx + bw / 2, by + bh / 2, CLEAR_NEW_BEST_LABEL, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, CLEAR_NEW_BEST_FONT),
            align: 'center',
            baseline: 'middle',
          });
        }
      }
    } else {
      b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(elapsed)}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.clearTime),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
      });
    }
    // 第三层级（弱化辅助行）：暖奶油副色 WARM_CREAM_SUB + 24px（大字号 30px）。
    const helperFont = frameFont(geo, snap.largeText ? CLEAR_HELPER_LARGE_FONT : CLEAR_HELPER_FONT);
    // `[WXG-T-1360 · T-Fix-03]` `hintY` 单槽互斥：学徒解锁/毕业行优先，跳过普通差距/连击辅助行，
    // 保证同帧 `hintY` 至多 1 条文本命令（`progressiveUnlock: false` 时该串恒空 ⇒ 零改动）。
    if (snap.clearApprenticeUnlockLine !== '') {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), snap.clearApprenticeUnlockLine, {
        fill: GOLD_ACCENT,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (snap.calmMode) {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), CALM_SETTLE_HINT, {
        fill: WARM_CREAM_SUB,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (snap.clearArtisanOrderTitle !== '') {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), clearArtisanOrderLabel(snap.clearArtisanOrderTitle, snap.clearArtisanOrderFirst), {
        fill: WARM_CREAM_SUB,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (!snap.revived && snap.clearStars < 3) {
      const nextTier = snap.clearStars + 1;
      const need = tierSecondsFor(critLevel.time, nextTier, critLevel.starTierK);
      const gap = Math.max(0, Math.ceil(elapsedRaw - need));
      if (gap > 0) {
        b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), `再快${formatDurationCn(gap)}可得${nextTier}★`, {
          fill: WARM_CREAM_SUB,
          font: helperFont,
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
        });
      } else {
        const comboText = clearComboLabel(snap.clearMaxCombo);
        if (comboText !== '') {
          b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), comboText, {
            fill: WARM_CREAM_SUB,
            font: helperFont,
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
          });
        }
      }
    } else {
      const comboText = clearComboLabel(snap.clearMaxCombo);
      if (comboText !== '') {
        b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), comboText, {
          fill: WARM_CREAM_SUB,
          font: helperFont,
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
        });
      }
    }
  }

  // `[WXG-T-1315]` 连击奖励总加时页脚行：仅实际到账 > 0 时绘制（默认值 0 ⇒ 零命令，金样零漂移）；
  // 居中口径同提示行（回放钮可见时落在左侧安全区，不压回放钮）。
  const comboBonusText = clearComboBonusLabel(snap.clearComboBonusSec);
  if (comboBonusText !== '') {
    b.text(frameX(geo, hintCx), frameY(geo, layout.comboBonusY), comboBonusText, {
      fill: GOLD_ACCENT,
      font: frameFont(geo, snap.largeText ? CLEAR_COMBO_BONUS_LARGE_FONT : CLEAR_COMBO_BONUS_FONT),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (snap.clearNextTeaserLine !== '') {
    // `[WXG-T-1360 · T-Fix-03]` `comboBonusY` 单槽互斥：连击加时优先，空槽才画下关预告。
    b.text(frameX(geo, hintCx), frameY(geo, layout.comboBonusY), snap.clearNextTeaserLine, {
      fill: WARM_CREAM_SUB,
      font: frameFont(geo, snap.largeText ? CLEAR_COMBO_BONUS_LARGE_FONT : CLEAR_COMBO_BONUS_FONT),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  }

  // 发豆（原因句不再占版面；封顶时降到主文奶油白，仍可读）。
  // `[WXG-T-1190]` 每日首通行按发豆额反推里程碑原因（`clearCoins.reason` 派生，零快照字段）。
  // `[WXG-T-1247]`（spec §3.2-1）奖励行金豆币锚点（K-253 双腿）：`clearBeadCoin` 位图 36²
  // blit / 缺图腿程序化暖金双环小圆豆币；「币 + 缝 + 文本」图文组在 `rewardCx` 水平居中
  //（命令级无测宽 ⇒ 复用包 1 `estimateLabelWidth` 零分配估宽）；`2×` 钮可见时仍整体左移避让
  // 右侧胶囊（spec §3.2-4：content.x + (content.w − 176)/2）。主文 `goldAccent` 金锚。
  // `[WXG-T-1291 · spec §3.5-6]` 发豆数字同走 `rollDisplayInt`（360ms 滚动，reduceMotion 直出终值）。
  const dailyReason =
    snap.mode === 'daily' && snap.clearCoins > 0 ? dailyClearReasonText(snap.clearCoins) : '';
  if (snap.clearCoins > 0) {
    const cw = layout.content.xMax - layout.content.xMin;
    const rewardCx = snap.clearDoubleAvailable
      ? layout.content.xMin + (cw - band.doubleW) / 2
      : DESIGN_W / 2;
    const rolledCoins = rollDisplayInt(snap.clearCoins, snap.clearPanelAgeMs, CLEAR_ROLL_MS, snap.reduceMotion);
    const rewardText = dailyReason === '' ? `+${rolledCoins} 豆` : `+${rolledCoins} 豆 · ${dailyReason}`;
    const rewardFont = frameFont(geo, UI_FONT.clearReward);
    const textW = estimateLabelWidth(rewardText, rewardFont);
    const coinW = frameLen(geo, band.coinSize);
    const coinGapF = frameLen(geo, band.coinGap);
    const rewardCxF = frameX(geo, rewardCx);
    const rewardCyF = frameY(geo, layout.rewardY);
    const groupW = coinW + coinGapF + textW;
    const coinCxF = rewardCxF - groupW / 2 + coinW / 2;
    const textCxF = rewardCxF - groupW / 2 + coinW + coinGapF + textW / 2;
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.clearBeadCoin)) {
      b.blit(DIALOG_CONTENT_TEXTURES.clearBeadCoin, coinCxF - coinW / 2, rewardCyF - coinW / 2, coinW, coinW);
    } else {
      b.circle(coinCxF, rewardCyF, frameLen(geo, band.coinFallbackR), {
        stroke: GOLD_ACCENT,
        lineWidth: frameLen(geo, 2),
      });
      b.circle(coinCxF, rewardCyF, frameLen(geo, band.coinFallbackInnerR), { fill: AMBER_TAB_TOP });
    }
    b.text(textCxF, rewardCyF, rewardText, {
      fill: snap.clearCoinsCapped ? WOOD_CONTENT_TEXT : GOLD_ACCENT,
      font: rewardFont,
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 3) },
    });
  }

  // `[WXG-T-1360]` 渐进结算快捷钮（内容带底部净空左侧两枚；未开启零命令）。
  if (snap.clearSkinsShortcutVisible && layout.skinsShortcutRect !== undefined) {
    drawClearShortcutButton(b, geo, layout.skinsShortcutRect, '去装扮', snap.pressedButton === 'open-skins-shortcut');
  }
  if (snap.clearPostcardShareVisible && layout.postcardShareRect !== undefined) {
    drawClearShortcutButton(b, geo, layout.postcardShareRect, '寄明信片', snap.pressedButton === 'share-postcard');
  }

  // 特化钮（回放 / 2× 领豆）已于 `[WXG-T-1222 后续 · §20-1 收口]` 改由 kit 的
  // `drawDialogTemplate({ extraButtons })` 绘制（时序不变 = 内容腿之后、底钮行之前）。
}

/** `[WXG-T-1360]` 结算快捷钮木牌胶囊（与 `drawClearContent` 同域；纯绘制、零分配）。 */
function drawClearShortcutButton(
  b: RenderModelBuilder,
  geo: ModalFrameGeometry,
  rect: { readonly xMin: number; readonly yMin: number; readonly xMax: number; readonly yMax: number },
  label: string,
  pressed: boolean,
): void {
  const dy = pressed ? -3 : 0;
  const x = frameX(geo, rect.xMin);
  const y = frameY(geo, rect.yMin + dy);
  const w = frameLen(geo, rect.xMax - rect.xMin);
  const h = frameLen(geo, rect.yMax - rect.yMin);
  const r = h / 2;
  b.rect(x, y, w, h, { fill: AMBER_TAB_TOP, radius: r });
  b.rect(x, y, w, h, { stroke: GOLD_ACCENT, lineWidth: frameLen(geo, 2), radius: r });
  b.text(x + w / 2, y + h / 2, label, {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.cell),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -1), blur: frameLen(geo, 1) },
  });
}

/**
 * `[WXG-T-1291 · spec §3.5-6]` 最新落地星的 6 枚放射暖金星屑（仅在星弹跳进度
 * `(0,1)` 且非 `reduceMotion` 时调用；黄金角派生确定性布局，零 RNG、零分配）。
 */
function drawClearStarSparks(
  b: RenderModelBuilder,
  geo: ModalFrameGeometry,
  cx: number,
  cy: number,
  starSize: number,
  progress: number,
): void {
  const alpha = (1 - progress) * 0.95;
  if (alpha <= 0) return;
  const dist = starSize * (0.48 + 0.34 * progress);
  const sparkR = starSize * 0.11 * (1 - 0.5 * progress);
  for (let k = 0; k < CLEAR_STAR_SPARK_COUNT; k++) {
    const ang = (k * Math.PI * 2) / CLEAR_STAR_SPARK_COUNT + 0.35;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    starPointsInto(CLEAR_SPARK_POINTS, frameX(geo, sx), frameY(geo, sy), frameLen(geo, sparkR), 4, (ang * 180) / Math.PI);
    b.polygon(CLEAR_SPARK_POINTS, { fill: withAlpha(STAR_GOLD, alpha) });
  }
}
