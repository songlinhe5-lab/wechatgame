/**
 * WXG-T-1181 · **封箱同构夹具唯一真源**（非测试文件 —— 文件名不带 `.test.ts` 后缀
 * ⇒ 不进 vitest 采集，⛔ 也不给 verify 增加 SKIP 项）。
 * ─────────────────────────────────────────────────────────────────────────────
 * 背景：§11.2「13×12 / 前 6 行填满 = 78 填 / 78 空 / 156 可填」封箱夹具此前在
 * `bead-style-seal.test.ts` / `bead-style-seal-recapture.ts` / `bead-style-framediff.ts`
 * **各写一遍**。WXG-T-1149（`66b0a714`）给测试侧补了 `advance(0.3)`（封箱对象 = 静态空池帧），
 * 但复取器 / 差分工具两份未同步 ⇒ 飞行池未回收，`drawFlights(toTray)` 无条件成对发
 * `flightsTray` 空容器（T-1154 / T-1169），frame78 读数 **1838 ≠ 判据 1836**
 * （WXG-T-1179 盲审 P2-3 登记、`provenance.s3_frame_recheck_t1179` 尾注）。
 * 本模块把「夹具构造 + 序列化 + 出帧」收口为一份，三个消费方一律 import，杜绝再漂移。
 *
 * ⚠ 封箱入口统一 `buildBeadsFrame`（页面层 + 当前相位面板）。本夹具两帧均 `playing` 无面板，
 *   与 `buildBeadsView` 逐字节等价；以测试侧口径为正本。⛔ 生产绘制腿不得改调
 *   `buildBeadsFrame`（会绕开路由与容器边界，见其头注）。
 */
import { RenderModelBuilder, polygonVertices, type DrawCommand, type RenderModel } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, placeColor, simpleTestLevel, type Harness } from './helpers.js';

/** §11.2 同构关卡：13×12，pattern `'1231231231231' × 12`（156 可填）。 */
function sealLevel() {
    return simpleTestLevel({
        cols: 13,
        rows: 12,
        pattern: Array.from({ length: 12 }, () => '1231231231231'),
    });
}

/**
 * 半盘夹具：前 6 行填满 = 78 填。**排空飞行池后**才是封箱对象（静态空池帧）。
 * [WXG-T-1181 静态门] 末尾自证 `flightCount === 0`：池未回收 ⇒ `drawFlights(toTray)`
 * 会多发一对空 `flightsTray` 容器（+2 条命令）⇒ 当场抛错，任何调用方丢排空即红。
 */
export function sealHalfBoardHarness(saveKey: string): { harness: Harness; filled: number } {
    const harness = createBeadsHarness({ noAssemble: true, levels: [sealLevel()], saveKey });
    const { game } = harness;
    let filled = 0;
    for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 13; col++) {
            if (placeColor(game, game.grid.requiredColor(row, col), row, col)) filled++;
        }
    }
    // [WXG-T-1149] 飞行 155ms + fillPop 120ms ⇒ 推进 300ms 回收；⛔ 不重抓、不改期望 sha/kind/total。
    // [WXG-T-1285 · 用户 2026-12-14 授权扩单随迁] 落座冲击环池（spec §3.4）寿命 = 触底
    //（飞行 155ms）+ `IMPACT_RING_MS` 180ms = 335ms > 旧 300ms 预算 ⇒ frame78 残留 16 条
    // tier=0 冲击环（Δ16 circle）。排空预算随迁 300ms → 550ms 让**全部表现池**自然过期；
    // ⛔ 不改期望 sha/kinds/total/复评台账（静态帧回归「impactCount=0」零漂移前提）。
    // [WXG-T-1286 · 用户 2026-12-14 授权随迁] 工艺飘字（500/650/750ms）> 550ms 预算，而预算
    // 推进时长本身绑定基线 sha（推进更久跨 HUD 时钟读数 / idle 提示淡入相位 ⇒ sha 漂移且计数
    // 不变，实测 advance 0.8/1.0 同 sha、≠ 0.55 基线）⇒ 固定预算排空后**显式清空本单新增
    // 连击表现池**（飘字 + 微脉冲；升档 VFX ≤350ms 已自然过期），静态帧回归
    // 「comboToastCount=0」零漂移前提。⛔ 不改期望 sha/kinds/total/复评台账。
    harness.advance(0.55);
    harness.game.clearComboPresentations();
    const flightCount = harness.game.snapshot.flightCount;
    if (flightCount !== 0) {
        throw new Error(
            `封箱夹具未回收飞行池（flightCount=${flightCount}）⇒ drawFlights(toTray) 会多发一对空 flightsTray 容器，frame78 读数漂移（WXG-T-1181）`,
        );
    }
    return { harness, filled };
}

/** 空盘夹具（frame0，0 填格 ⇒ 飞行池天然为空，无需排空）。 */
export function sealEmptyHarness(saveKey: string): Harness {
    return createBeadsHarness({ noAssemble: true, levels: [sealLevel()], saveKey });
}

/** 命令 → 稳定文本（polygon 顶点经 `polygonVertices` 解引用 = ADR-0024 值语义读法）。 */
export function serializeFlow(model: RenderModel): string[] {
    return model.commands.map((c: DrawCommand) =>
        c.kind === 'polygon'
            ? JSON.stringify({ ...c, points: Array.from(polygonVertices(model, c)) })
            : JSON.stringify(c),
    );
}

/** 整帧命令流（封箱入口 = `buildBeadsFrame`；与判据 / 复取器 / 差分工具同源）。 */
export function renderSealFlow(harness: Harness): string[] {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return serializeFlow(builder.end());
}