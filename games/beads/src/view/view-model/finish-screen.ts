/**
 * Beads view-model — 通关画面 + 结算彩带（`#region finish-screen` / `#region confetti`）。
 * Wave C3-R2 · `WXG-T-1395` pure-refactor：从 `view-model.ts` 原样迁入，行为/几何/命令流零变化。
 * 依赖红线：⛔ 不反向引用宿主 view-model；⛔ 不引用 dialog shell；⛔ 零裸 hex；⛔ 零同级互引。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { dialogShiftY } from '../../config/tuning/layout.js';
import { FINISH_CONTENT_BAND, FINISH_STAR_SIZE } from '../../config/tuning/menu-clear.js';
import { CONFETTI_COUNT, CONFETTI_NOFLY_YMAX, CONFETTI_NOFLY_YMIN } from '../../config/tuning/motion-hint.js';

import type { BeadsSnapshot } from '../../game/state.js';
import {
  FINISH_MAX_STARS_PER_LEVEL,
  FINISH_PANEL_TITLE,
  FINISH_PANEL_TITLE_CHAPTER,
  finishPanelLabel,
  finishPanelLayout,
  finishTotalStarsText,
} from '../../systems/finish-panel.js';
import { CONFETTI_COLORS, STAR_GOLD, withAlpha, type BeadsPalette } from '../palette.js';
import { confettiFrame, confettiIsForeground, confettiQuad, type ConfettiBeadState } from '../scene-vfx.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import {
  computeDialogLayout,
  drawDialogTemplate,
  type DialogBox,
  type MutableDialogButtonSpec,
} from '../dialog-template.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../wood-controls.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { UI_FONT } from '../ui-theme.js';
import { starPointsInto } from '../shape-utils.js';

// ───────────────────────────── G6 结算彩带（assets-spec §1.6.6 · WXG-T-153）

/** 逐帧复用的标量态槽（只被同步读取，命令不持本对象 ⇒ 热路径零分配）。 */
const CONFETTI_SCRATCH: ConfettiBeadState = { x: 0, y: 0, theta: 0, alpha: 0 };

/**
 * 【WXG-T-1416 · E3】单枚彩带复用槽（`polygon()` 建令即拷贝 ⇒ 值语义），消除 44 次 `.subarray()`。
 */
const CONFETTI_QUAD = new Float32Array(8);

/** 逐关星复用顶点槽（`number[]` 保 double 精度，与 `starPoints` 逐位同值）。 */
const FINISH_STAR_PTS: number[] = new Array(10).fill(0);

/** G6 `vfx_confetti`：结算面板入场期 44 枚程序化彩带（零 RNG，idx 派生）。MAIN 在
 * `drawClearPanel` 前、FG 在后；FG 枚入禁飞带跳过绘制；D1（`reduceMotion`）整条关停。 */
export function drawConfetti(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  foreground: boolean,
): void {
  const p = snap.confettiProgress;
  if (p <= 0 || snap.reduceMotion) return;
  // 禁飞带与面板同源：循环外算一次（⛔ 逐枚取）。
  const shift = dialogShiftY();
  for (let idx = 0; idx < CONFETTI_COUNT; idx++) {
    if (confettiIsForeground(idx) !== foreground) continue;
    const f = confettiFrame(idx, p, CONFETTI_SCRATCH, builder.height);
    // 禁飞带：不是淡出，是不画（可读性硬约束，accessibility C1）。
    if (foreground && f.y >= CONFETTI_NOFLY_YMIN + shift && f.y <= CONFETTI_NOFLY_YMAX + shift) continue;
    if (f.alpha <= 0) continue;
    confettiQuad(f.x, f.y, f.theta, CONFETTI_QUAD, 0);
    builder.polygon(CONFETTI_QUAD, {
      fill: withAlpha(CONFETTI_COLORS[idx % CONFETTI_COLORS.length]!, f.alpha),
    }, 8);
  }
}

// ──────────────────────────────────────────── S7 finish screen (ux-spec §3.6)

