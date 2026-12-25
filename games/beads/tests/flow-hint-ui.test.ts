/**
 * `[WXG-T-1206 · beads-flow-hint-ui]` 心流视觉微态与免费寻珠钮全场景验收（spec §6 Scenario 1–5；
 * Scenario 6 = 金样/镜像/全量门禁，归 `ui-golden.test.ts` + `pnpm run verify`，本文件不复制夹具）。
 *
 * 夹具口径承 `flow-hint-core.test.ts`（WXG-T-1205 判例）：`simpleTestLevel()` = 6×5 `123123`
 * （base 只随列变）；宽盘夹具（20 列）承载「放大态带外聚焦」腿（fit ≈ 0.7 < 1.5）。
 * 寻珠钮全部走公开命令 `triggerLocateHint` / `tapDesign`（测试不伪造触摸，ADR 判例）；
 * 渲染腿以 `drawPlayPage` 命令计数断言（L5 只读，⛔ 不持状态）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder, type RenderModel } from '@wxgame/framework';
import {
    AUDIO_CLIP_UI_TAP,
    DESIGN_H,
    DESIGN_W,
    GEAR_HIT_SIZE,
    HUD_BAND,
    LOCATE_HINT_HIT_RECT,
    LOCATE_HINT_RECT,
    PANORAMA_RECT,
    PUZZLE_BAND,
    TOUCH_MIN,
    TRAY_BAND,
    TRAY_DOT_ALPHA_STATIC,
    TRAY_DOT_RADIUS_PX,
    gridLayoutFor,
} from '../src/config/tuning.js';
import { hitLocateHintButton } from '../src/game/beads-game/hit-test.js';
import { ControlMap, type ControlMapHost } from '../src/game/beads-game/control-map.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf, TRAY_DOT_INK, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { setBeadTintRuntime, createWhitelistBeadTintRuntime } from '../src/view/bead-render.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string): string => readFileSync(resolve(SRC_ROOT, rel), 'utf8');

/** 恒等相机档之外需要直写相机/私有路由面的现场（先例 = `flow-hint-core.test.ts::GameInternals`）。 */
interface GameInternals {
    _board: {
        camera: { zoom: number; offsetX: number; offsetY: number };
        setZoom(zoom: number): void;
        focusCell(row: number, col: number): boolean;
        _focusActive: boolean;
    };
    _recomputeLayout(): void;
    _controls: { hitUi(x: number, y: number): string };
    _hud: { route(phase: string, x: number, y: number): string };
    _panelRouter: { route(phase: string, x: number, y: number): boolean };
}

function internalsOf(game: BeadsGame): GameInternals {
    return game as unknown as GameInternals;
}

function mkHarness(saveKey: string): Harness {
    return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

/** 20 列宽盘：`computeFitZoom` ≈ 0.7 < 1.5 ⇒ 1.5 倍率构成「放大态」（判例同包 1）。 */
const WIDE_PATTERN = Array.from({ length: 5 }, () =>
    Array.from({ length: 20 }, (_row, c) => String((c % 3) + 1)).join(''),
);

function mkWideHarness(saveKey: string): Harness {
    return createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel({ id: 91, cols: 20, rows: 5, pattern: WIDE_PATTERN })],
        saveKey: `wxgame.beads.test.${saveKey}`,
    });
}

/** 6×5 全可填板逐格填成在位（判例同包 1）。 */
function fillBoardInPlace(game: BeadsGame): void {
    const grid = game.grid;
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            const cell = grid.cell(r, c)!;
            if (!cell.void && cell.state === 'empty') grid.fill(r, c);
        }
    }
}

/** 托盘中某色的首槽；无 ⇒ -1。 */
function firstTraySlotOfColor(game: BeadsGame, color: number): number {
    return game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === color);
}

function modelOf(fn: (b: RenderModelBuilder) => void): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    fn(b);
    return b.end();
}

function render(snap: Parameters<typeof drawPlayPage>[1]): RenderModel {
    return modelOf((b) => drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true));
}

/** 寻珠钮热区中心（视觉与命中同源）。 */
const BTN_CENTER = { x: LOCATE_HINT_HIT_RECT.x + LOCATE_HINT_HIT_RECT.w / 2, y: LOCATE_HINT_HIT_RECT.y + LOCATE_HINT_HIT_RECT.h / 2 };

