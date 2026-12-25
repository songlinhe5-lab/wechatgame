/**
 * `[WXG-T-607]` 选关弹窗 **View**（`ui-architecture-beads §5`）；`[WXG-T-610]` 按 Figma `159:3`
 * 补齐九宫格背板。
 *
 * `[WXG-T-1220 §3.1-2 / §3.2-3]` 包 2：外壳切 `drawDialogTemplate('tall', 0 钮, clipContent:false)`
 * —— 底板 / 标题 / 右上 ✕ / 动效全由模版托管；底部烘焙「关闭」钮（稿 `160:48`）与对应热区
 * **撤除**，右上 ✕ 成唯一板内出口。内容带落位改读 `levelsBand()`（头部行 + 背板居中），
 * 子件经 `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。`clipContent:false` 的原因：
 * 九格饰层走 `beginSegment('hud')`（容器通道序契约 `[WXG-T-1030]`），⛔ 不能被内容裁切挡段。
 *
 * 纯函数 `(builder, viewModel, palette)`：⛔ 不 import `MetaViewData` / shell / 游戏对象，
 * ⛔ 不出现 `overlay ===` / `phase ===` 导航判断，⛔ 不持有状态。所有展示数据来自
 * {@link LevelSelectViewModel}（只读）；布局 / 命中同源的格框由 VM 透传 `levelsLayout`。
 *
 * 位图未注册 ⇒ 逐元素同几何程序化回退（⛔ 不做第二套版式）。
 */
import { LEVEL_SELECT_TEXTURES } from '../config/tuning/level-select.js';

import { type RenderModelBuilder } from '@wxgame/framework';
import { type BeadsPalette } from './palette.js';
import { bodyFont, UI_FONT } from './ui-theme.js';
import { drawLevelSelectCell, drawLevelSelectCellArt, menuBitmapReady } from './meta-widgets.js';
// `[WXG-T-1220]` 包 2：外壳三件直调退场，整版走 `drawDialogTemplate` 唯一入口。
import { drawDialogSubtitlePill } from './dialog-shell.js';
import { computeDialogLayout, drawDialogTemplate, type DialogBox } from './dialog-template.js';
import { levelsBand } from './meta-layout.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { LevelSelectCellViewModel, LevelSelectViewModel } from './level-select-view-model.js';

/** 动效帧镜像格：与 VM 格同形，仅把 `box` 展开成可写坐标（⛔ 不复用 VM 原盒）。 */
type MutableAnimBox = { x: number; y: number; w: number; h: number };
type MutableAnimCell = {
    -readonly [K in keyof LevelSelectCellViewModel]:
    K extends 'box' ? MutableAnimBox : LevelSelectCellViewModel[K];
};

/**
 * `[WXG-T-1220]` 动效帧临时格（模块级预分配 9 个，⛔ 帧内不新建）：`meta-widgets` 的九格腿吃
 * **整只** `LevelSelectCellViewModel`（珠面缩略 / 星级 / 锁定 / 角标 / 按下态）⇒ 镜像格必须整只搬运，
 * 只带 `box` + `pressDy` 的截断格会让补间帧的九格内容整片丢失（金样 `level-select-mid` 咬红根因）。
 * 几何写进自有盒 `_animBoxes[i]`（⛔ 引用 VM 原盒 ⇒ 不回写布局 / 命中缓存）；
 * `scale === 1` ⇒ 直传 VM 原格（静息帧命令流逐字节零漂移）。
 */
const _animBoxes: MutableAnimBox[] = [];
const _animCells: MutableAnimCell[] = [];
for (let i = 0; i < 9; i += 1) {
    const box: MutableAnimBox = { x: 0, y: 0, w: 0, h: 0 };
    _animBoxes.push(box);
    _animCells.push({
        slot: i, box, levelIdx: undefined, level: undefined, locked: true,
        tierBadge: undefined, stars: 0, current: false, pressed: false, pressDy: 0,
    });
}

/** 热路径零分配：模版内容回调为模块级函数 ⇒ 页入参经模块级槽位同帧同步消费（L5 只读一帧）。 */
let _lvVm: LevelSelectViewModel | null = null;
let _lvPalette: BeadsPalette | null = null;

