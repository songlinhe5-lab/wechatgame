/**
 * `[WXG-T-1173 · beads-idle-hint]` 挑选纯函数验收（spec §3.1 + §6「托盘已满 /
 * 没有可提示的珠 / 色号越界」场景）。
 *
 * 纪律：断言按**系统规则**写（K-152），代表珠坐标按默认帧布局（z=1、offset=0）推得；
 * `out` 一律调用方预分配的 3 槽复用对象（与 `BeadsGame` 持有一致）。
 *
 * 后半段是 **game 级**（spec §6 全部场景）：时钟累加 / 锁存 / 点击分档 / 冻结 / 静止环图元。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type RenderModel } from '@wxgame/framework';
import { BeadGrid } from '../src/entities/grid.js';
import { Tray } from '../src/entities/tray.js';
import { pickIdleHints, isPickInBand, type IdleHintPick } from '../src/systems/idle-hint.js';
import {
  DESIGN_W,
  HUD_BAND,
  FOCUS_RING_STYLES,
  HINT_STYLE_TIER,
  IDLE_HINT_DELAY_MS,
  IDLE_HINT_ENDGAME_DELAY_MS,
  IDLE_HINT_MAX_COLORS,
  IDLE_HINT_STYLES,
  PUZZLE_BAND,
  TRAY_BAND,
  TRAY_COLS,
  trayLayout,
  type BoardCamera,
  type GridLayout,
} from '../src/config/tuning.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsSnapshot } from '../src/game/state.js';

function newOut(): IdleHintPick[] {
  const out: IdleHintPick[] = [];
  for (let i = 0; i < IDLE_HINT_MAX_COLORS; i++) out.push({ row: 0, col: 0, slot: 0, colorIdx: 0 });
  return out;
}

describe('pickIdleHints · 档① 托盘可放', () => {
  it('代表 = 该色组首槽；同色只留一组', () => {
    const grid = new BeadGrid(['12', '21']);
    const tray = new Tray(6);
    tray.insertGrouped(1);
    tray.insertGrouped(1);
    tray.insertGrouped(2);
    const out = newOut();
    const n = pickIdleHints(grid, tray, 0, out);
    expect(n).toBe(2);
    // 色 1 两块 ⇒ 只取组首槽 0；色 2 组首槽 2。盘面珠坐标写 -1。
    expect(out[0]).toEqual({ row: -1, col: -1, slot: 0, colorIdx: 1 });
    expect(out[1]).toEqual({ row: -1, col: -1, slot: 2, colorIdx: 2 });
  });

  it('该色盘面没有洞 ⇒ 不提示（档①要求 emptyColorMask 含该色）', () => {
    const grid = new BeadGrid(['11']);
    const tray = new Tray(6);
    tray.insertGrouped(2);
    expect(pickIdleHints(grid, tray, 0, newOut())).toBe(0);
  });

  it('凑满 3 色即停', () => {
    const grid = new BeadGrid(['1234']);
    const tray = new Tray(12);
    tray.insertGrouped(1);
    tray.insertGrouped(2);
    tray.insertGrouped(3);
    tray.insertGrouped(4);
    const out = newOut();
    const n = pickIdleHints(grid, tray, 0, out);
    expect(n).toBe(3);
    expect(out.map((p) => p.colorIdx)).toEqual([1, 2, 3]);
  });
});

describe('pickIdleHints · 避开位图（spec §3.1）', () => {
  const grid = new BeadGrid(['12']);
  const tray = new Tray(6);
  tray.insertGrouped(1);
  tray.insertGrouped(2);

  it('能跳则跳：避开色 1 ⇒ 只提示色 2', () => {
    const out = newOut();
    const n = pickIdleHints(grid, tray, 1 << 1, out);
    expect(n).toBe(1);
    expect(out[0]!.colorIdx).toBe(2);
  });

  it('跳后不足 1 组才允许复用：全避开 ⇒ 第二趟放行旧色', () => {
    const out = newOut();
    const n = pickIdleHints(grid, tray, (1 << 1) | (1 << 2), out);
    expect(n).toBe(2);
    expect(out.slice(0, n).map((p) => p.colorIdx).sort((a, b) => a - b)).toEqual([1, 2]);
  });
});

describe('pickIdleHints · 档② 拿开露洞（K-055 代表珠 · [WXG-T-1318] 自落位守卫）', () => {
  /** 5×1 竖组（珠色 3、底色 9）+ 交换对（珠色 9、底色 3）⇒ 双方拿开后可互落。 */
  function loopGrid(): BeadGrid {
    const g = new BeadGrid(['9.', '9.', '9.', '9.', '93']);
    for (let r = 0; r < 5; r++) g.fill(r, 0, 3);
    g.fill(4, 1, 9);
    return g;
  }

  it('代表珠 = 组内离带中心最近者，不是行主序第 0 颗', () => {
    const out = newOut();
    const n = pickIdleHints(loopGrid(), new Tray(12), 0, out);
    expect(n).toBe(2);
    // 交换对双方均自落位；小色组（色 9 单颗）先入选。色 3 大组：
    // collectMisplacedGroup 行主序首颗是 (0,0)，默认帧下带中心对 5 行盘 ⇒ 中行 (2,0) 最近。
    expect(out[0]).toEqual({ row: 4, col: 1, slot: -1, colorIdx: 9 });
    expect(out[1]).toEqual({ row: 2, col: 0, slot: -1, colorIdx: 3 });
  });

  it('[WXG-T-1318] 链不闭环的建洞珠不再入档②（拿开者自身无家）', () => {
    // 珠色 3 坐底色 9、使能珠 9 坐底色 7：旧判据色 3 是「露洞」候选，
    // 但拿开色 3 后它自己无洞可落（无珠色 3 的交换对、无底色 3 的错位珠）⇒ 守卫排除。
    const g = new BeadGrid(['9.', '7.']);
    g.fill(0, 0, 3);
    g.fill(1, 0, 9);
    expect(pickIdleHints(g, new Tray(12), 0, newOut())).toBe(0);
  });

  it('托盘无空位整档跳过（freeCount === 0 ⇒ 档②不进）', () => {
    const tray = new Tray(2);
    tray.insertGrouped(5);
    tray.insertGrouped(6);
    expect(pickIdleHints(loopGrid(), tray, 0, newOut())).toBe(0);
  });

  it('跨色择优：整组 ≤ 空槽数优先于行主序在前的重组', () => {
    // 色 3 组（5 颗，行主序在前，底色 9）+ 色 4 组（2 颗，底色 9）
    // + 交换使能珠 9×2（(4,3) 底色 3、(4,4) 底色 4）⇒ 三色均自落位。
    const grid = new BeadGrid([
      '9..9..',
      '9..9..',
      '9..9..',
      '9..9..',
      '9..34.',
    ]);
    for (let r = 0; r < 5; r++) grid.fill(r, 0, 3); // 色 3 组（5 颗，行主序在前）
    grid.fill(0, 3, 4);
    grid.fill(1, 3, 4); // 色 4 组（2 颗）
    grid.fill(4, 3, 9);
    grid.fill(4, 4, 9); // 交换对使能：色 9 组（2 颗）
    const out = newOut();
    const n = pickIdleHints(grid, new Tray(3), 0, out); // 空槽 3 ⇒ 色 3 重组放不进
    expect(n).toBe(3);
    expect(out[0]!.colorIdx).toBe(4);
    expect(out[0]!.row).toBe(1); // 组代表 = 更接近带中心的 (1,3)
    expect(out[1]!.colorIdx).toBe(9); // 同 fits 小组次之
    expect(out[2]!.colorIdx).toBe(3); // 放不下的重组垫底
    expect(out[2]).toMatchObject({ row: 2, col: 0, slot: -1 });
  });
});