/** 托盘微光点（暖白 `TRAY_DOT_INK` fill 圆）计数与提取（口径同既有 S2/UI-41 腿）。 */
const DOT_PREFIX = withAlpha(TRAY_DOT_INK, 0).slice(0, -2);
type CircleCmd = Extract<RenderModel['commands'][number], { kind: 'circle' }>;
function warmDots(m: RenderModel): CircleCmd[] {
    return m.commands.filter(
        (c): c is CircleCmd => c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(DOT_PREFIX),
    );
}

/** 定位收拢环（`hintBlue` stroke 圆）提取；HUD 时钟图标同用 hintBlue ⇒ 按环心**空间过滤**。 */
const HINT_PREFIX = withAlpha(DEFAULT_PALETTE.hintBlue, 0).slice(0, -2);
function hintRings(m: RenderModel): CircleCmd[] {
    return m.commands.filter(
        (c): c is CircleCmd => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX),
    );
}
function ringsAt(m: RenderModel, cx: number, cy: number): CircleCmd[] {
    return hintRings(m).filter((c) => Math.abs(c.x - cx) < 0.5 && Math.abs(c.y - cy) < 0.5);
}

afterEach(() => setBeadTintRuntime(undefined));

// ────────────────────────────── Scenario 1: 寻珠钮全链路（含冷却与禅意可用）

