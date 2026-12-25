/**
 * UiTheme — UI 风格层唯一真源（UI-20；`docs/architecture/ui-architecture-beads.md` §12）。
 *
 * 收拢四类跨屏重复：**遮罩 / 纸面板 / 字体 / 按下位移**。
 * ⛔ 本层只并真源、不改视觉：字面量逐字搬运，验收门 = 金样本十态 sha 零差异
 *   （`tests/ui-golden.test.ts`，WXG-T-298）。
 *
 * 遮罩**双档名保留**（`PANEL_SCRIM_ALPHA` 0.5 / `SETTINGS_SCRIM_ALPHA` 0.3 仍住 `tuning.ts`，
 * 本层只引用）。⚠ 两族 RGB **不同源且不得互换**：画布侧 = `PANEL_SCRIM_RGB`（42,46,67），
 * 菜单 overlay 侧 = 历史硬编黑（0,0,0）；洗色即 ux ①「RGB 零改动」违例。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { tierSecondsFor } from '../config/tuning/gameplay.js';
import { PANEL_SCRIM_ALPHA, PANEL_SCRIM_RGB, SETTINGS_SCRIM_ALPHA } from '../config/tuning/menu-clear.js';
import { UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';
import { UI_PRESS_SINK } from '../config/tuning/menu-textures.js';

import { withAlpha } from './palette.js';
import type { BeadsPalette } from './palette.js';

/**
 * 字体表（字面 = 收拢前 `view-model` / `meta-view` 两处逐字并集）。
 * 语义键允许同值（`body` / `hudSmall` / `label` 现均为 28）：分开命名是为了调档时能一处一处改，
 * 不再回到两文件各存一份。
 */
