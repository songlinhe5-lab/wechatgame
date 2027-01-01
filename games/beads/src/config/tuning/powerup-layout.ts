import { trayTopY } from './board-tray.js';
import { POWERUP_BAND, POWERUP_CARD_GAP, POWERUP_CARD_H, POWERUP_CARD_W, POWERUP_LABEL_GAP, POWERUP_LABEL_H } from './visual.js';
import { DESIGN_H, DESIGN_W, liveVisibleXMaxVal, liveVisibleXMinVal } from './layout.js';
import { POWERUP_LOADOUT_SIZE, POWERUP_TYPES, type AllPowerupType } from './gameplay.js';

import type { PowerupType } from './gameplay.js';

/**
 * `[WXG-T-601]` 道具**框图** textureId（正本 = `design/art/final/assets/powerup/tiles/`，
 * 336² @4x ⇒ 设计尺度 84×84）。
 *
 * `[WXG-T-1019]` 用户裁定「拆分共背景（单源化）」：三件 336² tile 的外围 88px 环带**逐像素
 * 完全相同**、差异全部收敛在中央 (88,88,248,248) 道具区 ⇒ 拆为**公共背景件**（圆角木框 + 米底，
 * 中央道具区已填内面色）+ 三件 160² **道具件**；运行时背景 + 图标两段 blit。背景改稿只动一件。
 *
 * 与 {@link POWERUP_TYPES} 同键 ⇒ 逐型一一对应；宿主未导入/解不出时该 id 查不到
 * （`menuBitmapReady` 返 false）⇒ 视图走程序化单字徽章回退，不留空位。
 */
export const POWERUP_TILE_TEXTURES: Readonly<Record<PowerupType, string>> = {
  windowRestore: 'bitmap__powerup_restore_icon_window',
  randomRestore: 'bitmap__powerup_restore_icon_random',
  trayRestore: 'bitmap__powerup_restore_icon_tray',
};

/** `[WXG-T-1361 · B1=A]` 定格沙漏图标 textureId（`WXG-T-1354` 160² RGBA）。 */
export const POWERUP_HOURGLASS_TEXTURE = 'bitmap__powerup_hourglass';

/** `[WXG-T-1361]` 全 4 型道具图标查表（保留 {@link POWERUP_TILE_TEXTURES} 三键不动）。 */
export const ALL_POWERUP_TILE_TEXTURES: Readonly<Record<AllPowerupType, string>> = Object.freeze({
  ...POWERUP_TILE_TEXTURES,
  hourglass: POWERUP_HOURGLASS_TEXTURE,
});

/** `[WXG-T-1361]` 已退役 4 槽旧常量（保留导出保历史兼容；现役紧凑 3 槽见下方 `POWERUP_COMPACT_3_*`）。 */
export const POWERUP_4_CARD_W = 148;
export const POWERUP_4_CARD_GAP = 24;

/** `[2026-12-30 用户拍板 A]` 紧凑 3 槽排布：总宽 `3×132 + 2×18 = 432px`，左右下角各净露 `159px`。 */
export const POWERUP_COMPACT_3_CARD_W = 132;
export const POWERUP_COMPACT_3_CARD_GAP = 18;

/** `[WXG-T-1019]` 三件恢复 tile 共用的背景件 id（环带与三件逐像素同源，道具区已填内面色）。 */
export const POWERUP_RESTORE_BASE_TILE = 'bitmap__powerup_restore_base';

/**
 * `[WXG-T-1049]` 道具件相对背景框的绘制比 = 中央道具区 / 全图 = **160/336**。
 *
 * 背景件 336² = 木框 + 米底，中央 (88,88,248,248) 道具区已填内面色；道具件 160² 即该区原图
 * （自带同色米底、不透明范围铺满 0..152）⇒ 必须按本比内缩、居中绘制才能拼回「木框 + 米底 + 图案」。
 * ⛔ 与背景件同尺寸（= 1.0）会把木框整圈盖掉，屏幕上表现为「道具图标缺少背景框」（用户报障根因）。
 */
export const POWERUP_ICON_SCALE = 160 / 336;

/** One powerup card's rect (`x`/`bottom` = design-space bottom-left corner). */
export interface PowerupCardRect {
  readonly x: number;
  readonly bottom: number;
  readonly w: number;
  readonly h: number;
}

/**
 * 竖向整块的底基准 y：`[标签 28] + [间隔 4] + [卡 116]` 共 148，在带内**整体居中**
 * （带高 152 ⇒ 上下各余 2）。卡底 = 基准 + 标签 + 间隔，标签中心另见 `powerupLabelY()`。
 */
function powerupBlockBaseY(): number {
  const blockH = POWERUP_LABEL_H + POWERUP_LABEL_GAP + POWERUP_CARD_H;
  const bandH = POWERUP_BAND.yMax - POWERUP_BAND.yMin;
  return POWERUP_BAND.yMin + (bandH - blockH) / 2;
}

/** 标签中心 y（§1.4「卡下方标签」，落在卡外、带内）。 */
export function powerupLabelY(): number {
  return powerupBlockBaseY() + POWERUP_LABEL_H / 2;
}

/**
 * The powerup card rects — the single geometry source shared by
 * `view/play-page.ts` (draw) and the S2 tap router (hit test), so a drawn card
 * can never disagree with where taps land. Cards sit **above** the label row.
 *
 * `compactLoadout === false` (default): 既有宽 3 槽 `176/60`（逐位不变，保 `ui-golden` 15/15）。
 * `compactLoadout === true`: 紧凑居中 3 槽 `132/18`（总宽 `432px`，左右下角各露 `159px`）。
 */