describe('WXG-T-1206 · spec §6-1：寻珠指路免费按钮全链路', () => {
    it('① 无选中 + 托盘可落位 ⇒ 软选组首槽 + 脉冲指向空洞 + 冷却 1→0，零动作零触摸', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc1-a');
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true); // 洞 (0,3) base1；托盘 + bead4（无洞干扰珠）
        game.giveTrayBead(1); // 色 1 可落位（洞 base1）
        const tapsBefore = game.tapsThisLevel;
        const actionsBefore = game.actionsThisLevel;

        expect(game.triggerLocateHint()).toBe(true);
        const snap = game.snapshot;
        expect(game.tray.selectedSlot).toBe(firstTraySlotOfColor(game, 1)); // 软选组首槽
        expect(snap.locateHintCooldown).toBe(1); // 冷却满档起步
        expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([0, 3]); // 指向唯一空洞
        // `[WXG-T-1359]` 主动寻珠独立三拍：0–120ms 起拍无暗罩，150ms 进入 120–780ms 收拢段。
        h.advance(0.15);
        expect(game.snapshot.locatePulseProgress).toBeGreaterThan(0);
        expect(game.tapsThisLevel).toBe(tapsBefore); // 零触摸
        expect(game.actionsThisLevel).toBe(actionsBefore); // 软选零动作
        h.services.audio.flush(1 / 60); // harness 不代 flush（先例 = 包 1 聚焦腿）
        expect(h.audio.played).toContain(AUDIO_CLIP_UI_TAP);

        h.advance(1); // 1s ⇒ 冷却步进至 ≈0.78（[WXG-T-1349] 分母 = 流改器 4500ms）
        expect(game.snapshot.locateHintCooldown).toBeGreaterThan(0);
        expect(game.snapshot.locateHintCooldown).toBeLessThan(1); // 1→0 倒计时在走
    });

    it('② 已选中同色空格（放大带外）⇒ 保持选中 + 脉冲 + focusCell 平滑聚焦', () => {
        const h = mkWideHarness('wxgame.beads.test.fh-ui-sc1-b');
        const game = h.game;
        const g = internalsOf(game);
        fillBoardInPlace(game);
        game.grid.setBead(0, 0, 5);
        expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1
        const slot = game.giveTrayBead(1);
        expect(game.selectTraySlot(slot)).toBe(true); // 已选中色 1
        g._board.setZoom(1.5); // fit ≈ 0.7 ⇒ 放大态
        g._board.camera.offsetY = 400; // 行 0 珠心推出 PUZZLE_BAND
        g._recomputeLayout();
        h.audio.played.length = 0;

        expect(game.triggerLocateHint()).toBe(true);
        expect(game.tray.selectedSlot).toBe(slot); // 保持当前选中
        const snap = game.snapshot;
        expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([0, 0]);
        expect(g._board._focusActive).toBe(true); // 放大带外 ⇒ focusCell 补间在途
        h.services.audio.flush(1 / 60); // harness 不代 flush（先例 = 包 1 聚焦腿）
        expect(h.audio.played).toContain(AUDIO_CLIP_UI_TAP);
    });

    it('③ 冷却期内点击被吞掉（零状态写）+ 4500ms（钳位后流改器冷却）后自动恢复可点', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc1-c');
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true);
        game.giveTrayBead(1);
        expect(game.triggerLocateHint()).toBe(true); // 进入冷却
        const selBefore = game.tray.selectedSlot;
        const selectedEventsBefore = h.count('tray:selected');

        // 冷却期内点击原热区中心（按钮已退场 ⇒ 不拦截，空地返回 false）；API 层仍受冷却门控。
        expect(game.tapDesign(BTN_CENTER.x, BTN_CENTER.y)).toBe(false);
        expect(game.triggerLocateHint()).toBe(false);
        expect(game.tray.selectedSlot).toBe(selBefore); // 锚不动
        expect(h.count('tray:selected')).toBe(selectedEventsBefore); // 零新事件
        expect(game.snapshot.locateHintCooldown).toBeGreaterThan(0); // 仍在冷却

        h.advance(4.7); // > LOCATE 冷却 4500ms（[WXG-T-1349] 钳位地板）⇒ 自动恢复
        expect(game.snapshot.locateHintCooldown).toBe(0);
        expect(game.triggerLocateHint()).toBe(true); // 恢复可点
    });

    it('④ 禅意模式寻珠钮常驻开启（D2=C；冷却归零 ⇒ 直接可点）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc1-d');
        const game = h.game;
        game.startZenLevel(0); // 禅意 playing
        expect(game.mode).toBe('zen');
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true);
        game.giveTrayBead(1);

        expect(game.snapshot.showLocateHint).toBe(true);
        expect(internalsOf(game)._hud.route('playing', BTN_CENTER.x, BTN_CENTER.y)).toBe('consumed');
        expect(game.tray.selectedSlot).toBeGreaterThanOrEqual(-1);
        expect(game.snapshot.locateHintCooldown).toBeGreaterThan(0);
    });

    it('⑤ 托管中点击左下原寻珠位不再截停（按钮已退场）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc1-e');
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true);
        game.giveTrayBead(1);
        (game as unknown as { _assist: string })._assist = 'bot';

        expect(internalsOf(game)._hud.route('playing', BTN_CENTER.x, BTN_CENTER.y)).toBe('pass');
        expect(game.tray.selectedSlot).toBe(-1);
        expect(game.snapshot.locateHintCooldown).toBe(0);
    });

    it('⑥ 无解（盘满 + 托盘空）⇒ false 且不进冷却（零副作用）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc1-f');
        const game = h.game;
        fillBoardInPlace(game); // grid.isComplete()
        expect(game.triggerLocateHint()).toBe(false);
        expect(game.snapshot.locateHintCooldown).toBe(0);
    });
});

// ────────────────────────────── Scenario 2: 热区几何零重叠与箭头避让

