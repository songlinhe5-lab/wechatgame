/**
 * `[WXG-T-609]` 关卡详情橱窗面板（Figma `192:42`）：从稿面拆出的独立资源接入判据。
 *
 * 只钉工程可证面：① 位图就绪 ⇒ 木牌之后恰一条 `showcase` blit，几何单源同 `LEVEL_DETAIL_GEO`；
 * ② 缺图 ⇒ 零 blit（纯木纹牌仍可读，⛔ 不叠程序化第二套玻璃框）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type PolygonCommand } from '@wxgame/framework';
import { BEAD_GAP, DESIGN_H, DESIGN_W, HANDDRAWN_STYLE_ID, LEVEL_DETAIL_GEO, LEVEL_DETAIL_TEXTURES } from '../src/config/tuning.js';
import { DEFAULT_BEAD_STYLE_ID } from '../src/config/bead-styles/registry.js';
import { LEVELS } from '../src/config/levels.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { levelDetailBand } from '../src/view/meta-layout.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { drawBeadFace, levelThumbFullCells } from '../src/view/menu-signage.js';
import { createWhitelistBeadTintRuntime, setBeadTintRuntime } from '../src/view/bead-render.js';
import { drawLevelDetailPage } from '../src/view/meta-level-detail-page.js';
import type { MetaViewData } from '../src/view/meta-types.js';

const data = (levelIndex = 0): MetaViewData => Object.freeze({
    overlay: 'level-detail', detailLevelIndex: levelIndex, detailLevel: LEVELS[levelIndex],
    // `[WXG-T-621]` 珠面跟随当前应用风格：详情帧也用非默认档 ⇒ 切片断言同时钉住 `styleId` 透传。
    beadStyle: HANDDRAWN_STYLE_ID,
    starsByLevel: [], wallSlots: [], wallLevels: [],
    reduceMotion: false, largeText: false,
}) as unknown as MetaViewData;

const frame = (ready: (id: string) => boolean, levelIndex = 0): readonly DrawCommand[] => {
    setMenuBitmapResolver(ready);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawLevelDetailPage(b, data(levelIndex), DEFAULT_PALETTE);
    return b.end().commands;
};
const panels = (cmds: readonly DrawCommand[]) => cmds.filter(
    (c) => c.kind === 'blit' && (c as { textureId: string }).textureId === LEVEL_DETAIL_TEXTURES.showcase,
) as readonly { x: number; y: number; w: number; h: number }[];

afterEach(() => setMenuBitmapResolver(undefined));

describe('[WXG-T-1179] 橱窗说明行缺省', () => {
    it('detailColorCount / detailBeadCount 缺省 ⇒ 第三行只显约时长（无色豆段）', () => {
        const cmds = frame(() => false);
        const texts = cmds.filter((c) => c.kind === 'text').map((c) => (c as { text?: string }).text ?? '');
        expect(texts.some((t) => t.includes('色·')), '色豆字段缺省 ⇒ 不画色豆段').toBe(false);
        expect(texts.some((t) => /^约 \d+ 分钟$/.test(t)), '第三行回退为仅约时长').toBe(true);
    });
});

describe('WXG-T-609 关卡详情橱窗面板', () => {
    it('位图就绪：恰一条 blit，几何 = 内容带单源（469×580，橱窗轴 = band.cx）', () => {
        const blits = panels(frame((id) => id === LEVEL_DETAIL_TEXTURES.showcase || id === LEVEL_DETAIL_TEXTURES.plaque));
        expect(blits).toHaveLength(1);
        // `[WXG-T-1220 §3.2-2]` 橱窗落位改 `levelDetailBand()`（tall 内容框单源）。
        const band = levelDetailBand();
        expect(blits[0]!.x).toBe(band.showcaseX);
        expect(blits[0]!.y).toBe(band.showcaseY);
        expect(blits[0]!.w).toBe(band.showcaseW);
        expect(blits[0]!.h).toBe(band.showcaseH);
    });

    it('缺图 ⇒ 不叠面板（纯木纹牌仍可读），零 showcase blit', () => {
        expect(panels(frame(() => false))).toHaveLength(0);
    });

    it('`[WXG-T-619/T-620]` 橱窗珠面 = 共享 `drawBeadFace` 同腿（与选关格同一珠体通道）', () => {
        const cmds = frame(() => false);
        // `[WXG-T-1220]` 槽几何 = band 单源：中心轴 = band.cx，底缘 = band.trayY（台面）。
        const band = levelDetailBand();
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const slot = {
            x: band.cx - fit.w / 2,
            y: band.trayY,
            w: fit.w,
            h: fit.h,
        };
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        // `[WXG-T-925/926]` 页面腿带珠面描边（drawBeadFace 内建）⇒ 参照腿同一条共享腿即可。
        // `[WXG-T-951 三裁]` `flat = true`（详情橱窗恒纯色）与页面腿同参，⛔ 改一侧必改另一侧。
        drawBeadFace(ref, LEVELS[0]!, slot.x, slot.y, slot.w, slot.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', true, BEAD_GAP, false, true);
        const refCmds = ref.end().commands;
        expect(refCmds.length).toBeGreaterThan(0);
        // 详情帧内**连续命令切片**（全 kind，不止 circle）与共享腿逐条一致 ⇒ 两页绘制方式同源；
        // 帧内另有少量非珠命令（道具图标等）允许在珠流前后存在 ⇒ 用连续切片比对。
        // `[WXG-T-620]` 珠体腿 = facet-4（rect/polygon/circle 混排）⇒ 旧「只比圆流」口径退役。
        const sig = (c: DrawCommand) => JSON.stringify(c);
        const frameSigs = cmds.map(sig);
        const refSigs = refCmds.map(sig);
        const at = frameSigs.indexOf(refSigs[0]!);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(frameSigs.slice(at, at + refSigs.length)).toEqual(refSigs);
    });

    // `[WXG-T-918]` 用户令「图案需要落在托盘上，而且图案要居中显示」：宽盘（第 7 关 14×8）
    // 是最能区分的样本 —— 若仍走槽内垂直居中，底缘会离托盘面（旧 240 槽为 35.7）。
    it('`[WXG-T-918]` 图案落托盘 + 居中：宽盘底缘贴托盘面、水平轴 = 橱窗轴', () => {
        const idx = 6;
        const lv = LEVELS[idx]!;
        const cmds = frame(() => false, idx);
        // `[WXG-T-1220]` 台面 / 橱窗轴 = band 单源。
        const band = levelDetailBand();
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = band.trayY;
        const slotX = band.cx - fit.w / 2;
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        drawBeadFace(ref, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', true, BEAD_GAP, false, true);
        const refCmds = ref.end().commands;
        const sig = (c: DrawCommand) => JSON.stringify(c);
        const at = cmds.map(sig).indexOf(sig(refCmds[0]!));
        expect(at, '页面帧必须含「底对齐」珠流（旧居中腿对宽盘会整体上浮）').toBeGreaterThanOrEqual(0);
        expect(cmds.map(sig).slice(at, at + refCmds.length)).toEqual(refCmds.map(sig));
        // 水平：珠面栅格中心 = 橱窗轴（= band.cx，`[WXG-T-1220]` 橱窗随内容轴居中）。
        const pitch = Math.min(fit.w / lv.cols, fit.h / lv.rows);
        const gridCx = slotX + (fit.w - lv.cols * pitch) / 2 + (lv.cols * pitch) / 2;
        const showcaseCx = band.cx;
        expect(gridCx).toBeCloseTo(showcaseCx, 6);
    });

    // `[WXG-T-1038/1040]` 详情珠面 = 格距 − 缝；描边贴整体轮廓外延并按半带宽抬升 ⇒
    // 轮廓外缘恰压台面接触线（不越线，也不留可见空隙）。
    it('`[WXG-T-1038/1040]` 详情留缝珠：轮廓外缘恰压台面接触线、珠面不越线', () => {
        const lv = LEVELS[0]!;
        // `[WXG-T-1220]` 台面 / 槽轴 = band 单源。
        const band = levelDetailBand();
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = band.trayY;
        const slotX = band.cx - fit.w / 2;
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', true, BEAD_GAP, false, true);
        const model = b.end();
        const polys = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
        expect(polys.length, '整体轮廓腿已画（纯色档下 polygon = 描边，与刻面档同几何）').toBeGreaterThan(0);
        let minY = Infinity;
        for (const p of polys) {
            const v = polygonVertices(model, p);
            for (let k = 1; k < v.length; k += 2) {
                expect(v[k]!, '底缘不得压到台面接触线以下').toBeGreaterThanOrEqual(trayY - 1e-6);
                minY = Math.min(minY, v[k]!);
            }
        }
        expect(minY, '轮廓外缘应恰压台面接触线（抬升量 = 半带宽 + 半 bleed）').toBeCloseTo(trayY, 6);
    });
    it('[WXG-T-1052] 留缝档按有墨包围盒 contain-fit：底缘仍压台面 + 图案填满展示框', () => {
        // 用户 2026-11-24 报「图案没有落在底座上，图形大小有点小」：曼陀罗第 9 关（`L00009`）
        // 是 30×30 名义阵，但内容只占 rows/cols **1..28**（四周各 1 空行/列）⇒ 旧口径按名义阵布局
        // ⇒ 底空 1 行 × pitch 11.3 = 悬空 11.3px，且 pitch 被 30 摊薄使图案只有 317²（框 340²）。
        // 判据 = ①轮廓外沿仍压台面（不悬空）；②垂直跨度 ≈ 展示框高（contain-fit 填满）。
        const lv = LEVELS[8]!;
        // `[WXG-T-1220]` 台面 / 槽轴 = band 单源。
        const band = levelDetailBand();
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = band.trayY;
        const slotX = band.cx - fit.w / 2;
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', true, BEAD_GAP, false, true);
        const model = b.end();
        const polys = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
        expect(polys.length, '整体轮廓腿已画（纯色档下 polygon = 描边）').toBeGreaterThan(0);
        let minY = Infinity;
        let maxY = -Infinity;
        for (const p of polys) {
            const v = polygonVertices(model, p);
            for (let k = 1; k < v.length; k += 2) {
                expect(v[k]!, '底缘不得压到台面接触线以下').toBeGreaterThanOrEqual(trayY - 1e-6);
                minY = Math.min(minY, v[k]!);
                maxY = Math.max(maxY, v[k]!);
            }
        }
        expect(minY, '轮廓外缘仍压台面接触线（⛔ 底空行不得再留 11px 悬空）').toBeCloseTo(trayY, 1);
        expect(maxY - minY, '图案填满展示框高（contain-fit;名义阵只有 28/30 ⇒ ≈317）')
            .toBeGreaterThan(fit.h - 6);
    });
});

/**
 * `[WXG-T-951 修订 · 用户 2026-12-11 拍板]` 橱窗（大 4 倍）允许走 tint 臂。
 * 实测病灶：详情页矢段 72ms、6090 笔 / 4368 令（笔令比 139% = facet 珠面每条命令多次下笔）。
 * ⛔ 两腿**必须同进同退**：只开珠体 ⇒ `drawTargetTile` 回落主 `Graphics` rect，
 * 而宿主 `graphics` 恒在 blit 载体之上 ⇒ 底块反盖珠体、珠面整片消失。
 *
 * `[WXG-T-951 三裁 · 用户 2026-12-12 拍板]` 页面腿现 `flat = true` ⇒ **珠体 blit 归零**，tint 臂只剩
 * **底块一条腿**（仍是 blit，⛔ 不回落主 Graphics rect——否则又回到「盖住底色」那条老路）。
 * 本组用例因此改钉「每珠 1 blit（底 tile）+ 1 rect（纯色方块）」与「不传 tintArm ⇒ blit 归零」。
 */
