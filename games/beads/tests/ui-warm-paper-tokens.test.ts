/**
 * WXG-T-268 · 「暖纸拼豆台」UI 基础色板换值批（EP12-S1）· 令牌同步与设计判据复算
 * ─────────────────────────────────────────────────────────────────────────────
 * 真源链 = `games/beads/design/art/proposals/ui-style-redesign/tokens.md` §1（定稿，用户 2026-10-07 裁 D-2）
 *   ⇒ `art-bible-proposal.md` §3.1（回写 R-7）⇒ 本文件断言 `palette.ts::DEFAULT_PALETTE`（消费副本）。
 *
 * 判据来源（⛔ 不发明新判据 / 新数值，全部为设计侧既有判据的脚本复算）：
 *  - art-bible §3.1 定稿 HEX 表（五项「换」值）；
 *  - art-bible §3.2 B1 对比度（`text_secondary` on 新纸白「4.6:1 [待核]」⇒ 本测试闭合该 [待核]；
 *    wood_text 白 ▶ 对 wood_face 5.4:1 ✓ ≥4.5）；
 *  - art-bible §3.1 bg_base 行「奶白珠 #FDF6E9 ΔL ≈ 5.4% > 4% 不可辨阈」（Rec.601 luma，ΔL% = |Δ|/255）；
 *  - art-bible §2 治愈支柱②「底色为低饱和暖米（饱和度 ≤12%）」⇒ 脚本复算（HSB 口径，[待实测]→脚本项）；
 *  - risks.md P-1 收编行为面：缩放控件条改读 panel/panelBorder（tokens.md §1「控件不再消费 slot 族」）。
 *
 * 封箱联动：本批值变更走第十七次复评归因通道（`bead-style-seal.test.ts` provenance `s3_frame_recheck_17`）
 * 与色表锁追改（`bead-render.test.ts` ④，35 条 / `612ced0aa888`）——本文件不重复锁 sha。
 *
 * **[EP12-S6 · WXG-T-269-S6 T-2A] 追加 · menu-architecture §1.3 第五轮刷新**：主菜单主区由「木框橱窗
 * 作品墙」→「走马灯小卡」（墙下移 `levels` overlay）⇒ 本段改钉**卡/墙的颜色消费面**（卡容器与空卡
 * 虚线 = slot 族/slot_dashed；墙格 = slot/`accent_primary`/`slot_dashed`，全读既有 token，⛔ 零新 hex）。
 * ⚠ 菜单木框（`drawShopWindowFrame`）已随墙下移退场 ⇒ wood 族 token 的消费面归 `view-model.ts` 玩法面板
 * （与本菜单段解耦）。与 `meta-menu-wall.test.ts` **分工不重叠**（K-042）：那边钉陈列序/热区/文案行为。
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, contrastRatio, luminance, mixWith, withAlpha } from '../src/view/palette.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import {
    EXPAND_BTN_H,
    EXPAND_BTN_W,
    UI_CONTAINER,
    powerupCardRects,
    ZOOM_CONTROLS_VISIBLE,
    zoomControlLayout,
} from '../src/config/tuning.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { buildMetaModal, buildMetaView, metaLayout, type MetaViewData } from '../src/view/meta-view.js';
import { failPanelLayout } from '../src/systems/fail-panel.js';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { LEVELS } from '../src/config/levels.js';

/** HSB/HSV 饱和度（0..1）＝ (max−min)/max；art-bible §2 治愈② 的「饱和度」口径（同 Photoshop HSB）。 */
function hsbSaturation(hex: string): number {
    const h = hex.replace('#', '');
    const r = Number.parseInt(h.slice(0, 2), 16);
    const g = Number.parseInt(h.slice(2, 4), 16);
    const b = Number.parseInt(h.slice(4, 6), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return max === 0 ? 0 : (max - min) / max;
}

/** §3.1 bg_base 行的 ΔL%（Rec.601 luma，0..255 标度：|lumaA−lumaB|/255）。 */
function lumaDeltaPercent(a: string, b: string): number {
    return Math.abs(luminance(a) - luminance(b)) * 100;
}

/** `[WXG-T-1261]` 木面渐变 stop 集合（沿 T-1249 判据模式：按 `drawSmoothVerticalGradient` 同参同序推导，⛔ 零字面 hex）。 */
function gradStops(top: string, mid: string, bot: string): string[] {
    const out: string[] = [];
    for (let i = 0; i < 12; i += 1) {
        const t = (i + 0.5) / 12;
        out.push(t < 0.5 ? mixWith(top, mid, t * 2) : mixWith(mid, bot, (t - 0.5) * 2));
    }
    return out;
}
const CONFIRM_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.confirmTop, WOOD_CONTROL_INK.confirmBg, WOOD_CONTROL_INK.confirmBot);
const CANCEL_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.cancelTop, WOOD_CONTROL_INK.cancelBg, WOOD_CONTROL_INK.cancelBot);