describe('WXG-T-1206 · spec §6-2：寻珠钮热区几何与路由同源', () => {
    it('热区 ≥ 88 且与托盘带 / 盘面带 / 全景胶囊零重叠', () => {
        const r = LOCATE_HINT_HIT_RECT;
        expect(r.w, '热区宽 ≥ TOUCH_MIN').toBeGreaterThanOrEqual(TOUCH_MIN);
        expect(r.h, '热区高 ≥ TOUCH_MIN').toBeGreaterThanOrEqual(TOUCH_MIN);
        // 底缘贴 TRAY_BAND.yMax（相切不重叠，⛔ 不抢托盘）。
        expect(r.y).toBe(TRAY_BAND.yMax);
        expect(r.y).toBeGreaterThanOrEqual(TRAY_BAND.yMax);
        // 顶缘在盘面带之下（538 < PUZZLE_BAND.yMin = 560）。
        expect(r.y + r.h).toBeLessThanOrEqual(PUZZLE_BAND.yMin);
        // 与右侧全景胶囊横向净空零重叠。
        expect(
            r.x + r.w <= PANORAMA_RECT.x || r.x >= PANORAMA_RECT.x + PANORAMA_RECT.w,
            '寻珠热区与全景胶囊零重叠',
        ).toBe(true);
        // 视觉胶囊在热区内同心居中。
        expect(LOCATE_HINT_RECT.x).toBeGreaterThanOrEqual(r.x);
        expect(LOCATE_HINT_RECT.x + LOCATE_HINT_RECT.w).toBeLessThanOrEqual(r.x + r.w);
        // 命中同源抽检：中心命中、角外落空。
        expect(hitLocateHintButton(BTN_CENTER.x, BTN_CENTER.y)).toBe(true);
        expect(hitLocateHintButton(r.x - 1, BTN_CENTER.y)).toBe(false);
        expect(hitLocateHintButton(BTN_CENTER.x, r.y - 1)).toBe(false);
    });

    it('ControlMap.hitUi 与 HudRouter.route 同门：showLocateHint 默认 true 命中，显式关则双臂放行', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc2-route');
        const game = h.game;
        const g = internalsOf(game);
        // `[WXG-T-1424 · D2=C]` 默认流改器 locateEnabled=true ⇒ 寻珠钮常驻。
        expect(game.snapshot.showLocateHint).toBe(true);
        expect(g._controls.hitUi(BTN_CENTER.x, BTN_CENTER.y)).toBe('locateHint');
        expect(g._hud.route('paused', BTN_CENTER.x, BTN_CENTER.y)).toBe('pass');
        // 显式关闭 ⇒ 按下腿与抬起腿均放行。
        game.setFlowModifiers({ locateEnabled: false });
        h.advance(1 / 60);
        expect(game.snapshot.showLocateHint).toBe(false);
        expect(g._controls.hitUi(BTN_CENTER.x, BTN_CENTER.y)).toBe('');
        expect(g._hud.route('playing', BTN_CENTER.x, BTN_CENTER.y)).toBe('pass');
    });

    it('ControlMap.hitUi 与 PanelRouter 在 paused 相位同参：assistAdUsable=false/true 托管热区同门', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc2-paused-assist');
        const game = h.game;
        const g = internalsOf(game);
        (h.services as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = false;
        expect(game.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2)).toBe(true);
        h.advance(0.3);
        expect(game.phase).toBe('paused');
        expect(game.snapshot.assistAdUsable).toBe(false);
        // 托管广告不可用：暂停面板无托管钮 ⇒ 按下腿（hitUi）与抬起腿（PanelRouter）均不命中。
        const assistRect = pausePanelLayout('normal', true).buttons.find((b) => b.id === 'toggle-assist')!.rect;
        const ax = (assistRect.xMin + assistRect.xMax) / 2;
        const ay = (assistRect.yMin + assistRect.yMax) / 2;
        expect(g._controls.hitUi(ax, ay)).toBe('');
        expect(g._panelRouter.route('paused', ax, ay)).toBe(false);
        // 广告可用 ⇒ 两侧同门命中同一动作 id（对比 panel-router.ts:163）。
        (h.services as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = true;
        expect(game.snapshot.assistAdUsable).toBe(true);
        expect(g._controls.hitUi(ax, ay)).toBe('toggle-assist');
        expect(g._panelRouter.route('paused', ax, ay)).toBe(true);
    });

    it('ControlMapHost 缺省兼容：省略 showLocateHint / assistAdUsable 时均按 true 处理', () => {
        const assistArgs: (boolean | undefined)[] = [];
        const makeHost = (over: Partial<ControlMapHost>): ControlMapHost => ({
            phase: 'playing',
            mode: 'normal',
            services: null,
            board: { navigationHit: () => null, zoomHit: () => null },
            hudDy: 0,
            trayExpanded: false,
            trayCanExpand: false,
            reviveAvailable: false,
            calmOfferAvailable: false,
            clearDoubleAvailable: false,
            replayAvailable: false,
            levelCount: 1,
            isLastLevel: false,
            isArcFinalLevel: false,
            panel: {
                hitTest(_x: number, _y: number, _mode: string, assistVisible?: boolean) {
                    assistArgs.push(assistVisible);
                    return 'toggle-assist';
                },
            },
            clearPanel: {},
            finishPanel: {},
            sprintSettle: {},
            buyConfirmOpen: false,
            buyConfirmAdUsable: true,
            failConfirming: false,
            hourglassSlotEnabled: false,
            powerupBarVisible: false,
            ...over,
        } as unknown as ControlMapHost);
        expect(new ControlMap(makeHost({ phase: 'playing' })).hitUi(BTN_CENTER.x, BTN_CENTER.y)).toBe('locateHint');
        expect(new ControlMap(makeHost({ phase: 'paused' })).hitUi(0, 0)).toBe('toggle-assist');
        expect(assistArgs[0]).toBe(true);
    });

    it('屏外箭头与寻珠胶囊避让：落点恒在盘面带边界（现状几何不相交）+ 避让分支在场（静态门）', () => {
        // 6×5 盘 fit = CAMERA_ZOOM_MAX ⇒ 放大态门槛 `zoom > fit + PANORAMA_SHOW_DELTA` 永不满足；
        // 用 20×5 宽盘（fit ≈ 0.7）承载，判例 = board-camera S3 arrowH（30×30 同理）。
        const h = mkWideHarness('fh-ui-sc2-arrow');
        const game = h.game;
        const g = internalsOf(game);
        fillBoardInPlace(game);
        game.grid.setBead(0, 0, 4);
        expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0)；宽盘 pattern (c%3)+1 ⇒ 该格色 1 = 箭头唯一目标
        const slot = game.giveTrayBead(1);
        expect(game.selectTraySlot(slot)).toBe(true);
        g._board.camera.zoom = 2; // 直写相机三件套 + setZoom 刷新（⛔ 不走 _recomputeLayout，会重置 offset）
        g._board.camera.offsetX = 1000;
        g._board.camera.offsetY = -1000;
        g._board.setZoom(2);
        const snap = game.snapshot;
        expect(snap.offscreenArrowVisible).toBe(true);
        // 落点恒被钳在盘面带内缩边界（现状几何下与寻珠胶囊 y∈[466,514] 不可能相交）；
        // 避让分支（相交 ⇒ 上移 h+12）由下方静态门钉住，防几何演变后漏接。
        expect(snap.offscreenArrowY).toBeGreaterThanOrEqual(PUZZLE_BAND.yMin - 1e-6);
        expect(snap.offscreenArrowY).toBeLessThanOrEqual(PUZZLE_BAND.yMax + 1e-6);
        // 静态门：`_armArrowAt` 内含 LOCATE_HINT_RECT 上移避让（与全景 P1-8 同口径）。
        const src = read('src/game/beads-game/board-camera-controller.ts');
        expect(src).toContain('const lr = LOCATE_HINT_RECT;');
        expect(src).toContain('this._offscreenArrowY += lr.h + 12;');
    });
});

