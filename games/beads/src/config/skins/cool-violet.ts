/**
 * EP12-S8 · 第二肤「冷紫灰」（`cool-violet`）。
 *
 * **裁定（用户 2026-10-07，WXG-T-268 批 2）**：冷紫灰**不退役**——由「全局默认」
 * 收编为皮肤池可选肤（EP12-S1 换值批把默认底换成了暖纸，本模块保住旧值的可玩性）。
 *
 * **取值史证（逐值核对）**：原 18 字段 = EP12-S1 改动前的 `DEFAULT_PALETTE`
 * （git 史证 = `HEAD e8b81a9:games/beads/src/view/palette.ts`，即 `s3_frame_recheck_17`
 * 复评所锚的改码前工作树值）。`tests/skin-system.test.ts` 以同一组史证值逐字段钉住，
 * 本模块与史证漂移即红。托盘槽 `traySlot #4A5060` 等 S1 前后同值字段照抄史证
 * （显式优于派生，arch.md D1 负面后果条已接受重复字面）。
 *
 * **[EP12-S2] 新增 11 枚控件 token（冷肤临时映射，待 S8 冷调设计裁定收编）**：
 * 不发明新色相，全部别名到冷肤既有值/改值前史证——`shadowInk #1E2033`（S1 前 UI
 * 投影墨史证）、wood 族 ≡ 旧 btn_expand 面/字 ink（#2A2E43/#FFFFFF）与冷墨、
 * card/text 族 ≡ slot/slotBorder/locked。未消费态（pressed/disabled）归 S4。
 * **[§5.1b-2 第十一批]** 同策略追加 `plaque_*` 三枚（门楣牌族）：≡ woodFace/shadowInk/textDim。
 */
import type { BeadsPalette } from '../../view/palette.js';
import type { BeadsSkin } from './registry.js';

const COOL_VIOLET_TOKENS: BeadsPalette = Object.freeze({
    background: '#ECEAF3', // bg_base 冷紫灰（v1.3 丙案「双色温对撞」定稿值）
    panel: '#FFFFFF', // panel_surface
    panelBorder: '#E2DFF0', // panel_border 1px
    slot: '#F7F6FB',
    slotBorder: '#D8D5E6',
    traySlot: '#4A5060', // 托盘槽底（WXG-T-261 二批定稿，与肤无关）
    slotDashed: '#C9C5DA',
    locked: '#B9B4CC',
    text: '#2A2E43',
    textDim: '#6E7288',
    accentPrimary: '#2A2E43', // accent_primary（S1 前为深藏青，未并入木色）
    accentPurple: '#7C6FD9',
    success: '#3FBF6B',
    danger: '#E8434A',
    hintBlue: '#3D7BF5',
    adBadge: '#2A2E43', // ad_badge 深藏青（S1 前）
    bannerBackdrop: '#33333D',
    bannerText: '#FDF6E9',
    // [EP12-S2] 控件语言 token（冷肤史证/既有值别名，见头注）。
    shadowInk: '#1E2033', // S1 前 UI 投影墨（旧 TRAY_PLATE.ink / BEAD_SHADOW_HEX 同值）
    woodFace: '#2A2E43', // ≡ 改值前 EXPAND_BTN_INK（冷面钮墨）
    woodFacePressed: '#1E2033', // 深一档 = 冷投影墨（S4 才消费）
    woodFaceDisabled: '#B9B4CC', // ≡ locked 灰
    woodEdge: '#1E2033',
    woodSheen: '#6E7288', // ≡ textDim 灰（T3 受光缘，冷肤弱化）
    woodText: '#FFFFFF', // ≡ 改值前 EXPAND_BTN_TEXT
    // [WXG-T-595] 资源条数值墨**跨肤同值**（不发明新色相，也不走冷化）：资源条背板是 v2 烘图、
    // 与肤无关 ⇒ 条体恒为暖棕，字墨必须配同一底色（对比实测 5.86:1）。判例同 `STAR_GOLD` 跨肤不变。
    barValue: '#F7C384',
    // [WXG-T-597] 木牌三色同样**跨肤同值**：木牌本体（含亮木牌面）是 v2 背板烘图、与肤无关
    // ⇒ 牌面恒暖木，三色必须配同一底色，⛔ 不走冷化（否则对比判据全部失效）。
    plateTitleInk: '#563113',
    plateSubInk: '#E8D098',
    platePill: '#795127',
    cardPressed: '#F7F6FB', // ≡ slot（纸面深一档的冷对应）
    cardDisabled: '#F7F6FB',
    cardDisabledBorder: '#D8D5E6', // ≡ slotBorder
    textDisabled: '#B9B4CC', // ≡ locked
    // [§5.1b-2 第十一批] L4 门楣牌族（冷肤仍走同一别名策略：⛔ 不发明新色相）。
    plaqueFace: '#2A2E43', // ≡ woodFace（冷面钮墨 ⇒ 深牌面）
    plaqueEdge: '#1E2033', // ≡ shadowInk（深一档描边，同 woodEdge）
    plaqueBevel: '#6E7288', // ≡ textDim（受光缘/铆钉，冷肤弱化，判例同 woodSheen）
    // [WXG-T-949] 过关结算木牌 / 双钮是 Figma 烘图（跨肤同值，判例同 `barValue` / `plate*`）
    // ⇒ 牌面恒暖木，字墨必须配同一底色，⛔ 不走冷化。
    clearTitleInk: '#F9D8A7',
    clearTextInk: '#FFF4DC',
    clearRewardInk: '#F9D86B',
    clearMenuInk: '#3D2E1E',
    // [WXG-T-1170] 暂停托管钮副行同属烘图奶油面专用墨 ⇒ 跨肤同值（判例同上）。
    pauseAssistSubInk: '#6B4724',
});

export const COOL_VIOLET_SKIN: BeadsSkin = Object.freeze({
    id: 'cool-violet',
    label: '冷紫灰',
    tokens: COOL_VIOLET_TOKENS,
});
