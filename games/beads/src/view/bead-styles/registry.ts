/**
 * 风格注册表（EP11-S2 骨架 → **EP11-S3 转正** → **EP11-S4 入池两套** · ADR-0023 §7 · §12.9 步 3/4）
 * ─────────────────────────────────────────────────────────────────────────────
 * **本表 = 风格绘制器注册表**：可选 id 与注册序的唯一真源在 `config/bead-styles/registry.ts`，
 * 本表按该顺序装配绘制器（`registeredStyleIds()` 同时服务
 * S9 §8-19「注册数 ≤ 1 ⇒ 设置钮不呈现」的计数与 U16 钮循环）⇒ ⛔ **对照用的
 * `legacy-ten` 十层风格不在本表内**，它住在 `bead-styles/legacy-ten.ts` 的
 * **registry 外对照通道**（任务单工作项 ②「不得让它触 U16 玩家钮」；把十层注册进来的
 * 字面做法会直接把它变成玩家可选风格，故不采）。理由其二：十层含 `line` 图元、stroke-only
 * 层与**双枚孔**——`contract.ts::BeadStyleLayer` 三态描述符仍表达不了它们（`WXG-T-211-S4`
 * 为 `18` 扩的是 `rect`/`circle` 的**可选 `stroke`/`lineWidth`**，⛔ 不等于「契约已能表达十层」，
 * 详见该文件头注的两条定死约束）。
 *
 * **S3 起渲染链开始消费本表**：`bead-render::drawFilledBead` 逐珠回放
 * `DEFAULT_BEAD_STYLE.beadLayers(...)` 的层集 ⇒ 盘面从十层变为**复刻·四棱刻面**
 * （**7 命令 / 0 真 α**（六裁孔拆环+底，旧 6 命令基线作废），`assets-spec §7.11.1`）。S2 的「渲染链不消费本表 + 盘面 逐帧不变」
 * 纪律随转正作废，改由 `legacy-ten` 对照臂承接「什么都没变」（§K.5.1 ④）。
 *
 * ⛔ 未注册风格**不得预留 styleId**（`16`/`19` 已移出池、`06` 只出池条件，epics Out of Scope）；
 *   注册数 ≤ 1 ⇒ 设置钮不呈现（S9 §8-19）。
 *
 * **2026-11-29 池收敛（用户令）**：可选池 = `facet-4 / matte / jelly / pearl` 四款
 * （`lineart-18` / `dual-tone-13` / `handdrawn` / `diagonal-facet` 退为**池外参考实现**：
 * 绘制器仍在本文件 `STYLE_BY_ID` 内、供历史契约测试与差分对照直接引用，
 * ⛔ 不进 `REGISTRY`/设置循环/门禁审计；存档命中旧 id ⇒ `styleById` 返 undefined ⇒ 渲染侧回落默认档）。
 *
 * **注册序 = 池序**（S9 §8-15 设置钮循环序真源）⇒ ⛔ 随手 append。
 * 两条结构性约束另钉住「四棱必须居首」：① `DEFAULT_BEAD_STYLE` 直引注册项本身；
 * ② 门禁脚本 `--probe-argmax`（TC-STY-10 臂 B）取 `registeredStyles()[0]` 作探针对象。
 *
 * ✅ **EP11-S5（§12.9 步 5）已收口本中间态**：面板行4 左格 `cycle-bead-style` 与菜单设置
 *   overlay 同钮均已 present ⇒ 「注册 ≥ 2 ⇒ 钮必 present」（S9 §8-19 后半句）自此成立，
 *   `tests/bead-style-pool.test.ts::TC-STY-11` 腿 A 已从「无钮」**翻转**为「有钮 + 精确文案」。
 *   ⛔ 循环序真源是 config 的 id 注册序；新增风格须同时挂绘制器，钮与循环自动跟随。
 */
import { AMBER_BEESWAX_STYLE_ID, baseBeadStyleId, CELADON_CRACKLE_STYLE_ID, CERAMIC_GLAZE_STYLE_ID, JELLY_STYLE_ID, MATTE_STYLE_ID, PEARL_STYLE_ID, WOOD_LACQUER_STYLE_ID } from '../../config/tuning/bead-style.js';

import { registeredStyleIds } from '../../config/bead-styles/registry.js';
export { DEFAULT_BEAD_STYLE_ID, registeredStyleIds } from '../../config/bead-styles/registry.js';
import { DIAGONAL_FACET } from './diagonal-facet.js';
import { DUAL_TONE_13 } from './dual-tone-13.js';
import { FACET4 } from './facet-4.js';
import { HANDDRAWN } from './handdrawn.js';
import { LINEART_18 } from './lineart-18.js';
import type { BeadStyle } from './contract.js';

/**
 * **复刻·四棱刻面**（层集与纠正史见 `facet-4.ts` 头注；S2 内联定义在 S3 提出为独立模块）。
 * 绘制序 = 数组序 = `assets-spec §7.11.1` 行 1–5 + 孔行（六裁拆二），实测 **7 命令 / 0 真 α**（上限压线）。
 */
const FACET4_STYLE: BeadStyle = FACET4;

