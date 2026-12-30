/**
 * 局内 L2 灰阶底纹 + 运行时乘法 Tint 的零分配 `BlitFx` 预建查表模块。
 *
 * 边界约定（用户裁定）：
 * - 仅局内对局页专用 L2 资产参与皮肤换色（8 件独立灰阶纹理，不与局外/弹窗共用位图）；
 * - 局外所有页面与全部弹窗（无论局内弹出还是局外弹出）均保持原版烘焙暖木彩色，严禁走本表混色。
 *
 * 复用 `bead-tint-mask.ts` 的模块级预建冻结表模式：所有皮肤 × 纹理槽的 `BlitFx` 实例
 * 在模块初始化期一次性构造并 `Object.freeze`，渲染热路径只做 Map 查表取引用，零堆分配、
 * 零字符串拼接、零裸 hex。
 */
import { mulTintFx, nineSliceTintFx, type BlitFx } from '../../framework/index';
import {
    allKnownSkins,
    DEFAULT_SKIN,
    type SkinUiTintTokens,
} from '../config/skins/registry';

/** 预建单套皮肤的局内 L2 运行时乘法 `BlitFx` 实例（全冻结，热路径直读）。 */
export interface SkinUiTintFxSet {
    readonly tokens: SkinUiTintTokens;
    /** 局内托盘外框 9-slice（`trayOuter9s`, cap 64×64）× `woodFrameTint`。 */
    readonly trayOuter: BlitFx;
    /** 局内托盘内槽 9-slice（`trayInner9s`, cap 48×48）× `woodWellTint`。 */
    readonly trayInner: BlitFx;
    /** 局内道具卡外框 9-slice（`powerupCard9s`, cap 56×56）× `woodFrameTint`。 */
    readonly powerupCard: BlitFx;
    /** 局内顶栏计时木牌（`hudTimerWood`, 非 9-slice 胶囊）× `woodFrameTint`。 */
    readonly hudTimer: BlitFx;
    /** 局内专用按钮 9-slice（`playBtn9s`, cap 48×36，「全景/返回」「扩展/限免」）× `btnConfirmTint`。 */
    readonly playBtn: BlitFx;
    /** 局内开局小标 9-slice（`openingTag9s`, cap 64×40）× `woodLinenTint`。 */
    readonly openingTag: BlitFx;
    /** 局内托管徽标 9-slice（`assistBadge9s`, cap 60×36）× `woodLinenTint`。 */
    readonly assistBadge: BlitFx;
    /** 局内引导泡 9-slice（`hintBubble9s`, cap 72×48）× `woodLinenTint`。 */
    readonly hintBubble: BlitFx;
    /** `[WXG-T-1472]` 高白无缝底纹运行时乘法色（`mulTintFx(skin.tokens.background)`，预建冻结零分配）。 */
    readonly matTile: BlitFx;
}

function buildFxSet(tokens: SkinUiTintTokens, background: string): SkinUiTintFxSet {
    return Object.freeze({
        tokens,
        trayOuter: Object.freeze(nineSliceTintFx(64, 64, tokens.woodFrameTint)),
        trayInner: Object.freeze(nineSliceTintFx(48, 48, tokens.woodWellTint)),
        powerupCard: Object.freeze(nineSliceTintFx(56, 56, tokens.woodFrameTint)),
        hudTimer: Object.freeze(mulTintFx(tokens.woodFrameTint)),
        playBtn: Object.freeze(nineSliceTintFx(48, 36, tokens.btnConfirmTint)),
        openingTag: Object.freeze(nineSliceTintFx(64, 40, tokens.woodLinenTint)),
        assistBadge: Object.freeze(nineSliceTintFx(60, 36, tokens.woodLinenTint)),
        hintBubble: Object.freeze(nineSliceTintFx(72, 48, tokens.woodLinenTint)),
        matTile: Object.freeze(mulTintFx(background)),
    });
}

const DEFAULT_FX_SET: SkinUiTintFxSet = buildFxSet(DEFAULT_SKIN.uiTint, DEFAULT_SKIN.tokens.background);
const FX_BY_SKIN_ID: ReadonlyMap<string, SkinUiTintFxSet> = new Map(
    allKnownSkins().map((skin) => [skin.id, skin.id === DEFAULT_SKIN.id ? DEFAULT_FX_SET : buildFxSet(skin.uiTint, skin.tokens.background)]),
);

/**
 * 按 `skinId` 取得预建冻结的局内 L2 乘法 `BlitFx` 集合与配套字墨；
 * 未注册 id 回落默认暖纸集合（热路径单次 Map.get，零分配）。
 */
export function uiTintFxForSkin(skinId: string | undefined): SkinUiTintFxSet {
    if (skinId === undefined || skinId === DEFAULT_SKIN.id) return DEFAULT_FX_SET;
    return FX_BY_SKIN_ID.get(skinId) ?? DEFAULT_FX_SET;
}
