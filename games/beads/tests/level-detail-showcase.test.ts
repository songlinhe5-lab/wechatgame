/**
 * `[WXG-T-609]` 关卡详情橱窗面板（Figma `192:42`）：从稿面拆出的独立资源接入判据。
 *
 * 只钉工程可证面：① 位图就绪 ⇒ 木牌之后恰一条 `showcase` blit，几何单源同 `LEVEL_DETAIL_GEO`；
 * ② 缺图 ⇒ 零 blit（纯木纹牌仍可读，⛔ 不叠程序化第二套玻璃框）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type PolygonCommand } from '@wxgame/framework';
import { BEAD_GAP, DESIGN_H, DESIGN_W, HANDDRAWN_STYLE_ID, LEVEL_DETAIL_GEO, LEVEL_DETAIL_TEXTURES } from '../src/config/tuning.js';
import { LEVELS } from '../src/config/levels.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { levelDetailPlate } from '../src/view/meta-layout.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { drawBeadFace } from '../src/view/menu-signage.js';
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
    it('detailColorCount / detailBeadCount 缺省 ⇒ 零说明行命令（旧字面量仍编译）', () => {
        const cmds = frame(() => false);
        expect(
            cmds.filter((c) => c.kind === 'text' && /^\d+ 色 · \d+ 豆$/.test((c as { text?: string }).text ?? '')),
            '任一字段缺省 ⇒ 不画',
        ).toHaveLength(0);
    });
});

describe('WXG-T-609 关卡详情橱窗面板', () => {
    it('位图就绪：恰一条 blit，几何 = Figma 192:42（469×638，帧内 @143,376）', () => {
        const blits = panels(frame((id) => id === LEVEL_DETAIL_TEXTURES.showcase || id === LEVEL_DETAIL_TEXTURES.plaque));
        expect(blits).toHaveLength(1);
        const s = LEVEL_DETAIL_GEO.showcase;
        const plate = levelDetailPlate();
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        expect(blits[0]!.x).toBe(plate.x + (s.x - LEVEL_DETAIL_GEO.plate.x));
        expect(blits[0]!.y).toBe(plate.y + (DESIGN_H - s.yDown - s.h - plateY));
        expect(blits[0]!.w).toBe(s.w);
        expect(blits[0]!.h).toBe(s.h);
    });

    it('缺图 ⇒ 不叠面板（纯木纹牌仍可读），零 showcase blit', () => {
        expect(panels(frame(() => false))).toHaveLength(0);
    });

    it('`[WXG-T-619/T-620]` 橱窗珠面 = 共享 `drawBeadFace` 同腿（与选关格同一珠体通道）', () => {
        const cmds = frame(() => false);
        const thumb = LEVEL_DETAIL_GEO.thumb;
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const plate = levelDetailPlate();
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        // `[WXG-T-918]` 槽几何新口径：中心 = 橱窗面板轴、下缘 = 内容框底（托盘面）；
        // `[WXG-T-924]` 展示框改取 `thumbFit`（底锚仍由 `thumb` 框下缘推出）。
        const slot = {
            x: plate.x + (LEVEL_DETAIL_GEO.showcase.x + LEVEL_DETAIL_GEO.showcase.w / 2 - fit.w / 2 - LEVEL_DETAIL_GEO.plate.x),
            y: plate.y + (DESIGN_H - thumb.yDown - thumb.h - plateY),
            w: fit.w,
            h: fit.h,
        };
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        // `[WXG-T-925/926]` 页面腿带珠面描边（drawBeadFace 内建）⇒ 参照腿同一条共享腿即可。
        drawBeadFace(ref, LEVELS[0]!, slot.x, slot.y, slot.w, slot.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', false, BEAD_GAP);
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
        const plate = levelDetailPlate();
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        const thumb = LEVEL_DETAIL_GEO.thumb;
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = plate.y + (DESIGN_H - thumb.yDown - thumb.h - plateY);
        const slotX = plate.x + (LEVEL_DETAIL_GEO.showcase.x + LEVEL_DETAIL_GEO.showcase.w / 2 - fit.w / 2 - LEVEL_DETAIL_GEO.plate.x);
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        drawBeadFace(ref, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', false, BEAD_GAP);
        const refCmds = ref.end().commands;
        const sig = (c: DrawCommand) => JSON.stringify(c);
        const at = cmds.map(sig).indexOf(sig(refCmds[0]!));
        expect(at, '页面帧必须含「底对齐」珠流（旧居中腿对宽盘会整体上浮）').toBeGreaterThanOrEqual(0);
        expect(cmds.map(sig).slice(at, at + refCmds.length)).toEqual(refCmds.map(sig));
        // 水平：珠面栅格中心 = 橱窗轴（377.5）；旧稿面内容框中心 392.5 偏轴 15。
        const pitch = Math.min(fit.w / lv.cols, fit.h / lv.rows);
        const gridCx = slotX + (fit.w - lv.cols * pitch) / 2 + (lv.cols * pitch) / 2;
        const showcaseCx = plate.x + (LEVEL_DETAIL_GEO.showcase.x + LEVEL_DETAIL_GEO.showcase.w / 2 - LEVEL_DETAIL_GEO.plate.x);
        expect(gridCx).toBeCloseTo(showcaseCx, 6);
    });

    // `[WXG-T-1038/1040]` 详情珠面 = 格距 − 缝；描边贴整体轮廓外延并按半带宽抬升 ⇒
    // 轮廓外缘恰压台面接触线（不越线，也不留可见空隙）。
    it('`[WXG-T-1038/1040]` 详情留缝珠：轮廓外缘恰压台面接触线、珠面不越线', () => {
        const lv = LEVELS[0]!;
        const plate = levelDetailPlate();
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        const thumb = LEVEL_DETAIL_GEO.thumb;
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = plate.y + (DESIGN_H - thumb.yDown - thumb.h - plateY);
        const slotX = plate.x + (LEVEL_DETAIL_GEO.showcase.x + LEVEL_DETAIL_GEO.showcase.w / 2 - fit.w / 2 - LEVEL_DETAIL_GEO.plate.x);
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', false, BEAD_GAP);
        const model = b.end();
        const polys = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
        expect(polys.length, '刻面珠体腿已画').toBeGreaterThan(0);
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
        const plate = levelDetailPlate();
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        const thumb = LEVEL_DETAIL_GEO.thumb;
        const fit = LEVEL_DETAIL_GEO.thumbFit;
        const trayY = plate.y + (DESIGN_H - thumb.yDown - thumb.h - plateY);
        const slotX = plate.x + (LEVEL_DETAIL_GEO.showcase.x + LEVEL_DETAIL_GEO.showcase.w / 2 - fit.w / 2 - LEVEL_DETAIL_GEO.plate.x);
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, lv, slotX, trayY, fit.w, fit.h, DEFAULT_PALETTE, undefined, HANDDRAWN_STYLE_ID, undefined, 'bottom', false, BEAD_GAP);
        const model = b.end();
        const polys = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
        expect(polys.length, '刻面珠体腿已画').toBeGreaterThan(0);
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