/** 封箱同构夹具（`bead-style-seal-recapture.ts::halfBoardHarness` 逐字同构，⛔ 另造夹具）。 */
function sealStyleHarness(): Harness {
    return createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel({ cols: 13, rows: 12, pattern: Array.from({ length: 12 }, () => '1231231231231') })],
        saveKey: 'wxgame.beads.test.ui-warm-paper-tokens',
    });
}

describe('WXG-T-268 暖纸拼豆台 · UI 基础色板（art-bible §3.1 定稿 ⇒ 消费副本同步）', () => {
    it('五项「换」值逐值对齐 tokens.md §1 定稿表（R-7 消费副本同步门）', () => {
        // 真源 = tokens.md §1（2026-10-07 定稿）；本断言锁「消费副本 ≠ 真源即红」。
        expect(DEFAULT_PALETTE.background, 'bg_base 暖米纸（初稿 #f6efe2 因 ΔL 2.7% 作废）').toBe('#F1E8D8');
        expect(DEFAULT_PALETTE.panel, 'panel 暖纸白').toBe('#FFFCF6');
        expect(DEFAULT_PALETTE.panelBorder, 'panel_border 暖沙 1px').toBe('#E6DAC3');
        expect(DEFAULT_PALETTE.accentPrimary, 'accent_primary 并入木色 wood_face').toBe('#8A5B34');
        expect(DEFAULT_PALETTE.adBadge, 'ad_badge = wood_face 引用值').toBe('#8A5B34');
        // 承行（tokens.md §1「承」= 不改）抽钉两条最关键的零变动面：
        expect(DEFAULT_PALETTE.text, 'text_primary 不改 ⇒ PANEL_SCRIM_RGB (42,46,67) 口径不破').toBe('#2A2E43');
        expect(DEFAULT_PALETTE.traySlot, 'traySlot 不动项（WXG-T-261 二批定稿 #4A5060）').toBe('#4A5060');
    });

    it('art-bible §3.2 B1：text_secondary on 新纸白 ≥ 4.5:1（[待核] 4.6:1 项就此闭合）', () => {
        const ratio = contrastRatio(DEFAULT_PALETTE.textDim, DEFAULT_PALETTE.panel);
        expect(ratio, `实测 ${ratio.toFixed(2)}:1（tokens.md 记 4.6 [待核]）`).toBeGreaterThanOrEqual(4.5);
    });

    it('art-bible §3.1：木面白 ▶ 对 wood_face（= accent_primary 值）≥ 4.5:1', () => {
        const ratio = contrastRatio('#FFFFFF', DEFAULT_PALETTE.accentPrimary);
        expect(ratio, `实测 ${ratio.toFixed(2)}:1（§3.1 声明 5.4:1）`).toBeGreaterThanOrEqual(4.5);
    });

    it('art-bible §3.1 bg_base 判据：奶白珠 #FDF6E9 对暖底 ΔL > 4%（10 色最弱对，初稿 #f6efe2 2.7% 的推翻判据）', () => {
        const creamWhite = DEMO_BEAD_INKS.hexes[0];
        expect(creamWhite, 'demo 十色首位 = 奶白珠（珠色1）').toBe('#FDF6E9');
        const delta = lumaDeltaPercent(creamWhite, DEFAULT_PALETTE.background);
        expect(delta, `实测 ΔL ${delta.toFixed(1)}%（§3.1 声明 ≈5.4%；<4% 即「刻意不可辨」阈）`).toBeGreaterThan(4);
    });

    it('art-bible §2 治愈②：底色饱和度 ≤12%（HSB 口径脚本复算）', () => {
        const sat = hsbSaturation(DEFAULT_PALETTE.background);
        expect(sat, `实测 ${(sat * 100).toFixed(1)}%`).toBeLessThanOrEqual(0.12);
    });
});

