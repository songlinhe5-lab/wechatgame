/**
 * WXG-T-1211 · 单色齐备 `pulse` 档可感知性单测（交接包 `production/specs/beads-color-cue-shine/` §6）。
 *
 * 六组判据（一一对应 spec §6 Scenario）：
 *   ① 时序不变式（通道 800 不动、400/400 重分配、无截尾无空转，K-052）；
 *   ② `colorWaveColDelayMs` 派生（含 `cols<2 ⇒ 0` 除零腿）；
 *   ③ `colorWavePulse` 快起慢落包络（端点 0、峰 p=0.25、极值点恰 1 ⇒ §3.8 ≤3Hz 零往复）；
 *   ④ 全色板感知门（K-083）：`design/art/specs/*.json` 去重 1,710 枚，阈值 ~~0.45~~→**0.27**
 *      （2026-12-08 中断点裁决 ①）下逐色 `Cr ≥ 3:1` 且 `|ΔL*| ≥ 12`，0 失败；
 *   ⑤ `cueInks` 五条构造点腿 + 越界兜底（K-144：阈值分流与越界兜底两条独立机制各配一例）；
 *   ⑥ 渲染腿（吸收原 `ui-render-model` 勘误腿）：峰值帧罩层 α == 0.42、环 `lineWidth` == 3、
 *      同帧非参与色格与静息帧**逐字节等长**（零串色）、通道归零后参与格零 cw 图元。
 *
 * ⛔ 本文件只加断言，不削弱任何既有用例。
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { RenderModelBuilder, type DrawCommand, type RectCommand } from '@wxgame/framework';
import {
  COLOR_WAVE_FLASH_MS,
  COLOR_WAVE_GLAZE_ALPHA,
  COLOR_WAVE_RING_ALPHA,
  COLOR_WAVE_RING_LINEWIDTH,
  COLOR_WAVE_SWEEP_MS,
  COLOR_WAVE_TRAVEL_MS,
  colorWaveColDelayMs,
} from '../src/config/tuning.js';
import { colorWavePulse } from '../src/view/scene-vfx.js';
import {
  CUE_INK_LIGHT_THRESHOLD,
  DEFAULT_PALETTE,
  DEMO_BEAD_INKS,
  FALLBACK_CUE_INK,
  PALETTES,
  TRAY_DOT_INK,
  beadDimInksFor,
  beadFadedInksFor,
  beadGrayInksFor,
  beadInksFor,
  contrastRatio,
  cueInkOf,
  endpointOf,
  mix,
  SOCKET_SHADE_MID_MIX,
  mixWith,
  relativeLuminance,
  withAlpha,
} from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import type { BeadsSnapshot } from '../src/game/state.js';

/** CIE L*（WCAG 同源 `relativeLuminance` 即 Y/Yn，D65 归一）。 */
const lStar = (hex: string): number => {
  const y = relativeLuminance(hex);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
};