describe('[WXG-T-951 修订] 橱窗 tint 臂', () => {
    const face = (tintArm: boolean): readonly DrawCommand[] => {
        const band = levelDetailBand();
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(
            b, LEVELS[0]!, band.cx - fit.w / 2, band.trayY, fit.w, fit.h,
            DEFAULT_PALETTE, undefined, DEFAULT_BEAD_STYLE_ID, undefined, 'bottom', true, BEAD_GAP, false, tintArm,
        );
        return b.end().commands;
    };
    const sig = (cmds: readonly DrawCommand[]): string[] => cmds.map((c) => JSON.stringify(c));

    afterEach(() => setBeadTintRuntime(undefined));

    it('未注入 tint 运行时 ⇒ 传 tintArm 与否逐字节相同（矢量臂回归锚）', () => {
        expect(sig(face(true))).toEqual(sig(face(false)));
    });

    it('注入 ⇒ 每珠恰 1 条底 tile blit + 1 条纯色 rect（三裁后退珠体 blit，底块仍走图集）', () => {
        setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
        const cmds = face(true);
        const beads = levelThumbFullCells(LEVELS[0]!).length / 3;
        expect(beads).toBeGreaterThan(0);
        // 纯色档：底块 = blit（恒在 blit 载体之下，不被主 Graphics 盖），珠体 = 一条色板基色 rect。
        expect(cmds.filter((c) => c.kind === 'blit'), '底块全走 tile blit').toHaveLength(beads);
        expect(cmds.filter((c) => c.kind === 'rect'), '珠体 = 每珠一条纯色 rect').toHaveLength(beads);
        expect(cmds.filter((c) => c.kind === 'circle'), '珠体矢量孔环/孔底归零').toHaveLength(0);
        // T-928：轮廓（polygon）仍在且是末笔 ⇒ 描边仍盖在珠面之上
        expect(cmds[cmds.length - 1]!.kind).toBe('polygon');
    });

    it('⛔ 不传 tintArm ⇒ 底块回落主 Graphics rect（其余缩略消费方零变化）', () => {
        setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
        const cmds = face(false);
        expect(cmds.filter((c) => c.kind === 'blit'), '默认不传 ⇒ 恒矢量臂').toHaveLength(0);
        expect(cmds.filter((c) => c.kind === 'rect'), '底块 + 纯色珠体同走矢量 rect').not.toHaveLength(0);
    });
});