describe('pickIdleHints · 档③ 盘上同色洞直接填', () => {
  it('错位珠颜色已有洞 ⇒ 入组（slot=-1，代表珠同档②）', () => {
    const grid = new BeadGrid(['21', '12']);
    grid.fill(0, 1, 2); // 底色 1、珠色 2；(0,0)/(1,1) 洞色 2 在位图
    const out = newOut();
    const n = pickIdleHints(grid, new Tray(6), 0, out);
    expect(n).toBe(1);
    expect(out[0]).toEqual({ row: 0, col: 1, slot: -1, colorIdx: 2 });
  });
});

describe('pickIdleHints · 退化与安全（spec §6 场景 6）', () => {
  it('盘上只剩就位珠 + 空托盘 ⇒ 0，不抛错', () => {
    const grid = new BeadGrid(['11']);
    grid.fill(0, 0, 1);
    grid.fill(0, 1, 1);
    expect(pickIdleHints(grid, new Tray(6), 0, newOut())).toBe(0);
  });

  it('色号大于 30 ⇒ 忽略、不进位图、不抛错', () => {
    const grid = new BeadGrid(['14']);
    grid.fill(0, 0, 31); // 错位珠色 31 越界
    const tray = new Tray(6);
    tray.insertGrouped(31); // 托盘珠色 31 越界
    tray.insertGrouped(4); // 色 4 本可档①，先确认 31 不占位
    const out = newOut();
    const n = pickIdleHints(grid, tray, 0, out);
    expect(out.slice(0, n).every((p) => p.colorIdx > 0 && p.colorIdx <= 30)).toBe(true);
    expect(out.some((p) => p.colorIdx === 31)).toBe(false);
  });

  it('out 复用：第二次调用原地覆写，不加长数组', () => {
    const grid = new BeadGrid(['12']);
    const tray = new Tray(6);
    tray.insertGrouped(1);
    tray.insertGrouped(2);
    const out = newOut();
    expect(pickIdleHints(grid, tray, 0, out)).toBe(2);
    const emptyTray = new Tray(6);
    expect(pickIdleHints(grid, emptyTray, 0, out)).toBe(0);
    expect(out.length).toBe(IDLE_HINT_MAX_COLORS);
  });
});