export function powerupCardRects(compactLoadout = false): PowerupCardRect[] {
  const count = compactLoadout ? POWERUP_LOADOUT_SIZE : POWERUP_TYPES.length;
  const w = compactLoadout ? POWERUP_COMPACT_3_CARD_W : POWERUP_CARD_W;
  const gap = compactLoadout ? POWERUP_COMPACT_3_CARD_GAP : POWERUP_CARD_GAP;
  const totalW = w * count + gap * (count - 1);
  const startX = (DESIGN_W - totalW) / 2;
  const bottom = powerupBlockBaseY() + POWERUP_LABEL_H + POWERUP_LABEL_GAP;
  const rects: PowerupCardRect[] = [];
  for (let i = 0; i < count; i++) {
    rects.push({
      x: startX + i * (w + gap),
      bottom,
      w,
      h: POWERUP_CARD_H,
    });
  }
  return rects;
}

/** 道具瞄准顶部「点击棋盘 / 点此取消」横幅单一几何源（渲染与命中共用）。 */
export function aimCancelBannerRect(hudDy = 0): { x: number; bottom: number; w: number; h: number } {
  const w = 440;
  const h = 58;
  return {
    x: (DESIGN_W - w) / 2,
    bottom: DESIGN_H + hudDy - 246,
    w,
    h,
  };
}

/** 道具瞄准选框/筛圈确认胶囊单一几何源（渲染与命中共用；优先置框上方，顶近横幅则翻转到下方）。 */
export function aimConfirmCapsuleRect(
  box: { readonly x0: number; readonly x1: number; readonly yBot: number; readonly yTop: number },
  hudDy = 0,
  minY = 402,
): { x: number; bottom: number; w: number; h: number } {
  const w = 196;
  const h = 56;
  const xMin = liveVisibleXMinVal() + 16;
  const xMax = liveVisibleXMaxVal() - 16 - w;
  const cx = (box.x0 + box.x1 - w) * 0.5;
  const x = Math.max(xMin, Math.min(xMax, cx));
  const maxTop = aimCancelBannerRect(hudDy).bottom - h - 10;
  const above = box.yTop + 14;
  const below = box.yBot - h - 14;
  const rawBottom = above <= maxTop ? above : below;
  const bottom = Math.max(minY + 12, Math.min(maxTop, rawBottom));
  return { x, bottom, w, h };
}

/** 挑色盘（`randomRestore`）底部色板选色条 + 独立确认胶囊单一几何源（渲染与命中共用）。 */
export interface SieveDockLayout {
  readonly dockRect: { readonly x: number; readonly bottom: number; readonly w: number; readonly h: number };
  readonly swatchDockRect: { readonly x: number; readonly bottom: number; readonly w: number; readonly h: number };
  readonly confirmRect: { readonly x: number; readonly bottom: number; readonly w: number; readonly h: number };
  readonly swatches: readonly { readonly cx: number; readonly cy: number; readonly r: number; readonly idx: number }[];
}

export const SIEVE_MAX_VISIBLE_SWATCHES = 8;

export function sieveDockLayout(swatchCount: number, trayRows: number, _hudDy = 0): SieveDockLayout {
  const visCount = Math.max(0, Math.min(SIEVE_MAX_VISIBLE_SWATCHES, swatchCount));
  const xMin = liveVisibleXMinVal() + 16;
  const xMax = liveVisibleXMaxVal() - 16;
  const dockH = 78;
  const insetX = 14;
  const insetY = 10;
  const dividerGap = 16;
  const bottom = trayTopY(trayRows) + 10;
  const totalW = Math.max(340, xMax - xMin);
  const innerH = dockH - insetY * 2;
  const confirmW = Math.min(220, Math.max(186, Math.floor((totalW - insetX * 2) * 0.32)));
  const swatchDockW = Math.max(120, totalW - insetX * 2 - confirmW - dividerGap);
  const swatchDockRect = { x: xMin + insetX, bottom: bottom + insetY, w: swatchDockW, h: innerH };
  const confirmRect = {
    x: xMax - insetX - confirmW,
    bottom: bottom + insetY,
    w: confirmW,
    h: innerH,
  };
  const swatches: { cx: number; cy: number; r: number; idx: number }[] = [];
  if (visCount > 0) {
    const innerPad = 14;
    const availW = Math.max(44, swatchDockW - innerPad * 2);
    const step = visCount === 1 ? 0 : Math.min(54, (availW - 44) / Math.max(1, visCount - 1));
    const r = Math.min(22, Math.max(18, visCount > 1 ? Math.floor((step - 6) * 0.5) : 21));
    const span = step * Math.max(0, visCount - 1);
    const startX = swatchDockRect.x + swatchDockW * 0.5 - span * 0.5;
    const cy = bottom + dockH * 0.5;
    for (let i = 0; i < visCount; i++) {
      swatches.push({ cx: startX + i * step, cy, r, idx: i });
    }
  }
  return {
    dockRect: { x: xMin, bottom, w: totalW, h: dockH },
    swatchDockRect,
    confirmRect,
    swatches,
  };
}

/** 扫豆刷（`trayRestore`）托盘上方独立确认胶囊单一几何源（渲染与命中共用）。 */
export function trayConfirmCapsuleRect(
  trayRows: number,
  hudDy = 0,
): { readonly x: number; readonly bottom: number; readonly w: number; readonly h: number } {
  const w = 236;
  const h = 58;
  const xMin = liveVisibleXMinVal() + 16;
  const xMax = liveVisibleXMaxVal() - 16 - w;
  const x = Math.max(xMin, Math.min(xMax, (DESIGN_W - w) * 0.5));
  const maxTop = aimCancelBannerRect(hudDy).bottom - h - 10;
  const bottom = Math.min(maxTop, trayTopY(trayRows) + 12);
  return { x, bottom, w, h };
}
