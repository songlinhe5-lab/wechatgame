/**
 * `[WXG-T-607]` 选关弹窗 View/ViewModel 契约（用户令「按照 view-viewmodel 模式实现」）。
 * 判据只钉工程可证面：① 持续型 VM 逐帧复用同一预分配对象；② `grid-1` 模板九格复用、
 * 与命中同源；③ 纹理未注册 ⇒ 程序化木托盘降级腿（零 blit）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, BELOW_GRAPHICS_TEXTURE_IDS, LEVEL_DETAIL_TEXTURES, LEVEL_SELECT_GEO, LEVEL_SELECT_TEXTURES, WALL_ROWS } from '../src/config/tuning.js';
import { LEVELS } from '../src/config/levels.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { metaLayout } from '../src/view/meta-view.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { createLevelSelectViewModel, updateLevelSelectViewModel } from '../src/view/level-select-view-model.js';
import { drawLevelsView } from '../src/view/level-select-view.js';
import type { MetaViewData } from '../src/view/meta-types.js';

const data = (): MetaViewData => Object.freeze({
    stamina: 5, staminaMax: 5, coins: 0, overlay: 'levels' as const,
    signinDay: 0, canClaim: false, bgmMuted: false, sfxMuted: false,
    reduceMotion: false, largeText: false, vibrate: true, debugInfo: false, debugGuides: false,
    beadStyle: 'facet-4', beadSize: 'full' as const, skinId: 'tokens',
    levelCount: LEVELS.length, currentLevelIndex: 0, maxUnlockedLevel: LEVELS.length,
    starsByLevel: [], wallSlots: [0, 1, 2, 3, 4, 5, 6, 7, 8], wallLevels: LEVELS.slice(0, 9),
    chapterTitle: '曼陀罗', arcStarGot: 3, arcStarNeed: 9,
}) as unknown as MetaViewData;

const buttons = metaLayout('levels', WALL_ROWS).buttons;
const frame = (ready: (id: string) => boolean, override: Partial<MetaViewData> = {}): readonly DrawCommand[] => {
    setMenuBitmapResolver(ready);
    const vm = createLevelSelectViewModel();
    updateLevelSelectViewModel(vm, { ...data(), ...override } as MetaViewData, buttons, DESIGN_H, 5);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawLevelsView(b, vm, DEFAULT_PALETTE);
    return b.end().commands;
};
const cellBlits = (cmds: readonly DrawCommand[]) => cmds.filter(
    (c) => c.kind === 'blit' && (c as { textureId: string }).textureId === LEVEL_SELECT_TEXTURES.cell,
) as readonly { x: number; y: number; w: number; h: number }[];

afterEach(() => setMenuBitmapResolver(undefined));

describe('WXG-T-607 选关弹窗 View/ViewModel', () => {
    it('持续型 VM：逐帧写入同一预分配对象，九格零新建', () => {
        const vm = createLevelSelectViewModel();
        const cell0 = vm.cells[0];
        updateLevelSelectViewModel(vm, data(), buttons, DESIGN_H, 5);
        updateLevelSelectViewModel(vm, data(), buttons, DESIGN_H + 1, 4);
        expect(vm.cells).toHaveLength(9);
        expect(vm.cells[0]).toBe(cell0);
        expect(vm.screenH).toBe(DESIGN_H + 1);
        expect(vm.thumbN).toBe(4);
        expect(vm.cells[0]!.locked).toBe(false);
        expect(vm.cells[0]!.current).toBe(true);
    });

    it('`grid-1` 模板九格复用：9 格程序化底 rect 命中九格位置', () => {
        // `[FIX: BlitLayerUI 压 Graphics]` cell 位图 blit 已删，统一走程序化腿。
        // 九格底 rect 以 cell.box 为锚，与命中框同源。
        const cmds = frame((id) => id === LEVEL_SELECT_TEXTURES.cell || id === LEVEL_DETAIL_TEXTURES.plaque);
        const picks = buttons.filter((b) => b.id === 'pick-level');
        for (let i = 0; i < 9; i += 1) {
            const box = picks[i]!.box;
            const hasBottomRect = cmds.some(
                (c) => c.kind === 'rect' && c.x === box.x && c.y === box.y && c.w === box.w && c.h === box.h,
            );
            expect(hasBottomRect, `cell[${i}] 有木框底 rect`).toBe(true);
        }
    });

    it('纹理未注册 ⇒ 程序化木托盘降级腿（零 cell blit）', () => {
        expect(cellBlits(frame(() => false))).toHaveLength(0);
    });

    const countBlit = (cmds: readonly DrawCommand[], id: string): number =>
        cmds.filter((c) => c.kind === 'blit' && (c as { textureId?: string }).textureId === id).length;

    it('`[WXG-T-610/611]` 位图腿：背板 / 编号牌背景 ×9 / 双星就位（三态格底 + 锁图改程序化腿）', () => {
        const cmds = frame(() => true);
        // `[WXG-T-1026/1027]` 容器 = 通用对话框长背景（木牌图 `ui_dialog_bg_tall`）：
        // 键 = `dialogBg`（不在白名单，真机可见）；`plaque` 与橱窗键 `showcase` 均不在选关页发。
        expect(countBlit(cmds, LEVEL_DETAIL_TEXTURES.dialogBg), '容器 = 通用长背景 ×1').toBe(1);
        expect(countBlit(cmds, LEVEL_DETAIL_TEXTURES.plaque), '白名单木牌键在选关页退场').toBe(0);
        expect(countBlit(cmds, LEVEL_DETAIL_TEXTURES.showcase), '橱窗面板不在选关页发').toBe(0);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.tray), '九宫格背板').toBe(1);
        // `[WXG-T-1220 §3.2-3]` 底部烘焙「关闭」钮（稿 160:48）退场 ⇒ ✕ 唯一板内出口。
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.closeBtn), '底部关闭按钮已撤除').toBe(0);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cell), '旧通用模板退场').toBe(0);
        // `[FIX: BlitLayerUI 压 Graphics]` 三态格底 blit 会盖住 drawBeadFace 的珠面缩略图（rect 走 Graphics
        // 低层，blit 走 BlitLayerUI 高层），统一改为程序化腿（同 Graphics，顺序正确）。
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellCurrent), '当前关改程序化腿').toBe(0);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellLocked), '未解锁格不再有专属灰底').toBe(0);
        // `[WXG-T-1016]` 判据方向翻转：全格统一木纹底 ⇒ 不再按锁定态挑格，九格各一条。
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellNormal), '全格统一 normal 底 ×9').toBe(9);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.brand), '编号牌背景 ×9（`T-611` 稿 `176:22`）').toBe(9);
        expect(
            countBlit(cmds, LEVEL_SELECT_TEXTURES.starFilled) + countBlit(cmds, LEVEL_SELECT_TEXTURES.starEmpty),
            '9 格 × 3 枚星',
        ).toBe(27);
        // `[WXG-T-612·三轮]` 高亮环（稿 grid-4 实例 override `highlight-ring`）：#FFF0B0 内描边 4px
        // + 金色柔光宽 stroke，仅当前关 1 组（组件本体渲染不带 ⇒ ⛔ 烘不进导出图，数据驱动）。
        const rings = cmds.filter(
            (c) => c.kind === 'rect' && 'stroke' in c && c.stroke === '#FFF0B0' && c.lineWidth === 4,
        );
        expect(rings, '高亮环主描边 ×1（当前关）').toHaveLength(1);
        expect(
            cmds.some((c) => c.kind === 'rect' && 'stroke' in c && typeof c.stroke === 'string' && c.stroke.startsWith('rgba(255,224,138')),
            '金色柔光层在环之下',
        ).toBe(true);
    });

    it('[WXG-T-1016 方向翻转] 位图就绪臂：九格背板改由段外容器层统一发，段内不再有同几何程序化底板', () => {
        // K-115 同批登记判据方向翻转：旧断言「每格段内有同几何 rect」是两条背板腿并存时的口径；
        // 用户令「全格统一木纹底」后，位图臂的背板提到段外容器 `BlitLayerUI`，段内只留内容件。
        const cmds = frame(() => true);
        const segAt = cmds.findIndex((c) => c.kind === 'segment');
        const segEndAt = cmds.findIndex((c) => c.kind === 'segmentEnd');
        const picks = buttons.filter((b) => b.id === 'pick-level');
        for (let i = 0; i < 9; i += 1) {
            const box = picks[i]!.box;
            expect(
                cmds.some((c, idx) => c.kind === 'rect' && idx > segAt && idx < segEndAt
                    && c.x === box.x && c.y === box.y && c.w === box.w && c.h === box.h),
                `cell[${i}] 段内不再重复画同几何底板（珠面不被不透明底盖住）`,
            ).toBe(false);
        }
    });

    it('`[2026-11-20]` 锁定态：未解锁格 = normal 位图底 + 锁纹理，星带只剩当前格', () => {
        const cmds = frame(() => true, { maxUnlockedLevel: 1 });
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellLocked), '未解锁格不用灰底').toBe(0);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellCurrent), '当前关改程序化腿').toBe(0);
        // `[WXG-T-1016]` 方向翻转：normal 底不再只给未解锁格 ⇒ 九格统一。
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.cellNormal), '九格统一 normal 底').toBe(9);
        expect(countBlit(cmds, LEVEL_SELECT_TEXTURES.lockImage), '锁纹理替代灰珠面').toBe(8);
        expect(
            countBlit(cmds, LEVEL_SELECT_TEXTURES.starFilled) + countBlit(cmds, LEVEL_SELECT_TEXTURES.starEmpty),
            '锁格隐藏三星 ⇒ 只剩当前格 3 枚',
        ).toBe(3);
        expect(
            cmds.filter((c) => c.kind === 'rect' && 'stroke' in c && c.stroke === '#FFF0B0' && c.lineWidth === 4),
            '高亮环仍只随当前关（`T-612·三轮`）',
        ).toHaveLength(1);
    });
});

/**
 * `[WXG-T-915]` 编号牌口径 = **全局关号**（`level.id`，用户 2026-11-12 裁）。
 * 判据取绘制形态：编号牌文字 = 页内唯一 `UI_FONT.button` 文字腿（关闭钮位图就位时不落文字）
 * ⇒ 按「文字内容 + 牌心坐标」对撞；⛔ 不按格位推号。
 */