describe('WXG-T-268 P-1 收编：缩放控件条改读纸面板族（risks.md P-1 / tokens.md §1）', () => {
    // `[WXG-T-462]` 控件条整条隐藏（用户 2026-10-27 裁定）⇒ 整帧零控件命令；
    // P-1 的 token 契约（钮/轨 ≡ panel/panelBorder，不消费 slot 族）随
    // `ZOOM_CONTROLS_VISIBLE` 恢复展示时继续生效（契约原文见 tuning 注与 P-1 登记）。
    it('控件条隐藏：整帧不产任何缩放控件命令（钮 72×56 / 轨 12 / knob r22 全缺席）', () => {
        const harness = sealStyleHarness();
        const builder = new RenderModelBuilder(750, 1334);
        builder.begin();
        buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        const cmds = builder.end().commands;

        const zc = zoomControlLayout();
        expect(ZOOM_CONTROLS_VISIBLE, '工程参 = 隐藏').toBe(false);
        expect(cmds.filter((c) => c.kind === 'rect' && c.w === 72 && c.h === 56), '缩放钮缺席').toHaveLength(0);
        expect(cmds.find((c) => c.kind === 'rect' && c.w === zc.track.w && c.h === 12), '滑轨轨道缺席').toBeUndefined();
        expect(cmds.find((c) => c.kind === 'circle' && c.r === 22), 'knob 缺席').toBeUndefined();
    });
});

describe('[EP12-S2] 控件语言 token 批：逐值对齐 tokens.md §1「新」行 + 消费面', () => {
    it('11 枚新 token 入 DEFAULT_PALETTE（真源 tokens.md §1，消费副本 ≠ 真源即红）', () => {
        expect(DEFAULT_PALETTE.shadowInk, 'shadow_ink 暖墨投影').toBe('#3D2E1E');
        expect(DEFAULT_PALETTE.woodFace, 'wood_face（≡ accent_primary 同值不同名）').toBe('#8A5B34');
        expect(DEFAULT_PALETTE.woodFacePressed, 'wood_face_pressed（按下态 S4 消费）').toBe('#7E5230');
        expect(DEFAULT_PALETTE.woodFaceDisabled, 'wood_face_disabled（禁用态 S4 消费）').toBe('#C7B299');
        expect(DEFAULT_PALETTE.woodEdge, 'wood_edge 底缘承重线').toBe('#5E3B1E');
        expect(DEFAULT_PALETTE.woodSheen, 'wood_sheen 顶缘受光线').toBe('#B98A5C');
        expect(DEFAULT_PALETTE.woodText, 'wood_text 暖白字').toBe('#FFF6E8');
        expect(DEFAULT_PALETTE.cardPressed, 'card_pressed（纸钮按下态 S4 消费）').toBe('#F4EAD7');
        expect(DEFAULT_PALETTE.cardDisabled, 'card_disabled（禁用态 S4 消费）').toBe('#F7F2E6');
        expect(DEFAULT_PALETTE.cardDisabledBorder, 'card_disabled_border（禁用态 S4 消费）').toBe('#EAE0CC');
        expect(DEFAULT_PALETTE.textDisabled, 'text_disabled（禁用态字）').toBe('#B4A98F');
        // 材质语义锚：木面字对比 ≥4.5（art-bible §3.2 口径，wood_text on wood_face）。
        expect(contrastRatio(DEFAULT_PALETTE.woodText, DEFAULT_PALETTE.woodFace)).toBeGreaterThanOrEqual(4.5);
    });

    it('playing 帧消费面：btn_expand 木面 / 道具卡 panelBorder 描边 / 投影暖墨', () => {
        const harness = sealStyleHarness();
        const builder = new RenderModelBuilder(750, 1334);
        builder.begin();
        buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        const cmds = builder.end().commands;

        const woodFace = cmds.find(
            (c) => c.kind === 'rect' && c.w === EXPAND_BTN_W && c.h === EXPAND_BTN_H && c.fill === DEFAULT_PALETTE.woodFace,
        );
        expect(woodFace, 'btn_expand 面走 drawButton(\'wood\')（woodFace，非旧 EXPAND_BTN_INK 直填）').toBeDefined();

        const card = powerupCardRects()[0]!;
        // `[WXG-T-1261]` 方案 D 道具卡 = 9s 暖木外框 + 暖亚麻内衬 ⇒ 描边真值迁 `linenBorder`
        //（旧 `panelBorder` 冷边腿随卡面改版退场，暖化语义不削弱：仍钉「卡描边为暖族单源」）。
        const face = cmds.find(
            (c) =>
                c.kind === 'rect' &&
                c.x === card.x + 10 &&
                c.y === card.bottom + 10 &&
                c.stroke === withAlpha(WOOD_CONTROL_INK.linenBorder, 0.9),
        );
        expect(face, '道具卡内衬描边读 linenBorder（方案 D 暖族单源）').toBeDefined();
        const shadow = cmds.find(
            (c) =>
                c.kind === 'rect' &&
                c.x === card.x &&
                c.y === card.bottom - 3 &&
                c.fill === withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.3),
        );
        expect(shadow, '道具卡投影 = 方案 D 木框族暖墨 btnDropShadow（`drawWoodFrame9s` 单源）').toBeDefined();
    });
});

