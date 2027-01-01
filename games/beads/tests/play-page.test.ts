/**
 * UI-41 · PlayPage 对局页基础场景（ADR-0032 §5 / §12）。
 *
 * 验收原文：「对局金样本对拍；棋盘输入测试全绿」。
 * - 金样本零差异由 `ui-golden.test.ts` 的 playing 态承担（本文件不复制夹具）；
 * - 本文件钉住三件：① 门面 = `drawPlayPage` + 结算层的前缀等价；② 绘制/命中同源
 *   （齿轮 / 托盘槽 / 道具卡 / 展开钮）；③ 静态门（旧文件不再自带这些 draw，且主菜单
 *   齿轮仍复用同一函数）。
 */
import { afterEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder, type BlitCommand, type RenderModel } from '@wxgame/framework';
import {
    BEAD_CARD,
    BEAD_CELL,
    DESIGN_H,
    DESIGN_W,
    HUD_BAND,
    MENU_TEXTURES,
    POWERUP_TYPES,
    TRAY_BASE_SLOTS,
    TRAY_BAND,
    TRAY_DOT_RADIUS_PX,
    TIMER_CAPSULE,
    expandButtonLayout,
    powerupCardRects,
    trayLayout,
} from '../src/config/tuning.js';
import { hitExpandButton, hitGear, hitPowerupCard, hitTraySlot } from '../src/game/beads-game/hit-test.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf } from '../src/view/palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, pinIdentityCamera, simpleTestLevel, type Harness } from './helpers.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string): string => readFileSync(resolve(SRC_ROOT, rel), 'utf8');

function harness(): Harness {
    return createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel()],
        saveKey: 'wxgame.beads.test.ui41',
    });
}

function modelOf(fn: (b: RenderModelBuilder) => void): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    fn(b);
    return b.end();
}

afterEach(() => setBeadTintRuntime(undefined));