describe('选关页顶部序号（1~9）+ 格中央小关名字', () => {
    const centerNameTexts = (cmds: readonly DrawCommand[]) => cmds.filter(
        (c) => c.kind === 'text' && (c as { font?: string }).font === UI_FONT.levelCellName,
    ) as readonly { x: number; y: number; text: string }[];
    const brandSeqTexts = (cmds: readonly DrawCommand[]) => cmds.filter(
        (c) => c.kind === 'text' && (c as { font?: string }).font === UI_FONT.plateSub,
    ) as readonly { x: number; y: number; text: string }[];
    const pickBoxes = () => buttons.filter((b) => b.id === 'pick-level');

    it('第一章（九关全解锁）⇒ 顶部铭牌 1~9、格中央显示小关名字；锁格仅显示序号与锁图标、不印名字', () => {
        const expectedNames = LEVELS.slice(0, 9).map((l) => l.name || `${l.id}`);
        const expectedSeqs = Array.from({ length: 9 }, (_, i) => `${i + 1}`);
        const unlockedCmds = frame(() => true);
        expect(brandSeqTexts(unlockedCmds).map((t) => t.text)).toEqual(expectedSeqs);
        expect(centerNameTexts(unlockedCmds).map((t) => t.text)).toEqual(expectedNames);

        const lockedCmds = frame(() => true, { maxUnlockedLevel: 1 });
        expect(brandSeqTexts(lockedCmds).map((t) => t.text), '锁格顶部仍显示序号 1~9').toEqual(expectedSeqs);
        expect(centerNameTexts(lockedCmds).map((t) => t.text), '锁格不显示小关名字').toEqual([expectedNames[0]]);
    });

    it('第二章（清单 1 关，越界空槽不印字）⇒ 序号 1 在顶部、小关名字在格中央', () => {
        const lv = LEVELS[9]!;
        const expectedName = lv.name || `${lv.id}`;
        const cmds = frame(() => true, {
            wallSlots: [9],
            wallLevels: [lv],
            chapterTitle: '自然小品',
        });
        const seqs = brandSeqTexts(cmds);
        const names = centerNameTexts(cmds);
        expect(seqs.map((t) => t.text), '顶部铭牌 = 1').toEqual(['1']);
        expect(names.map((t) => t.text), '格中央文字 = 小关名').toEqual([expectedName]);
        const a = LEVEL_SELECT_GEO.cellArt;
        const box = pickBoxes()[0]!.box;
        expect(seqs[0]!.x, '牌心 x').toBe(box.x + box.w / 2);
        expect(seqs[0]!.y, '牌心 y').toBe(box.y + box.h - a.brandH / 2);
        expect(names[0]!.x, '名字中心 x').toBe(box.x + box.w / 2);
        expect(names[0]!.y, '名字中心 y').toBe(box.y + (box.h - a.imageTopDown - a.imageH) + a.imageH / 2);
    });
});