describe('WXG-T-268 EP12-S4 弹窗族换肤（screens.md S2/S3/S4 · paused/clear/fail）', () => {
    function render(harness: Harness) {
        const builder = new RenderModelBuilder(750, 1334);
        builder.begin();
        buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        return builder.end().commands;
    }

    it('paused：纸面板暖墨投影 + T3 木主钮 + 开关 chip 选中 = 木底（音乐/音效默认开）', () => {
        const harness = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.ep12-s4-pause',
        });
        harness.game.onPause();
        harness.advance(0.3);
        const cmds = render(harness);
        // T1 纸面板投影（shadowInk @ 面板 α）——旧版面板底无投影 ⇒ 新腿
        expect(
            cmds.some((c) => c.kind === 'rect' && c.fill === withAlpha(DEFAULT_PALETTE.shadowInk, UI_CONTAINER.shadowAlphaPanel)),
            '暂停面板 = drawPaperPanel（暖墨投影）',
        ).toBe(true);
        // 同一木族：`[WXG-T-1261]` 主钮已迁木面渐变族（T-1249 同型 + pause 底行 confirm→cancel 勘误，
        // 平铺 `woodFace` rect 不再整段存在）⇒ 双腿分钉：① 主钮 = confirm/cancel 渐变 stop 面 ≥1 枚；
        // ② 选中 chip 仍平铺木底 `woodFace` ≥1 枚。
        const gradRects = cmds.filter(
            (c) =>
                c.kind === 'rect' &&
                typeof c.fill === 'string' &&
                (CONFIRM_GRAD_STOPS.includes(c.fill) || CANCEL_GRAD_STOPS.includes(c.fill)),
        );
        expect(gradRects.length, '主钮木化（木面渐变族面在册）').toBeGreaterThanOrEqual(1);
        const chipWood = cmds.filter((c) => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFace);
        expect(chipWood.length, '至少一枚选中 chip 木底（woodFace 平铺）').toBeGreaterThanOrEqual(1);
    });

    it('fail：续时主钮禁用态（watchingAd）走 woodFaceDisabled，旧 α0.35 蒙版 hack 退出', () => {
        const harness = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.ep12-s4-fail',
        });
        let guard = 0;
        while (harness.game.phase === 'playing' && guard++ < 20000) harness.advance(0.5);
        expect(harness.game.phase).toBe('game-over');
        const revive = failPanelLayout(true).buttons.find((b) => b.id === 'revive')!;
        harness.game.tapDesign(
            (revive.rect.xMin + revive.rect.xMax) / 2,
            (revive.rect.yMin + revive.rect.yMax) / 2,
        );
        expect(harness.game.snapshot.watchingAd).toBe(true);
        const cmds = render(harness);
        expect(
            cmds.some((c) => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFaceDisabled),
            '禁用面 woodFaceDisabled（可点性消失双通道之一）',
        ).toBe(true);
        expect(
            cmds.some((c) => c.kind === 'rect' && c.fill === withAlpha(DEFAULT_PALETTE.panel, 0.35)),
            '旧 α0.35 蒙版 hack 已移除',
        ).toBe(false);
    });
});