/** 内容腿：头部行 / 背板 / 九格全读 `levelsBand()` 静止坐标过 `frame*`（静息帧恒等）。 */
function drawLevelsContentLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const vm = _lvVm as LevelSelectViewModel;
    const palette = _lvPalette as BeadsPalette;
    const band = levelsBand();
    const scaled = geo.scale !== 1;

    // `[WXG-T-610]` 九宫格背板（稿 `164:63`，506×597）：band 单源居中于头部带下方余域。
    if (menuBitmapReady(LEVEL_SELECT_TEXTURES.tray)) {
        builder.blit(
            LEVEL_SELECT_TEXTURES.tray,
            frameX(geo, band.trayX),
            frameY(geo, band.trayY),
            frameLen(geo, band.trayW),
            frameLen(geo, band.trayH),
        );
    }

    // `[WXG-T-1016]` 九格背板统一：位图就绪时在**段外**容器 `BlitLayerUI` 各发一次，几何逐格
    // = `cell.box`（158×181，含按下位移）⇒ ⛔ 不按锁定态挑格、⛔ 不再缩到 177。与 tray 同层且
    // 命令在后 ⇒ 盖过 tray；段层整棵恒在容器 `BlitLayerUI` 之上 ⇒ 珠面 / 星 / 编号牌不被盖。
    // 缺图时此腿不发：`drawLevelSelectCell` 在段内补同几何程序化底（放段外会被 tray 盖住，K-108）。
    // `[WXG-T-1220]` 缩放帧整只搬运 + 换算几何写自有盒（meta-widgets 契约不变）。
    // `[T-Fix-02]`：⛔ 不再每帧新建 `cells` 临时数组——静息帧直读 `vm.cells[i]`，
    // 缩放帧直读 `_animCells[i]`（热路径零分配，`control-manifest §2`）。
    if (scaled) {
        for (let i = 0; i < vm.cellCount; i += 1) {
            const c = vm.cells[i]!;
            const t = _animCells[i]!;
            const b = _animBoxes[i]!;
            Object.assign(t, c); // 数据腿整只搬运（VM 加字段自动跟上）
            b.x = frameX(geo, c.box.x);
            b.y = frameY(geo, c.box.y);
            b.w = frameLen(geo, c.box.w);
            b.h = frameLen(geo, c.box.h);
            t.box = b;
            t.pressDy = frameLen(geo, c.pressDy);
        }
    }

    if (menuBitmapReady(LEVEL_SELECT_TEXTURES.cellNormal)) {
        for (let i = 0; i < vm.cellCount; i += 1) {
            const cell = scaled ? _animCells[i]! : vm.cells[i]!;
            builder.blit(LEVEL_SELECT_TEXTURES.cellNormal,
                cell.box.x, cell.box.y + cell.pressDy, cell.box.w, cell.box.h);
        }
    }

    // `[2026-12-26]` 关卡名字控件 + 星进度：两页同源深棕胶囊铭牌（位置方案 A，band.headerCy = 971）。
    if (vm.chapter) {
        drawDialogSubtitlePill(
            builder,
            palette,
            frameX(geo, band.cx),
            frameY(geo, band.headerCy),
            vm.chapter,
            vm.largeText ? UI_FONT.bodyLarge : UI_FONT.labelBold,
            vm.largeText,
            geo,
        );
    }
    if (vm.starProgress) {
        builder.text(frameX(geo, band.progressX), frameY(geo, band.headerCy), vm.starProgress, {
            fill: palette.plateTitleInk,
            font: frameFont(geo, bodyFont(vm.largeText, 'sub')),
            align: 'right',
            baseline: 'middle',
        });
    }

    // 3×3 格墙：`grid-1` 三态模板九格复用（位图就绪）；缺图 ⇒ 程序化木托盘降级腿。
    // 格框与命中同源（VM 透传 `levelsLayout` 的 `MetaButton.box`）⇒ 不重建布局。
    // `[WXG-T-1030]` 用户令「九宫格的关卡图案不要盖住格子里的星星和标题」：T-1028 段内通道序
    // = blit→graphics ⇒ 同段珠面 Graphics（`drawBeadFace`）盖住星 / 编号牌位图。拆层——
    // 图案腿直发容器通道（容器序 blit < graphics < labels < segments ⇒ 背板之上、饰层段之下，
    // 恢复 T-1028 前观感）；饰层（编号牌 + 星带）留 'hud' 段，整棵恒在容器通道之上（T-1016）。
    // 格框与命中同源（静息 = VM 原格引用；缩放帧 = `_animCells` 换算临时格）。
    // meta-widgets 只消费 `cell.*` 与 `vm.beadStyle/beadSize` ⇒ vm 直传，⛔ 不新建对象。
    for (let i = 0; i < vm.cellCount; i += 1) {
        const cell = scaled ? _animCells[i]! : vm.cells[i]!;
        drawLevelSelectCellArt(builder, cell, vm, palette);
    }
    builder.beginSegment('hud');
    for (let i = 0; i < vm.cellCount; i += 1) {
        const cell = scaled ? _animCells[i]! : vm.cells[i]!;
        drawLevelSelectCell(builder, cell, palette, vm.debugGuides);
    }
    builder.endSegment();
}

/**
 * 选关弹窗整版（tall 模版 0 钮 + 右上 ✕，标题缺省暖杏金；`clipContent: false` 保 'hud' 段；
 * 底部烘焙关闭钮已撤 ⇒ ✕ 唯一板内出口；动效由 VM `modalState/modalProgress/reduceMotion` 驱动）。
 */
export function drawLevelsView(
    builder: RenderModelBuilder,
    vm: LevelSelectViewModel,
    palette: BeadsPalette,
): void {
    _lvVm = vm;
    _lvPalette = palette;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
        titleKey: 'levelSelect',
        title: vm.title,
        closePressed: vm.closePressed,
        clipContent: false,
        modalState: vm.modalState,
        progress: vm.modalProgress,
        reduceMotion: vm.reduceMotion,
    }, drawLevelsContentLeg);
}