describe('WXG-T-1211 单色齐备 pulse 档可感知性（时序 / 包络 / 宣告墨 / 渲染）', () => {
  it('① 时序不变式：SWEEP=800、TRAVEL=FLASH=400、TRAVEL+FLASH=SWEEP（无截尾无空转）', () => {
    expect(COLOR_WAVE_SWEEP_MS, '通道总长动了 ⇒ 禁软预选窗/让位门连坐（K-052）').toBe(800);
    expect(COLOR_WAVE_TRAVEL_MS).toBe(400);
    expect(COLOR_WAVE_FLASH_MS).toBe(400);
    expect(COLOR_WAVE_TRAVEL_MS + COLOR_WAVE_FLASH_MS).toBe(COLOR_WAVE_SWEEP_MS);
  });

  it('② colorWaveColDelayMs 派生：cols<2 ⇒ 0；cols=2/6/14/31 ⇒ 400/(cols−1)', () => {
    expect(colorWaveColDelayMs(0), 'cols=0 除零未防').toBe(0);
    expect(colorWaveColDelayMs(1), '单列无错峰').toBe(0);
    expect(colorWaveColDelayMs(2)).toBe(400);
    expect(colorWaveColDelayMs(6)).toBeCloseTo(400 / 5, 10);
    expect(colorWaveColDelayMs(14)).toBeCloseTo(400 / 13, 10);
    expect(colorWaveColDelayMs(31)).toBeCloseTo(400 / 30, 10);
  });

  it('③ colorWavePulse：端点 0、峰 p=0.25 取 1、(0,1) 内极值点恰 1、>0.5 时长占比 ≥ 0.45', () => {
    expect(colorWavePulse(0)).toBe(0);
    expect(colorWavePulse(1)).toBe(0);
    expect(colorWavePulse(-0.3), '负入参未夹 0').toBe(0);
    expect(colorWavePulse(1.4), '越上界入参未夹 0').toBe(0);
    expect(colorWavePulse(0.25), '峰位不在 p=0.25').toBe(1);
    // 离散扫 0..1 步长 0.001：一阶差分符号「+→−」翻转恰 1 次 ⇒ 单峰零往复。
    let flips = 0;
    let prev = 1;
    for (let p = 0.002; p < 1; p += 0.001) {
      const d = colorWavePulse(p) - colorWavePulse(p - 0.001);
      if (d <= 0 && prev > 0) flips++;
      if (d !== 0) prev = d;
    }
    expect(flips, '窗口内极值点 ≠ 1 ⇒ 往复破 §3.8 ≤3Hz 判例').toBe(1);
    let above = 0;
    let total = 0;
    for (let p = 0.001; p < 1; p += 0.001) {
      expect(colorWavePulse(p), '包络越界 (0,1]').toBeLessThanOrEqual(1);
      total++;
      if (colorWavePulse(p) > 0.5) above++;
    }
    expect(above / total, '半峰可读段占比 < 45% ⇒ “被看见的一下”不成立').toBeGreaterThanOrEqual(0.45);
  });

  it('④ 全色板感知门（K-083）：1,710 枚逐色 Cr≥3 ∧ ΔL*≥12（阈值 0.27，0 失败）', () => {
    expect(CUE_INK_LIGHT_THRESHOLD, '阈值未随 2026-12-08 裁决 ① 重锁').toBe(0.27);
    // 真源：`design/art/specs/*.json` 去重枚数须恰 1,710（与 palettes:check 同口径）。
    const jsonHexes = new Set<string>();
    const dir = new URL('../design/art/specs/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      let j: { palette?: unknown };
      try {
        j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { palette?: unknown };
      } catch {
        continue;
      }
      if (!Array.isArray(j.palette)) continue;
      for (const h of j.palette) {
        if (typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h)) jsonHexes.add(h.toUpperCase());
      }
    }
    expect(jsonHexes.size, '品牌色板去重枚数漂移（非 1,710 ⇒ 感知门基数变了）').toBe(1710);
    // 逐色双门：按 `palette.ts` 同源口径（`relativeLuminance` 分流 + `mix(base,−0.68)` =
    // `bakeEndpoints.shadeMid` 同式同舍入 + `mixWith(base, ink, GLAZE)` 峰值混合）。
    let lightSide = 0;
    let darkSide = 0;
    for (const hex of jsonHexes) {
      const light = relativeLuminance(hex) >= CUE_INK_LIGHT_THRESHOLD;
      const ink = light ? mix(hex, -SOCKET_SHADE_MID_MIX) : TRAY_DOT_INK;
      if (light) lightSide++; else darkSide++;
      const peak = mixWith(hex, ink, COLOR_WAVE_GLAZE_ALPHA);
      expect(Math.abs(lStar(peak) - lStar(hex)), `ΔL* < 12：${hex}`).toBeGreaterThanOrEqual(12);
      expect(contrastRatio(ink, hex), `Cr < 3:1：${hex}`).toBeGreaterThanOrEqual(3);
    }
    expect(lightSide + darkSide).toBe(1710);
    // 分流覆盖两档都有真实成员（防「阈值把全表扫进一侧」的假绿）。
    expect(lightSide).toBeGreaterThan(0);
    expect(darkSide).toBeGreaterThan(0);
    // 显式锚点：最亮 `#FFFFFF` 与 Demo 中调两色落 `shadeMid`（实构路 `cueInkOf`）；最暗色落暖白。
    expect(relativeLuminance('#FFFFFF')).toBeGreaterThanOrEqual(CUE_INK_LIGHT_THRESHOLD);
    const demoIdx = (hex: string): number =>
      DEMO_BEAD_INKS.hexes.findIndex((x) => x.toUpperCase() === hex) + 1;
    for (const hex of ['#F59B23', '#3FBF6B']) {
      const k = demoIdx(hex);
      expect(k, `demo 十色里没有 ${hex}`).toBeGreaterThan(0);
      expect(cueInkOf(DEMO_BEAD_INKS, k), `Demo 中调 ${hex} 未走 shadeMid`).toBe(
        endpointOf(DEMO_BEAD_INKS, k).shadeMid,
      );
    }
    const darkest = [...jsonHexes].reduce((a, b) => (relativeLuminance(b) < relativeLuminance(a) ? b : a));
    expect(relativeLuminance(darkest), '最暗色判定异常').toBeLessThan(CUE_INK_LIGHT_THRESHOLD);
    // 实构路抽验：注册表首个品牌整表走 `beadInksFor → cueInkOf`，与公式口径逐色等值。
    const slug0 = Object.keys(PALETTES)[0];
    const inks0 = beadInksFor(simpleTestLevel({ palette: slug0, paletteCodes: PALETTES[slug0].codes }));
    for (let i = 0; i < inks0.hexes.length; i++) {
      expect(cueInkOf(inks0, i + 1), `${slug0}#${i + 1} 实构 ≠ 公式`).toBe(
        relativeLuminance(inks0.hexes[i]) >= CUE_INK_LIGHT_THRESHOLD
          ? endpointOf(inks0, i + 1).shadeMid
          : TRAY_DOT_INK,
      );
    }
  });

  it('⑤ cueInks 五条构造点腿：长度对齐 + 越界（0 与 >length）落 FALLBACK_CUE_INK（K-144）', () => {
    const level = simpleTestLevel();
    const tables: ReadonlyArray<readonly [string, ReturnType<typeof beadInksFor>]> = [
      ['beadInksFor', beadInksFor(level)],
      ['beadGrayInksFor', beadGrayInksFor(level)],
      ['beadFadedInksFor', beadFadedInksFor(level)],
      ['beadDimInksFor', beadDimInksFor(level)],
      ['DEMO_BEAD_INKS', DEMO_BEAD_INKS],
    ];
    for (const [name, inks] of tables) {
      expect(inks.cueInks.length, `${name}：cueInks 与 hexes 不同长`).toBe(inks.hexes.length);
      expect(cueInkOf(inks, 0), `${name}：色号 0 未落兜底`).toBe(FALLBACK_CUE_INK);
      expect(cueInkOf(inks, inks.hexes.length + 1), `${name}：越上界未落兜底`).toBe(FALLBACK_CUE_INK);
    }
    expect(FALLBACK_CUE_INK).toBe(TRAY_DOT_INK);
  });

  it('⑥ 渲染腿：峰值帧罩层 α=0.42 ∧ 环线宽 3；邻色格逐字节零串色；归零后零 cw 图元', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.cue-shine-render',
    });
    h.game.setColorCueMode('pulse');
    const grid = h.game.grid;
    const lastRow = grid.rows - 1;
    for (let r = 0; r < grid.rows; r++) {
      for (const c of [0, 3, 1]) {
        if (r === lastRow && c === 0) continue;
        grid.fill(r, c);
      }
    }
    const cue1 = cueInkOf(DEMO_BEAD_INKS, 1);
    const cueRgbPrefix = withAlpha(cue1, 1).slice(0, withAlpha(cue1, 1).lastIndexOf(','));
    const renderSnap = (snap: BeadsSnapshot): readonly DrawCommand[] => {
      const builder = new RenderModelBuilder(750, 1334);
      builder.begin();
      buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
      return builder.end().commands;
    };
    const cellCenter = (snap: BeadsSnapshot, row: number, col: number) => ({
      cx: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col,
      cy: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row,
    });
    /** 帧命令里落在该格格心的图元（rect 取盒心、circle 取圆心；⛔ 快照是可变引用 ⇒ 当帧即用）。 */
    const atCell = (cmds: readonly DrawCommand[], snap: BeadsSnapshot, row: number, col: number): DrawCommand[] => {
      const { cx, cy } = cellCenter(snap, row, col);
      return cmds.filter((c) => {
        if (c.kind === 'rect') return Math.abs(c.x + c.w / 2 - cx) < 0.5 && Math.abs(c.y + c.h / 2 - cy) < 0.5;
        if (c.kind === 'circle') return Math.abs(c.x - cx) < 0.5 && Math.abs(c.y - cy) < 0.5;
        return false;
      });
    };
    const cellSig = (cmds: readonly DrawCommand[], snap: BeadsSnapshot, row: number, col: number): string =>
      JSON.stringify(atCell(cmds, snap, row, col));
    const ringAt = (cmds: readonly DrawCommand[], snap: BeadsSnapshot, row: number, col: number) =>
      atCell(cmds, snap, row, col).find(
        (c) => c.kind === 'rect' && c.stroke === cue1 && c.fill === undefined,
      ) as RectCommand | undefined;
    const washAt = (cmds: readonly DrawCommand[], snap: BeadsSnapshot, row: number, col: number) =>
      atCell(cmds, snap, row, col).find(
        (c) => c.kind === 'rect' && c.stroke === undefined && c.fill !== undefined && Math.abs(c.w - snap.gridPitch) < 0.01,
      ) as RectCommand | undefined;
    const slot = h.game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    h.game.selectTraySlot(slot);
    expect(h.game.tapGridCell(lastRow, 0)).toBe(true);
    // 静息对照帧（邻色格 (0,1) 色 2）：通道起播**之前**取。
    const rest01 = cellSig(renderSnap(h.game.snapshot), h.game.snapshot, 0, 1);

    let peakRing: RectCommand | undefined;
    let peakWash: RectCommand | undefined;
    let peakRingCount = 0;
    let peakWashCount = 0;
    let peakAlpha = 0;
    const steps = Math.ceil(COLOR_WAVE_SWEEP_MS / 20) + 4 + 12;
    for (let k = 0; k < steps; k++) {
      h.advance(0.02);
      const s = h.game.snapshot;
      const cmds = renderSnap(s);
      const ring = ringAt(cmds, s, 0, 0);
      const a = ring ? (ring.alpha ?? 1) : 0;
      if (a > peakAlpha) {
        peakAlpha = a;
        peakRing = ring;
        peakWash = washAt(cmds, s, 0, 0);
        peakRingCount = atCell(cmds, s, 0, 0).filter((c) => c.kind === 'rect' && c.stroke === cue1).length;
        peakWashCount = atCell(cmds, s, 0, 0).filter(
          (c) => c.kind === 'rect' && c.stroke === undefined && typeof c.fill === 'string' && c.fill.startsWith(cueRgbPrefix),
        ).length;
      }
      // 同帧邻色格（色 2，未齐 ⇒ 不参与）零串色：与静息帧逐字节等长。
      expect(cellSig(cmds, s, 0, 1), '邻色格在通道内被多画/改画 ⇒ 串色').toBe(rest01);
    }
    expect(peakRing, '全程未观测到 cw 环 ⇒ 亮度通道没接上').toBeTruthy();
    expect(peakAlpha, '峰值环 α 未达 COLOR_WAVE_RING_ALPHA ⇒ 包络/乘数对断了').toBe(COLOR_WAVE_RING_ALPHA);
    expect(peakRing?.lineWidth, `环线宽 ≠ ${COLOR_WAVE_RING_LINEWIDTH}`).toBe(COLOR_WAVE_RING_LINEWIDTH);
    expect(peakWash?.fill, '峰值帧罩层 α ≠ COLOR_WAVE_GLAZE_ALPHA 或墨不对源').toBe(
      withAlpha(cue1, COLOR_WAVE_GLAZE_ALPHA),
    );
    // 参与格 cw 图元条数：恰 1 rect（罩层）+ 1 ring（宣告环）——与旧口径逐格同条数（K-051）。
    expect(peakRingCount, '峰值帧宣告环 ≠ 1 枚').toBe(1);
    expect(peakWashCount, '峰值帧罩层 ≠ 1 枚').toBe(1);
    // 通道归零后参与格零 cw 图元（让位门吃掉几帧 ⇒ 排空到自清，封顶 60 帧防死循环）。
    for (let k = 0; k < 60 && h.game.snapshot.colorWaveProgress > 0; k++) h.advance(0.02);
    const end = h.game.snapshot;
    expect(end.colorWaveProgress, '通道不自清').toBe(0);
    const endCmds = renderSnap(end);
    expect(ringAt(endCmds, end, 0, 0), '归零后残留宣告环').toBeUndefined();
    expect(washAt(endCmds, end, 0, 0), '归零后残留罩层').toBeUndefined();
  });
});