// ────────────────────────────── Scenario 3: 托盘可落位静态微标

describe('WXG-T-1206 · spec §6-3：托盘可落位静态微标', () => {
    function setup(h: Harness): BeadsGame {
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true); // 洞 (0,3) base1
        game.giveTrayBead(1); // 可落位色 1 ⇒ trayActionableMask bit1
        return game;
    }

    it('① 常态静态零闪烁：不同 pulseClock 两帧微光点逐字段一致', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc3-a');
        const snap = setup(h).snapshot;
        const a = warmDots(render({ ...snap, pulseClock: 0.1 }));
        const b = warmDots(render({ ...snap, pulseClock: 0.35 }));
        expect(a, '常态恰一枚静态微光点').toHaveLength(1);
        expect(b).toHaveLength(1);
        expect(b[0]).toEqual(a[0]); // 半径与 α 完全一致（零呼吸零闪烁）
        expect(a[0]!.r).toBe(TRAY_DOT_RADIUS_PX); // 固定半径
        expect(a[0]!.fill).toBe(withAlpha(TRAY_DOT_INK, TRAY_DOT_ALPHA_STATIC)); // 静态档（不调 breathe）
    });

    it('② 告警期放大 + 细外环强化（口径保留）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc3-b');
        const snap = setup(h).snapshot;
        const m = render({ ...snap, pulseClock: 0.1, trayFullAlertProgress: 0.5 }); // boost = 1
        const dots = warmDots(m);
        expect(dots).toHaveLength(1);
        expect(dots[0]!.r).toBe(TRAY_DOT_RADIUS_PX + 2); // 放大
        const rings = m.commands.filter(
            (c): c is CircleCmd => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(DOT_PREFIX),
        );
        expect(rings, '告警期恰一枚细外环').toHaveLength(1);
    });

    it('③ 托盘无可落位色（全色均无洞）⇒ 零圆点', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc3-c');
        const game = h.game;
        fillBoardInPlace(game); // 满盘无洞、托盘空 ⇒ trayActionableMask = 0
        const snap = game.snapshot;
        expect(snap.trayActionableMask).toBe(0);
        expect(warmDots(render(snap))).toHaveLength(0);
    });
});