/** 通关底双钮复用写槽（与命中同源 `dlg.buttons[0..1]`：主钮 = 门票档 / 次 = share·`confirm` 金面）。 */
const FINISH_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _finishSnap: BeadsSnapshot | null = null;
let _finishPalette: BeadsPalette | null = null;
let _finishLayout: ReturnType<typeof finishPanelLayout> | null = null;
let _finishLevelCount = 0;

// ── 暖木色别名（单源 = wood-palette；模块级预派生 ⇒ 热路径零分配）。
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const WALNUT_ROW_ALT = WOOD_CONTROL_INK.walnutRowAlt;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;
// T-Fix-03：月桂内盘 / 未得星填充预派生（模块级 ⇒ 热路径零分配；派生值恒等 ⇒ 命令流字符串不变、金样零漂移）。
const LAUREL_INNER_FILL = withAlpha(AMBER_TAB_TOP, 0.35);
const UNEARNED_STAR_FILL = withAlpha(WALNUT_INSET_BORDER, 0.45);
/** `[WXG-T-1323]` 月桂环带下副题「本章荣耀总览」柔和墨：`warmCreamSub` 80%（模块级预派生）。 */
const FINISH_SUB_INK = withAlpha(WARM_CREAM_SUB, 0.8);

/** 通关内容腿（`T-Fix-02`：经槽位转发既有 `drawFinishContent`）。 */
function drawFinishContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  drawFinishContent(b, _finishSnap as BeadsSnapshot, _finishPalette as BeadsPalette, _finishLayout as ReturnType<typeof finishPanelLayout>, _finishLevelCount, geo);
}

/**
 * 通关画面（FINISH）：模版 tall 木牌 + 星级总览 + 底三钮；几何取自 `finishPanelLayout()`
 * （与命中测试同源），入场节奏取自快照。`[WXG-T-1222]` 包 3：整版切
 * `drawDialogTemplate('tall', 3, false)`，内容腿全过 `frame*`，`clipContent: true`。
 */
export function drawFinishPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.finishPanelVisible) return;
  const levelCount = snap.finishStars.length;
  if (levelCount === 0) return;
  const layout = finishPanelLayout(levelCount, snap.finishFirstLevel, snap.finishNextArcOpen);
  // `[WXG-T-1321]` 主钮 id 随门票档（`layout.buttons` 单源）—— 绘制与命中同参（§20-4）。
  for (let i = 0; i < FINISH_BTN_BUF.length && i < layout.buttons.length; i += 1) {
    const id = layout.buttons[i]!.id;
    FINISH_BTN_BUF[i]!.label = finishPanelLabel(id);
    FINISH_BTN_BUF[i]!.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _finishSnap = snap;
  _finishPalette = palette;
  _finishLayout = layout;
  _finishLevelCount = levelCount;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('tall', 2, true),
    {
      // 标题按范围分档（`[WXG-T-923]`）：全部开放内容通关 =「全部通关」；其余章末 =「本章通关」。
      titleKey: snap.finishAllClear ? 'finishAll' : 'finishChapter',
      title: snap.finishAllClear ? FINISH_PANEL_TITLE : FINISH_PANEL_TITLE_CHAPTER,
      closePressed: snap.pressedButton === 'close',
      contentFrame: false,
      clipContent: true,
      modalState: snap.finishPanelModalState,
      progress: snap.finishPanelProgress,
      reduceMotion: snap.reduceMotion,
      buttons: FINISH_BTN_BUF,
    },
    drawFinishContentLeg,
  );
}

