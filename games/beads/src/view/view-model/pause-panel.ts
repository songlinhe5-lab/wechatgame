/**
 * Beads view-model — 暂停面板（`#region pause-panel`）。
 *
 * Wave C3-R2 · `WXG-T-1395` pure-refactor：从 `view-model.ts` 原样迁入，
 * 行为、几何、渲染命令流零变化。
 * 依赖红线：⛔ 不反向引用宿主 view-model；⛔ 不引用 dialog shell；
 * ⛔ 零裸 hex（暖木色经 `WOOD_CONTROL_INK` 取）；⛔ 不与同级子模块互引。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { PAUSE_BTN } from '../../config/tuning/menu-clear.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { pausePanelLayout, type PanelButton } from '../../systems/pause-panel.js';
import { mixWith, type BeadsPalette } from '../palette.js';
import {
  computeDialogLayout,
  drawDialogTemplate,
  type DialogBox,
  type MutableDialogButtonSpec,
} from '../dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import { TEXT_SHADOW_DARK, estimateLabelWidth } from '../wood-controls.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { UI_FONT, pressOffset } from '../ui-theme.js';
import { apprenticePauseAbilitySummary } from '../locate-vfx.js';

// ───────────────────────────────────────────────── S9 pause panel (ux-spec §3.3)

/** 按下态绘制 y 偏移（算法在 `ui-theme::pressOffset`，本包装只取快照字段）。 */
function pressDy(snap: BeadsSnapshot, id: string): number {
  return pressOffset(snap.pressedButton === id, snap.reduceMotion);
}

/** Panel button copy — v1.8 三钮（设置项已全部迁菜单 `settings` 弹窗） + EP15-S2 托管行. */
function panelLabel(id: PanelButton['id'], snap: BeadsSnapshot): string {
  switch (id) {
    case 'resume':
      return '继续';
    case 'restart':
      // [WXG-T-1189] 禅意暂停面板文案适配（Q3=A）。
      // [WXG-T-1190] 每日暂停面板 ⇒「重玩今日」（免体力 retry 同关）。
      return snap.mode === 'zen'
        ? '重新开始'
        : snap.mode === 'sprint'
          ? '重新冲刺'
          : snap.mode === 'daily'
            ? '重玩今日'
            : '重玩本关';
    case 'go-menu':
      return snap.mode === 'zen' ? '回展厅' : '回主菜单';
    case 'toggle-assist':
      // `[WXG-T-1170]` 用户裁定「照稿面文案，行为不动」：主行 = 稿「托管」，开/关读数退役
      //（副行「看广告启动 · 每日3次 · 保证1星」为静态稿文案；点击仍走 toggle-assist）。
      return '托管';
    default:
      return '';
  }
}

/**
 * 暂停底双钮（模版钮行）的复用写槽（热路径零分配）。
 *
 * `[WXG-T-1222 后续 · 档位成对]` 用户 2026-12-10 令按**语义序**成对（同冲刺结算 `SPRINT_BTN_BUF`
 * 口径）：`[0]` 重玩本关 = `confirm` 金面（继续这局的主动作），`[1]` 回主菜单 = `cancel` 浅面。
 */
const PAUSE_ROW_BTNS: MutableDialogButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 底双钮 id 序（与 `PAUSE_ROW_BTNS` 槽位一一对应）。 */
const PAUSE_ROW_IDS: readonly PanelButton['id'][] = ['restart', 'go-menu'];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _pauseSnap: BeadsSnapshot | null = null;
let _pausePalette: BeadsPalette | null = null;
let _pauseLayout: ReturnType<typeof pausePanelLayout> | null = null;

/**
 * `[WXG-T-1170]` Figma「暂停对话框」`644:71` **位图全还原**（用户裁定 A + 「托管照稿文案、行为不动」）。
 * `[WXG-T-1222]` 包 3：整版切 `drawDialogTemplate('tall', 2 钮, showClose:true)`；遮罩由路由
 * `dialogPhaseRoute('pause')` 的平级前置 `pause:scrim` 容器注入（本容器零内联遮罩）。
 */