// ────────────────────────────── Scenario 4: 挡路豆双向透视

describe('WXG-T-1206 · spec §6-4：挡路豆双向透视（盘面/托盘选中）', () => {
    function blockingFixture(h: Harness): BeadsGame {
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(1, 1, 5); // bead5 占 base2 目标格（挡路豆）
        return game;
    }

    it('盘面选中 A 色（0 空格）⇒ 挡路豆画状态环，零 fx.dim 键', () => {
        setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
        const h = mkHarness('wxgame.beads.test.fh-ui-sc4-a');
        const game = blockingFixture(h);
        game.grid.setBead(0, 0, 2); // bead2（色 2）错位在 base1 ⇒ 选中色 2
        expect(game.selectBoardBead(0, 0)).toBe(true);
        expect(game.snapshot.activeColorIdx).toBe(2);
        const ringInk = endpointOf(DEMO_BEAD_INKS, 2).lit;
        const cmds = render(game.snapshot).commands;
        // 挡路豆 = 折角线（非闭合 rect 圈），墨为 ringInk 叠 α
        const rings = cmds.filter((c) => c.kind === 'line');
        expect(rings.length, '挡路豆折角在场（盘面选中形态）').toBeGreaterThanOrEqual(8);
        expect(cmds.some((c) => c.kind === 'rect' && (c as { stroke?: string }).stroke === ringInk), '不再画闭合同色圈').toBe(false);
        void ringInk;
        for (const b of cmds.filter((c): c is Extract<RenderModel['commands'][number], { kind: 'blit' }> => c.kind === 'blit')) {
            expect(b.fx?.dim, 'dimMix 恒 0 ⇒ 全帧零 fx.dim 键').toBeUndefined();
        }
    });

    it('托盘选中 A 色（0 空格）⇒ 同一挡路豆画状态环（双向透视同源）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc4-b');
        const game = blockingFixture(h);
        game.grid.setBead(0, 0, 2);
        const slot = game.giveTrayBead(2); // 托盘色 2（无洞 ⇒ 不可落位，仅选中）
        expect(game.selectTraySlot(slot)).toBe(true);
        expect(game.snapshot.activeColorIdx).toBe(2);
        const ringInk = endpointOf(DEMO_BEAD_INKS, 2).lit;
        const cmds2 = render(game.snapshot).commands;
        expect(cmds2.filter((c) => c.kind === 'line').length, '挡路豆折角在场（托盘选中形态）').toBeGreaterThanOrEqual(8);
        expect(cmds2.some((c) => c.kind === 'rect' && (c as { stroke?: string }).stroke === ringInk)).toBe(false);
    });
});

// ────────────────────────────── Scenario 5: 目标瞬时收拢定位脉冲