describe('UI-41 · PlayPage', () => {
    it('门面等价：buildBeadsFrame 的前缀 ≡ drawPlayPage（结算层只在其后追加）', () => {
        const h = harness();
        const full = modelOf((b) => buildBeadsFrame(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS));
        const play = modelOf((b) =>
            drawPlayPage(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, h.game.snapshot.phase === 'playing'),
        );
        expect(play.commands.length).toBeGreaterThan(0);
        expect(full.commands.slice(0, play.commands.length)).toEqual(play.commands);
    });

    it('绘制 / 命中同源：齿轮、托盘槽、道具卡、展开钮的中心都能被同一布局命中', () => {
        const gearCy = (HUD_BAND.yMin + HUD_BAND.yMax) / 2;
        expect(hitGear(60, gearCy, 0)).toBe(true);

        const lay = trayLayout(Math.ceil(TRAY_BASE_SLOTS / 12), DESIGN_W);
        for (let idx = 0; idx < 6; idx++) {
            const row = Math.floor(idx / 12);
            const col = idx % 12;
            expect(hitTraySlot(lay.slotCenterX(col), lay.slotCenterY(row), TRAY_BASE_SLOTS, DESIGN_W)).toBe(idx);
        }

        const cards = powerupCardRects();
        for (let i = 0; i < cards.length; i++) {
            const r = cards[i]!;
            expect(hitPowerupCard(r.x + r.w / 2, r.bottom + r.h / 2)).toBe(POWERUP_TYPES[i]);
        }

        // v1.83：第三参数语义由「已扩容」改为 **`canExpand`**（还能不能再升一档）。
        const btn = expandButtonLayout();
        expect(hitExpandButton(btn.x + btn.w / 2, btn.bottom + btn.h / 2, true)).toBe(true);
        expect(hitExpandButton(btn.x + btn.w / 2, btn.bottom + btn.h / 2, false)).toBe(false);
    });

    it('静态门：对局页绘制单源，旧门面不再自带 HUD / 棋盘 / 托盘 / 道具带 / 缩放', () => {
        const play = read('src/view/play-page.ts');
        const vm = read('src/view/view-model.ts');
        // `[WXG-T-1085 · 用户 2026-11-26 实帧「时间胶囊被珠面压住」]` `drawHud` 移到末尾：
        // 常驻 UI 恒在最上层，压在盘面珠与特效之上（旧序 HUD 先画 ⇒ 被珠盖）。
        const order = [
            'drawGrid(builder, snap, palette, inks);',
            'drawZoomControls(builder, snap, palette, zoomControlsVisible);',
            'drawTray(builder, snap, palette, inks);',
            'drawExpandButton(builder, snap, palette);',
            'drawPowerupBand(builder, snap, palette);',
            'drawHud(builder, snap, palette);',
        ];
        let at = -1;
        for (const call of order) {
            const next = play.indexOf(call);
            expect(next).toBeGreaterThan(at);
            at = next;
        }
        expect(play).toContain('export function drawPlayPage(');
        expect(play).toContain('export function drawGear(');
        expect(vm).toContain('drawPlayPage(builder, snap, palette, inks, snap.showZoomControl);');
        for (const gone of ['function drawHud(', 'function drawGrid(', 'function drawTray(', 'function drawPowerupBand(', 'function drawZoomControls(', 'export function drawGear(']) {
            expect(vm).not.toContain(gone);
        }
        // WXG-T-420 T7：顶栏齿轮画法复用腿随 `drawTopbar` 搬到 `meta-menu.ts`（判例 K-183 ⇒ 守卫跟着迁移）。
        expect(read('src/view/meta-menu.ts')).toContain("import { drawGear } from './play-page.js';");
    });
    it('[WXG-T-1122] 托盘珠命中 tint 臂：多一颗托盘珠 ⇒ 多一次 bead mask 查询', () => {
        const h = harness();
        let beadQueries = 0;
        setBeadTintRuntime({
            getMaskId(kind) {
                if (kind === 'bead') beadQueries++;
                return `tex:${kind}`;
            },
        });
        const draw = () =>
            modelOf((b) => drawPlayPage(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, true));
        draw();
        const before = beadQueries;
        expect(h.game.giveTrayBead(1), '托盘须有空槽').toBeGreaterThanOrEqual(0);
        draw();
        expect(beadQueries - before, '⛔ 托盘珠未走 tint 臂（forceVector 回潮即红）').toBe(1);
    });

    it('[WXG-T-1122] 抬起珠仍走 tint/blit，放大只走 lift 通道，影走中间矢量层', () => {
        const h = createBeadsHarness({
            seed: 'lift-bitmap-arm',
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.lift-bitmap-arm',
        });
        h.game.goToLevel(0);
        pinIdentityCamera(h.game);
        expect(h.game.grid.fill(1, 2, 1)).toBe(true);
        expect(h.game.grid.fill(2, 2, 1)).toBe(true);
        expect(h.game.selectBoardBead(2, 2)).toBe(true);
        expect(h.game.snapshot.boardGroupCount).toBe(2);

        let beadQueries = 0;
        setBeadTintRuntime({
            getMaskId(kind) {
                if (kind === 'bead') beadQueries++;
                return `tex:${kind}`;
            },
        });
        const drawAt = (liftProgress: number) =>
            modelOf((b) =>
                drawPlayPage(
                    b,
                    { ...h.game.snapshot, liftProgress },
                    DEFAULT_PALETTE,
                    DEMO_BEAD_INKS,
                    true,
                ),
            );
        const rest = drawAt(0);
        const restingQueries = beadQueries;
        const up = drawAt(0.5);
        expect(beadQueries - restingQueries, '⛔ 抬起珠退出 tint 臂回潮').toBe(2);

        const beadBlits = (m: RenderModel) =>
            m.commands.filter((c): c is BlitCommand => c.kind === 'blit' && c.textureId === 'tex:bead');
        const restBlits = beadBlits(rest);
        const upBlits = beadBlits(up);
        expect(restBlits).toHaveLength(2);
        expect(upBlits, '抬起态珠子仍在位图臂').toHaveLength(2);
        expect(upBlits.some((c) => c.w > BEAD_CELL + 1e-6), '抬起放大未补回位图尺寸').toBe(true);
        expect(
            upBlits.every((c) => c.w <= BEAD_CELL * (1 + BEAD_CARD.liftScaleGain) + 1e-6),
            '⛔ 位图放大越过 4% 上界',
        ).toBe(true);

        const overTileShadows = (m: RenderModel) =>
            m.commands.filter((c) => c.kind === 'polygon' && (c as { overTiles?: boolean }).overTiles === true);
        expect(overTileShadows(rest)).toHaveLength(0);
        expect(overTileShadows(up).length, '抬起影必须夹在 tile 与珠之间').toBeGreaterThanOrEqual(2);
    });

    it('[WXG-T-1148 S3] 默认静态帧不新增胶囊/箭头图元', () => {
        const h = harness();
        const cmds = modelOf((b) =>
            drawPlayPage(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        ).commands;
        expect(cmds.some((c) => c.kind === 'text' && c.text === '全景')).toBe(false);
        expect(cmds.some((c) => c.kind === 'text' && c.text === '返回')).toBe(false);
        expect(h.game.snapshot.panoramaMode).toBe(0);
        expect(h.game.snapshot.offscreenArrowVisible).toBe(false);
    });

    it('[WXG-T-1148 S3] 全景胶囊几何与热区同心，返回态只切文案', () => {
        const h = harness();
        const x = 750 - 20 - 72;
        const y = TRAY_BAND.yMax + 16;
        const draw = (panoramaMode: number) =>
            modelOf((b) =>
                drawPlayPage(b, { ...h.game.snapshot, panoramaMode }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
            ).commands;
        const wide = draw(1);
        const label = wide.find((c) => c.kind === 'text' && c.text === '全景') as Extract<(typeof wide)[number], { kind: 'text' }> | undefined;
        expect(label).toBeTruthy();
        expect(label!.x).toBeCloseTo(x + 36, 6);
        expect(label!.y).toBeCloseTo(y + 24, 6);
        expect(
            wide.some((c) => c.kind === 'rect' && c.x === x && c.y === y && c.w === 72 && c.h === 48),
            '胶囊视觉 = 72×48 冻结几何',
        ).toBe(true);
        const back = draw(2);
        expect(back.some((c) => c.kind === 'text' && c.text === '返回')).toBe(true);
        expect(back.some((c) => c.kind === 'text' && c.text === '全景')).toBe(false);
    });

    it('[WXG-T-1148 S3 → WXG-T-1359] 屏外方向徽章用目标色圆点并落在快照给出的内缩边界', () => {
        const h = harness();
        const colorIdx = 2;
        const base = modelOf((b) =>
            drawPlayPage(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const withArrow = modelOf((b) =>
            drawPlayPage(
                b,
                {
                    ...h.game.snapshot,
                    offscreenArrowVisible: true,
                    offscreenArrowX: 28,
                    offscreenArrowY: 600,
                    offscreenArrowAngle: -Math.PI / 2,
                    offscreenArrowColorIdx: colorIdx,
                },
                DEFAULT_PALETTE,
                DEMO_BEAD_INKS,
                true,
            ),
        );
        const fill = endpointOf(DEMO_BEAD_INKS, colorIdx).lit;
        type CircleCommand = Extract<RenderModel['commands'][number], { kind: 'circle' }>;
        const dots = (m: RenderModel) =>
            m.commands.filter(
                (c): c is CircleCommand => c.kind === 'circle' && c.fill === fill && c.r === 8,
            );
        const added = dots(withArrow).filter(
            (d) => !dots(base).some((b) => Math.abs(b.x - d.x) < 0.01 && Math.abs(b.y - d.y) < 0.01),
        );
        expect(added.length, '目标色圆点恰新增一枚徽章点').toBe(1);
        expect(added[0]!.x).toBeCloseTo(28, 6);
        expect(added[0]!.y).toBeCloseTo(600, 6);
        // 暖纸白圆徽章 + 外缘方向指针（木色多边形）
        expect(
            withArrow.commands.some(
                (c) => c.kind === 'circle' && c.fill === DEFAULT_PALETTE.panel && c.r === 22,
            ),
        ).toBe(true);
        expect(
            withArrow.commands.some((c) => c.kind === 'polygon' && c.fill === DEFAULT_PALETTE.woodFace),
        ).toBe(true);
    });

    it('[WXG-T-1088] 托盘面板**不沉底**（提 graphics 压盘面珠），槽/珠同层走矢量', () => {
        // 用户 2026-11-26 点头：「底槽背景要盖在珠面上面」。面板必须离开 `back`（blit 之下）才压得住
        // 盘面珠；配套把托盘槽/珠 `forceVector`（否则会被面板自己盖住）。三者同层后由绘制序决定。
        const h = harness();
        const cmds = modelOf((b) =>
            drawPlayPage(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        ).commands;
        const rows = Math.ceil(h.game.snapshot.traySlots.length / 12);
        const lay = trayLayout(rows, DESIGN_W);
        const panel = cmds.find(
            (c) => c.kind === 'rect' && c.x === lay.panelX && c.y === lay.panelBottom && c.w === lay.panelW,
        ) as { back?: boolean } | undefined;
        expect(panel, '托盘面板 rect 存在').toBeTruthy();
        expect(panel!.back ?? false, '⛔ 面板必须提层（否则压不住盘面珠）').toBe(false);
        expect(
            cmds.filter((c) => c.kind === 'line' && (c as { back?: boolean }).back === true).length,
            '托盘内阴影须与面板同层',
        ).toBe(0);
        expect(cmds.filter((c) => c.kind === 'clip').length, '⛔ 不靠裁剪盘面').toBe(0);
    });

    it('[WXG-T-1151 · T-Fix-02] 满槽告警强化组首槽微光点：progress>0 放大+外环，progress=0 零新增图元', () => {
        const h = harness();
        const game = h.game;
        expect(game.giveTrayBead(1), '托盘须有空槽').toBeGreaterThanOrEqual(0); // 组首槽持色 1
        const mask = 1 << 1;
        const DOT_INK = 'rgba(255,246,232,'; // TRAY_DOT_INK = #FFF6E8（⛔ 不新增裸 hex，同源色）
        const draw = (progress: number) =>
            modelOf((b) =>
                drawPlayPage(
                    b,
                    { ...game.snapshot, trayActionableMask: mask, trayFullAlertProgress: progress },
                    DEFAULT_PALETTE,
                    DEMO_BEAD_INKS,
                    true,
                ),
            );
        type Circle = Extract<RenderModel['commands'][number], { kind: 'circle' }>;
        const dots = (m: RenderModel) =>
            m.commands.filter(
                (c): c is Circle => c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(DOT_INK),
            );
        const rings = (m: RenderModel) =>
            m.commands.filter(
                (c): c is Circle => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(DOT_INK),
            );
        const calm = draw(0);
        const alert = draw(0.5); // boost = sin(0.5π) = 1（非 reduceMotion 档）
        // [WXG-T-1206 · beads-flow-hint-ui §3.4-2] 常态静态微标恢复（[WXG-T-1173 · spec §3.5]
        // 「仅告警期才画」反转，K-053 划线）：progress=0 恰一枚**静态**微光点
        //（半径 = 基准、α = `TRAY_DOT_ALPHA_STATIC`，零呼吸零外环）。
        expect(dots(calm), 'progress=0 ⇒ 恰一枚常态静态微光点').toHaveLength(1);
        expect(dots(calm)[0]!.r, '常态微光点半径 = 基准（零放大）').toBe(TRAY_DOT_RADIUS_PX);
        expect(dots(calm)[0]!.fill, '常态静态档 α = TRAY_DOT_ALPHA_STATIC（不调 breathe）').toBe(`${DOT_INK}0.85)`);
        expect(rings(calm), '⛔ progress=0 不得出现强化外环').toHaveLength(0);
        // progress > 0 ⇒ 半径放大 + α 拉满（TRAY_DOT_ALPHA_MAX=0.95）+ 叠绘同源细外环
        expect(dots(alert)).toHaveLength(1);
        expect(dots(alert)[0]!.r, '告警期微光点放大').toBe(TRAY_DOT_RADIUS_PX + 2);
        expect(dots(alert)[0]!.fill).toBe(`${DOT_INK}0.95)`);
        expect(rings(alert), '告警期恰一枚细外环').toHaveLength(1);
        expect(rings(alert)[0]!.r).toBe(TRAY_DOT_RADIUS_PX + 6);
        expect(rings(alert)[0]!.stroke).toBe(`${DOT_INK}1)`);
        // [WXG-T-1206] calm 已有点 ⇒ 强化腿增量 = 外环 + 面板告警描边恰两枚
        expect(alert.commands.length - calm.commands.length, '告警腿增量 = 外环 + 面板告警描边恰两枚').toBe(2);
    });
});

/**
 * `[WXG-T-1179]` 倒计时前半哑色（spec §6.3/6.4）：数字腿 = `UI_FONT.timer` 文字；
 * 前半 `textDim` / 后半 `text` / 告急 `danger` 三档 + `timeTotal=0` 不 NaN；图标腿不动。
 */
describe('方案 D · 对局页暖木作坊 UI 与安全区规则', () => {
    type TextCmd = { kind: 'text'; text: string; font?: string; fill?: string; x: number; y: number };
    type RectCmd = { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string };

    it('倒计时木牌：常态奶油字 + 告急态纯白字与红色警示牌', () => {
        const h = harness();
        const normal = modelOf((b) => drawPlayPage(
            b, { ...h.game.snapshot, remaining: 120, timeTotal: 120, urgent: false }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true,
        ));
        const urgent = modelOf((b) => drawPlayPage(
            b, { ...h.game.snapshot, remaining: 8, timeTotal: 120, urgent: true }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true,
        ));
        const normalTimer = (normal.commands as unknown as TextCmd[]).find((c) => c.kind === 'text' && c.font === UI_FONT.stat)!;
        const urgentTimer = (urgent.commands as unknown as TextCmd[]).find((c) => c.kind === 'text' && c.font === UI_FONT.stat)!;
        expect(normalTimer.fill).toBe('#FFFAED');
        expect(urgentTimer.fill).toBe('#FFFFFF');
        expect((urgent.commands as unknown as RectCmd[]).some((c) => c.kind === 'rect' && c.fill === '#B82527')).toBe(true);
    });

    it('闹钟面板与安全区域 top 保持 safeGap 距离，关标 = 「第X-X关 大关名 小关名」（WXG-T-1254）', () => {
        const h = harness();
        const m = modelOf((b) => drawPlayPage(
            b,
            { ...h.game.snapshot, safeTop: 140, capsuleBottom: 0, hudDy: 0, levelName: '小猫咪' },
            DEFAULT_PALETTE,
            DEMO_BEAD_INKS,
            true,
        ));
        const cmds = m.commands as unknown as TextCmd[];
        const timer = cmds.find((c) => c.kind === 'text' && c.font === UI_FONT.stat)!;
        // 顶缘 <= DESIGN_H - safeTop - 12 (safeGap)（`[WXG-T-1353]` 胶囊高 52 ⇒ 半高 26）
        expect(timer.y + TIMER_CAPSULE.h / 2).toBeLessThanOrEqual(DESIGN_H - 140 - 12);
        const levelInfo = cmds.find((c) => c.kind === 'text' && c.text.includes('小猫咪'))!;
        // 2026-12-12 用户令：普通关关标 = 「第X-X关 大关名 小关名」（X = 大关序号 / 大关内序号）
        expect(levelInfo.text).toBe('第1-1关 初见集 小猫咪');
        expect(levelInfo.text).not.toContain('大关');
        expect(levelInfo.y).toBeLessThan(timer.y);
    });

    it('左上角设置按钮热区与主界面规则一致（x=58, y=1278）', () => {
        expect(hitGear(58, 1278, 0)).toBe(true);
        expect(hitGear(14, 1278, 0)).toBe(true);
        expect(hitGear(102, 1278, 0)).toBe(true);
        expect(hitGear(5, 1278, 0)).toBe(false);
    });

    it('一档/二档可扩展时预览行画正常底槽+透明度渐变蒙版，不可扩展时不画', () => {
        const h = harness();
        const collectRects = (cmds: readonly unknown[]): RectCmd[] => {
            const out: RectCmd[] = [];
            for (const c of cmds as Array<{ kind?: string; children?: unknown[] }>) {
                if (c.kind === 'rect') out.push(c as unknown as RectCmd);
                if (Array.isArray(c.children)) out.push(...collectRects(c.children));
            }
            return out;
        };
        const withPreview = modelOf((b) => drawPlayPage(
            b,
            { ...h.game.snapshot, trayCanExpand: true },
            DEFAULT_PALETTE,
            DEMO_BEAD_INKS,
            true,
        ));
        const gradMasks = collectRects(withPreview.commands).filter(
            (r) => typeof r.fill === 'string' && r.fill.startsWith('rgba(38,19,6,'),
        );
        expect(gradMasks.length).toBe(4);

        const noPreview = modelOf((b) => drawPlayPage(
            b,
            { ...h.game.snapshot, trayCanExpand: false },
            DEFAULT_PALETTE,
            DEMO_BEAD_INKS,
            true,
        ));
        const noGradMasks = collectRects(noPreview.commands).filter(
            (r) => typeof r.fill === 'string' && r.fill.startsWith('rgba(38,19,6,'),
        );
        expect(noGradMasks.length).toBe(0);
    });

    it('顶部闹钟胶囊与左上暂停钮在真机安全区下严格水平齐平（命中同源）', () => {
        const h = harness();
        const safeTop = 88;
        const capsuleBottom = 160;
        const designH = 1625;
        const hudDy = (designH - DESIGN_H) - capsuleBottom;
        const m = modelOf((b) =>
            drawPlayPage(
                b,
                { ...h.game.snapshot, hudDy, safeTop, capsuleBottom },
                DEFAULT_PALETTE,
                DEMO_BEAD_INKS,
                true,
            ),
        );
        const timer = (m.commands as unknown as TextCmd[]).find(
            (c) => c.kind === 'text' && c.font === UI_FONT.stat,
        )!;
        // 顶缘 = screenH - safeTop - safeGap(12) = 1625 - 88 - 12 = 1525
        expect(timer.y + TIMER_CAPSULE.h / 2).toBe(designH - safeTop - 12);
        const pauseBtn = (m.commands as unknown as Array<{ kind: string; x?: number; y?: number; r?: number }>).find(
            (c) => c.kind === 'circle' && c.x === 58 && c.r === 25,
        );
        expect(pauseBtn).toBeDefined();
        expect(pauseBtn!.y).toBe(timer.y);
        expect(hitGear(58, timer.y, hudDy, safeTop, capsuleBottom)).toBe(true);
    });

    it('右侧「全景/返回」按钮走纹理图 blit（不走纯矢量底），左侧寻珠钮常驻开启（D2=C）', () => {
        const h = harness();
        expect(h.game.snapshot.showLocateHint).toBe(true);
        setMenuBitmapResolver(() => true);
        try {
            const m = modelOf((b) =>
                drawPlayPage(
                    b,
                    { ...h.game.snapshot, panoramaMode: 1 },
                    DEFAULT_PALETTE,
                    DEMO_BEAD_INKS,
                    true,
                ),
            );
            const hasPanoramaTex = m.commands.some(
                (c) => c.kind === 'blit' && c.textureId === MENU_TEXTURES.btnCancel9s,
            );
            expect(hasPanoramaTex).toBe(true);
            expect(m.commands.some((c) => c.kind === 'text' && c.text === '全景')).toBe(true);
        } finally {
            setMenuBitmapResolver(() => false);
        }
    });
});