export function drawPausePanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.panelVisible) return;
  const layout = pausePanelLayout(snap.mode, snap.assistAdUsable);
  // 模版底双钮（`restart` / `go-menu`，与命中同源 `dlg.buttons[0..1]`）。
  for (let i = 0; i < 2; i += 1) {
    const b = PAUSE_ROW_BTNS[i]!;
    const id = PAUSE_ROW_IDS[i]!;
    b.label = panelLabel(id, snap);
    b.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _pauseSnap = snap;
  _pausePalette = palette;
  _pauseLayout = layout;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('medium', 2, false),
    {
      titleKey: 'pause',
      title: '暂停',
      closePressed: false,
      buttons: PAUSE_ROW_BTNS,
      contentFrame: false,
      clipContent: true,
      modalState: snap.panelModalState,
      progress: snap.panelProgress,
      reduceMotion: snap.reduceMotion,
    },
    drawPauseContentLeg,
  );
}

/** 暂停内容腿：`layout.buttons[0..1]` = resume / toggle-assist（方案 A：`[WXG-T-1248]` 456×112 ×2）。 */
function drawPauseContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  const snap = _pauseSnap as BeadsSnapshot;
  const palette = _pausePalette as BeadsPalette;
  const layout = _pauseLayout as ReturnType<typeof pausePanelLayout>;
  // 内容腿：`layout.buttons[0..1]` = resume / toggle-assist（方案 A 456×112 ×2，与底双钮同宽）。
  for (let i = 0; i < layout.buttons.length; i += 1) {
    const button = layout.buttons[i]!;
    if (button.id !== 'resume' && button.id !== 'toggle-assist') continue;
    const bw = frameLen(geo, button.rect.xMax - button.rect.xMin);
    const bh = frameLen(geo, button.rect.yMax - button.rect.yMin);
    const bx = frameX(geo, button.rect.xMin);
    const by = frameY(geo, button.rect.yMin) + pressDy(snap, button.id);
    const label = panelLabel(button.id, snap);
    if (button.id === 'resume') {
      drawPauseResumePill(b, bx, by, bw, bh, label, geo, palette);
    } else {
      // 方案 A 托管钮：位图腿 = `pauseAssistBg`（456×112；余 0 且未托管 α0.55 弱化）；
      // 缺图腿 = 奶油枫木金边药丸（`WOOD_CONTROL_INK.linenBg` + `amberTabBorder` 2.5px）。
      const tex = DIALOG_CONTENT_TEXTURES.pauseAssistBg;
      const dim = (!snap.assistAdUsable || snap.assistAdsLeft <= 0) && snap.assist !== 'bot';
      if (menuBitmapReady(tex)) {
        b.blit(tex, bx, by, bw, bh, dim ? { alpha: 0.55 } : undefined);
      } else {
        b.rect(bx, by, bw, bh, {
          fill: WOOD_CONTROL_INK.linenBg,
          stroke: WOOD_CONTROL_INK.amberTabBorder,
          lineWidth: frameLen(geo, 2.5), // K-186：线宽过 frame 同轴（T-Fix-02）
          radius: bh / 2,
        });
        if (dim) b.rect(bx, by, bw, bh, { fill: palette.clearMenuInk, alpha: 0.45, radius: bh / 2 });
      }
      // 左放统一 `ui_icon_ad` 60×60（`x = bx + 44`；缺图腿程序化暖木胶片播放小标）。
      const iconSize = frameLen(geo, PAUSE_ASSIST_ICON_SIZE);
      const iconX = bx + frameLen(geo, PAUSE_ASSIST_ICON_X);
      const iconCy = by + bh / 2;
      const adTex = DIALOG_CONTENT_TEXTURES.adIcon;
      if (menuBitmapReady(adTex)) {
        b.blit(adTex, iconX, iconCy - iconSize / 2, iconSize, iconSize);
      } else {
        const r = frameLen(geo, PAUSE_ASSIST_ICON_SIZE / 2 - 6);
        b.circle(iconX + iconSize / 2, iconCy, r, {
          fill: palette.slot,
          stroke: palette.slotBorder,
          lineWidth: frameLen(geo, 2),
        });
        // 缺图腿：播放三角以圆心光学居中（视觉中线 = x + 0.425w，`T-Fix-02` 修 7.8px 左偏）。
        drawPausePlayTriangle(b, iconX + iconSize / 2 - r * 0.425, iconCy, r, r, palette.clearMenuInk);
      }
      // 右侧两行左对齐（`x = bx + 118`）：主行恒「托管」（守 pause-settings 断言），
      // 副行 = `pauseAssistSubLabel` 三态动态文案。
      const textX = bx + frameLen(geo, PAUSE_ASSIST_TEXT_X);
      b.text(textX, by + bh - frameLen(geo, PAUSE_BTN.assist.titleCyDown), label, {
        fill: palette.clearMenuInk,
        font: frameFont(geo, UI_FONT.pauseAssist),
        align: 'left',
        baseline: 'middle',
      });
      b.text(textX, by + bh - frameLen(geo, PAUSE_BTN.assist.subCyDown), !snap.assistAdUsable && snap.assist !== 'bot' ? '暂未开放' : pauseAssistSubLabel(snap.assist, snap.assistAdsLeft), {
        fill: palette.pauseAssistSubInk,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'left',
        baseline: 'middle',
      });
    }
  }
  // `[WXG-T-1359 · spec §2.4/§3.2]` 学徒阶生效能力摘要：暂停木牌底部净区一行细字（rank 0 ⇒ 零图元）。
  const ability = apprenticePauseAbilitySummary(snap.apprenticeRank);
  if (ability !== '') {
    b.text(_content.x + _content.w / 2, _content.y + frameLen(geo, 11), ability, {
      fill: palette.pauseAssistSubInk,
      font: frameFont(geo, UI_FONT.plateSub),
      align: 'center',
      baseline: 'middle',
    });
  }
}