// ── game 级：时钟累加 / 锁存 / 点击分档 / 冻结 / 静止环图元（spec §6）───────────────

describe('isPickInBand · 带界严格（spec §3.6 ⛔ 不得改成整屏高）', () => {
  const BAND_MID_Y = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
  const layoutAt = (cx: number, cy: number): GridLayout =>
    ({ colCenterX: () => cx, rowCenterY: () => cy }) as unknown as GridLayout;

  it('带内为真；格心落进托盘带或顶栏一律算带外', () => {
    expect(isPickInBand(layoutAt(DESIGN_W / 2, BAND_MID_Y), 0, 0)).toBe(true);
    expect(isPickInBand(layoutAt(DESIGN_W / 2, TRAY_BAND.yMin + 1), 0, 0)).toBe(false);
    expect(isPickInBand(layoutAt(DESIGN_W / 2, HUD_BAND.yMax - 1), 0, 0)).toBe(false);
  });

  it('x 出屏也算带外', () => {
    expect(isPickInBand(layoutAt(-1, BAND_MID_Y), 0, 0)).toBe(false);
    expect(isPickInBand(layoutAt(DESIGN_W + 1, BAND_MID_Y), 0, 0)).toBe(false);
  });
});

/** 夹具盘：5×6 四色循环 ⇒ 底色覆盖 1..4，「换颜色」腿有第 4 色候选。 */
const PATTERN = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 6 }, (_, c) => String(((r + c) % 4) + 1)).join(''),
);