describe('选关页大背景位图层序', () => {
    it('木牌压在 Graphics 之下；九宫格背板改走容器 UI 层 [2026-11-21 方向翻转，断言数不变 · K-115]', () => {
        // `[WXG-T-1046]` 详情 / 设置页容器木牌同样须走容器 UI 层：压到全局 below 会被底页
        // 不透明 `backdropFull` 盖住（真机「关卡详情页缺背景板」根因，T-1025 同款）。
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_DETAIL_TEXTURES.plaque), '木牌不得入 below 白名单').toBe(false);
        // `[2026-11-21]` 实帧证据：tray 压到**全局** `BlitAtlas` 时，被底页整屏不透明
        // `backdropFull`（`BlitLayerUI`）整片盖住 ⇒ 深棕背板完全不上屏。提到容器 UI 层才可见。
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_SELECT_TEXTURES.tray), '九宫格背板不得再压到全局 BlitAtlas').toBe(false);
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_SELECT_TEXTURES.cell), '单格模板若复用也应在矢量层之下').toBe(true);
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_SELECT_TEXTURES.brand), '编号牌是格内小件，仍应压在矢量层之上').toBe(false);
        // `[WXG-T-1026/1027]` 容器换通用长背景（`dialogBg` 键）：**不入** below 白名单 ⇒ 走容器
        // `BlitLayerUI`（本函数最先发 ⇒ 在 tray/九格之下），避开真机 below 层嫌疑区。
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_DETAIL_TEXTURES.dialogBg), '通用长背景走容器 UI 层，不压 Graphics').toBe(false);
    });

    it('`[WXG-T-1030]` 图案层（含高亮环）落容器 Graphics（段外先发），饰层（编号牌）留段层', () => {
        // T-1028 后容器序 = blit → Graphics → Labels → Segments。T-1030 用户令「图案不要盖住
        // 星星和标题」⇒ 珠面图案 / 高亮环从段内移出、直发容器 Graphics：背板（容器 blit）之上、
        // 饰层段之下；段内 blit→graphics 若与图案同段会盖住星 / 编号牌（正是用户指的缺陷）。
        const cmds = frame(() => true);
        const trayAt = cmds.findIndex((c) => c.kind === 'blit' && (c as { textureId?: string }).textureId === LEVEL_SELECT_TEXTURES.tray);
        const segAt = cmds.findIndex((c) => c.kind === 'segment');
        const segEndAt = cmds.findIndex((c) => c.kind === 'segmentEnd');
        const ringAt = cmds.findIndex((c) => c.kind === 'rect' && 'stroke' in c && c.stroke === '#FFF0B0' && c.lineWidth === 4);
        const brands = cmds.filter((c, i) => c.kind === 'blit'
            && (c as { textureId?: string }).textureId === LEVEL_SELECT_TEXTURES.brand
            && i > segAt && i < segEndAt);
        expect(trayAt, '背板必须发出').toBeGreaterThanOrEqual(0);
        expect(segAt, '饰层须开段层，且背板在段之前发').toBeGreaterThan(trayAt);
        expect(segEndAt, '段须闭合').toBeGreaterThan(segAt);
        expect(ringAt, '高亮环在段外（容器 Graphics）').toBeLessThan(segAt);
        expect(ringAt, '高亮环在背板之后（不被 tray 盖住）').toBeGreaterThan(trayAt);
        expect(brands.length, '九格编号牌位图须整体在段层').toBe(9);
    });

    it('[2026-11-21] normal 格底是格内容底，须与锁纹理同在 UI 层（K-115 方向翻转）', () => {
        // 实帧证据：cellNormal 入白名单压到 BlitAtlas（Graphics 之下）后被整片不透明 tray 盖住，
        // 9 格可见的只有深棕背板 ⇒ 浅木格底完全不上屏（K-109 层序死结：删冲突对象，不扩层标记）。
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_SELECT_TEXTURES.cellNormal), 'normal 底压到 Graphics 之下会被 tray 盖住').toBe(false);
        expect(BELOW_GRAPHICS_TEXTURE_IDS.has(LEVEL_SELECT_TEXTURES.lockImage), '锁是格内内容件，须在矢量层之上').toBe(false);
    });

    // `[WXG-T-1016]` 用户令「背板还是没有，格子里的高亮背板尺寸与 normal 态尺寸不一致，要同步」。
    // 裁定 = 全格统一木纹底：九格背板提到段外容器 UI 层各发一次，几何逐格 = cell.box；
    // 当前关只叠高亮环，⛔ 不再用 4/8px 内缩的亮金内窗表达高亮态（那是尺寸差的来源）。
    const pickBoxes = () => buttons.filter((b) => b.id === 'pick-level');
    const normalBacks = (cmds: readonly DrawCommand[]) => cmds.filter(
        (c) => c.kind === 'blit' && (c as { textureId?: string }).textureId === LEVEL_SELECT_TEXTURES.cellNormal,
    ) as readonly { x: number; y: number; w: number; h: number }[];

    it('[WXG-T-1016] 位图就绪臂：九格统一木纹底在段前各发一次，几何逐格 = cell.box', () => {
        const cmds = frame(() => true);
        const segAt = cmds.findIndex((c) => c.kind === 'segment');
        const backs = normalBacks(cmds.filter((c) => cmds.indexOf(c) < segAt));
        expect(backs, '九格背板各一条，⛔ 不按锁定态挑格').toHaveLength(9);
        for (let i = 0; i < 9; i += 1) {
            const box = pickBoxes()[i]!.box;
            expect(backs[i]!.x, `cell[${i}] 背板 x`).toBe(box.x);
            expect(backs[i]!.y, `cell[${i}] 背板 y（含按下位移）`).toBe(box.y);
            expect(backs[i]!.w, `cell[${i}] 背板 w`).toBe(box.w);
            expect(backs[i]!.h, `cell[${i}] 背板 h 与 normal 态同步（⛔ 不再 177）`).toBe(box.h);
        }
    });

    it('[WXG-T-1016] 锁定态同样九格：normal 底不再只给锁格 / 越界空槽', () => {
        expect(normalBacks(frame(() => true, { maxUnlockedLevel: 1 })), '当前关与已解锁格也铺木纹底').toHaveLength(9);
    });

    it('[WXG-T-1016] 尺寸同步：段内不再画 4/8px 内缩内窗，缺图臂仍各有一条同几何背板', () => {
        const cmds = frame(() => false);
        const segAt = cmds.findIndex((c) => c.kind === 'segment');
        const box = pickBoxes()[0]!.box;
        expect(
            cmds.filter((c) => c.kind === 'rect' && (c.w === box.w - 4 || c.w === box.w - 8)),
            '⛔ 不再内缩 4/8px 造与 normal 态不同尺寸的高亮背板',
        ).toHaveLength(0);
        for (let i = 0; i < 9; i += 1) {
            const b = pickBoxes()[i]!.box;
            const hit = cmds.findIndex((c) => c.kind === 'rect'
                && c.x === b.x && c.y === b.y && c.w === b.w && c.h === b.h);
            expect(hit, `cell[${i}] 缺图仍有同几何程序化背板（K-108 不裸格）`).toBeGreaterThanOrEqual(0);
            // `[WXG-T-1030]` 图案层移出段、直发容器 Graphics；T-1028 后容器 Graphics 在 tray
            // （容器 BlitLayerUI）之上 ⇒ K-108 的「不裸格」约束由容器序保证，不再依赖段层。
            expect(hit, `cell[${i}] 背板在段外容器 Graphics（先于饰层段）`).toBeLessThan(segAt);
            expect(hit, `cell[${i}] 背板在 tray 位图之后（不被 tray 盖住）`).toBeGreaterThan(0);
        }
        expect(
            cmds.filter((c) => c.kind === 'rect' && 'stroke' in c && c.stroke === '#FFF0B0' && c.lineWidth === 4),
            '当前关只叠高亮环',
        ).toHaveLength(1);
    });
});