// ─────────────────────────────────────── P01 方案 A 专用件（[WXG-T-1248]，spec §3.3）

/**
 * `[WXG-T-1344]` 暂停「继续」主钮单源（游戏暂停面板与回放页模拟暂停面板共用）：
 * 位图腿 = `pauseResumeBg`（456×112），缺图腿 = 暖琥珀药丸；播放标（36×44）+ 文案整组居中。
 */
export function drawPauseResumePill(
  b: RenderModelBuilder,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  label: string,
  geo: ModalFrameGeometry,
  palette: BeadsPalette,
): void {
  const bgTex = DIALOG_CONTENT_TEXTURES.pauseResumeBg;
  if (menuBitmapReady(bgTex)) {
    b.blit(bgTex, bx, by, bw, bh);
  } else {
    drawPausePillFallback(
      b, bx, by, bw, bh,
      WOOD_CONTROL_INK.confirmHiStroke, frameLen(geo, 2.5), // K-186：线宽过 frame 同轴（T-Fix-02）
    );
  }
  const font = frameFont(geo, UI_FONT.pauseResume);
  const iconW = frameLen(geo, PAUSE_PLAY_ICON_W);
  const iconH = frameLen(geo, PAUSE_PLAY_ICON_H);
  const labelW = estimateLabelWidth(label, font);
  const iconX = bx + (bw - frameLen(geo, PAUSE_PLAY_ICON_W + PAUSE_PLAY_ICON_GAP) - labelW) / 2;
  const cy = by + bh / 2;
  const playTex = DIALOG_CONTENT_TEXTURES.pausePlayIcon;
  if (menuBitmapReady(playTex)) {
    b.blit(playTex, iconX, cy - iconH / 2, iconW, iconH);
  } else {
    drawPausePlayTriangle(b, iconX, cy, iconW, iconH, palette.clearTextInk);
  }
  b.text(iconX + iconW + frameLen(geo, PAUSE_PLAY_ICON_GAP) + labelW / 2, cy, label, {
    fill: palette.clearTextInk,
    font,
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
}

/** P01 继续主钮播放标设计尺寸（@1x 36×44）与图文缝（spec §3.3 拍板档）。 */
const PAUSE_PLAY_ICON_W = 36;
const PAUSE_PLAY_ICON_H = 44;
const PAUSE_PLAY_ICON_GAP = 14;
/** P01 托管钮左标（统一 `ui_icon_ad`）60×60 与双行文本左锚（`T-Fix-03`：icon +34 / text +104）。 */
const PAUSE_ASSIST_ICON_SIZE = 60;
const PAUSE_ASSIST_ICON_X = 34;
const PAUSE_ASSIST_TEXT_X = 104;

/**
 * `[WXG-T-1248]` 托管按钮副文案单源（spec §3.3 三态；纯函数）。
 * 主行恒 = `panelLabel('toggle-assist')` =「托管」（状态只进副行，守 `pause-settings` 既有断言）。
 */
export function pauseAssistSubLabel(assist: 'off' | 'bot', assistAdsLeft: number): string {
  if (assist === 'bot') return '托管运行中 · 点击关闭托管';
  return assistAdsLeft > 0
    ? `看广告启动托管，今日还有 ${assistAdsLeft} 次`
    : '今日托管次数已用完';
}

/** 暖琥珀 12 阶渐变色带（`amberTabTop→amberTabBot` 模块级预计算 ⇒ 热路径零分配）。 */
const PAUSE_RESUME_GRAD_STOPS: readonly string[] = (() => {
  const stops: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    stops.push(mixWith(WOOD_CONTROL_INK.amberTabTop, WOOD_CONTROL_INK.amberTabBot, (i + 0.5) / 12));
  }
  return stops;
})();

/**
 * P01 缺图腿：圆角药丸 + 纵向平滑渐变（12 带按 y-up「上亮下暗」排布 + 圆角侧向内收；
 * 色带模块级预计算 ⇒ 热路径零分配）。绘制序 = 填充底 → 12 渐变带 → **最后**叠纯描边。
 */
function drawPausePillFallback(
  b: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
  lineWidth: number,
): void {
  const r = h / 2;
  b.rect(x, y, w, h, { fill: WOOD_CONTROL_INK.amberTabTop, radius: r });
  const steps = PAUSE_RESUME_GRAD_STOPS.length;
  const stripH = h / steps;
  for (let i = 0; i < steps; i += 1) {
    const stripY = y + h - (i + 1) * stripH;
    const midY = stripY + stripH * 0.5;
    const dy = Math.min(midY - y, y + h - midY);
    let dx = 0;
    if (dy < r) {
      const cd = r - dy;
      dx = Math.max(0, r - Math.sqrt(Math.max(0, r * r - cd * cd)));
    }
    const sw = w - 2 * dx;
    if (sw > 0) b.rect(x + dx, stripY, sw, stripH + 0.6, { fill: PAUSE_RESUME_GRAD_STOPS[i]! });
  }
  b.rect(x, y, w, h, { stroke: strokeColor, lineWidth, radius: r });
}

/** P01 缺图腿：程序化播放三角（`polygon3` 零分配； ivory/墨色由调用方传 token）。 */
function drawPausePlayTriangle(
  b: RenderModelBuilder,
  x: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
): void {
  const x0 = x;
  const x1 = x + w * 0.85;
  const yTop = cy + h / 2;
  const yBot = cy - h / 2;
  b.polygon3(x0, yBot, x0, yTop, x1, cy, { fill });
}