/**
 * 只暴露本单要断言的私有现场（先例 = `helpers.pinIdentityCamera` 直读写 `_board.camera`）。
 * 不为测试扩公开 API（K-053）。
 */
interface IdleInternals {
  _idleMs: number;
  _idleNeedMs: number;
  _idleAvoidMask: number;
  _idleHintCount: number;
  _idlePicks: IdleHintPick[];
  _onboardDone: boolean;
  // [WXG-T-1174 · P2-c] 冻结源现场（同 `_onboardDone` 直写先例）：扫光/烫熨各自计时器。
  _fx: { _colorWaveElapsedMs: number; _waveElapsedMs: number };
  _board: { camera: BoardCamera };
  _recomputeLayout(): void;
  _trayDrawRows(): number;
}

function gameHarness(saveKey: string, levelId = 90): Harness {
  return createBeadsHarness({
    // 生产 BOOT 装配自己造错位；本单自己摆 ⇒ 判据不随装配策略漂移。
    noAssemble: true,
    levels: [simpleTestLevel({ id: levelId, cols: 6, rows: 5, pattern: PATTERN })],
    saveKey: `wxgame.beads.test.${saveKey}`,
  });
}

function idleOf(h: Harness): IdleInternals {
  return h.game as unknown as IdleInternals;
}

function render(h: Harness): RenderModel {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  drawPlayPage(builder, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
  return builder.end();
}

/**
 * [2026-12-20 双档 A/B · T-Fix-05] 闲置提示主蓝环图元（`[WXG-T-1434]` 全圆形）= `circle` +
 * `withAlpha(hintBlue, α)` + 当前档位主线宽（不含白衬与 B 档脉冲框）；档位取快照 `hintStyleTier`。
 */
const HINT_BLUE_PREFIX = withAlpha(DEFAULT_PALETTE.hintBlue, 0).slice(0, -2);
function idleRings(model: RenderModel, tier: BeadsSnapshot['hintStyleTier'] = HINT_STYLE_TIER) {
  const style = IDLE_HINT_STYLES[tier];
  return model.commands.filter(
    (c) => c.kind === 'circle'
      && typeof c.stroke === 'string'
      && c.stroke.startsWith(HINT_BLUE_PREFIX)
      && c.lineWidth === style.mainLineWidth,
  );
}

/** 恒等档格心（与 `drawBoard` 同源；先例 = `flight-fx.boardPoint`）。 */
function boardPoint(snap: BeadsSnapshot, row: number, col: number): { x: number; y: number } {
  return {
    x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col,
    y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row,
  };
}

/** 槽心必须与 `drawTray` 同行数口径（`_trayDrawRows()` = 容量行 + 预览行）。 */
function trayPoint(h: Harness, slot: number): { x: number; y: number } {
  const lay = trayLayout(idleOf(h)._trayDrawRows(), DESIGN_W);
  return {
    x: lay.slotCenterX(slot % TRAY_COLS),
    y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)),
  };
}

function pickedColors(g: IdleInternals, n: number): number[] {
  return g._idlePicks.slice(0, n).map((p) => p.colorIdx);
}