/**
 * `[WXG-T-1179]` 选关难/超难角标（spec §6.1/6.2）：仅 tier≥2 且解锁格恰一枚（rect+text）；
 * 简单/中等、锁格、缺投影 ⇒ 零命令零 throw；几何 = 图案槽右上角（⛔ 不压编号牌顶带）。
 */
describe('WXG-T-1179 选关难/超难角标', () => {
    const a = LEVEL_SELECT_GEO.cellArt;
    const tb = a.tierBadge;
    const badgePx = Number(UI_FONT.badge.match(/\d+/)![0]); // 字号真源 = UI_FONT.badge
    const badgeTexts = (cmds: readonly DrawCommand[]) => cmds.filter(
        (c) => c.kind === 'text' && (c as { font?: string }).font === UI_FONT.badge,
    ) as readonly { kind: 'text'; x: number; y: number; text: string }[];
    const pickBoxes = () => buttons.filter((b) => b.id === 'pick-level').map((b) => b.box);

    it('难/超难格各恰 rect+text 一枚，几何 = 图案槽右上角；简单/中等零命令', () => {
        const cmds = frame(() => true, {
            wallTierBadges: ['难', undefined, '超难', undefined, undefined, undefined, undefined, undefined, '难'],
        });
        const texts = badgeTexts(cmds);
        expect(texts.map((t) => t.text)).toEqual(['难', '超难', '难']);
        const boxes = pickBoxes();
        for (const [i, label] of [[0, '难'], [2, '超难'], [8, '难']] as [number, string][]) {
            const box = boxes[i]!;
            const bw = Array.from(label).length * badgePx + tb.padX * 2;
            const bx = box.x + a.imageLeft + a.imageW - bw;
            const by = box.y + (box.h - a.imageTopDown - a.imageH) + a.imageH - tb.h;
            const rect = cmds.find(
                (c) => c.kind === 'rect' && c.x === bx && c.y === by && c.w === bw && c.h === tb.h,
            ) as { fill: string; radius?: number } | undefined;
            expect(rect, `cell[${i}] 角标底 rect 恰一枚`).toBeTruthy();
            expect(rect!.fill, '角标底 = palette.text').toBe(DEFAULT_PALETTE.text);
            expect(rect!.radius, '圆角读 tierBadge.r').toBe(tb.r);
            const txt = texts.find((t) => t.text === label && t.x === bx + bw / 2);
            expect(txt, `cell[${i}] 角标文字居中于底`).toBeTruthy();
            expect(txt!.y).toBe(by + tb.h / 2);
        }
        // 饰层段内（恒在珠面 Graphics 之上，T-1030 层序）
        const segAt = cmds.findIndex((c) => c.kind === 'segment');
        for (const t of texts) {
            expect(cmds.indexOf(t), '角标在饰层段内').toBeGreaterThan(segAt);
        }
    });

    it('锁格零角标（未解锁不剧透难度）', () => {
        const allHard = Array.from({ length: 9 }, () => '难');
        const cmds = frame(() => true, { wallTierBadges: allHard, maxUnlockedLevel: 1 });
        expect(badgeTexts(cmds), '只剩当前格一枚').toHaveLength(1);
    });

    it('缺投影（旧测试字面量）⇒ 零角标命令、零 throw；VM 逐帧复用同批九格对象', () => {
        expect(badgeTexts(frame(() => true)), 'wallTierBadges 缺省 ⇒ 零命令').toHaveLength(0);
        const vm = createLevelSelectViewModel();
        const cell0 = vm.cells[0];
        updateLevelSelectViewModel(vm, { ...data(), wallTierBadges: ['难'] } as MetaViewData, buttons, DESIGN_H, 5);
        expect(vm.cells[0]!.tierBadge).toBe('难');
        updateLevelSelectViewModel(vm, data(), buttons, DESIGN_H, 5);
        expect(vm.cells[0]).toBe(cell0);
        expect(vm.cells[0]!.tierBadge, '缺投影回落 undefined').toBeUndefined();
    });

    it('几何预算：bh ≤ imageH、超难 bw ≤ imageW（⛔ 溢出图案槽）', () => {
        expect(tb.h).toBeLessThanOrEqual(a.imageH);
        expect(3 * badgePx + tb.padX * 2).toBeLessThanOrEqual(a.imageW);
    });
});