describe('WXG-T-1206 · spec §6-5：目标收拢定位脉冲', () => {
    /** 渲染基座：phase 置 menu 关掉寻珠钮（防 hintBlue 计数混入），注入脉冲字段。 */
    function pulseSnap(game: BeadsGame, over: Partial<Parameters<typeof drawPlayPage>[1]>): Parameters<typeof drawPlayPage>[1] {
        return {
            ...game.snapshot,
            showLocateHint: false, // 关掉寻珠钮（防 hintBlue 计数混入；相位判断收在投影，守则 §20-3）
            locatePulseRow: 0,
            locatePulseCol: 3,
            locatePulseColorIdx: 1,
            ...over,
        };
    }

    it('① 正常态半径随进度单调收拢 + α 单峰 + 0 文字新增', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc5-a');
        const game = h.game;
        fillBoardInPlace(game);
        const lay = gridLayoutFor(game.grid.cols, game.grid.rows);
        const cx = lay.colCenterX(3);
        const cy = lay.rowCenterY(0);
        const a = ringsAt(render(pulseSnap(game, { locatePulseProgress: 0.25 })), cx, cy);
        const b = ringsAt(render(pulseSnap(game, { locatePulseProgress: 0.75 })), cx, cy);
        expect(a, 'p=0.25 恰一枚收拢环').toHaveLength(1);
        expect(b).toHaveLength(1);
        expect(b[0]!.r, '半径单调收拢（ease-out）').toBeLessThan(a[0]!.r);
        // `[WXG-T-1428]` source=0 并入三层夹心收拢环 ⇒ hintBlue 主环 α = sin(πp)（单峰非往复，旧 0.9 系数撤）。
        expect(a[0]!.stroke, 'α = sin(πp)（单峰非往复）').toBe(
            withAlpha(DEFAULT_PALETTE.hintBlue, Math.sin(0.25 * Math.PI)),
        );
        // 零文字新增：脉冲帧与静态帧 text 命令数一致。
        const texts = (m: RenderModel): number => m.commands.filter((c) => c.kind === 'text').length;
        expect(texts(render(pulseSnap(game, { locatePulseProgress: 0.5 })))).toBe(
            texts(render(pulseSnap(game, { locatePulseProgress: 0 }))),
        );
    });

    it('② reduceMotion ⇒ 半径与 α 跨进度恒定（零往复）', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc5-b');
        const game = h.game;
        fillBoardInPlace(game);
        const lay = gridLayoutFor(game.grid.cols, game.grid.rows);
        const at = (m: RenderModel): CircleCmd[] => ringsAt(m, lay.colCenterX(3), lay.rowCenterY(0));
        const a = at(render(pulseSnap(game, { reduceMotion: true, locatePulseProgress: 0.25 })));
        const b = at(render(pulseSnap(game, { reduceMotion: true, locatePulseProgress: 0.75 })));
        expect(a).toHaveLength(1);
        expect(b[0]).toEqual(a[0]); // 静态环逐字段一致
        expect(a[0]!.stroke).toBe(withAlpha(DEFAULT_PALETTE.hintBlue, 1));
    });

    it('③ 带外目标与常态 0 ⇒ 0 枚定位环图元', () => {
        const h = mkHarness('wxgame.beads.test.fh-ui-sc5-c');
        const game = h.game;
        fillBoardInPlace(game);
        const lay = gridLayoutFor(game.grid.cols, game.grid.rows);
        // 带外：row 12 的格心已落在 PUZZLE_BAND 之下（6×5 恒等相机）。
        const offY = lay.rowCenterY(12);
        expect(offY).toBeLessThan(PUZZLE_BAND.yMin);
        const off = ringsAt(render(pulseSnap(game, { locatePulseProgress: 0.5, locatePulseRow: 12 })), lay.colCenterX(3), offY);
        expect(off, '带外目标交给屏外箭头 ⇒ 零环').toHaveLength(0);
        const idle = ringsAt(render(pulseSnap(game, { locatePulseProgress: 0 })), lay.colCenterX(3), lay.rowCenterY(0));
        expect(idle, '常态 progress = 0 ⇒ 零图元').toHaveLength(0);
        // 静息档格心换算抽检：带内目标环心 = 格心（与 hitGridCell 同源几何）。
        const ring = ringsAt(render(pulseSnap(game, { locatePulseProgress: 0.5 })), lay.colCenterX(3), lay.rowCenterY(0))[0]!;
        expect(ring.x).toBeCloseTo(lay.colCenterX(3), 6);
        expect(ring.y).toBeCloseTo(lay.rowCenterY(0), 6);
    });
});