describe('[WXG-T-1173 · spec §6] 闲置时钟与静止环（game 级）', () => {
  it('S1 四秒出异色静止环；点中后环清、该珠选中、下一轮回默认档', () => {
    const h = gameHarness('idle-s1');
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2); // 底色 1 压珠色 2 ⇒ 档③ 色 2
    h.game.grid.fill(0, 1, 1); // 底色 2 压珠色 1 ⇒ 档③ 色 1
    // [WXG-T-1205 必要兼容 · spec §3.6] 残局加速（错位珠 ≤6 颗 ⇒ 首轮 3.5s）会吃掉本例
    // 的默认 4s 首轮判据 ⇒ 垫 5 颗对挑选零影响的「隐形」错位珠（珠色 5..9 无同色洞 ⇒ 档③
    // 不可见；所在格底色 3/4 不在错位珠色位图 ⇒ 档②不可见），盘面推回「> 6 颗 = 非残局」
    // 档，4s/20s 断言原样保留（⛔ 不削弱）。注意 6×5 四色循环盘上底色 3/4 的格位固定。
    h.game.grid.fill(2, 0, 5);
    h.game.grid.fill(2, 1, 6);
    h.game.grid.fill(2, 4, 7);
    h.game.grid.fill(2, 5, 8);
    h.game.grid.fill(3, 0, 9);
    h.advance(IDLE_HINT_DELAY_MS / 1000 - 0.1); // 3.9s：未到阈值
    expect(h.game.snapshot.idleHintCount).toBe(0);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);

    // [WXG-T-1319 修订] 4s 到点直接出强档静止蓝环（α 0.85）
    h.advance(0.3);
    const snap = h.game.snapshot;
    expect(snap.idleHintCount).toBe(2);
    // 不抬起、不压暗：提示本身不产生选中，也不改 dimMix。
    expect(snap.boardSelectedRow).toBe(-1);
    expect(snap.traySelected).toBe(-1);
    expect(new Set(pickedColors(g, 2)).size).toBe(2);
    const rings = idleRings(render(h), h.game.snapshot.hintStyleTier);
    expect(rings).toHaveLength(2); // 双层环主蓝环（线宽命中当前档位 A/B）

    const p = boardPoint(snap, 0, 0);
    h.game.tapDesign(p.x, p.y);
    h.advance(1 / 60);
    const after = h.game.snapshot;
    expect(after.idleHintCount).toBe(0);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);
    expect([after.boardSelectedRow, after.boardSelectedCol]).toEqual([0, 0]);
    // 「再空闲时仍是默认 4 秒」= 选中那一帧把间隔与避开位图一并复位。
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);
    expect(g._idleAvoidMask).toBe(0);
  });

  it('S1b 残局首轮加速仍生效，且直接出强档环', () => {
    const h = gameHarness('idle-s1b');
    idleOf(h);
    h.game.grid.fill(0, 0, 2); // 单颗错位珠 ⇒ 残局档（1..6）
    h.advance(IDLE_HINT_ENDGAME_DELAY_MS / 1000 + 0.1);
    const snap = h.game.snapshot;
    expect(snap.idleHintCount).toBeGreaterThan(0);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier).length).toBe(snap.idleHintCount);
  });

  it('S2 点了没选中：环清、下一轮仍本局默认档（废 20s 退避）、优先换颜色', () => {
    const h = gameHarness('idle-s2');
    const g = idleOf(h);
    for (const c of [1, 2, 3, 4]) h.game.giveTrayBead(c);
    h.advance(IDLE_HINT_DELAY_MS / 1000 + 0.1);
    const snap = h.game.snapshot;
    expect(snap.idleHintCount).toBe(IDLE_HINT_MAX_COLORS); // 凑满 3 色即停
    expect(pickedColors(g, snap.idleHintCount)).toEqual([1, 2, 3]);

    const empty = boardPoint(snap, 4, 5); // 盘面空格：落点算「点过」，但不产生选中
    h.game.tapDesign(empty.x, empty.y);
    h.advance(1 / 60);
    expect(h.game.snapshot.traySelected).toBe(-1);
    expect(h.game.snapshot.boardSelectedRow).toBe(-1);
    expect(h.game.snapshot.idleHintCount).toBe(0);
    // `[WXG-T-1349 · spec §3.6]` 废 20s 退避 ⇒ 下一轮阈值回到本局默认档（点空不再罚时）。
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);
    expect(g._idleAvoidMask).toBe((1 << 1) | (1 << 2) | (1 << 3));

    // 托盘持豆 4 颗≤ 6 ⇒ 全盘未归位口径下残局加速仍生效（点空不锁死）。
    h.advance(IDLE_HINT_ENDGAME_DELAY_MS / 1000 - 0.2);
    expect(h.game.snapshot.idleHintCount).toBe(0); // 残局档未到
    h.advance(0.3);
    expect(h.game.snapshot.idleHintCount).toBe(1);
    expect(g._idlePicks[0]!.colorIdx).toBe(4); // 能跳则跳 ⇒ 换第 4 色
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(1);
  });

  it('S3 自己选一颗没被点亮的珠：环清、正常选中、间隔回默认档且位图清零', () => {
    const h = gameHarness('idle-s3');
    const g = idleOf(h);
    for (const c of [1, 2, 3]) h.game.giveTrayBead(c); // 档① 先占满 3 色
    h.game.grid.fill(4, 0, 4); // 未被点亮的错位珠
    h.advance(IDLE_HINT_DELAY_MS / 1000 + 0.1);
    const snap = h.game.snapshot;
    expect(snap.idleHintCount).toBe(3);
    expect(g._idlePicks.slice(0, 3).every((p) => p.slot >= 0)).toBe(true);

    const p = boardPoint(snap, 4, 0);
    h.game.tapDesign(p.x, p.y);
    h.advance(1 / 60);
    const after = h.game.snapshot;
    expect([after.boardSelectedRow, after.boardSelectedCol]).toEqual([4, 0]);
    expect(after.idleHintCount).toBe(0);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);
    expect(g._idleAvoidMask).toBe(0);
  });

  it('S3b 托盘落点同样结算：点空槽没选中 ⇒ 仍本局默认档 + 并入避开位图', () => {
    const h = gameHarness('idle-s3b');
    const g = idleOf(h);
    for (const c of [1, 2, 3]) h.game.giveTrayBead(c);
    h.advance(IDLE_HINT_DELAY_MS / 1000 + 0.1);
    expect(h.game.snapshot.idleHintCount).toBe(3);

    const p = trayPoint(h, 5); // 空托盘槽
    h.game.tapDesign(p.x, p.y);
    h.advance(1 / 60);
    expect(h.game.snapshot.traySelected).toBe(-1);
    expect(h.game.snapshot.idleHintCount).toBe(0);
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);
    expect(g._idleAvoidMask).toBe((1 << 1) | (1 << 2) | (1 << 3));
  });

  it('S4 平移与点全景不算结束：锁存组不变，出带的不画环、回带继续画', () => {
    const h = gameHarness('idle-s4');
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(0, 1, 1);
    h.advance(IDLE_HINT_DELAY_MS / 1000 + 0.1);
    expect(h.game.snapshot.idleHintCount).toBe(2);
    const before = pickedColors(g, g._idleHintCount).join(',');

    g._board.camera.offsetY = -620; // 把整盘推出 PUZZLE_BAND
    g._recomputeLayout();
    h.advance(1 / 60);
    expect(h.game.snapshot.idleHintCount).toBe(0); // 视图不画环
    expect(g._idleHintCount).toBe(2); // 锁存原样
    expect(pickedColors(g, g._idleHintCount).join(',')).toBe(before); // ⛔ 不重挑
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);

    h.game.tapDesign(DESIGN_W / 2, 120); // 点全景区：不结算
    h.advance(1 / 60);
    expect(g._idleHintCount).toBe(2);
    expect(g._idleAvoidMask).toBe(0);
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);

    g._board.camera.offsetY = 0; // 带回带内 ⇒ 同一批颜色继续画环
    g._recomputeLayout();
    h.advance(1 / 60);
    expect(h.game.snapshot.idleHintCount).toBe(2);
    expect(pickedColors(g, g._idleHintCount).join(',')).toBe(before);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(2);
  });

  it('S5 离开对局：环与累加器全清，回到默认档', () => {
    const h = gameHarness('idle-s5');
    const g = idleOf(h);
    for (const c of [1, 2, 3]) h.game.giveTrayBead(c);
    h.advance(IDLE_HINT_DELAY_MS / 1000 + 0.1);
    expect(h.game.snapshot.idleHintCount).toBe(3);

    h.game.pauseForAssistStop();
    h.advance(1 / 60);
    expect(h.game.phase).toBe('paused');
    expect(g._idleHintCount).toBe(0);
    expect(g._idleMs).toBe(0);
    expect(g._idleNeedMs).toBe(IDLE_HINT_DELAY_MS);
    expect(g._idleAvoidMask).toBe(0);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);
  });

  it('S5b 飞行在途：累加器停住不归零，落地后接着加到出环', () => {
    const h = gameHarness('idle-s5b');
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(0, 1, 1);
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true); // 板→托飞行开始
    g._idleMs = IDLE_HINT_DELAY_MS - 30; // 只差 30ms 越阈

    h.advance(0.1); // 6 帧，仍在 175ms 飞行里
    expect(g._idleMs).toBe(IDLE_HINT_DELAY_MS - 30); // 冻结不归零
    expect(h.game.snapshot.idleHintCount).toBe(0);

    h.advance(0.2); // 飞行收尾后补上那 30ms
    expect(h.game.snapshot.idleHintCount).toBeGreaterThan(0);
  });

  it('S5c 首关引导在途：累加器停住不归零，引导退场后出环', () => {
    const h = gameHarness('idle-s5c', 1);
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(0, 1, 1);
    h.game.resetOnboarding();
    g._idleMs = IDLE_HINT_DELAY_MS - 200;

    h.advance(0.5); // 0.5s > 200ms，但引导占画面
    expect(g._idleMs).toBe(IDLE_HINT_DELAY_MS - 200);
    expect(h.game.snapshot.onboarding).toBe(true);
    expect(h.game.snapshot.idleHintCount).toBe(0);

    g._onboardDone = true;
    h.advance(0.5);
    expect(h.game.snapshot.idleHintCount).toBeGreaterThan(0);
  });

  it('S5d 单色扫光在播：累加器停住不归零，扫光退场后出环（spec §3.2 冻结源②）', () => {
    const h = gameHarness('idle-s5d');
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(0, 1, 1);
    g._fx._colorWaveElapsedMs = 0; // 扫光起播（isColorWaveActive：elapsed ≥ 0 即在臂）
    g._idleMs = IDLE_HINT_DELAY_MS - 200;

    h.advance(0.5); // 0.5s > 200ms，但扫光占画面
    expect(g._idleMs).toBe(IDLE_HINT_DELAY_MS - 200); // 冻结不归零
    expect(h.game.snapshot.idleHintCount).toBe(0);

    g._fx._colorWaveElapsedMs = -1; // 扫光退场
    h.advance(0.5);
    expect(h.game.snapshot.idleHintCount).toBeGreaterThan(0); // 补上那 200ms ⇒ 出环
  });

  it('S5e 过关烫熨演出在播：累加器停住不归零，演出退场后出环（spec §3.2 冻结源③）', () => {
    const h = gameHarness('idle-s5e');
    const g = idleOf(h);
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(0, 1, 1);
    g._fx._waveElapsedMs = 0; // 庆祝波浪起播（waveActive：elapsed ≥ 0 即在播）
    g._idleMs = IDLE_HINT_DELAY_MS - 200;

    h.advance(0.5);
    expect(g._idleMs).toBe(IDLE_HINT_DELAY_MS - 200);
    expect(h.game.snapshot.idleHintCount).toBe(0);

    g._fx._waveElapsedMs = -1; // 演出退场
    h.advance(0.5);
    expect(h.game.snapshot.idleHintCount).toBeGreaterThan(0);
  });

  it('T-Fix-02 直填闪烁帧：同色呼吸空格上不再叠引导蓝环（spec §6 场景 7）', () => {
    const h = gameHarness('idle-direct-fill');
    h.game.grid.fill(0, 0, 2); // 错位锚（色 2）；(0,1) 底色 2 ⇒ 最近同色空格
    const p = boardPoint(h.game.snapshot, 0, 0);
    h.game.tapDesign(p.x, p.y); // 5a 抬起锚
    h.advance(1 / 60);
    h.game.tapDesign(p.x, p.y); // 2C 同锚再点 ⇒ 直填闪烁（900ms）
    h.advance(1 / 60);
    const snap = h.game.snapshot;
    // 前置现场：锚存活、闪烁指到同色空格、闲置锁存已被选中清掉。
    expect([snap.boardSelectedRow, snap.boardSelectedCol]).toEqual([0, 0]);
    expect(snap.activeColorIdx).toBe(2);
    expect([snap.hintRow, snap.hintCol]).toEqual([0, 1]);
    expect(snap.idleHintCount).toBe(0);

    const model = render(h);
    const target = boardPoint(snap, 0, 1);
    const ringsAt = (stroke: string): number => {
      const pfx = withAlpha(stroke, 0).slice(0, -2);
      return model.commands.filter(
        (c) => c.kind === 'circle'
          && typeof c.stroke === 'string'
          && c.stroke.startsWith(pfx)
          && Math.abs(c.x - target.x) < 0.5
          && Math.abs(c.y - target.y) < 0.5,
      ).length;
    };
    // ⛔ 呼吸环已在的空格不得再叠第二层 `hint` 蓝环（病灶：让位条件错门 `idleLatched`）。
    expect(ringsAt(DEFAULT_PALETTE.hintBlue), '同色呼吸格上的引导蓝环应为 0').toBe(0);
    // 同色呼吸环仍在（只是不叠加）。
    expect(ringsAt(endpointOf(DEMO_BEAD_INKS, 2).lit), '该格同色呼吸环必须还在').toBe(1);
  });

  it('S7 未选中且时钟为 0 的默认帧：三字段全 -1、零静止环', () => {
    const h = gameHarness('idle-s7');
    for (const c of [1, 2, 3]) h.game.giveTrayBead(c);
    const snap = h.game.snapshot;
    expect(snap.phase).toBe('playing');
    expect(snap.boardSelectedRow).toBe(-1);
    expect(snap.traySelected).toBe(-1);
    expect(snap.idleHintCount).toBe(0);
    expect([...snap.idleHintRows, ...snap.idleHintCols, ...snap.idleHintSlots]).toEqual([
      -1, -1, -1, -1, -1, -1, -1, -1, -1,
    ]);
    expect(idleRings(render(h), h.game.snapshot.hintStyleTier)).toHaveLength(0);
  });

  it('S7b 双档 A/B 风格表齐全且频率均 ≤ 3Hz（默认启用 A 档）', () => {
    expect(HINT_STYLE_TIER).toBe('A');
    for (const tier of ['A', 'B'] as const) {
      const idle = IDLE_HINT_STYLES[tier];
      const focus = FOCUS_RING_STYLES[tier];
      expect(1000 / idle.periodMs).toBeLessThanOrEqual(3);
      expect(1000 / focus.periodMs).toBeLessThanOrEqual(3);
      expect(idle.mainLineWidth).toBeGreaterThan(2);
      expect(focus.mainLineWidth).toBeGreaterThan(2);
      expect(idle.haloLineWidth).toBeGreaterThan(idle.mainLineWidth);
      expect(focus.haloLineWidth).toBeGreaterThan(focus.mainLineWidth);
    }
    expect(IDLE_HINT_STYLES.A.pulseEnabled).toBe(false);
    expect(IDLE_HINT_STYLES.B.pulseEnabled).toBe(true);
    expect(FOCUS_RING_STYLES.B.mainLineWidth).toBeGreaterThan(FOCUS_RING_STYLES.A.mainLineWidth);
  });
});