describe('[2026-11-20 / T-1037] 选关格图案槽：横向居中、上下不压牌/星', () => {
    const a = LEVEL_SELECT_GEO.cellArt;
    const grid = LEVEL_SELECT_GEO.grid;

    it('图案槽比 126×94 更大、水平居中，且底缘在星带之上、顶缘在编号牌之下各留 2px', () => {
        expect(a.imageW).toBeGreaterThan(126);
        expect(a.imageH).toBeGreaterThan(94);
        expect(a.imageLeft).toBe((grid.cellW - a.imageW) / 2);
        const slotBottom = grid.cellH - a.imageTopDown - a.imageH;
        expect(slotBottom - (a.starBandY + a.starH / 2)).toBeCloseTo(2, 6);
        expect(grid.cellH - a.brandH - (grid.cellH - a.imageTopDown)).toBeCloseTo(2, 6);
    });

    it('锁纹理等比不拉伸，且比图案槽靠下（锁格无三星）', () => {
        expect(a.lockDrop).toBeGreaterThan(0);
        const cmds = frame(() => true, { maxUnlockedLevel: 1 });
        const locks = cmds.filter(
            (c) => c.kind === 'blit' && (c as { textureId: string }).textureId === LEVEL_SELECT_TEXTURES.lockImage,
        ) as readonly { x: number; y: number; w: number; h: number }[];
        expect(locks).toHaveLength(8);
        const cell = buttons.filter((b) => b.id === 'pick-level')[1]!.box;
        const slotY = cell.y + (cell.h - a.imageTopDown - a.imageH);
        const lock = locks.find((l) => l.x >= cell.x && l.x < cell.x + cell.w)!;
        expect(lock).toBeTruthy();
        expect(lock.w / lock.h).toBeCloseTo(a.lockW / a.lockH, 5);
        expect(lock.y).toBe(slotY - a.lockDrop);
    });
});