// ───────────────────────── [EP12-S6] 主菜单橱窗（木框 + 纸底 + 作品格/空槽）色值消费面

/**
 * 视图夹具：按给定 overlay 与当前关组装**最小数据**（`wallSlots = [0]` ⇒ 槽 0 = 已解锁纸格、
 * 其余越界成空槽）；走马灯 Boss 图由 `carouselLevel` 决定（有 ⇒ 原生阵缩略；无 ⇒ 虚线空槽）。
 * 本文件**不拷贝九关陈列序**（那条判据只在 `meta-menu-wall.test.ts` 钉一份，K-042）。
 */
function metaFrameCmds(opts: {
    overlay: 'none' | 'signin' | 'settings' | 'levels';
    currentLevelIndex: number;
    carouselLevel?: (typeof LEVELS)[number] | undefined;
}): readonly DrawCommand[] {
    const data: MetaViewData = {
        stamina: 5,
        staminaMax: 5,
        coins: 0,
        overlay: opts.overlay,
        signinDay: 0,
        canClaim: false,
        bgmMuted: false,
        sfxMuted: false,
        reduceMotion: false,
        largeText: false,
        vibrate: true,
        debugInfo: false,
        debugGuides: false,
        beadStyle: 'facet-4',
        beadSize: 'full',
        skinId: 'tokens',
        levelCount: 9,
        currentLevelIndex: opts.currentLevelIndex,
        maxUnlockedLevel: 1,
        starsByLevel: [3, 2, 1, 0, 0, 0, 0, 0, 0],
        wallSlots: [0],
        // EP12-S6 · T-2B：珠拼缩略需关卡本体（与 `wallSlots` 同序同长）。
        wallLevels: [LEVELS[0]],
        // 走马灯 Boss 图（[WXG-T-281]）：引用存在 ⇒ 原生阵缩略；缺 ⇒ 虚线空槽。
        carouselLevel: opts.carouselLevel,
    };
    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    if (data.overlay === 'levels') {
        // `[WXG-T-503]` 选关 = 弹窗：本臂只测墙格内容 ⇒ 只画弹窗腿（底页菜单不参与断言）。
        buildMetaModal(builder, data, DEFAULT_PALETTE);
    } else {
        buildMetaView(builder, data, DEFAULT_PALETTE);
    }
    return builder.end().commands;
}

/** `levels` overlay 的作品格热区矩形（墙下移后住这里）。 */
function wallBoxes() {
    return metaLayout('levels')
        .buttons.filter((b) => b.id === 'pick-level')
        .map((b) => b.box);
}