/** 通关面板内容腿（模版回调，全 `frame*` 换算）：荣誉月桂环带 / 环心总星行 / 交替暖胡桃木总览 / 暗木作品陈列架。 */
function drawFinishContent(
  b: RenderModelBuilder,
  snap: BeadsSnapshot,
  _palette: BeadsPalette,
  layout: ReturnType<typeof finishPanelLayout>,
  levelCount: number,
  geo: ModalFrameGeometry,
): void {
  const band = FINISH_CONTENT_BAND;
  const content = computeDialogLayout('tall', 2, true).content;
  const top = content.y + content.h;
  const cx = frameX(geo, content.x + content.w / 2);

  // 顶部荣誉金月桂环带（spec §3.2-3；K-253 双腿）：位图腿 `finishLaurel`，缺图腿程序化环标。
  const laurelCyF = frameY(geo, top - band.laurelCenterFromTop);
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.finishLaurel)) {
    b.blit(
      DIALOG_CONTENT_TEXTURES.finishLaurel,
      cx - frameLen(geo, band.laurelW) / 2,
      laurelCyF - frameLen(geo, band.laurelH) / 2,
      frameLen(geo, band.laurelW),
      frameLen(geo, band.laurelH),
    );
  } else {
    b.circle(cx, laurelCyF, frameLen(geo, band.laurelFallbackR), {
      stroke: GOLD_ACCENT,
      lineWidth: frameLen(geo, 3),
    });
    b.circle(cx, laurelCyF, frameLen(geo, band.laurelFallbackInnerR), {
      fill: LAUREL_INNER_FILL,
    });
  }

  // 环心总星行（`[WXG-T-1320]` 紧凑式 + 20 档）+ 环带下轻字「本章荣耀总览」（`[WXG-T-1323]`）。
  const total = snap.finishStars.reduce((a, c) => a + c, 0);
  b.text(cx, laurelCyF, finishTotalStarsText(total, levelCount * FINISH_MAX_STARS_PER_LEVEL), {
    fill: GOLD_ACCENT,
    font: frameFont(geo, UI_FONT.finishRing),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
  b.text(cx, frameY(geo, top - band.laurelSubFromTop), '本章荣耀总览', {
    fill: FINISH_SUB_INK,
    font: frameFont(geo, UI_FONT.finishLaurelSub),
    align: 'center',
    baseline: 'middle',
  });

  // 星级总览：深浅交替暖胡桃木圆角条；行三区 = 小关名 + 得星 + 得分列；
  // 逐关入场（`finishRowsShown`）与弹跳缩放保留；D1 减弱动效 → 静态高亮。
  const rowLeft = content.x + (content.w - band.rowW) / 2;
  for (let i = 0; i < snap.finishRowsShown && i < layout.rows.length; i++) {
    const row = layout.rows[i]!;
    const scale = i === snap.finishRowsShown - 1 && !snap.reduceMotion ? snap.finishRowPopScale : 1;
    if (scale <= 0) continue;
    b.rect(frameX(geo, rowLeft), frameY(geo, row.y - band.rowH / 2), frameLen(geo, band.rowW), frameLen(geo, band.rowH), {
      fill: i % 2 === 0 ? WALNUT_INSET : WALNUT_ROW_ALT,
      stroke: WALNUT_INSET_BORDER,
      lineWidth: frameLen(geo, 1),
      radius: frameLen(geo, 10),
    });
    const levelName = snap.finishLevels[row.level - 1]?.name || `第 ${row.level} 关`;
    b.text(frameX(geo, row.labelX), frameY(geo, row.y), levelName, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.levelCellName),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    const stars = snap.finishStars[i] ?? 0;
    const r = (FINISH_STAR_SIZE / 2) * 0.92 * scale;
    for (let k = 0; k < 3; k++) {
      b.polygon(starPointsInto(FINISH_STAR_PTS, frameX(geo, row.starX[k]!), frameY(geo, row.y), frameLen(geo, r), 5, 90), {
        fill: k < stars ? STAR_GOLD : UNEARNED_STAR_FILL,
      });
    }
    const score = snap.finishScores[i] ?? 0;
    b.text(frameX(geo, row.scoreX), frameY(geo, row.y), score > 0 ? `${score} 分` : '—', {
      fill: WARM_CREAM_SUB,
      font: frameFont(geo, UI_FONT.finishRowScore),
      align: 'right',
      baseline: 'middle',
    });
  }

  // 底部 9 小关缩略图陈列架已取消（2026-12-11 用户裁定，同步 Figma P07 · 704:438）。
}