export const UI_FONT = {
    /** 主菜单招牌 / 大标题 64。 */
    title: '64px sans-serif',
    /**
     * `[WXG-T-602]` 木牌标题 64 粗体（Figma「关卡详情」Chiron GoRound TC ExtraBold 64）。
     * canvas 无该字族 ⇒ 取系统 bold 700；⛔ 不复用 `title`（非粗，笔画明显细一档）。
     */
    detailTitle: 'bold 64px sans-serif',
    /**
     * `[WXG-T-1344]` 关卡详情星行文字回退档 48 粗体（星位放大到 58×60 后，`UI_FONT.cell` 22 档在
     * 198 宽星行里太小、不显「放大突出」）；仅位图缺省时用（在册时走 58×60 blit）。
     */
    detailStar: 'bold 48px sans-serif',
    /**
     * `[WXG-T-1344]` 关卡详情信息行①·难度 28 粗体（信息带第一视觉重心）：用户令
     * 「精简并突出难度，其他信息弱化显示」⇒ 比说明行（22）高一档 + 粗体；⛔ 不复用
     * `labelBold`（资源条数值专用，同 `detailTitle` 分族判例）。
     */
    detailDifficulty: 'bold 28px sans-serif',
    /**
     * `[WXG-T-1344 → WXG-T-1428]` 关卡详情信息带最底·教学提示 24 常规（信息最弱，配低透明度墨色；
     * `spec §3.3` 由 18px 升至 24px，对比度 ≥4.5:1）。
     */
    detailHint: '24px sans-serif',
    /**
     * `[WXG-T-602]` 计数角标 14 粗体（Figma 道具可用数 24×24 chip 内 14 Inter Bold）。
     * 属**数字徽章**而非正文：高对比（深底亮字）下 14 可读；⛔ 不当正文档外溢。
     */
    badge: 'bold 14px sans-serif',

    /** 横幅 62 粗体。 */
    banner: 'bold 62px sans-serif',
    /** HUD 计时器 44 粗体。 */
    timer: 'bold 44px sans-serif',
    /** 面板标题 40 粗体。 */
    panelTitle: 'bold 40px sans-serif',
    /** overlay 标题 40（非粗体，历史字面）。 */
    overlayTitle: '40px sans-serif',
    /** HUD 主读数 30 粗体。 */
    hud: 'bold 30px sans-serif',
    /** 菜单钮 / 正文钮 30。 */
    button: '30px sans-serif',
    /** 结算读数 34 粗体。 */
    stat: 'bold 34px sans-serif',
    /** `[WXG-T-949]` 结算·过关面板（Figma 过关结算 269:44）：用时 38 / 豆 56 / 主钮 44 / 次钮 34。 */
    clearTime: 'bold 38px sans-serif',
    clearReward: 'bold 38px sans-serif',
    clearNext: 'bold 44px sans-serif',
    clearMenu: 'bold 34px sans-serif',
    /** 面板按钮 30 粗体。 */
    panelButton: 'bold 30px sans-serif',
    /**
     * `[WXG-T-1170]` 暂停面板继续主钮 48 粗体（Figma `650:73` ExtraBold 48；canvas 无该字族
     * ⇒ 系统 bold 700，判例同 `detailTitle`）。
     */
    pauseResume: 'bold 48px sans-serif',
    /** `[WXG-T-1170]` 暂停托管钮主行 36 粗体（稿 `654:73` ExtraBold 36；副行走 `plateSub` 22）。 */
    pauseAssist: 'bold 36px sans-serif',
    /**
     * `[WXG-T-614]` 倒计时弹窗**续时主钮主行** 44 粗体（稿 `233:39` Bold 44）。
     * ⛔ 不复用 `timer`（同值但语义 = HUD 计时器）：两族调档要能各改各的。
     * 副行（「看广告能增加180秒时间」）走 `plateSub` 22：稿 20 低于本仓可读档，
     * 且 22 粗体压深绿底实测 4.80:1 ✓（≥4.5）；⛔ 不随 `largeText` 放大（属按钮族，F7⑤）。
     */
    timeoutAction: 'bold 44px sans-serif',
    /** `[WXG-T-614]` 倒计时弹窗**重试次钮主行** 42 粗体（稿 `233:49` Bold 42，单行）。 */
    timeoutRetry: 'bold 42px sans-serif',
    /** 正文 28。 */
    body: '28px sans-serif',
    /** 副标题 28（页面说明类；与 body 同档）。 */
    sub: '28px sans-serif',
    /** HUD 次要读数 28（E2 大字号两档同基准）。 */
    hudSmall: '28px sans-serif',
    /** slogan / 版本号 28。 */
    label: '28px sans-serif',
    /**
     * 资源条数值 **28 粗体**（WXG-T-595 设计稿对齐）。
     * 稿面 `12/20` / `480` 笔画 4px ÷ 数字高 19px ≈ **21%** ⇒ 明显粗于常规档（系统 `bold` = 700，
     * 最接近可用档；canvas 数值字重跨端支持不稳，⛔ 不用 `800`）。字号仍 **28** ——
     * 稿的数字高 19 vs 28px 的 cap ≈20 只差 1px（生成图容差），且 E1 地板 = 28，**不得下调**。
     */
    labelBold: 'bold 28px sans-serif',
    /**
     * `[WXG-T-599]` 橱窗木牌**关名** 34 粗体（稿对齐；`[WXG-T-597]` 曾是 40，用户 2026-11-07 判
     * 「相比设计稿，现在字号有点大」）。
     *
     * 判据先换成**同尺归一**再比（旧批的错在拿「稿像素」直接对「设计像素」）：以胶囊宽为尺
     * （稿 172 ↔ 线上 130 ⇒ **1.32** 倍；铆钉间净宽 328 ↔ 245 独立同得 **1.34**）⇒ 稿的关名墨高
     * 39 ≈ **29.5 设计 px**；而 40px 粗体墨高 ≈ **35** ⇒ 比稿大 **19%**。34px 墨高 ≈ **29.9** ⇒ 与稿持平。
     * 层级「关名 ÷ 次行」= 34/22 = **1.55**（稿 1.70；旧 40/28 只有 1.43）。
     * 宽度：最长关名「照片冒烟 32」在 34px ≈ 182 < 牌面铆钉间净宽 **245** ✓（余 63）。
     */
    plateTitle: 'bold 34px sans-serif',
    /**
     * `[WXG-T-599]` 橱窗木牌**次行（关序 `第 N 关`）** 22 粗体。
     *
     * 为什么不复用 `labelBold`（bold 28）：那一档是**资源条数值**专用（WXG-T-595），木牌次行要跟着
     * 关名一起缩，但⛔ 不能连带把资源条缩掉。
     * 为什么敢低于 28：`menu-layout-implementation-spec §10` 当年把次行锁在 28 的理由是「22px 落
     * **普通文本**档需 4.5:1，而旧木牌色对次行只有 3.60:1」；`WXG-T-597` 换成深棕胶囊后
     * `plate_sub_ink #E8D098` 压 `plate_pill #795127` = **4.61:1** ✓，22px 也过 4.5 ⇒ 地板不再挡路。
     * 关名侧 34px 仍属 WCAG 大字号（≥24 ⇒ 门 3:1），实得 5.38 ✓。
     */
    plateSub: 'bold 22px sans-serif',
    /** 小字 22。 */
    cell: '22px sans-serif',
    /** 行 3 辅助开关 22（更长文案）。 */
    panelToggle: '22px sans-serif',
    /** E2 大字号正文 35（28 × 1.25）。 */
    bodyLarge: '35px sans-serif',
    /** 设置项 cell 名称（Figma 设置项名称 Bold 44）。 */
    settingsName: 'bold 44px sans-serif',
    /** 设置项 cell 提示（Figma 设置项提示 Medium 18.7）。 */
    settingsHint: '500 19px sans-serif',
    /** 选关格顶部关卡名牌（24px Bold，兼容 2–4 字小关名）。 */
    levelCellName: 'bold 24px sans-serif',
    /** `[2026-12-11 · 用户令「标题太小」]` 选关格顶牌关名 28 粗体（大字号档，门 3:1）。 */
    levelCellBrand: 'bold 28px sans-serif',
    /**
     * `[WXG-T-1320]` 通关画面·月桂环心总星数 20 粗体（紧凑式 `共N/M★`）。环心内盘净空
     * 仅 ≈92–100px，旧 38 粗体（`clearTime`）必压稻穗纹 ⇒ 紧凑文案 + 降档；
     * bold 20 仍属 WCAG 大字号（≥18.66 粗 ⇒ 门 3:1）。⛔ 不复用 `clearTime`（结算用时 38 档，语义不同）。
     */
    finishRing: 'bold 20px sans-serif',
    /** `[WXG-T-1320]` 通关画面·总览行得分列 20 粗体（右对齐；与 `finishRing` 同小字档、分槽各调）。 */
    finishRowScore: 'bold 20px sans-serif',
    /**
     * `[WXG-T-1323]` 通关画面·月桂环带下副题「本章荣耀总览」19px / 500 字重（用户 2026-12-16 令
     * 「更收敛柔和」：旧 `plateSub` 22 粗体权重过高）。对齐 `settingsHint` 的 500/19 柔和提示先例；
     * ⛔ 不复用 `settingsHint`（设置页提示档，两族要能各改各的——判例 `finishRing`/`clearTime`）。
     * 非粗体且 <24px ⇒ 不属 WCAG 大字号，a11y 按 4.5:1 判（配色核算见 `view-model FINISH_SUB_INK`）。
     */
    finishLaurelSub: '500 19px sans-serif',
} as const;

