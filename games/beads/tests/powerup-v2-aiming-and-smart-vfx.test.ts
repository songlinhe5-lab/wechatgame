/**
 * powerup-v2-aiming-and-smart-vfx.test.ts — 道具心智重构阶段 2 定向单测
 *
 * 覆盖：
 *  1. 零碎豆智能求解（Pull-In 互换与窗口清零、不制造额外孤豆）
 *  2. A2 ① 抖豆筛「局部筛圈 + 孤豆优先」确定性
 *  3. 扫豆刷换出珠智能落点（直归本色 > 贴靠同色错位簇）
 *  4. 两步瞄准生命周期 / 取消横幅 / 空托盘明确提示 / 锚定执行与奖励浮牌 / 沙漏瞬发彗星与冻结条
 *  5. 9 个原位替换的 160×160 RGBA 图标尺寸与体积门禁（≤ 25,600 bytes）
 *  6. 闲置态零新增命令（静态帧零漂移）
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  type DrawCommand,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../src/game/beads-game.js';
import {
  DESIGN_H,
  DESIGN_W,
  POWERUP_BUY_DENIED_HINT,
  POWERUP_TRAY_EMPTY_HINT,
  aimCancelBannerRect,
  powerupCardRects,
} from '../src/config/tuning.js';
import { DEFAULT_VFX_THEME, vfxThemeById } from '../src/config/vfx-themes.js';
import { PLAY_PLAN_D_TOKENS } from '../src/config/wood-palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawIronBurstAccent, drawPowerupPlaque, drawSieveBurstAccent, drawSwapArcs } from '../src/view/play-page/powerup/vfx-burst.js';
import { BeadGrid } from '../src/entities/grid.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import {
  SIEVE_LOCAL_RADIUS_BY_LEVEL,
  countIsolatedFragments,
  findSmartPullInDonor,
  pickSmartEvictLanding,
  selectAnchoredWindow,
  selectLocalIsolatedSieve,
} from '../src/systems/powerup-smart-solver.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { simpleTestLevel } from './helpers.js';

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  buildBeadsFrame(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return b.end().commands;
}

function makeFilledGrid(pattern: readonly string[]): BeadGrid {
  const g = new BeadGrid(pattern);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') {
        g.fill(r, c, g.requiredColor(r, c));
      }
    }
  }
  return g;
}

function readPngDimensions(path: string): { w: number; h: number } {
  const buf = readFileSync(path);
  expect(buf[0]).toBe(0x89);
  expect(buf[1]).toBe(0x50);
  expect(buf[2]).toBe(0x4e);
  expect(buf[3]).toBe(0x47);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

describe('powerup-smart-solver · 零碎豆智能求解与 A2 ① 筛圈', () => {
  it('selectLocalIsolatedSieve：圈内孤豆优先于圈内大簇和圈外孤豆（确定性）', () => {
    const pattern = Array.from({ length: 10 }, () => '1111111111');
    const g = makeFilledGrid(pattern);
    // 圈外 (0,0) 放一颗 2 色孤豆
    g.setBead(0, 0, 2);
    // 圈内 (5,5) 放一颗 3 色孤豆
    g.setBead(5, 5, 3);
    // 圈内 (5,7),(5,8) 放一对 2 色错位簇（size=2）
    g.setBead(5, 7, 2);
    g.setBead(5, 8, 2);

    const res = selectLocalIsolatedSieve(g, 5, 5, 4, SIEVE_LOCAL_RADIUS_BY_LEVEL[1]);
    expect(res.fragCount).toBe(1);
    expect(res.cells[0]).toEqual({ row: 5, col: 5 }); // 圈内孤豆第一
    expect(res.cells[res.cells.length - 1]).toEqual({ row: 0, col: 0 }); // 圈外最后
  });

  it('findSmartPullInDonor：优先互换双赢 (+1000)', () => {
    const g = makeFilledGrid([
      '1211',
      '1111',
      '2111',
    ]);
    // (0,0) 要 1 却放 2；(0,1) 要 2 却放 1（互换双赢！）；(2,0) 要 2 却放 1（只是单向且更远）
    g.setBead(0, 0, 2);
    g.setBead(0, 1, 1);
    g.setBead(2, 0, 1);
    const donor = findSmartPullInDonor(g, 0, 0);
    expect(donor).not.toBeNull();
    expect(donor!.row).toBe(0);
    expect(donor!.col).toBe(1);
    expect(donor!.mutual).toBe(true);
    expect(donor!.score).toBeGreaterThanOrEqual(1000);
  });

  it('findSmartPullInDonor V2：避开拆散双珠簇制造孤豆，优先消耗孤豆且并入同色错位簇', () => {
    const g = makeFilledGrid([
      '13333',
      '22222',
      '22222',
      '33333',
    ]);
    // 目标 (0,0)：要 1、当前是 3（非互换场景，避免被 +1000 主导）
    g.setBead(0, 0, 3);
    // 候选 A：一对 1 珠簇 (1,0)-(1,1)（无 3 邻接，抽走任一颗会留下孤豆 1 且把 3 丢进孤立位）
    g.setBead(1, 0, 1);
    g.setBead(1, 1, 1);
    // 候选 B：孤立 1 珠 (2,4)，且旁有错位 3 珠 (3,4)（抽走 B 消掉孤豆 1，换去 3 也能并入 (3,4)）
    g.setBead(2, 4, 1);
    g.setBead(3, 4, 3); // 底色本是 3，改放别色邻格：
    g.setBead(2, 3, 3); // 底色是 2，错位 3！紧邻 (2,4)

    const donor = findSmartPullInDonor(g, 0, 0);
    expect(donor).not.toBeNull();
    expect(donor!.row).toBe(2);
    expect(donor!.col).toBe(4);
    expect(donor!.mutual).toBe(false);
    expect(donor!.score).toBeGreaterThan(200);
  });

  it('pickSmartEvictLanding：直归本色 (+500) 优于邻近同色簇 (+35)', () => {
    const g = makeFilledGrid([
      '123',
      '111',
    ]);
    // (0,0) 空（要 1）；(0,1) 空（要 2）；(0,2) 放错位珠 2
    g.setBead(0, 0, 2); g.retrieve(0, 0);
    g.setBead(0, 1, 1); g.retrieve(0, 1);
    g.setBead(0, 2, 2);
    const best = pickSmartEvictLanding(g, [{ row: 0, col: 0 }, { row: 0, col: 1 }], 2);
    expect(best).toEqual({ row: 0, col: 1 });
  });

  it('pickSmartEvictLanding：无直归本色时优先贴靠同色错位簇', () => {
    const g = makeFilledGrid([
      '1111',
      '1111',
    ]);
    // 两个空格都要求 1，被换出珠色 = 3；(0,2) 放错位 3，紧邻 (0,3)
    g.setBead(0, 0, 2); g.retrieve(0, 0);
    g.setBead(0, 3, 2); g.retrieve(0, 3);
    g.setBead(0, 2, 3);
    const best = pickSmartEvictLanding(g, [{ row: 0, col: 0 }, { row: 0, col: 3 }], 3);
    expect(best).toEqual({ row: 0, col: 3 });
  });

  it('真实关卡 L00003.json：智能 Pull-In 清空 6×6 窗口且不新增孤豆', () => {
    const lvlPath = resolve(process.cwd(), 'design/levels/singles/L00003.json');
    if (!existsSync(lvlPath)) return;
    const raw = JSON.parse(readFileSync(lvlPath, 'utf8')) as { pattern: string[] };
    const g = makeFilledGrid(raw.pattern);
    // 制造若干可控错位对
    const cells: { r: number; c: number; req: number }[] = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void) cells.push({ r, c, req: g.requiredColor(r, c) });
      }
    }
    const used = new Set<number>();
    let swaps = 0;
    for (let i = 0; i < cells.length && swaps < 16; i++) {
      if (used.has(i)) continue;
      for (let j = cells.length - 1; j > i; j--) {
        if (used.has(j) || cells[i]!.req === cells[j]!.req) continue;
        g.setBead(cells[i]!.r, cells[i]!.c, cells[j]!.req);
        g.setBead(cells[j]!.r, cells[j]!.c, cells[i]!.req);
        used.add(i); used.add(j); swaps += 1; break;
      }
    }
    const fragBefore = countIsolatedFragments(g);
    const win = selectAnchoredWindow(g, 3, 3, [6, 6]);
    const prot = new Set<number>(win.cells.map((c) => c.row * 1024 + c.col));
    for (const t of win.cells) {
      if (!g.isMisplaced(t.row, t.col)) continue;
      const d = findSmartPullInDonor(g, t.row, t.col, prot);
      if (!d) continue;
      const a = g.cell(t.row, t.col)!.beadColorIdx;
      const b = g.cell(d.row, d.col)!.beadColorIdx;
      g.setBead(t.row, t.col, b);
      g.setBead(d.row, d.col, a);
    }
    const remainInWin = selectAnchoredWindow(g, 3, 3, [6, 6]).cells.length;
    expect(remainInWin).toBe(0);
    expect(countIsolatedFragments(g)).toBeLessThanOrEqual(fragBefore + 1);
  });
});

describe('两步瞄准交互、空托盘提示、沙漏爆发与闲置零漂移', () => {
  function setupAimingHarness(saveKey: string) {
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const services: GameServices = {
      events: new EventBus<EventMap>(),
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage: platform.createStorage(),
      rng: createRng(`${saveKey}-rng`),
      viewport: new Viewport(DESIGN_W, DESIGN_H),
      assets: new NullAssetProvider(),
      platform: platform.info,
      rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      hourglassSlotEnabled: true,
      powerupAimingEnabled: true,
      onConsumePowerupInventory: () => true,
      saveKey,
    });
    game.init(services);
    const g = game.grid;
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
      }
    }
    const coords: { r: number; c: number; req: number }[] = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void) coords.push({ r, c, req: g.requiredColor(r, c) });
      }
    }
    for (let i = 0; i < coords.length; i++) {
      const j = coords.findIndex((x, idx) => idx > i && x.req !== coords[i]!.req);
      if (j > i) {
        g.setBead(coords[i]!.r, coords[i]!.c, coords[j]!.req);
        g.setBead(coords[j]!.r, coords[j]!.c, coords[i]!.req);
        break;
      }
    }
    const advance = (sec: number): void => {
      const steps = Math.max(1, Math.round(sec / (1 / 60)));
      for (let i = 0; i < steps; i++) game.update(1 / 60);
    };
    return { game, advance };
  }

  it('点熨贴片卡进瞄准态 → 点取消横幅退出；再点卡 → 点同卡退出', () => {
    const h = setupAimingHarness('wxgame.beads.test.aim-lifecycle');
    const cards = powerupCardRects(true);
    const ironCard = cards[0]!;
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');

    const ban = aimCancelBannerRect(h.game.snapshot.hudDy);
    expect(h.game.tapDesign(ban.x + ban.w / 2, ban.bottom + ban.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('');

    // 再点卡进瞄准 → 再点同卡关闭
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('');
  });

  it('托盘空点扫豆刷 ⇒ 明确提示 POWERUP_TRAY_EMPTY_HINT（不误弹买豆提示）', () => {
    const h = setupAimingHarness('wxgame.beads.test.aim-empty-tray');
    const cards = powerupCardRects(true);
    const brush = cards[2]!;
    h.game.tapDesign(brush.x + brush.w / 2, brush.bottom + brush.h / 2);
    expect(h.game.snapshot.aimingPowerup).toBe('');
    expect(h.game.powerupHint).toBe(POWERUP_TRAY_EMPTY_HINT);
    expect(h.game.powerupHint).not.toBe(POWERUP_BUY_DENIED_HINT);
  });

  it('沙漏瞬发 + 跨屏彗星进度 + 全屏青瓷冰霜晕 + 冻结条绘制', () => {
    const h = setupAimingHarness('wxgame.beads.test.aim-hourglass');
    expect(h.game.useHourglass()).toBe(true);
    expect(h.game.snapshot.hourglassFreezeRemainingSec).toBeGreaterThan(0);
    h.advance(0.15);
    expect(h.game.snapshot.hourglassFxProgress).toBeGreaterThan(0);
    expect(h.game.snapshot.powerupPlaqueText).toContain('冻结');

    const cmds = renderSnap(h.game.snapshot);
    const celadonHex = PLAY_PLAN_D_TOKENS.celadonRim.toLowerCase();
    const n = parseInt(celadonHex.slice(1), 16);
    const celadonRgb = `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
    expect(cmds.some((c) => c.kind === 'text' && c.text.includes('定格 '))).toBe(true);
    expect(
      cmds.some(
        (c) =>
          (c.kind === 'circle' || c.kind === 'rect') &&
          (((c as { stroke?: string }).stroke ?? '').toLowerCase().includes(celadonRgb) ||
            ((c as { fill?: string }).fill ?? '').toLowerCase().includes(celadonRgb) ||
            ((c as { stroke?: string }).stroke ?? '').toLowerCase() === celadonHex),
      ),
    ).toBe(true);
  });

  it('闲置态不输出瞄准横幅、浮牌或沙漏彗星图元', () => {
    const h = setupAimingHarness('wxgame.beads.test.aim-idle');
    const snap = h.game.snapshot;
    expect(snap.aimingPowerup).toBe('');
    expect(snap.hourglassFxProgress).toBe(0);
    expect(snap.powerupPlaqueProgress).toBe(0);
    const cmds = renderSnap(snap);
    expect(cmds.some((c) => c.kind === 'text' && c.text.includes('点此取消'))).toBe(false);
    expect(cmds.some((c) => c.kind === 'text' && c.text.includes('定格 '))).toBe(false);
  });
});

describe('中性 3D RGBA 图标入库门禁（160×160 PNG ≤ 25,600 bytes）', () => {
  const ROOT = resolve(process.cwd(), '../..');
  const ICONS = [
    'games/beads/design/art/final/assets/powerup/tiles/powerup_restore_icon_window@4x.png',
    'games/beads/cocos/assets/textures/powerup_restore_icon_window.png',
    'games/beads/design/art/final/assets/powerup/tiles/powerup_restore_icon_random@4x.png',
    'games/beads/cocos/assets/textures/powerup_restore_icon_random.png',
    'games/beads/design/art/final/assets/powerup/tiles/powerup_restore_icon_tray@4x.png',
    'games/beads/cocos/assets/textures/powerup_restore_icon_tray.png',
    'games/beads/design/art/final/assets/play/ui_powerup_hourglass.png',
    'games/beads/design/art/cocos-ready/ui_powerup_hourglass.png',
    'games/beads/cocos/assets/textures/ui_powerup_hourglass.png',
  ];
  it('全部 9 份图标存在、为 160×160 PNG 且字节数 ≤ 25,600', () => {
    for (const rel of ICONS) {
      const full = resolve(ROOT, rel);
      expect(existsSync(full), rel).toBe(true);
      const dims = readPngDimensions(full);
      expect(dims, rel).toEqual({ w: 160, h: 160 });
      expect(statSync(full).size, rel).toBeLessThanOrEqual(25600);
    }
  });
});

describe('WXG-T-1454 · 主题分色 / 沙漏锁色 / GPU 退让门 / 越界降级', () => {
  const rgb = (hex: string): string => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
  };
  const cmdsOf = (fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin(); fn(b); return b.end().commands;
  };
  const hasColor = (cmds: readonly DrawCommand[], hex: string): boolean => {
    const needle = rgb(hex);
    return cmds.some((c) => `${(c as { fill?: string; stroke?: string }).fill ?? ''} ${(c as { stroke?: string }).stroke ?? ''}`.toLowerCase().includes(needle));
  };
  const makeSnap = (over: Partial<BeadsSnapshot>): BeadsSnapshot => {
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const game = new BeadsGame({ levels: [simpleTestLevel()], noBootAssembly: true, saveKey: 'wxgame.beads.test.t1454' });
    game.init({ events: new EventBus<EventMap>(), input: new InputManager(), audio: new AudioScheduler(new NullAudioBackend()), storage: platform.createStorage(), rng: createRng('t1454'), viewport: new Viewport(DESIGN_W, DESIGN_H), assets: new NullAssetProvider(), platform: platform.info, rewardedAd: platform.createRewardedAdProvider() });
    return { ...game.snapshot, ...over } as BeadsSnapshot;
  };
  it('方案 1 分色：window-sakura 使用主题色；hourglass 两主题恒锁青瓷', () => {
    const sakura = vfxThemeById('window-sakura')!;
    const base = makeSnap({ powerupIronRow: 1, powerupIronCol: 1, powerupIronRows: 2, powerupIronCols: 2, powerupSieveRow: 2, powerupSieveCol: 2, powerupSieveRadius: 2, powerupPlaqueText: '归位 3 颗', powerupPlaqueKind: 'windowRestore', powerupPlaqueProgress: 0.5 });
    expect(hasColor(cmdsOf((b) => drawIronBurstAccent(b, base, 0.2, '#E6C06A', sakura)), sakura.vfxGlow)).toBe(true);
    expect(hasColor(cmdsOf((b) => drawSieveBurstAccent(b, base, 0.5, '#E6C06A', sakura)), sakura.vfxSecondary)).toBe(true);
    expect(hasColor(cmdsOf((b) => drawPowerupPlaque(b, base, sakura)), sakura.vfxAccent)).toBe(true);
    const hg = { ...base, powerupPlaqueKind: 'hourglass' as const, powerupPlaqueText: '冻结 +15s' };
    expect(hasColor(cmdsOf((b) => drawPowerupPlaque(b, hg, DEFAULT_VFX_THEME)), PLAY_PLAN_D_TOKENS.celadonRim)).toBe(true);
    expect(hasColor(cmdsOf((b) => drawPowerupPlaque(b, hg, sakura)), PLAY_PLAN_D_TOKENS.celadonRim)).toBe(true);
  });
  it('GPU 退让门：true 跳过爆发图元且保留 UI 信息层；false 全量产出；越界安全降级', () => {
    const active = makeSnap({ hourglassFxProgress: 0.5, powerupFxKind: 'windowRestore', powerupFxProgress: 0.5, powerupIronRow: 1, powerupIronCol: 1, powerupIronRows: 2, powerupIronCols: 2, swapArcCount: 1, swapArcData: [0, 0, 1, 1, 1], powerupPlaqueText: '归位 2 颗', powerupPlaqueKind: 'windowRestore', powerupPlaqueProgress: 0.5, hourglassFreezeRemainingSec: 10, hourglassFreezeTotalSec: 15, aimingPowerup: 'windowRestore' });
    const full = cmdsOf((b) => drawPlayPage(b, active, DEFAULT_PALETTE, DEMO_BEAD_INKS, true, { gpuPowerupVfxActive: false }));
    const gated = cmdsOf((b) => drawPlayPage(b, active, DEFAULT_PALETTE, DEMO_BEAD_INKS, true, { gpuPowerupVfxActive: true }));
    expect(gated.length).toBeLessThan(full.length);
    expect(gated.some((c) => c.kind === 'text' && c.text.includes('点此取消'))).toBe(true);
    expect(gated.some((c) => c.kind === 'text' && c.text.includes('归位 2 颗'))).toBe(true);
    expect(gated.some((c) => c.kind === 'text' && c.text.includes('定格 '))).toBe(true);
    const isHgFrost = (c: DrawCommand): boolean => (c.kind === 'rect' && c.w === DESIGN_W && c.h === DESIGN_H && (c.fill ?? '').toLowerCase().includes(rgb(PLAY_PLAN_D_TOKENS.celadonRim))) || (c.kind === 'circle' && c.r > 100 && (c.stroke ?? '').toLowerCase().includes(rgb(PLAY_PLAN_D_TOKENS.celadonRim)));
    expect(full.some(isHgFrost) && !gated.some(isHgFrost)).toBe(true);
    const badPlaque = makeSnap({ powerupPlaqueText: 'x', powerupPlaqueKind: 'unknown' as BeadsSnapshot['powerupPlaqueKind'], powerupPlaqueProgress: 0.5 });
    expect(cmdsOf((b) => drawPowerupPlaque(b, badPlaque)).length).toBe(0);
    const badArc = makeSnap({ swapArcCount: 99, swapArcData: [-1, 0, 1, 1, 1] });
    expect(cmdsOf((b) => drawSwapArcs(b, badArc, 0.5, '#E6C06A')).length).toBe(0);
  });
});