describe('[§1.3 第五轮] 走马灯小卡 + `levels` 墙 消费既有 token（⛔ 零新 hex）', () => {
    // `[WXG-T-585]` 2026-11-07 切生产：v2 背板已烘「玻璃 + 台座」⇒ 纸卡容器整件退场
    // （再贴一次 slot 面会盖住烘好的玻璃与内景投影）；作品直接落在 `MENU_V2.art` 绝对框内。
    it('走马灯小卡（有 boss）：玻璃内不再贴纸卡容器（slot/slot_border 卡随 v1 腿退场）', () => {
        const cmds = metaFrameCmds({ overlay: 'none', currentLevelIndex: 0, carouselLevel: LEVELS[0] });
        const cardBox = metaLayout('none').buttons.find((b) => b.id === 'open-levels')!.box;
        const card = cmds.find(
            (c) =>
                c.kind === 'rect' &&
                c.x === cardBox.x &&
                c.w === cardBox.w &&
                c.fill === DEFAULT_PALETTE.slot,
        );
        expect(card, 'v2 ⇒ 无纸卡容器').toBeUndefined();
        // 反面自检：玻璃区仍有作品（不是空帧）。
        expect(
            cmds.some((c) => c.kind !== 'line' && 'x' in c && c.x >= cardBox.x && c.x <= cardBox.x + cardBox.w),
            '玻璃内仍有作品',
        ).toBe(true);
    });

    it('走马灯小卡（一关未通）：虚线空卡 = slot_dashed（与作品格空槽同一既有语言）', () => {
        const cmds = metaFrameCmds({ overlay: 'none', currentLevelIndex: 0, carouselLevel: undefined });
        // 菜单无墙 ⇒ slot_dashed 唯一来源 = 空卡虚线框（`drawDashedSocket` 复用）。
        const dashed = cmds.filter((c) => c.kind === 'line' && c.stroke === DEFAULT_PALETTE.slotDashed);
        expect(dashed.length, '空卡虚线段在场').toBeGreaterThan(0);
        expect(DEFAULT_PALETTE.slotDashed, 'slot_dashed 定稿值未漂（§1 扩展行虚线）').toBe('#C9C5DA');
    });

    it('[WXG-T-1016 方向翻转] `levels` 墙格 = 同几何 wood_sheen 统一背板；当前关只叠高亮环，⛔ 不再有与 normal 不同尺寸的内窗', () => {
        // 用户令「格子里的高亮背板尺寸与 normal 态尺寸不一致，要同步」⇒ 九格背板统一为
        // `cell.box`（158×181）；旧 8px 内缩 slot 内窗 / plate_sub_ink 亮金内窗一并退场，
        // 当前关改以 `#FFF0B0` 高亮环表达（尺寸与 normal 态逐字一致）。
        const idle = metaFrameCmds({ overlay: 'levels', currentLevelIndex: 4, carouselLevel: undefined });
        const w0 = wallBoxes()[0]!;
        const frame = idle.find(
            (c) => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodSheen && c.w === w0.w && c.h === w0.h,
        );
        expect(frame, '格 = 同几何木纹背板（wood_sheen）').toBeDefined();
        expect(
            idle.some((c) => c.kind === 'rect' && c.w === w0.w - 8),
            '⛔ 内缩 8px 的 slot 内窗退场（尺寸同步）',
        ).toBe(false);
        const cur = metaFrameCmds({ overlay: 'levels', currentLevelIndex: 0, carouselLevel: undefined });
        expect(
            cur.some((c) => c.kind === 'rect' && 'stroke' in c && c.stroke === '#FFF0B0'),
            '当前关以高亮环表达',
        ).toBe(true);
        expect(
            cur.some((c) => c.kind === 'rect' && 'fill' in c && c.fill === DEFAULT_PALETTE.plateSubInk && c.w === w0.w - 8),
            '⛔ 缩小亮金内窗退场（背板尺寸与 normal 一致）',
        ).toBe(false);
        expect(
            cur.some((c) => c.kind === 'rect' && 'stroke' in c && c.stroke === DEFAULT_PALETTE.plateSubInk),
            '旧黄铜描边退场（K-053）',
        ).toBe(false);
        // EP13-FU-1 换形（旧 = 「未解锁/越界格 = `slot_dashed` 虚线空槽」）：Q15 合形 ⇒ 墙格路径零虚线；
        // `[WXG-T-611]` 越界空槽走图案槽腿（缺图 ⇒ 灰格底 + 编号牌，无星无章）⇒ 「锁」字圆章退场。
        const dashed = idle.filter((c) => c.kind === 'line' && c.stroke === DEFAULT_PALETTE.slotDashed);
        expect(dashed.length, '墙格路径虚线退场（空卡腿另用 `slot_dashed`，不属本臂）').toBe(0);
        expect(idle.some((c) => c.kind === 'text' && c.text === '锁'), '旧锁角章退场（`T-611` 用户令，K-053）').toBe(false);
    });
});