/**
 * **`18` 线稿描边**（`assets-spec §7.11.3` 行 1–5，实测 **5 命令 / 1 真 α** = 池内 α 压线者）。
 * 本套是契约 `stroke`/`lineWidth` 字段的**唯一消费者**（造型身份 = 描边 ⇒ 不扩字段则落不了正本）。
 */
const LINEART18_STYLE: BeadStyle = LINEART_18;

/** **`13` 双色对角**（`§7.11.2` 行 1–3，实测 **3 命令 / 0 真 α** = 池内最省）。 */
const DUAL13_STYLE: BeadStyle = DUAL_TONE_13;

/**
 * **`handdrawn` 手绘有机轮廓（MVP 原型，2026-10-07 用户树形参考图定调）**：
 * 验证「手绘风」对 `BeadStyle` 契约的适配度 = **零契约改动可挂**（4 命令 / 0 真 α，v2 轮廓线 +1，
 * C12 强读法过）。⚠ 它**不在 `§12.6` 入选池正表中**（未过入池评审）⇒ 本表尾部 append
 * 属「原型可见档」（玩家可切、门禁脚本照审计）；转正 = 补 §12.6 行 + §6 差分记录，
 * 退出 = 摘本行（钮与循环自动跟随，注册序真源不变）。
 */
const HANDDRAWN_STYLE: BeadStyle = HANDDRAWN;

/**
 * **`diagonal-facet` 对角四棱（方案 D，2026-11-17 用户定稿）**：
 * 四棱圆角扇工艺 + 对角两档（左上 lit / 右下 pit），实测 **7 命令 / 0 真 α**
 * （与 facet-4 同构，命令上限压线）。注册序 append 末位 ⇒ 不扰默认档与既有循环前两档。
 */
const DIAGONAL_FACET_STYLE: BeadStyle = DIAGONAL_FACET;

const MATTE_STYLE: BeadStyle = { ...FACET4, id: MATTE_STYLE_ID };
const JELLY_STYLE: BeadStyle = { ...FACET4, id: JELLY_STYLE_ID };
const PEARL_STYLE: BeadStyle = { ...FACET4, id: PEARL_STYLE_ID };
// 阶段 3 器物匠艺 4 款（WXG-T-1335 P3-C4）：未定稿专属层集 ⇒ 矢量回退复用四棱（与 matte/jelly/pearl 同构）。
const WOOD_LACQUER_STYLE: BeadStyle = { ...FACET4, id: WOOD_LACQUER_STYLE_ID };
const CERAMIC_GLAZE_STYLE: BeadStyle = { ...FACET4, id: CERAMIC_GLAZE_STYLE_ID };
const CELADON_CRACKLE_STYLE: BeadStyle = { ...FACET4, id: CELADON_CRACKLE_STYLE_ID };
const AMBER_BEESWAX_STYLE: BeadStyle = { ...FACET4, id: AMBER_BEESWAX_STYLE_ID };

/** 按 config 的 id 注册序装配绘制器；缺绘制器在模块装载时直接报错，不静默换档。 */
const STYLE_BY_ID: ReadonlyMap<string, BeadStyle> = new Map(
    [FACET4_STYLE, MATTE_STYLE, JELLY_STYLE, PEARL_STYLE, WOOD_LACQUER_STYLE, CERAMIC_GLAZE_STYLE, CELADON_CRACKLE_STYLE, AMBER_BEESWAX_STYLE, LINEART18_STYLE, DUAL13_STYLE, HANDDRAWN_STYLE, DIAGONAL_FACET_STYLE].map((s) => [s.id, s]),
);
const REGISTRY: readonly BeadStyle[] = Object.freeze(registeredStyleIds().map((id) => {
    const style = STYLE_BY_ID.get(id) ?? STYLE_BY_ID.get(baseBeadStyleId(id));
    if (!style) throw new Error(`bead style renderer missing: ${id}`);
    return style;
}));

/**
 * **默认风格 = 四棱**（§12.9 步 3 转正；S5 设置两钮 + 存档落地前玩家不可改）。
 * 直接引用注册项本身（不查表）⇒ 不存在「默认档掉出池而渲染链静默回退」的形态；
 * 由 `tests/bead-style-pool.test.ts` 钉住「默认档 ∈ REGISTRY 且 id === `FACET4_STYLE_ID`」。
 */
export const DEFAULT_BEAD_STYLE: BeadStyle = FACET4_STYLE;
/** 全部已注册风格（门禁脚本遍历入口；返回冻结数组，禁运行时增删）。 */
export function registeredStyles(): readonly BeadStyle[] {
    return REGISTRY;
}

/**
 * 按 id 取**绘制器**（含池外参考实现：`lineart-18`/`dual-tone-13`/`handdrawn`/`diagonal-facet`）。
 * ⚠ 2026-11-29 池收敛后语义拆分：**可选池**由 `isRegisteredStyleId()` / `registeredStyles()` 判，
 * 本函数只负责「这个 id 有没有绘制器」（缩略图/历史契约/差分对照直接按 id 取用，同 `legacy-ten`
 * 的 registry 外通道判例）；未知 id ⇒ undefined（调用方回落默认档）。
 */
export function styleById(id: string): BeadStyle | undefined {
    return STYLE_BY_ID.get(id) ?? STYLE_BY_ID.get(baseBeadStyleId(id));
}