/**
 * E2 大字号（accessibility §5 基础版）：仅放大正文 / 说明类文本（×1.25，对齐
 * 文档 32→40 比例）。数字 / 标题 / 按钮字号不随开关变化（弹窗排版重排延后 v1.1）。
 * `largeText` 由调用方从快照取（UI-41 起对局页与面板层共用本策略）。
 */
export function bodyFont(largeText: boolean, name: 'sub' | 'hudSmall'): string {
    if (!largeText) return UI_FONT[name];
    return UI_FONT.bodyLarge; // 28 × 1.25（F7⑤ 后两档同基准）
}

/** mm:ss 显示串（HUD 与过关面板共用）。`floor` 是 BD-47 兜底层：
 *  上游浮点尾数（如 170.1999999999）不得漏进显示。 */
export function formatTime(seconds: number): string {
    const total = Math.floor(Math.max(0, seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

/**
 * 判星对照串（`ux-spec §3.4` v1.23 / 选关整页空带 `level-select-page-layout.md` v0.6 §2）。
 * **过关结算面板与选关页共读本函数** ⇒ 文案与口径只有一套（⛔ 第二套判星式）。
 * 门槛秒数 = §3.7 同一个 `tierSecondsFor`（与 `computeClearStars` 同源）；
 * 1★ 无用时门槛（打完就算）⇒ 不进串（v1.23 同口径）。
 */
export function starCriteriaText(levelTime: number, starTierK?: readonly number[]): string {
    return `3★ 用时 ≤ ${formatTime(tierSecondsFor(levelTime, 3, starTierK))} ｜ 2★ 用时 ≤ ${formatTime(tierSecondsFor(levelTime, 2, starTierK))}`;
}

/**
 * `[WXG-T-509]` 面向玩家的中文时长（结算面板）：
 * - < 60 秒 → `41秒`
 * - ≥ 60 秒 → `1分05秒`（秒补两位）；整分 → `2分`（省略「00秒」）
 * ⛔ 不再用 `mm:ss`（那是计时器/门槛的口径，不是玩家语言）。
 */
export function formatDurationCn(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    if (s < 60) return `${s}秒`;
    const m = Math.floor(s / 60);
    const rest = s % 60;
    return rest === 0 ? `${m}分` : `${m}分${String(rest).padStart(2, '0')}秒`;
}

/** 遮罩色族 + 双档 α（α 名保留自 `tuning`，此处只做聚合视图）。 */
export const UI_SCRIM = Object.freeze({
    /** 画布侧：覆盖棋盘与托盘（对局 / 结算面板）。 */
    canvas: PANEL_SCRIM_RGB,
    /** 菜单 overlay 侧：历史硬编黑，与画布侧不同源。 */
    overlay: { r: 0, g: 0, b: 0 },
    /** 常规档（0.5）。 */
    alpha: PANEL_SCRIM_ALPHA,
    /** 设置档（0.3：暂停面板 / settings overlay）。 */
    settingsAlpha: SETTINGS_SCRIM_ALPHA,
} as const);

/**
 * `[WXG-T-457]` 调试层热区框填充（半透明品红；⛔ 不进 `palette` 正式调色板，只活在调试层）。
 * 唯一用途 = `view/debug-layer.ts::drawHitBox` 的默认 fill；§20-2 要求色字面量只住 UiTheme / palette。
 */
export const UI_DEBUG_HIT_FILL = 'rgba(255,60,230,0.14)';

/**
 * `[WXG-T-1119]` 归因 chip 双态色：未选中底 = 米白 16%（压在 `rgba(42,46,67,0.7)` 面板上仍可辨），
 * 选中底直接用 `palette.bannerText` 实色、字用 `config/debug-flags.ts` 的 `DBG_CHIP_ON_TEXT_HEX`（深藏青，与选中底对比 ≈ 15:1）。
 * 与 `UI_DEBUG_HIT_FILL` 同口径：⛔ 不进正式 `palette`。
 * `[WXG-T-1122]` 选中字色是 `#rrggbb` ⇒ 移 `config/debug-flags.ts`（arch §3 认可 `config/**` 为色值家；
 * `palette.ts` 另有封箱色表锁，诊断件不该动它）。
 */
export const UI_DEBUG_CHIP_OFF_FILL = 'rgba(253,246,233,0.16)';

export interface UiScrimRgb {
    readonly r: number;
    readonly g: number;
    readonly b: number;
}

/** `rgba(r,g,b,a)` 逐字拼装（与收拢前的模板字面完全同形，不做取整）。 */
export function scrimFill(rgb: UiScrimRgb, alpha: number): string {
    return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

/** 按下态绘制 y 偏移（设计空间 y-up ⇒ 下沉为负）；`reduceMotion` ⇒ 0（只换面）。 */
export function pressOffset(pressed: boolean, reduceMotion: boolean): number {
    return pressed && !reduceMotion ? -UI_PRESS_SINK : 0;
}

/**
 * T1 纸面板 / T2 纸卡通用绘制面（art-bible-proposal §4/§5）。
 * 构成 = 柔投影（同形 rect 竖向偏移一档，墨 `shadowInk`；y-up ⇒ 影在 `y−dy` 下侧）
 * → 面（`panel`）→ 1px `panelBorder` 描边。
 * 每元素 ≤1 层投影 + ≤1 层描边（治愈②）；零渐变、零 blur。`back` = 桌面通道（blit 之下）。
 */
export function drawPaperPanel(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    w: number,
    h: number,
    palette: BeadsPalette,
    radius: number,
    shadowAlpha: number,
    back = false,
): void {
    builder.rect(x, y - UI_CONTAINER.shadowDy, w, h, {
        fill: withAlpha(palette.shadowInk, shadowAlpha),
        radius,
        ...(back ? { back: true } : {}),
    });
    builder.rect(x, y, w, h, {
        fill: palette.panel,
        stroke: palette.panelBorder,
        lineWidth: UI_CONTAINER.strokePanel,
        radius,
        ...(back ? { back: true } : {}),
    });
}
