/**
 * **封箱基准常驻判据（WXG-T-211-S3 / EP11-S3 · §12.9 步 3 验收「零视觉自证」）**
 * ─────────────────────────────────────────────────────────────────────────────
 * 正本 = `production/qa/beads/test-cases.md` §K.5.1 ④（`legacy-ten` 对照臂 = 「什么都没变」，
 * SVG/命令流**逐字节等值**，方法 = `ADR-0024` J-5）+ 任务单工作项 4 / 6。
 *
 * 数据源 = `tests/__fixtures__/wxg-t-211-s3-seal.json`（**checked-in 封箱件**）：
 *  - `head.*` = 改码前 HEAD（`d058e5d`）实测基准，由 `git` 回退态重抓（`temp/wxg-t-211-s3/capture.sh head`）；
 *    ⚠ 腿 1 的对照 = `head.legacyFlow` ⊕ `head_liftShadowFade_r5` **合并视图**（上游批 `927535c` 越界追改的
 *    48 例 `liftShadowFade` 现役值已经 r5 处置迁入档案段，`head.*` 已回补史证态，正本 = K.5.1-补3 遗留条 ③）；
 *  - `s3.*`   = 转正后实测；
 *  - `fixture.*` = **夹具参数连参数一起登记**（breakout `--frames 180` 判例：不登记参数的基准不可复现）。
 *
 * 本文件**只读不算基准**（⛔ 不写文件、⛔ 不需 env 开关）⇒ 可以进全量 `vitest run`。
 * ⚠ 整帧夹具（`halfBoardHarness` / `renderModel` / `serialize`）自 **WXG-T-1181** 起不在本文件
 *   重写，一律 import `tests/seal-fixture.ts`（判据 / 官方复取器 / 差分工具同源，杜绝读数漂移）。
 * 四条腿（口径随复评更替，正本链 = `provenance.s3_frame_recheck{,_2,_3,_4,_5}`）：
 *  1. **什么都没变**：`drawLegacyTenBead` 的 96 例命令流 sha ≡ `head.legacyFlow`；
 *  2. **非孔零变更**：`facet-4` 层集 #1–#5 的 45 例 sha ≡ `s3.facetNonHoleLayers`
 *     （比较基自**第三次复评**起改指 `s3.*` = c7d157d 等比 inset + 214 plate 墨这两笔用户拍板的合法改动；
 *      「S3 转正当时一字未动」的时点事实由腿 2b 钉史证段，**未降级**）；
 *  3. **仅孔变化**：孔层组（层集 #6 起）的 45 例 sha **全部 ≠** `head.facetHoleLayer` 且 ≡ `s3.facetHoleLayer`
 *     —— ⚠ 键形语义自**六裁**起更替 = 「#6 HOLE_RING（stroke-only 孔边环，`r = holeR + 1dp`）
 *      + #7 HOLE（`pit` 填充真透孔底）」**两枚层的 JSON 串联取 sha**（`layerSeal()` 的 `slice(5)` 天然吞两枚
 *      ⇒ 45 键键形不变、语义变；逐例归因见 `provenance.s3_frame_recheck_5`）；
 *  4. **基线差分自洽**：整帧 §11.2 同构夹具逐 kind 计数 + total + sha ≡ 登记值，且 Δ 全部可归因到
 *     78 颗填格珠体差 + 登记的控件插入段 + 已登记的削减段（容器板/背景退役、托盘削槽）。
 *
 * ⛔ 若任一腿红：先查是否**又有人改了封箱代码**（`facet-4.ts` / `legacy-ten.ts` / `bead-render.ts`
 *   的珠体路径），⛔ 不得反向"更新基准让它绿"（K-051 / K-053）。
 */

import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, HUD_BAND, PUZZLE_BAND, ZOOM_CTRL_HOT, zoomControlLayout } from '../src/config/tuning.js';
import { DEMO_BEAD_INKS } from '../src/view/palette.js';
import { type FilledBeadOptions } from '../src/view/bead-render.js';
import { drawLegacyTenBead } from '../src/view/bead-styles/legacy-ten.js';
import { styleById } from '../src/view/bead-styles/registry.js';
import type { BeadStyleInput, BeadStyleLayer } from '../src/view/bead-styles/contract.js';
import { renderSealFlow, sealEmptyHarness, sealHalfBoardHarness, serializeFlow } from './seal-fixture.js';

const SEAL = JSON.parse(
    readFileSync(new URL('__fixtures__/wxg-t-211-s3-seal.json', import.meta.url), 'utf8'),
) as {
    fixture: {
        legacyFx: string[];
        legacyFxParams: Array<{
            label: string;
            colorIdx: number;
            size: number;
            lift: number;
            scale: number;
            lodLayers?: number;
            targetColorIdx?: number;
        }>;
        styleFx: string[];
        styleFxParams: Array<Record<string, number | undefined>>;
        frame: Record<string, unknown>;
    };
    head: SealSide;
    /** r5 处置档案段：`927535c` 越界追改 `head.legacyFlow` 的 48 例（lift=6 半边）现役值在此存档；
     *  值 ≡ 第五次复评官方重抓的 `s3.legacyFlow` 同键（零手填），⛔ 不随复评漂移。腿 1 合并视图对照。 */
    head_liftShadowFade_r5?: Record<string, string>;
    s3: SealSide;
    /** **[WXG-T-256 · S5′-4] 第十四次复评的前态史证**（腿 4a 闭合自证的锚：剥掉 `back` 键 ⇒ sha 必 ≡ 本键）；⛔ 不随复评漂移。
     *  ⚠ [WXG-T-261 第十五次复评] 等式自本批起**作废**（几何改写 ⇒ 剥键不再能回前态），本段转纯史证、零追改。 */
    s3_pre_back_channel?: { _readme?: string; frame0: { total: number; sha: string }; frame78: { total: number; sha: string } };
    /** **[WXG-T-261] 第十五次复评的前态史证**（托盘 pitch 32 / 槽底 #F7F6FB 态）：total 须 ≡ 现役 s3.*（计数零变更），sha 必 ≠（改写可见）；⛔ 只读。 */
    s3_pre_tray_261?: { _readme?: string; frame0: { total: number; sha: string }; frame78: { total: number; sha: string } };
    /** **[WXG-T-261 二批] 第十六次复评的前态史证**（一批收口锁 #BCC2CB 态）：二批 = 纯墨改写 ⇒ total 须 ≡ 现役、sha 必 ≠；⛔ 只读。 */
    s3_pre_tray_261b?: { _readme?: string; frame0: { total: number; sha: string }; frame78: { total: number; sha: string } };
    /** **[WXG-T-268] 第十七次复评的前态史证**（暖纸换值前收口锁）：纯墨改写 + P-1 收编 ⇒ total 须 ≡ 现役、sha 必 ≠；⛔ 只读。 */
    s3_pre_ui_268?: { _readme?: string; frame0: { total: number; sha: string }; frame78: { total: number; sha: string } };
    /** S3 转正时刻登记（史证段，不追改；腿 2b 的锚）。 */
    s3AtFormalization?: SealSide & { _readme?: string };
    provenance: Record<string, string>;
    /** **[WXG-T-230-B] 机器可读复评台账**：整帧漂移唯一合法入账口（防伪三锁见 _readme）。 */
    recheckLedger: { _readme?: string; entries: RecheckLedgerEntry[] };
};

interface SealSide {
    legacyFlow?: Record<string, string>;
    facetNonHoleLayers: Record<string, string>;
    facetHoleLayer: Record<string, string>;
    frame0: { sha: string; total: number };
    frame78: { kinds: Record<string, number>; sha: string; total: number };
}

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');

/** 仓根（台账防伪腿读 QA 正本 `production/qa/beads/test-cases.md` 用；同判例 = bead-style-pool.test.ts）。 */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* ───── 复评登记常量（213 控件/盘带换尺；原稿因共享树 checkout 事故丢失，本套由换肤线
 * 2026-09-26 依会话记录重建并经用户指令接管，归因链 = provenance.s3_frame_recheck{,_2,_3,_4,_5}）───── */

/**
 * ⚠ **基准修订的唯一例外通道 = 复评归因**（本文件头原禁令「⛔ 不得反向更新基准让它绿」保持全效力，
 *   K-051 / K-053）。走该通道的**必要手续**（缺一即视为刷绿）：
 *   ① 改动有用户拍板；② 值只能来自官方复取器 `tests/bead-style-seal-recapture.ts` 在**可复现锚（commit）**
 *   的重抓（⛔ 手填、⛔ 引纸面值、⛔ `temp/wxg-t-211-s3/capture.sh` 旧快照回放）；③ 逐条**流级差分**归因、
 *   未解释 0 条；④ `production/qa/beads/test-cases.md` 登记段落笔 + `provenance` **新增键**（本次 =
 *   **K.5.1-补3** / 键 `s3_frame_recheck_5`，四～七裁孔层链，2026-09-28）。
 *   `head.*` 与 `s3AtFormalization` 属史证段 ⇒ **冻结**，不随复评漂移（`927535c` 曾越界追改
 *   `head.legacyFlow` 48 例 ⇒ 已按 r5 处置回补史证态，现役值迁入只读档案段 `head_liftShadowFade_r5`）。
 */

/** 已登记的**非珠体族**插入差：缩放控件条 = 8 条（§3.3 v1.59 zoom T-217 换源后 +1 rect）。 */
const HUD_ZOOM_CTRL_TOTAL = 8;
/**
 * 已登记的**空槽内阴影阶梯**插入差（`731100c` / WXG-T-214·221 批，用户 2026-09-28 拍板
 * 「槽暂时不要做描边 / 坑底不要描边，增加内边阴影」）：`drawEmptySocket` 由「S2 坑底 rect +
 * S1 暗缘框 rect」**2 枚**改「内阴影阶梯 4 枚同心圆角 rect（shadeOuter/shadeMid/hole/pit）」
 * ⇒ **每空槽 +2 rect**。实测两式独立吻合（provenance `s3_frame_recheck_6`）：
 *   frame0  `+360 = 2 × (156 盘面空槽 + 24 托盘槽)`；
 *   frame78 `+204 = 2 × (78 空槽 + 24 托盘槽)`。
 *   ⚠ **「填格下的槽不再绘制」的前提已被 WXG-T-236 八轮推翻**（用户裁定有珠/无珠格底统一）
 *     ⇒ 有珠格的坑底另由 `FILLED_SOCKET_FRAME78` 单独登记，两段**不得合并**。
 * ⚠ 该批当时**未走复评通道** ⇒ 本常量属第六次复评**搭车补登记**的存量漂移，已开单 WXG-T-230。
 */
const SOCKET_INNER_SHADE_FRAME0 = 360;
const SOCKET_INNER_SHADE_FRAME78 = 204;
/**
 * **[WXG-T-236 八轮 · 第九次复评]** 已登记的**有珠格补画坑底**插入段。
 *
 * 用户 2026-10-03 裁定「有珠 / 无珠的格底不是一张图 ⇒ 都按无珠的格底实现」⇒ `drawEmptySocket`
 * 由 `lift > 0` 门控改为**常画**⇒ 78 个有珠格各补一套坑底。
 * ⛔ **本常量取代**旧的不变式「**填格下的槽不再绘制**」（旧式 `78 × -4` 依赖它，已被本裁定推翻）。
 *
 * 每格 = **4 rect**（内阴影阶梯 `shadeOuter/shadeMid/hole/pit`）**+ 2 line**（S3 暗线 / S4 亮线）
 * = **6 条/格** ⇒ 78 × 6 = **468**。实测 `frame78` total `1409 → 1877`（+468）逐位吻合。
 * ⚠ 封箱夹具**不注入 tint runtime** ⇒ 记的是**矢量臂**代价；tint 臂命中时每格只 1 blit。
 */
const FILLED_SOCKET_PER_CELL = 6;
const FILLED_SOCKET_FRAME78 = 78 * FILLED_SOCKET_PER_CELL;
/**
 * **[WXG-T-256 · 第十三次复评]** 已登记的**容器板 + 三层背景退役**削减段。
 *
 * 用户 2026-10-05 拍板「背景框整块去掉 + 统一单层纯色背景」⇒ `drawPuzzlePlate`（**6 rect**：
 * band 3 + 投影 1 + 板体 1 + 内凹 1；B6 贴纸在夹具态 `clearPanelVisible=false` ⇒ 0 枚）
 * 与 `drawBackgroundLayers`（**3 rect**：冷沉 1 + 两档提亮 2）同批删除 ⇒ 两帧各 **rect −9**。
 * 底色现由**宿主**消费 `model.background`（canvas2d `fillRect` / Cocos `backGraphics` 第二提交体）
 * ⇒ 不进命令流、不计帧长。归因正本 = provenance `s3_frame_recheck_13`。
 */
const PLATE_BG_RETIRE_FRAME0 = 9;
const PLATE_BG_RETIRE_FRAME78 = 9;
/**
 * **[WXG-T-256 · 第十四次复评]** 本批唯一修订面 = 托盘**桌面**打上 `back` 键的条数：
 * 面板底 **1 rect** + 「微拱白瓷」内阴影 **3 line** = 4。
 *
 * ⚠ 这是**键插入**，不是新增图元 ⇒ 两帧 `total` / 逐 kind 计数全等（已在腿 4a 钉住），只有 sha 动。
 * 闭合自证 = 把流里的 `,"back":true` 剥掉 ⇒ sha 逐字节 ≡ 史证键 `s3_pre_back_channel`
 * （⛔ 只贴条数差 / 只贴 sha 不构成证据 = QA §K.5.1 唯一例外通道 b 条）。
 */
/**
 * **登记 = 5**：托盘面板底（1 rect）+ 投影 + 三段内阴影（3 line）。
 *
 * `[WXG-T-1074]` 曾把五处 `back` 全撤（登记改 0），但真机 tint 臂下托盘槽底与珠子是 **blit**、
 * `graphics` 恒在 `blit` 之上 ⇒ 面板盖住槽底（用户报「底槽里的珠子底色被背景板覆盖」）。
 * `[WXG-T-1081]` 因此**恢复沉底**、登记回 5；「盘面豆子溢出托盘区」改由相机平移边界承担，不再动层序。
 *
 * `[WXG-T-1088]`（用户 2026-11-26 裁定「底槽背景压珠面」）：面板 + 投影 + 三段内阴影**再次去 `back`
 * 提 graphics**（同层矢量按绘制序压住盘面珠）；`[WXG-T-1093]` 槽底改走 tint 臂（`maskSpace:'bead'`）。
 * 登记改回 **0** —— ⚠ 层序互斥破法（blit 池白名单）仍待裁定（T-1093 §未解项），若回沉底须同步本值。
 *
 * `[WXG-T-1106]`（用户 2026-11-27 令「描边应该与珠子底图整体绘制，再绘制珠槽和珠面」）：真机复验
 * 证明 `graphics` 恒在 blit 之上 ⇒ 盘面剪影描边只靠「调用点上移」无法沉到珠面之下，改由
 * **多边形逐条打 `back`**（framework `PolygonCommand.back`）投宿主 `backGraphics`。
 * 本夹具帧的描边段 = **54 条 polygon**（13×12 稿的外轮廓）⇒ 登记 `0 → 54`；两帧同量（同一图案）。
 */
const BACK_KEY_LINES = 54;
/**
 * **[EP12-S2/S3 · 第十八次复评登记（K.5.1-补10）]** 整帧登记漂移 = 两帧各 +3（复取实测）：
 * ① 托盘投影 rect（back:true ⇒ BACK_KEY_LINES 4→5）② LV 纸 chip rect 96×48 ③ expand 底缘 line。
 * 逐 kind 增量另钉 `EP12_S2S3_RECT` / `EP12_S2S3_LINE`（⛔ 非纸面推算，= `s3-seal.json` kinds 实测）。
 */
const EP12_S2S3_FRAME_DRIFT = 3;
const EP12_S2S3_RECT = 2;
const EP12_S2S3_LINE = 1;
/**
 * **[EP14-S2 · 第十九次复评登记（K.5.1-补11）]** 整帧登记漂移 = 两帧各 +1（复取实测）：
 * 顶栏 HUD 总星数位 `★n` 一条 `text`（`legacyFlow` 96 例与 facet 45+45 例逐字节零差 ⇒ 珠体族未触碰）。
 */
const EP14_S2_STAR_HUD = 1;
/**
 * **[WXG-T-394 · 第二十次复评登记（K.5.1-补12）]** 整帧登记漂移 = 两帧各 **−84**（复取实测）：
 * 托盘容量三档 12/24/48（用户 2026-10-25 拍板）⇒ `TRAY_BASE_SLOTS` 24（2 行）→ 12（1 行）
 * ⇒ 旧第 2 行 **12 个空槽**整段消失 = **12 空槽 × 7**（每槽 5 rect〔槽面 + 内阴影阶梯〕+ 2 line）
 * ⇒ rect −60 / line −24、其余 kind 零差；同批复取 `legacyFlow` 96 例与 facet 45+45 例逐字节零差
 * （珠体族未触碰）。
 * ⚠ 托盘**面板 chrome 不变**（126 面板 + `back` 5 行 + 三段内阴影）：`drawTray` 的绘制行数 =
 *   已解锁行 + 预览行 = 2 ⇒ 本批在命令流上的唯一表现 = 「少一行槽」，⛔ 不是 panelH 126→72
 *   （后者是布局真源 `trayLayout(1).panelH`）。
 * ⛔ 各段独立登记，不得并入既有黑箱常数（`SOCKET_INNER_SHADE_*` 内「24 托盘槽」是 731100c 当时的
 *   史证值，本批不回改，差额归本常量）。
 */
const T394_TRAY_TIER_FRAME_DRIFT = 84;
const T394_TRAY_TIER_RECT = 60;
const T394_TRAY_TIER_LINE = 24;
/**
 * **[WXG-T-462 · 第二十一次复评]** 已登记的**缩放控件条退役**削减段。
 *
 * 用户 2026-10-27 裁定「这块面板隐藏不展示」⇒ `ZOOM_CONTROLS_VISIBLE = false`，
 * `drawZoomControls` / `zoomHit` 同源早退 ⇒ recheck-1 登记的控件插入段
 * （`HUD_ZOOM_CTRL_DELTA` = rect 4 / circle 1 / text 3 = 8 条）**整段退役** ⇒ 两帧各 **−8**。
 * 缩放能力保留 = 盘面双指捏合；恢复展示 = 翻 true（几何常量零改动）。
 * 归因正本 = provenance `s3_frame_recheck_21`（K.5.1-补13）。⛔ 各段独立登记。
 */
const T462_ZOOM_CTRL_HIDE = 8;
/**
 * **[WXG-T-927 · 第二十二次复评]** 已登记的**对局盘面珠面描边**插入段。
 *
 * 用户 2026-11-12 令「游戏中也需要这个描边」⇒ `drawGrid` 格循环前插入整幅图案边界珠的
 * 「珠面外扩 W」圆角方块轮廓（`drawBoardOutline`，`palette.shadowInk`、同色并集）⇒
 * 13×12 满盘边界格 = 2×12 + 2×(13−2) = **46** 条 polygon/帧（前 / 现态两帧各 +46）。
 * 珠体族零变更（`legacyFlow` 96/96 + facet 45+45 逐字节全等）。
 * 归因正本 = provenance `s3_frame_recheck_22`（K.5.1-补14）。⛔ 各段独立登记，不得并入控件段。
 */
const T927_BOARD_OUTLINE = 46;
/**
 * **[WXG-T-929 · 第二十四次复评]** 描边由「实心并集」改「骑线带」的**替换型**净增段。
 *
 * 用户 2026-11-12 反馈「我只是让珠面描边，怎么把珠面一圈的珠子给描黑了」⇒ `buildShapes`
 * 由每颗边界珠「外扩 W 的实心圆角方块」改为骑在剪影边线上的带（半宽 `W/2`）：逐边界珠只画
 * 露空边（4 点带）+ 凸角 1/4 环带（10 点）⇒ 13×12 满盘 46 枚 → **54 枚**（50 边带 + 4 角带），
 * 相对 HEAD 净 **+8** polygon / 帧；珠体族 96/96 + 45+45 零差。
 * 归因正本 = provenance `s3_frame_recheck_24`（K.5.1-补16）。⛔ 与 T927 段独立登记。
 */
const T929_BAND_SHAPE = 8;
/**
 * **[WXG-T-1096 · 第二十七次复评]** 已登记的**托盘容器段**插入差（K.5.1-补18）。
 *
 * 用户 2026-11-26 裁定「槽底走 tint、面板保持压盘面珠」破层序互斥 ⇒ 托盘空槽 mask blit
 * **容器化**（`beginContainer('tray')` + `endContainer` 一对）：同容器通道序 blit < graphics，
 * 容器子树整棵排在默认五通道之后 ⇒ 容器 BlitLayerUI 的 mask blit 压过默认 Graphics 面板。
 * 两帧各 **+2**（container 1 + containerEnd 1，唯一 Δtotal 源；其余逐 kind 零变）。
 * 归因正本 = provenance `s3_frame_recheck_t1096`（K.5.1-补17）。⛔ 与其他段独立登记。
 */
const T1096_TRAY_CONTAINER = 2;
/**
 * **[WXG-T-1179 · 第二十八次复评]** 倒计时数字**前半哑色**（`play-page.ts` fill 由 `text` 改
 * `textDim`，`TIMER_CALM_FRAC=0.5` 表现层常量，用户 2026-12-05 拍板）= **纯墨改写**：
 * 两帧 total / 逐 kind 计数零变（frame0 1290 / frame78 1836），仅 sha 变 ⇒ 台账无新入账项
 * （口径同 `s3_frame_recheck_t1106c` 先例）。归因正本 = provenance `s3_frame_recheck_t1179`
 * （复取锚 `d83ff307` 干净 worktree · 两遍确定性自证 PASS · 单变量回退确诊）。
 * 选关角标 / 详情说明行两腿不在封箱两帧（菜单/详情页），零扰动。
 */
/**
 * **[WXG-T-1206 · 第三十次复评]** 已登记的**免费寻珠钮**插入段（K.5.1-补20）。
 *
 * 承交接单 `production/specs/beads-flow-hint-ui` 授权（UX 口径已登记 ui-architecture-beads.md §12），
 * 对局 playing 相位在 `LOCATE_HINT_RECT` 帧尾新增 0 文字胶囊：纸底 1 rect + 准星 1 circle +
 * 4 刻度细 rect = **6 条/帧**（两帧各 +6：rect +5 / circle +1，唯一 Δtotal 源）；冷却进度条仅
 * 冷却期绘制（封箱帧 cd=0 不出），可见门 = 投影布尔 `showLocateHint`（仅 playing）。
 * 归因正本 = provenance `s3_frame_recheck_t1206`（复取锚 `f577430f` 干净工作树 · 流级差分
 * 未解释 0 条 · 珠体族 96/96 + 45+45 全等）。⛔ 与其他段独立登记。
 */
const T1206_LOCATE_HINT_BUTTON = 6;
const T1206_LOCATE_HINT_RECTS = 5;
const T1206_LOCATE_HINT_CIRCLES = 1;
const T1309_LOCATE_HINT_RETIRE = 6;
const T1309_LOCATE_HINT_RETIRE_RECTS = 5;
const T1309_LOCATE_HINT_RETIRE_CIRCLES = 1;
/**
 * **[WXG-T-1350 · 第三十三次复评]** 已登记的 **M5 3px 完成度进度条**插入段。
 *
 * 承交接包 `production/specs/beads-v4-urgent-hint-vfx-ui` 授权（§12 已登记）：对局 `play-page.ts::drawHud`
 * 在计时胶囊底缘内嵌 3px 暖木嵌金完成度条（轨道 rect + 嵌金填充 rect，各 1 条；封箱夹具 `noAssemble`
 * ⇒ `remainingUnplaced=0` ⇒ 两帧均 100% 宽 184）⇒ 两帧各 **rect +2**（唯一 Δtotal 源 = +2）。
 * 归因正本 = provenance `s3_frame_recheck_t1350`（复取锚 `320abb6f5` + 本单改动 · 两遍确定性自证 PASS ·
 * 流级差分唯一 hunk 未解释 0 条）；QA 正本 `production/qa/beads/test-cases*.md` 不在本单硬白名单
 * ⇒ 台账不填 qaAnchor。⛔ 与其他段独立登记。
 */
const T1350_M5_RECTS = 2;
/**
 * **[WXG-T-1424 · 第三十六次复评]** 已登记的 **D2=C 寻珠钮默认常开**插入段。
 *
 * 提示体系 Wave 2（用户 2026-12-24 全量 Wave 2 令）：`locateEnabled` 默认改 `true`
 * （`TIER0_FLOW_MODIFIERS` / `DEFAULT_RUN_FLOW_MODIFIERS` / 学徒 0/1 档）⇒ `showLocateHint`
 * 默认命中、对局 playing 帧尾重新绘制 `LOCATE_HINT_RECT` 寻珠钮 6 条（rect +5 / circle +1）⇒
 * 封箱两帧各 **+6**（frame0 1410→1416 / frame78 1956→1962）；其余 Wave 2 项不在封箱两帧或零指令漂移。
 * 归因正本 = provenance `s3_frame_recheck_t1424`（复取锚 `037e2c4b1` + 本单改动 · 两遍确定性自证 PASS ·
 * 珠体族 legacyFlow 96/96 + facet 45+45 全等）。⛔ 与其他段独立登记。
 */
const T1424_LOCATE_HINT_DEFAULT = 6;
const T1424_LOCATE_HINT_RECTS = 5;
const T1424_LOCATE_HINT_CIRCLES = 1;
/**
 * **[WXG-T-1261 · 第三十一次复评]** 已登记的**方案 D 对局 HUD 改版批链**插入段（K.5.1-补22）。
 *
 * 用户拍板方案 D（批链 WXG-T-1246..1254 / 1260）对局 HUD 暖木控件语言 ⇒ 复取锚 `7665d11b` 官方复取器
 * 两遍确定性 PASS、流级差分 5 hunk 两帧同构、未解释 0 条：托盘面板暖木重构（+3）+ 托盘底槽三档/
 * 未解锁预览行 12→24 空槽 + 渐变蒙版（+88）+ 道具卡 ×3 暖木框/亚麻内衬/铜铆钉/角标容器化（+21）+
 * btn_expand 木钮退役仅留 ▶（−2）+ 底部 HUD 闹钟胶囊/时钟容器化/镂空关标（+10）⇒ 两帧各 **+118**
 * （rect +71 / line +21 / circle +19 / polygon −4 / text +3 / container +4 / containerEnd +4）。
 * 珠体族零变更（腿 1 96/96 + facet 45+45 逐字节全等、back 键 54/54）。
 * 归因正本 = provenance `s3_frame_recheck_t1261`。⛔ 与其他段独立登记。
 */
const T1261_PLAN_D_HUD_FRAME = 118;
const T1261_PLAN_D_HUD_RECT = 71;
const T1261_PLAN_D_HUD_LINE = 21;
const T1261_PLAN_D_HUD_CIRCLE = 19;
const T1261_PLAN_D_HUD_POLYGON = -4;
const T1261_PLAN_D_HUD_TEXT = 3;
const T1261_PLAN_D_HUD_CONTAINER = 4;
/** 历史档案常量：HEAD 盘带中心 = (480+1120)/2，只作 Δ 基准，非现值。 */
const HEAD_PUZZLE_BAND_MID_Y = 800;
/** 盘带族平移矢量：由**现役** `PUZZLE_BAND` 派生（⛔ 非手填）⇒ 同时校带尺与渲染跟随。 */
const BOARD_BAND_SHIFT_Y = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - HEAD_PUZZLE_BAND_MID_Y;

const Y_FIELDS = ['y', 'y1', 'y2'] as const;
type Cmd = Record<string, unknown>;

/** 一条命令的全部 y 分量（含 polygon 展平 `points` 的奇数位 = y）。 */
function yFields(c: Cmd): number[] {
    const out: number[] = [];
    for (const k of Y_FIELDS) if (typeof c[k] === 'number') out.push(c[k] as number);
    const pts = c.points;
    if (Array.isArray(pts)) for (let i = 1; i < pts.length; i += 2) out.push(pts[i] as number);
    return out;
}

/** 缩放控件段：全部 y 落在 `zoomControlLayout()` 的 88 热区带内。 */
function inZoomStrip(c: Cmd): boolean {
    const y0 = zoomControlLayout().reset.y;
    const v = yFields(c);
    return v.length > 0 && v.every((y) => y >= y0 && y <= y0 + ZOOM_CTRL_HOT);
}

/** 盘带族：全部 y 落在 `[PUZZLE_BAND.yMin, HUD_BAND.yMin)`。 */
function inPuzzleBand(c: Cmd): boolean {
    const v = yFields(c);
    return v.length > 0 && v.every((y) => y >= PUZZLE_BAND.yMin && y < HUD_BAND.yMin);
}

function shiftY(c: Cmd, dy: number): void {
    for (const k of Y_FIELDS) if (typeof c[k] === 'number') c[k] = (c[k] as number) - dy;
    const pts = c.points;
    if (Array.isArray(pts)) for (let i = 1; i < pts.length; i += 2) pts[i] = (pts[i] as number) - dy;
}

/** 现役空盘整帧流（0 填格）；夹具与出帧同源 = `seal-fixture.ts`（WXG-T-1181）。 */
function emptyBoardFlow(): string[] {
    return renderSealFlow(sealEmptyHarness('wxgame.beads.test.s211-seal-empty-check'));
}

/** 反演：drop 控件段 + 盘带族回移 dy ⇒ 应逐字节 ≡ HEAD 空盘锁；逐段计数供登记核对。 */
function reconcileToHead(flow: string[], dy: number) {
    const kept: string[] = [];
    const droppedKinds: Record<string, number> = {};
    const shiftedKinds: Record<string, number> = {};
    let dropped = 0;
    let shifted = 0;
    for (const line of flow) {
        const c = JSON.parse(line) as Cmd;
        if (inZoomStrip(c)) {
            dropped++;
            droppedKinds[c.kind as string] = (droppedKinds[c.kind as string] ?? 0) + 1;
            continue;
        }
        if (inPuzzleBand(c)) {
            shifted++;
            shiftedKinds[c.kind as string] = (shiftedKinds[c.kind as string] ?? 0) + 1;
            shiftY(c, dy);
        }
        kept.push(JSON.stringify(c));
    }
    return { flow: kept, dropped, droppedKinds, shifted, shiftedKinds };
}

/* ───────────────────── 腿 1：96 例单珠矩阵（⛔ 参数只能来自夹具登记） ───────────────────── */

/**
 * 从 seal 文件的 `legacyFxParams` **逐字段直读**还原矩阵。
 * ⛔ 不得用 label 正则反推参数（那是把基准文本当输入，K-051 同族）；
 *    label 与参数的对应关系改由 `labelOf()` 单独自证（见「夹具登记自证」例）。
 * ⚠ `lodLayers` / `targetColorIdx` 为 `undefined` 时 JSON 不落字段 ⇒ 缺字段即真 `undefined`。
 */
function legacyMatrix(): Array<{ label: string; colorIdx: number; opts: FilledBeadOptions }> {
    return SEAL.fixture.legacyFxParams.map((p) => ({
        label: p.label,
        colorIdx: p.colorIdx,
        opts: {
            size: p.size,
            inks: DEMO_BEAD_INKS,
            lift: p.lift,
            scale: p.scale,
            lodLayers: p.lodLayers,
            targetColorIdx: p.targetColorIdx,
        },
    }));
}

/** 抓取侧的 label 拼式（复算 ⇒ 参数与 label 若漂移当场红）。 */
const labelOf = (p: { colorIdx: number; lift: number; scale: number; size: number; lodLayers?: number; targetColorIdx?: number }): string =>
    `ci${p.colorIdx}-t${p.targetColorIdx ?? 'none'}-l${p.lift}-s${p.scale}-lod${p.lodLayers ?? 'full'}-z${p.size}`;

function legacyFlowSeal(draw: (b: RenderModelBuilder, opts: FilledBeadOptions, ci: number) => void) {
    const out: Record<string, string> = {};
    for (const fx of legacyMatrix()) {
        const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        builder.begin();
        draw(builder, fx.opts, fx.colorIdx);
        out[fx.label] = sha(serializeFlow(builder.end()).join('\n'));
    }
    return out;
}

/* ───────────────────── 腿 2 / 3：45 例层集矩阵（同样从登记还原） ───────────────────── */

function styleMatrix(): Array<{ label: string; input: BeadStyleInput }> {
    return SEAL.fixture.styleFxParams.map((p) => ({
        label: `ci${p.colorIdx}-t${p.targetColorIdx ?? 'none'}-s${p.size}`,
        input: {
            inks: DEMO_BEAD_INKS,
            colorIdx: p.colorIdx as number,
            targetColorIdx: p.targetColorIdx,
            size: p.size as number,
        },
    }));
}

function layerSeal(): { nonHole: Record<string, string>; hole: Record<string, string> } {
    const style = styleById('facet-4');
    if (!style) throw new Error('facet-4 未注册 ⇒ 无从复算层集基准');
    const nonHole: Record<string, string> = {};
    const hole: Record<string, string> = {};
    for (const fx of styleMatrix()) {
        const layers = style.beadLayers(fx.input);
        // ⚠ 层集是**模块级 scratch** ⇒ 必须先转文本再比 sha（⛔ 存引用，ADR-0024 J-2）。
        nonHole[fx.label] = sha(layers.slice(0, 5).map((l: BeadStyleLayer) => JSON.stringify(l)).join('\n'));
        hole[fx.label] = sha(layers.slice(5).map((l: BeadStyleLayer) => JSON.stringify(l)).join('\n'));
    }
    return { nonHole, hole };
}

/* ───────────────────── 腿 4：§11.2 同构夹具整帧 ───────────────────── */

/** §11.2 同构夹具（13×12 / 78 填）整帧命令流；与 `frameSeal()` 同源，腿 4a 的闭合自证也读它。
 *  夹具构造 / 排空飞行池 / 出帧均 = `seal-fixture.ts`（WXG-T-1181 同源根治）。 */
function frameFixture(): { flow: string[]; fillableTotal: number } {
    const { harness, filled } = sealHalfBoardHarness('wxgame.beads.test.s211-seal-frame-check');
    if (filled !== 78) throw new Error(`夹具同构自证失败：填格 ${filled} ≠ 78`);
    return { flow: renderSealFlow(harness), fillableTotal: harness.game.grid.fillableTotal };
}

function frameSeal(): SealSide['frame78'] & { fillableTotal: number } {
    const { flow, fillableTotal } = frameFixture();
    const kinds: Record<string, number> = {};
    for (const line of flow) {
        const kind = (JSON.parse(line) as { kind: string }).kind;
        kinds[kind] = (kinds[kind] ?? 0) + 1;
    }
    return {
        total: flow.length,
        kinds,
        sha: sha(flow.join('\n')),
        fillableTotal,
    };
}

describe('WXG-T-211-S3 封箱基准（§K.5.1 ④ 零视觉自证 + §11.2 差分基线）', () => {
    it('夹具登记自证：矩阵规模与 label 集未漂移（参数变了就必须重抓，⛔ 手改基准）', () => {
        expect(SEAL.fixture.legacyFx).toHaveLength(96);
        expect(SEAL.fixture.legacyFxParams).toHaveLength(96);
        expect(new Set(SEAL.fixture.legacyFx).size).toBe(96); // label 唯一 ⇒ 96 例 sha 归档不互盖
        expect(SEAL.fixture.styleFxParams).toHaveLength(45);
        // 阳性对照（K-060）：矩阵真在按 6 轴变化（3色×目标×lift×scale×lod×基尺 = 96），
        // ⛔ 不得只校 label 唯一（那只是字符串不同）⇒ 参数字段本身必须 96 个不重样。
        expect(
            new Set(
                SEAL.fixture.legacyFxParams.map(
                    (p) => `${p.colorIdx}/${p.targetColorIdx ?? 'none'}/${p.lift}/${p.scale}/${p.lodLayers ?? 'full'}/${p.size}`,
                ),
            ).size,
        ).toBe(96);
        // 参数登记 ↔ label 自洽（直读字段复算抓取侧拼式）：参数漂移 / label 集改动当场红。
        expect(SEAL.fixture.legacyFxParams.map(labelOf)).toEqual(SEAL.fixture.legacyFx);
        expect(SEAL.fixture.styleFxParams.map((p) => `ci${p.colorIdx}-t${p.targetColorIdx ?? 'none'}-s${p.size}`))
            .toEqual(SEAL.fixture.styleFx);
        expect(SEAL.fixture.frame).toMatchObject({ cols: 13, rows: 12, filled: 78, fillableTotal: 156, noAssemble: true });
    });

    it('腿 1 · 什么都没变：`drawLegacyTenBead` 96 例命令流 ≡ HEAD 史证段 ⊕ r5 档案段（合并视图）逐字节', () => {
        const got = legacyFlowSeal((b, opts, ci) => drawLegacyTenBead(b, 100, 200, ci, opts));
        // r5 处置（2026-09-28，正本 = K.5.1-补3 遗留条 ③）：`927535c` 越界追改 `head.legacyFlow` 的 48 例
        // 已回补史证态，其现役值迁入 `head_liftShadowFade_r5` ⇒ 合并视图 ≡ 追改前「HEAD ⊹ liftShadowFade 0.55」。
        const arch = SEAL.head_liftShadowFade_r5 ?? {};
        const archKeys = Object.keys(arch).filter((k) => k !== '_readme');
        expect(archKeys, 'r5 档案段缺失 ⇒ 48 例无家可归，不得静默回退成恒等断言').toHaveLength(48);
        const want: Record<string, string> = { ...SEAL.head.legacyFlow, ...Object.fromEntries(archKeys.map((k) => [k, arch[k]])) };
        expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
        const diff = Object.keys(want).filter((k) => got[k] !== want[k]);
        expect(diff, `命令流不等的例：${diff.slice(0, 5).join(', ')}`).toEqual([]);
        // 档案段 ⇄ 史证段逐键互斥于现值 ⇒ 若有人把档案值刷回 head（伪造史证）或两段键集重叠，立即响红。
        for (const k of archKeys) {
            expect(arch[k], `${k} 档案值不得 ≡ head 史证值（追改必须可见）`).not.toBe(SEAL.head.legacyFlow![k]);
            expect(got[k], `${k} 现役值须 ≡ r5 档案段`).toBe(arch[k]);
        }
        // 阳性对照（K-060）：96 例 sha 互不相同 ⇒ 本判据不是一条恒等的空断言。
        expect(new Set(Object.values(got)).size).toBe(96);
    });

    it('腿 2 · 非孔零变更（第六次复评口径）：现役 `facet-4` #1–#5 ≡ s3 登记（后续批改动须经复评归因才能进比较基）', () => {
        const { nonHole } = layerSeal();
        // 口径史：初版比 `head.*`（= 「S3 转正零越界」的**时点事实**）；c7d157d 等比 inset + WXG-T-214
        // plate 墨值（均用户拍板）合法改动了非孔层 ⇒ 比较基改指 `s3.*`（provenance.s3_frame_recheck_3
        // 全量归因）；时点事实不丢 —— 下条腿 2b 钉史证段。
        // ⚠ **第六次复评（WXG-T-229，2026-09-29 用户拍板「甲」）**：左/右/下三扇墨值改动（视觉变更）
        // ⇒ 非孔层 45/45 全部重取（官方复取器，现态锚 `8a32260`），归因 = provenance `s3_frame_recheck_6`。
        const want = SEAL.s3.facetNonHoleLayers;
        expect(Object.keys(nonHole).sort()).toEqual(Object.keys(want).sort());
        for (const k of Object.keys(want)) expect(nonHole[k], `${k} 非孔层集与登记不符（改动未经复评归因）`).toBe(want[k]);
    });

    it('腿 2b · 转正史证（不随复评漂移）：head ≡ s3AtFormalization 非孔 45 例（S3 当时一字未动的时点事实）', () => {
        const hist = SEAL.s3AtFormalization?.facetNonHoleLayers;
        expect(hist, '史证段缺失 ⇒ 不得删').toBeDefined();
        const h = SEAL.head.facetNonHoleLayers;
        expect(Object.keys(hist!).sort()).toEqual(Object.keys(h).sort());
        for (const k of Object.keys(h)) expect(hist![k], `${k} 史证段被追改（K-053）`).toBe(h[k]);
    });

    it('腿 3 · 仅孔变化：孔层组（六裁起 = #6 HOLE_RING + #7 HOLE 两枚串联）共 45 例全 ≠ HEAD 且 ≡ S3 登记值', () => {
        const { hole } = layerSeal();
        const before = SEAL.head.facetHoleLayer;
        const after = SEAL.s3.facetHoleLayer;
        const changed = Object.keys(before).filter((k) => hole[k] !== before[k]);
        expect(changed).toHaveLength(45); // ⛔ 有任何一例"孔没变"⇒ 说明甲口径没落全
        for (const k of Object.keys(after)) expect(hole[k], `${k} 孔层与 S3 登记不符`).toBe(after[k]);
        // 键形语义（第六裁拆两枚）自证：孔层组的原文必含**两枚** circle 命令（环 + 底），
        // ⛔ 不是把「一孔一命令」的旧口径偷偷读成现值 —— 该例把键形钉在判据里，将来拆/并层不改口径即红。
        const layers = (styleById('facet-4')!).beadLayers({
            inks: DEMO_BEAD_INKS, colorIdx: 1, targetColorIdx: undefined, size: 26,
        });
        expect(layers).toHaveLength(7); // PLATE + 4 刻面 + HOLE_RING + HOLE
        expect(layers.slice(5)).toHaveLength(2);
        const holeLayers = layers.slice(5);
        expect(holeLayers).toHaveLength(2);
        const ring = holeLayers[0]!,
            pit = holeLayers[1]!;
        if (ring.kind !== 'circle' || pit.kind !== 'circle') {
            throw new Error('孔层组不是两枚 circle ⇒ 键形口径已变，本判据与 provenance 须同步复评');
        }
        expect(ring.stroke).toBeDefined();
        expect(ring.fill, 'HOLE_RING 必须是 stroke-only（填色会盖住孔底）').toBeUndefined();
        expect(pit.stroke, 'HOLE（pit）不带描边（描边归环）').toBeUndefined();
        expect(pit.fill).toBeDefined();
        // 恒等档几何（size=26）：真透 ⌀12 / 外缘 ⌀14（cell-standard §孔径 口径，派生自 §3 `holeRatio 0.44` + `holeStrokeWidthPx 1`）。
        expect(2 * ring.r).toBe(14);
        expect(2 * pit.r).toBe(12);
        // 归因登记必须在案（⛔ 无登记的基准追改视为红）。
        expect(SEAL.provenance.s3_frame_recheck_5, '第五次复评无归因登记').toContain('第五次复评');
        expect(SEAL.provenance.s3_frame_recheck_5).toContain('HOLE_RING');
    });

    it('腿 4a · 整帧两键 ≡ 第六次复评登记（逐 kind + total + sha），帧长差 = 登记的控件段 + 空槽内阴影段', () => {
        const f = frameSeal();
        expect(f.kinds).toEqual(SEAL.s3.frame78.kinds);
        expect(f.total).toBe(SEAL.s3.frame78.total);
        expect(f.sha).toBe(SEAL.s3.frame78.sha);
        expect(f.fillableTotal).toBe(156);
        const emptyFlow = emptyBoardFlow();
        expect(sha(emptyFlow.join('\n'))).toBe(SEAL.s3.frame0.sha);
        // 非珠体族现口径：帧长差 = 控件条数 **+ 已登记的空槽内阴影阶梯段 − 已登记的容器板/背景退役段
        // + EP12-S2/S3 登记插入段 3**（第十八次复评，K.5.1-补10）**− T-394 托盘削槽段 84**（第二十次）
        // **− T-462 控件条退役段 8**（第二十一次，K.5.1-补13）**+ T-927 盘面珠面轮廓段 46**（第二十二次，K.5.1-补14）
        // **+ T-929 骑线带替换净增 8**（第二十四次，K.5.1-补16）**+ T-1096 托盘容器段 2**（第二十七次，K.5.1-补18）
        // **+ T-1206 寻珠钮段 6**（第三十次，K.5.1-补20）
        // **+ T-1261 方案 D HUD 批链段 118**（第三十一次，K.5.1-补22）
        // **+ T-1350 M5 3px 进度条段 2**（第三十三次，rect +2）。
        //（`731100c` 每空槽 +2 rect；WXG-T-256 两帧 −9 rect；WXG-T-394 少一行 12 空槽 = 12 × 7 条）。
        // 平移 = 条数中不变，不得拿它抵充增减。⛔ 各段的数值各自登记，不得合并成一个黑箱常数。
        expect(emptyFlow.length - SEAL.head.frame0.total).toBe(
            HUD_ZOOM_CTRL_TOTAL + SOCKET_INNER_SHADE_FRAME0 - PLATE_BG_RETIRE_FRAME0 + EP12_S2S3_FRAME_DRIFT + EP14_S2_STAR_HUD
            - T394_TRAY_TIER_FRAME_DRIFT - T462_ZOOM_CTRL_HIDE + T927_BOARD_OUTLINE + T929_BAND_SHAPE
            + T1096_TRAY_CONTAINER + T1206_LOCATE_HINT_BUTTON + T1261_PLAN_D_HUD_FRAME - T1309_LOCATE_HINT_RETIRE + T1350_M5_RECTS + T1424_LOCATE_HINT_DEFAULT,
        );
        expect(SEAL.s3.frame0.total - SEAL.head.frame0.total).toBe(
            HUD_ZOOM_CTRL_TOTAL + SOCKET_INNER_SHADE_FRAME0 - PLATE_BG_RETIRE_FRAME0 + EP12_S2S3_FRAME_DRIFT + EP14_S2_STAR_HUD
            - T394_TRAY_TIER_FRAME_DRIFT - T462_ZOOM_CTRL_HIDE + T927_BOARD_OUTLINE + T929_BAND_SHAPE
            + T1096_TRAY_CONTAINER + T1206_LOCATE_HINT_BUTTON + T1261_PLAN_D_HUD_FRAME - T1309_LOCATE_HINT_RETIRE + T1350_M5_RECTS + T1424_LOCATE_HINT_DEFAULT,
        );
        // 归因登记必须在案（⛔ 无登记的基准追改视为红）。
        expect(SEAL.provenance.s3_frame_recheck_6, '第六次复评无归因登记').toContain('第六次复评');
        expect(SEAL.provenance.s3_frame_recheck_6).toContain('731100c');
        // 第七次（WXG-T-235 `TILE_BLEED`）：归因须点名常量、点明「非 tint 引入」的两臂对照、
        // 并给出本批唯一的修订面（156 块 B0 rect 的 w/h）——三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_7, '第七次复评无归因登记').toContain('第七次复评');
        expect(SEAL.provenance.s3_frame_recheck_7).toContain('TILE_BLEED');
        expect(SEAL.provenance.s3_frame_recheck_7).toContain('不是 tint 臂引入');
        expect(SEAL.provenance.s3_frame_recheck_7).toContain('96/96');
        // 第九次（WXG-T-236 八轮「有珠 / 无珠格底统一」+ 修 maskGauge/styleId 漏传）：归因须点名
        // ① 根因「漏传 maskGauge ⇒ 静默回退矢量臂」② 本批唯一修订面（78 有珠格 × (4 rect + 2 line)）
        // ③ 最强反证「legacyFlow 96/96 + frame0 sha 零变更」—— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_9, '第九次复评无归因登记').toContain('第九次复评');
        expect(SEAL.provenance.s3_frame_recheck_9).toContain('maskGauge');
        expect(SEAL.provenance.s3_frame_recheck_9).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_9).toContain('468');
        // 第十三次（WXG-T-256 容器板 + 三层背景退役）：归因须点名 ① 用户拍板 ② 唯一变更源
        // ③ 削减量（rect −9 = 板 6 + 背景 3）—— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_13, '第十三次复评无归因登记').toContain('第十三次复评');
        expect(SEAL.provenance.s3_frame_recheck_13).toContain('容器板');
        expect(SEAL.provenance.s3_frame_recheck_13).toContain('rect −9');
        // 第十四次（WXG-T-256 S5′-4 底图通道）：归因须点名 ① 变更源 `back` ② 计数零变更（只 sha 动）
        // ③ 前态锁位置 —— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_14, '第十四次复评无归因登记').toContain('第十四次复评');
        expect(SEAL.provenance.s3_frame_recheck_14).toContain('S5′-4');
        expect(SEAL.provenance.s3_frame_recheck_14).toContain('逐 kind 计数全等');
        expect(SEAL.provenance.s3_frame_recheck_14).toContain('s3_pre_back_channel');
        // 第十五次（WXG-T-261 托盘放大批）：归因须点名 ① 变更源 `TRAY_SLOT` ② 计数零变更（只两键 sha 动）
        // ③ strip-back 闭合腿作废的归因（本批属几何改写非纯插键）—— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_15, '第十五次复评无归因登记').toContain('第十五次复评');
        expect(SEAL.provenance.s3_frame_recheck_15).toContain('TRAY_SLOT');
        expect(SEAL.provenance.s3_frame_recheck_15).toContain('s3_pre_back_channel');
        // 第十六次（WXG-T-261 二批）：归因须点名 ① traySlot 加深灰 #4A5060（纯墨） ② liveHole 撤除属 tint 臂
        // 不进矢量字节锁域 ③ 计数零变更（只两键 sha 动）—— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_16, '第十六次复评无归因登记').toContain('第十六次复评');
        expect(SEAL.provenance.s3_frame_recheck_16).toContain('#4A5060');
        expect(SEAL.provenance.s3_frame_recheck_16).toContain('liveHole');
        // 第十七次（WXG-T-268 暖纸换值批）：归因须点名 ① 五值替换（含 accent_primary 并入 wood_face）
        // ② P-1 缩放控件收编 ③ 计数零变更（只两键 sha 动）+ 未解释 0 条 —— 缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_17, '第十七次复评无归因登记').toContain('第十七次复评');
        expect(SEAL.provenance.s3_frame_recheck_17).toContain('#F1E8D8');
        expect(SEAL.provenance.s3_frame_recheck_17).toContain('drawZoomControls');
        expect(SEAL.provenance.s3_frame_recheck_17).toContain('未解释 0 条');
        // 第十八次（EP12-S2 控件语言 + S3 playing 换肤批，K.5.1-补10）：归因须点名 ① P-3=24 收敛
        // ② back 键外溢到投影 rect（4→5）③ 未解释 0 条 —— 缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_18, '第十八次复评无归因登记').toContain('第十八次复评');
        expect(SEAL.provenance.s3_frame_recheck_18).toContain('P-3');
        expect(SEAL.provenance.s3_frame_recheck_18).toContain('back 键行数 4→5');
        expect(SEAL.provenance.s3_frame_recheck_18).toContain('未解释 0 条');
        // [EP14-S2 · 第十九次复评] 归因登记与逐字节零差反证必须在案。
        expect(SEAL.provenance.s3_frame_recheck_19, '第十九次复评无归因登记').toContain('第十九次复评');
        expect(SEAL.provenance.s3_frame_recheck_19).toContain('EP14_S2_STAR_HUD');
        expect(SEAL.provenance.s3_frame_recheck_19).toContain('未解释 0 条');
        // [WXG-T-394 · 第二十次复评] 归因须点名 ① 档位真值 `TRAY_TIER_SLOTS` ② 差分形态
        // 「12 空槽 × 7」（纯删除、零插入零改写）③ 未解释 0 条 —— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_20, '第二十次复评无归因登记').toContain('第二十次复评');
        expect(SEAL.provenance.s3_frame_recheck_20).toContain('TRAY_TIER_SLOTS');
        expect(SEAL.provenance.s3_frame_recheck_20).toContain('12 空槽 × 7');
        expect(SEAL.provenance.s3_frame_recheck_20).toContain('未解释 0 条');
        // [WXG-T-462 · 第二十一次复评] 归因须点名 ① 变更源 `ZOOM_CONTROLS_VISIBLE` ② 差分形态
        // 「recheck-1 控件段 8 条整段退役」（纯删除）③ 未解释 0 条 —— 三者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_21, '第二十一次复评无归因登记').toContain('第二十一次复评');
        expect(SEAL.provenance.s3_frame_recheck_21).toContain('ZOOM_CONTROLS_VISIBLE');
        expect(SEAL.provenance.s3_frame_recheck_21).toContain('整段退役');
        // [WXG-T-927 · 第二十二次复评] 归因须点名 ① 变更源 `drawBoardOutline` ② 差分形态
        // 「两帧各插入 46 条 polygon」（纯插入、零删除零改写）③ 珠体族 96/96 + 45+45 零差 ④ 未解释 0 条。
        expect(SEAL.provenance.s3_frame_recheck_22, '第二十二次复评无归因登记').toContain('第二十二次复评');
        expect(SEAL.provenance.s3_frame_recheck_22).toContain('drawBoardOutline');
        expect(SEAL.provenance.s3_frame_recheck_22).toContain('46 条 polygon');
        expect(SEAL.provenance.s3_frame_recheck_22).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_22).toContain('未解释 0 条');
        // [WXG-T-928 · 第二十三次复评] 纯帖序重排（描边盖在珠面上）：归因须点名 ① 帖序变更
        // ② 计数零变、仅 sha 变 ③ 珠体族零差 ④ 未解释 0 条 —— 四者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_23, '第二十三次复评无归因登记').toContain('第二十三次复评');
        expect(SEAL.provenance.s3_frame_recheck_23).toContain('帖序');
        expect(SEAL.provenance.s3_frame_recheck_23).toContain('仅 sha 变');
        expect(SEAL.provenance.s3_frame_recheck_23).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_23).toContain('未解释 0 条');
        // [WXG-T-929 · 第二十四次复评] 实心并集 → 骑线带（修一圈珠子被涂黑）：点名形状变更 / 净 +8 / 珠体零差。
        expect(SEAL.provenance.s3_frame_recheck_24, '第二十四次复评无归因登记').toContain('第二十四次复评');
        expect(SEAL.provenance.s3_frame_recheck_24).toContain('骑在剪影边线上');
        expect(SEAL.provenance.s3_frame_recheck_24).toContain('净 +8');
        expect(SEAL.provenance.s3_frame_recheck_24).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_24).toContain('未解释 0 条');
        // [WXG-T-930 · 第二十五次复评] 描边改 1:1 等比：条数零变、仅坐标变、珠体零差。
        expect(SEAL.provenance.s3_frame_recheck_25, '第二十五次复评无归因登记').toContain('第二十五次复评');
        expect(SEAL.provenance.s3_frame_recheck_25).toContain('等比');
        expect(SEAL.provenance.s3_frame_recheck_25).toContain('坐标');
        expect(SEAL.provenance.s3_frame_recheck_25).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_25).toContain('未解释 0 条');
        expect(SEAL.provenance.s3_frame_recheck_21).toContain('未解释 0 条');
        // [WXG-T-1206 · 第三十次复评] 归因须点名 ① 变更源 `LOCATE_HINT_RECT` 寻珠钮 ② 差分形态
        // 「两帧各插入 6 条（rect +5 / circle +1）」③ 珠体族 96/96 ④ 未解释 0 条 —— 四者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_t1206, '第三十次复评无归因登记').toContain('第三十次复评');
        expect(SEAL.provenance.s3_frame_recheck_t1206).toContain('LOCATE_HINT_RECT');
        expect(SEAL.provenance.s3_frame_recheck_t1206).toContain('两帧各 +6');
        expect(SEAL.provenance.s3_frame_recheck_t1206).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_t1206).toContain('未解释 0 条');
        // [WXG-T-1261 · 第三十一次复评] 归因须点名 ① 变更源「方案 D 对局 HUD 改版批链」 ② 逐 kind 分解
        // （rect +71 / line +21 / circle +19 / polygon −4 / text +3 / container +4 / containerEnd +4）
        // ③ Δtotal = +118 两帧同构 ④ 未解释 0 条 —— 四者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_t1261, '第三十一次复评无归因登记').toContain('第三十一次复评');
        expect(SEAL.provenance.s3_frame_recheck_t1261).toContain('方案 D 对局 HUD 改版批链');
        expect(SEAL.provenance.s3_frame_recheck_t1261).toContain('rect +71 / line +21 / circle +19 / polygon −4 / text +3 / container +4 / containerEnd +4');
        expect(SEAL.provenance.s3_frame_recheck_t1261).toContain('Δtotal = +118');
        expect(SEAL.provenance.s3_frame_recheck_t1261).toContain('未解释 0 条');
        // [WXG-T-1350 · 第三十三次复评] 归因须点名 ① 变更源「M5 3px 完成度进度条」 ② 差分形态
        // 「两帧各 +2 rect / 唯一 hunk / 未解释 0 条」 ③ 珠体族 96/96 ④ 复取锚 320abb6f5 —— 四者缺一即红。
        expect(SEAL.provenance.s3_frame_recheck_t1350, '第三十三次复评无归因登记').toContain('第三十三次复评');
        expect(SEAL.provenance.s3_frame_recheck_t1350).toContain('M5 3px 完成度进度条');
        expect(SEAL.provenance.s3_frame_recheck_t1350).toContain('唯一 hunk');
        expect(SEAL.provenance.s3_frame_recheck_t1350).toContain('96/96');
        expect(SEAL.provenance.s3_frame_recheck_t1350).toContain('320abb6f5');
        // **back 键计数腿**：[EP12-S3] 托盘投影 rect 也打 back ⇒ 登记 4→5（面板底 + 投影 + 三段内阴影）。
        //   [WXG-T-1088] 用户裁定「底槽背景压珠面」⇒ 五处去 back 提 graphics，登记回 **0**（沿革见常量头注）。
        const backEmpty = emptyFlow.filter((l) => l.includes(',"back":true'));
        const backFrame = frameFixture().flow.filter((l) => l.includes(',"back":true'));
        expect(backEmpty.length, `⛔ 空盘帧的 back 键数须 ≡ 登记值（T-1088 裁定后 = ${BACK_KEY_LINES}）`).toBe(BACK_KEY_LINES);
        expect(backFrame.length, '⛔ 78 填帧同上（同一批桌面图元，不随填格数变）').toBe(BACK_KEY_LINES);
        // ⚠ [WXG-T-261 第十五次复评 · K-053 划线作废不净删] 旧闭合自证「剥 back ⇒ ≡ s3_pre_back_channel」
        //   两行等式作废：本批修订面 = 托盘几何/墨值**改写**（非纯插键）⇒ 剥键后在数学上不可能回到
        //   第十四批复取前的前态字节。等效证明改由 provenance.s3_frame_recheck_15 的前/现态锚（HEAD 隔离
        //   副本逐字节复现旧锁）+ 流级差分 172/172 条全落托盘带承接；`s3_pre_back_channel` 转纯史证。
        //   现役前态锁改钉新史证键：total 全等（计数零变更）+ sha 不等（改写可见）。
        const pre = SEAL.s3_pre_tray_261;
        expect(pre, '第十五次复评前态史证缺失 ⇒ 本批基准追改无锚').toBeDefined();
        expect(pre!.frame0.total, '前态 frame0 计数须 ≡ 现役 − 后续登记插入段（第十八批 +3、第十九批 +1、第廿二批 +46、第卅三批 +2）+ 第二十批削减 84').toBe(
            SEAL.s3.frame0.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(pre!.frame78.total, '前态 frame78 计数须 ≡ 现役 − 登记插入段（含第廿二批 +46、第卅三批 +2）+ 第二十批削减 84').toBe(
            SEAL.s3.frame78.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(pre!.frame0.sha, '前态 sha 不得被刷回现役（改写必须可见）').not.toBe(SEAL.s3.frame0.sha);
        expect(pre!.frame78.sha).not.toBe(SEAL.s3.frame78.sha);
        // 二批（第十六次复评）前态锁：`traySlot` 纯墨 ⇒ total 全等 + sha 不等（同上一键口径）。
        const preB = SEAL.s3_pre_tray_261b;
        expect(preB, '二批前态史证缺失 ⇒ 本批基准追改无锚').toBeDefined();
        expect(preB!.frame0.total, '二批前态 frame0 计数须 ≡ 现役 − 登记插入段（第十八批 +3、第十九批 +1、第廿二批 +46、第卅三批 +2）+ 第二十批削减 84').toBe(
            SEAL.s3.frame0.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(preB!.frame78.total, '二批前态 frame78 计数须 ≡ 现役 − 登记插入段（含第廿二批 +46、第卅三批 +2）+ 第二十批削减 84').toBe(
            SEAL.s3.frame78.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(preB!.frame0.sha, '⛔ 一批收口锁不得被刷回现役（二批墨改写必须可见）').not.toBe(SEAL.s3.frame0.sha);
        expect(preB!.frame78.sha).not.toBe(SEAL.s3.frame78.sha);
        // 第十七次复评（WXG-T-268 暖纸换值批）前态锁：纯墨改写 + P-1 收编 ⇒ total 全等 + sha 不等（同一键口径）。
        const pre268 = SEAL.s3_pre_ui_268;
        expect(pre268, '第十七次复评前态史证缺失 ⇒ 本批基准追改无锚').toBeDefined();
        expect(pre268!.frame0.total, '前态 frame0 计数须 ≡ 现役 − 第十八/十九/廿二批登记漂移（插入型批次）+ 第二十批削减 84 + 第卅三批 m5 段').toBe(
            SEAL.s3.frame0.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(pre268!.frame78.total, '前态 frame78 计数须 ≡ 现役 − 登记漂移（含第廿二批 +46、第卅三批 m5 段）+ 第二十批削减 84').toBe(
            SEAL.s3.frame78.total - EP12_S2S3_FRAME_DRIFT - EP14_S2_STAR_HUD + T394_TRAY_TIER_FRAME_DRIFT + T462_ZOOM_CTRL_HIDE - T927_BOARD_OUTLINE - T929_BAND_SHAPE - T1096_TRAY_CONTAINER - T1206_LOCATE_HINT_BUTTON - T1261_PLAN_D_HUD_FRAME + T1309_LOCATE_HINT_RETIRE - T1424_LOCATE_HINT_DEFAULT - T1350_M5_RECTS,
        );
        expect(pre268!.frame0.sha, '⛔ 换值前收口锁不得被刷回现役（暖纸墨改写必须可见）').not.toBe(SEAL.s3.frame0.sha);
        expect(pre268!.frame78.sha).not.toBe(SEAL.s3.frame78.sha);
        // 反面自证（K-060）：新锁与 HEAD 旧锁必不等，且不等量已在上面逐项登记。
        expect(SEAL.s3.frame0.sha).not.toBe(SEAL.head.frame0.sha);
        expect(SEAL.s3.frame78.sha).not.toBe(SEAL.head.frame78.sha);
    });

    it('腿 4b · 反演闭合（降级版，⚠ 限制已登记）：控件段已退役（T-462）、寻珠钮复占同带（T-1206）⇒ 反演丢弃 = 登记的寻珠钮段 + 登记差各有 provenance', () => {
        // ⚠ 限制（接管收口时如实登记，provenance.s3_frame_recheck_3 末段）：213 原稿的「逐字节闭合到
        // HEAD 锁」最强形态因 checkout 事故原稿丢失，且 c7d157d（已入库）把 B0 底图/凹槽随格径重推 ⇒
        // 差集不再是「插入 + 纯平移」两类可反演形状。本腿降为**身份核对**（未登记漂移仍由腿 4a 字节锁兑住，
        // 不会静默放行）；最强反演形态待 213 批按新基线重建（TASKS-DETAIL 已登欠账）。⛔ 不得把本腿读作「闭合已证」。
        // ⚠ [WXG-T-462 第二十一次复评 · K-053 划线作废不净删] 「现役流含控件段 ⇒ 反演丢弃 8 条」的前提
        //   自本批起**作废**（控件段整段退役、不再在现役流）⇒ `reconcileToHead` 对现役空盘流**零可丢弃**，
        //   断言由 `dropped = HUD_ZOOM_CTRL_TOTAL` 改为 `dropped = 0`（史证值留 recheck-1 / 本批 provenance）。
        // ⚠ [WXG-T-1206 第三十次复评 · K-053 划线作废不净删] 上一行「反演零丢弃」的前提自本批起**再度作废**：
        //   寻珠钮（登记插入段，K.5.1-补21）复占缩放控件条退役后的**同一净空带**（`LOCATE_HINT_RECT`
        //   y∈[466,514] ⊂ 控件条带 [456,544] = `PUZZLE_BAND.yMin − ZOOM_CTRL_BOARD_CLEARANCE − TOUCH_MIN` 起）
        //   ⇒ `inZoomStrip` 在结构上无法区分「退役遗留」与「登记在册现役段」，反演丢弃 = **恰为寻珠钮段
        //   6 条**（rect 5 / circle 1）。未登记漂移仍由腿 4a 字节锁兑住，本腿不作放行依据。
        const r = reconcileToHead(emptyBoardFlow(), BOARD_BAND_SHIFT_Y);
        // [WXG-T-1424 第三十六次复评 · D2=C] 寻珠钮默认常开复出（`showLocateHint` 默认 true）⇒
        // 画面帧尾重新出现 `LOCATE_HINT_RECT` 的 6 条（rect 5 / circle 1），反演丢弃同 T-1206 口径 = 6。
        expect(r.dropped).toBe(T1424_LOCATE_HINT_DEFAULT);
        expect(r.droppedKinds).toEqual({ rect: T1424_LOCATE_HINT_RECTS, circle: T1424_LOCATE_HINT_CIRCLES });
        // 两笔登记差都须有 provenance 归因（⛔ 无登记基准追改视为红）。
        expect(SEAL.provenance.s3_frame_recheck, '控件段无归因登记').toContain('缩放控件');
        expect(SEAL.provenance.s3_frame_recheck_3, '换尺/墨值/底图重推无归因登记').toContain('盘带换尺');
        expect(SEAL.provenance.s3_frame_recheck_4, '第四次复评无归因登记').toContain('第四次复评');
        expect(SEAL.provenance.s3_frame_recheck_5, '第五次复评无归因登记').toContain('流级差分');
        expect(SEAL.provenance.s3_frame_recheck_6, '第六次复评无归因登记').toContain('第六次复评');
        expect(SEAL.provenance.s3_frame_recheck_7, '第七次复评无归因登记').toContain('WXG-T-235');
        // 反演后的流仍不得等于任何旧锁（防「把基准刷回 HEAD」的静默通道）。
        expect(sha(r.flow.join('\n'))).not.toBe(SEAL.head.frame0.sha);
        expect(sha(emptyBoardFlow().join('\n'))).toBe(SEAL.s3.frame0.sha);
    });

    it('差分自洽：Δtotal 全部可归因 78 颗填格（孔贡献 vs 刻面 kind 化）+ 控件登记段，非珠体族残余 Δ = 0', () => {
        const h = SEAL.head.frame78.kinds;
        const s = SEAL.s3.frame78.kinds;
        const delta: Record<string, number> = {};
        for (const k of new Set([...Object.keys(h), ...Object.keys(s)])) {
            delta[k] = (s[k] ?? 0) - (h[k] ?? 0);
        }
        // 每颗填格：十层 5 rect + 5 line + 2 circle → 四棱 1 rect + 4 polygon + **2 circle**
        //（六裁拆两枚：#6 HOLE_RING + #7 HOLE ⇒ 孔贡献由 `−1` 回 `0`）；
        // 另加**登记在案**的控件插入段（rect+4 / circle+1 / text+3，T-217 换源后 8 条）。
        // 每颗填格：1 rect + 4 polygon + 2 circle（十层为 5 rect + 5 line + 2 circle）
        // ⇒ 珠体族贡献 rect `78 × (−4)`；**另加** `731100c` 空槽内阴影阶梯（每空槽 +2 rect，
        // 本帧 78 空槽 + 24 托盘槽 = `SOCKET_INNER_SHADE_FRAME78`，已登记）。
        // [WXG-T-236 八轮] `+ 78 × (FILLED_SOCKET_PER_CELL − 2)` = **有珠格补画坑底的 4 rect**
        // （6 条/格里的另2 条是 line，见下一条）。旧式 `78 × -4` 的**「填格下的槽不再绘制」前提
        // 已被本裁定推翻**，⛔ 不是数字微调。
        // [WXG-T-462 第二十一次] 控件段已整段退役（recheck-1 的 +ctrl 不再在现役流）⇒
        // delta 各项**不再含 ctrl 贡献**，旧式的 `− ctrl.*` 抵扣随之消失（登记史留本注释与
        // totalDelta 式的 `+ HUD_ZOOM_CTRL_TOTAL − T462_ZOOM_CTRL_HIDE` 对）。
        expect(delta.rect).toBe(
            78 * -4 + SOCKET_INNER_SHADE_FRAME78 + 78 * (FILLED_SOCKET_PER_CELL - 2) - PLATE_BG_RETIRE_FRAME78
            + EP12_S2S3_RECT // [EP12-S3] 托盘投影 rect + LV 纸 chip rect（第十八次复评实测）
            - T394_TRAY_TIER_RECT // [WXG-T-394] 托盘少一行 12 空槽 × (槽面 1 + 内阴影阶梯 4) rect
            + T1206_LOCATE_HINT_RECTS // [WXG-T-1206] 寻珠钮纸底 1 + 刻度 4（第三十次复评实测）
            + T1261_PLAN_D_HUD_RECT // [WXG-T-1261] 方案 D HUD 批链 rect（第三十一次复评实测）
            - T1309_LOCATE_HINT_RETIRE_RECTS // [WXG-T-1309] 寻珠钮退场（rect −5）
            + T1350_M5_RECTS // [WXG-T-1350] M5 3px 完成度进度条（轨道 + 填充 rect 各 1，第三十三次复评实测）
            + T1424_LOCATE_HINT_RECTS, // [WXG-T-1424] 寻珠钮默认常开复出（rect +5，第三十六次复评实测）
        );
        expect(delta.line).toBe(
            78 * -5 + 78 * 2 + EP12_S2S3_LINE - T394_TRAY_TIER_LINE + T1261_PLAN_D_HUD_LINE, // +2 = 补画坑底 S3/S4 两线；+1 = expand 底缘；−24 = 12 空槽 × 2 缘线；+21 = 方案 D 托盘/底槽线
        );
        expect(delta.circle).toBe(78 * 0 + T1206_LOCATE_HINT_CIRCLES + T1261_PLAN_D_HUD_CIRCLE - T1309_LOCATE_HINT_RETIRE_CIRCLES + T1424_LOCATE_HINT_CIRCLES); // **孔贡献 = 0**：单孔 → 环+底两枚（六裁，用户拍板）+ 方案 D 铆钉/胶囊/钟面 19（第三十一次）+ 寻珠钮准星复出 +1（第三十六次）
        expect(delta.polygon).toBe(78 * 4 + T927_BOARD_OUTLINE + T929_BAND_SHAPE + T1261_PLAN_D_HUD_POLYGON); // **刻面 kind 化** + 第廿二批盘面轮廓 46 + 第廿四批骑线带净增 8 − 方案 D 角标/expand 三角退役 4（第卅一批）
        expect(delta.text).toBe(EP14_S2_STAR_HUD + T1261_PLAN_D_HUD_TEXT); // [EP14-S2 十九批] 顶栏新增 `★n` 一条 text；[WXG-T-1261 第卅一批] 镂空关标 +3（★0/LV 退役净入）
        // [WXG-T-1096 第二十七次] 托盘容器段：container / containerEnd 各 +1（S3 矢量臂同样容器化）；
        // [WXG-T-1261 第三十一次] 方案 D 角标 powerupBadge ×3 + hudClock 各再 +1。
        expect(delta.container).toBe(1 + T1261_PLAN_D_HUD_CONTAINER);
        expect(delta.containerEnd).toBe(1 + T1261_PLAN_D_HUD_CONTAINER);
        const totalDelta = SEAL.s3.frame78.total - SEAL.head.frame78.total;
        expect(Object.values(delta).reduce((a, b) => a + b, 0)).toBe(totalDelta);
        expect(totalDelta).toBe(
            78 * (-4 - 5 - 0 + 4) + HUD_ZOOM_CTRL_TOTAL + SOCKET_INNER_SHADE_FRAME78
            + FILLED_SOCKET_FRAME78 - PLATE_BG_RETIRE_FRAME78 + EP12_S2S3_FRAME_DRIFT + EP14_S2_STAR_HUD
            - T394_TRAY_TIER_FRAME_DRIFT - T462_ZOOM_CTRL_HIDE + T927_BOARD_OUTLINE + T929_BAND_SHAPE
            + T1096_TRAY_CONTAINER + T1206_LOCATE_HINT_BUTTON + T1261_PLAN_D_HUD_FRAME - T1309_LOCATE_HINT_RETIRE + T1350_M5_RECTS + T1424_LOCATE_HINT_DEFAULT,
        );
        // ⛔ 禁止「纸面推算的新基线整帧数」入册（K-051）：以下均**复评登记实测值**自洽核对。
        // 1877 = 1409（recheck_7 态）+ 468（WXG-T-236 八轮「有珠格补画坑底」，第九次复评登记）；
        // 1868 = 1877 − 9（WXG-T-256 容器板 + 三层背景退役，第十三次复评登记）；
        // 1871 = 1868 + 3（EP12-S2/S3 控件语言+换肤，第十八次复评登记，K.5.1-补10）；
        // 1872 = 1871 + 1（EP14-S2 顶栏总星数位 `★n`，第十九次复评登记，K.5.1-补11）；
        // 1788 = 1872 − 84（WXG-T-394 托盘三档 12/24/48：基础行 2→1，12 空槽 × 7 条，第二十次复评登记，K.5.1-补12）；
        // 1826 = 1780 + 46（WXG-T-927 对局盘面珠面描边：13×12 边界格 46 枚 polygon，第二十二次复评登记，K.5.1-补14）；
        // 1834 = 1826 + 8（WXG-T-929 实心方块改骑线带：满盘 46→54，净 +8，第二十四次复评，K.5.1-补16）；
        // 1836 = 1834 + 2（WXG-T-1096 托盘容器化：container/containerEnd 各 +1，第二十七次复评，K.5.1-补18）；
        // 1842 = 1836 + 6（WXG-T-1206 免费寻珠钮：纸底 rect + 准星 circle + 4 刻度 rect，第三十次复评，K.5.1-补20）；
        // 1960 = 1842 + 118（WXG-T-1261 方案 D 对局 HUD 改版批链：托盘暖木 +3 / 底槽预览行+蒙版 +88 / 道具卡 ×3 +21 / expand −2 / 底部 HUD +10，第三十一次复评，K.5.1-补22）。
        // 1954 = 1960 − 6（WXG-T-1309 寻珠钮退场：rect −5 / circle −1）。
        // 1956 = 1954 + 2（WXG-T-1350 M5 3px 完成度进度条：轨道 rect + 嵌金填充 rect，第三十三次复评，rect +2）。
        // 1962 = 1956 + 6（WXG-T-1424 D2=C 寻珠钮默认常开复出：rect +5 / circle +1，第三十六次复评）。
        expect(SEAL.s3.frame78.total).toBe(1962);
        expect(SEAL.s3.frame78.kinds.rect).toBe(1014); // = 1007 + 2（M5 进度条，T-1350）+ 5（寻珠钮复出，T-1424）
        expect(SEAL.s3.frame78.kinds.circle).toBe(179); // = 82 + 78（每颗填格珠 +1 HOLE_RING）− 1（控件段 circle 退役，T-462）+ 1（寻珠钮准星，T-1206）+ 19（方案 D 铆钉/胶囊/钟面，T-1261）− 1（寻珠钮退场，T-1309）+ 1（寻珠钮复出，T-1424）
        expect(SEAL.s3AtFormalization!.frame78.total).toBe(1119); // 转正时刻史证（不随复评漂移）
        expect(SEAL.head.frame78.total).toBe(1587); // 旧值仅作历史档案（§K.5.0 作废登记）
    });

    it('HEAD 侧夹具同构自证：HEAD 逐 kind 计数 ≡ 旧 §11.2 基线 1587（K-051 前置）', () => {
        expect(SEAL.head.frame78.total).toBe(1587);
        expect(SEAL.head.frame78.kinds).toEqual({
            rect: 799,
            circle: 159,
            line: 610,
            text: 9,
            polygon: 10,
        });
    });
});

/* ───────────────── 整帧漂移复评登记哨兵（WXG-T-230-B · 731100c 根治「机器拦」） ───────────────── */

interface RecheckLedgerEntry {
    id: string;
    /** 归因正本键（fixture provenance 内必须存在）。 */
    key: string;
    /** 机械防伪：必须逐字在 provenance[key] 文本内。 */
    witness: string;
    /** 复评文号（可选；声明时必须在 QA 正本 test-cases.md 在案 = 唯一例外通道 b 条机械核）。 */
    qaAnchor?: string;
    /** 该次复评对两帧 total 的登记贡献。 */
    frame0: number;
    frame78: number;
    note?: string;
}

/** 纯函数：台账覆盖核对。真数据 ⇒ 返回 []（合规不误伤）；内存篡改克隆 ⇒ 逐条指认（防绕过自证）。 */
function ledgerCoverageViolations(
    entries: RecheckLedgerEntry[],
    seal: { provenance: Record<string, string>; s3: SealSide; head: SealSide },
    qaDoc: string | null,
): string[] {
    const v: string[] = [];
    for (const f of ['frame0', 'frame78'] as const) {
        const sum = entries.reduce((s, e) => s + e[f], 0);
        const delta = f === 'frame0' ? seal.s3.frame0.total - seal.head.frame0.total : seal.s3.frame78.total - seal.head.frame78.total;
        if (sum !== delta) {
            v.push(
                `复评台账 ${f} Σ=${sum} ≠ 现役基准对 HEAD 的 total 差 ${delta}` +
                ` ⇒ 存在**未入账**整帧漂移（未走 §K.5.1 复评通道，731100c 型纪律缺陷；K-051/K-053）`,
            );
        }
    }
    for (const e of entries) {
        const p = seal.provenance[e.key];
        if (typeof p !== 'string') {
            v.push(`台账项 ${e.id}：provenance 键 ${e.key} 缺失 ⇒ 归因无正本`);
            continue;
        }
        if (!p.includes(e.witness)) v.push(`台账项 ${e.id}：witness「${e.witness}」不在 ${e.key} 文本内 ⇒ 归因断裂`);
    }
    if (qaDoc !== null) {
        for (const e of entries) {
            if (e.qaAnchor && !qaDoc.includes(e.qaAnchor)) {
                v.push(`台账项 ${e.id}：qaAnchor ${e.qaAnchor} 未在 production/qa/beads/test-cases*.md 在案 ⇒ 复评通道手续不全（唯一例外通道 b 条）`);
            }
        }
    }
    return v;
}

type DriftClass = { kind: 'NONE' } | { kind: 'REGISTERED'; entry: RecheckLedgerEntry } | { kind: 'UNREGISTERED' };

/** 纯函数：整帧 total 漂移分类（报警本体）。已知漂移 ⇔ 台账有同额入账；未知漂移 ⇒ UNREGISTERED。 */
function classifyTotalDrift(observed: number, registered: number, frame: 'frame0' | 'frame78', entries: RecheckLedgerEntry[]): DriftClass {
    const d = observed - registered;
    if (d === 0) return { kind: 'NONE' };
    const hit = entries.find((e) => e[frame] === d);
    return hit ? { kind: 'REGISTERED', entry: hit } : { kind: 'UNREGISTERED' };
}

const driftWarnMessage = (e: RecheckLedgerEntry, frame: string, d: number): string =>
    `⚠ WARN [整帧漂移·已登记复评] ${frame} 检测到漂移 Δtotal=${d}，台账项 ${e.id}（${e.key}${e.qaAnchor ? ` / ${e.qaAnchor}` : ' / 无文号'}）在案 ⇒ ` +
    `本报警腿按 WARN 放行（整帧字节锁腿 4a 仍红 = 预期，⛔ 不得当作放行）；` +
    `请走官方复取器 tests/bead-style-seal-recapture.ts 在可复现锚重封 s3 基线（K.5.1 唯一例外通道 b 条）。`;

const driftFailMessage = (frame: string, d: number): string =>
    `⛔ FAIL [整帧漂移·未登记] ${frame} 检测到漂移 Δtotal=${d}，复评台账（fixture recheckLedger）无对应入账 ⇒ ` +
    `731100c 型纪律缺陷（未走 §K.5.1 复评通道）。处置：① 停手，⛔ 不得自改基准/常数/台账求绿（K-051/K-053）；` +
    `② 复评流程 = 官方复取器 tests/bead-style-seal-recapture.ts 于可复现锚（commit）重抓 + 流级差分归因（未解释 0 条）` +
    ` + production/qa/beads/test-cases.md §K.5.1-补N 登记 + 夹具 provenance 新键 + 台账（recheckLedger）同步入账；` +
    `③ 全部手续齐前，整帧两键保持红。`;

/**
 * **整帧漂移复评登记哨兵（WXG-T-230-B）** —— `731100c` 把 `drawEmptySocket` 改内阴影阶梯但
 * 未走 §K.5.1 复评通道 ⇒ 第六次复评只能搭车补登记（provenance.s3_frame_recheck_6）。根治 =
 * 「机器拦」：台账（fixture `recheckLedger`，与 provenance 同件 checked-in）+ 报警腿按
 * 「已登记复评 ⇒ WARN+指引 / 未登记 ⇒ FAIL+指路复评流程」分类输出。
 * ⚠ **WARN ≠ 放行**：腿 4a 整帧字节锁全效力，红就是红（本组零放宽既有断言、零删零软化）。
 * ⛔ 诚实限制（不冒充完整防伪）：台账与 provenance 同为仓内 checked-in 数据，**协调性伪造**
 *   （同时改基准+台账+provenance+QA 文号）机械上不可分辨 —— 与整套 provenance 体系同信任级；
 *   本哨兵把绕过成本从「改一个常数」抬到「三处互锁登记 + QA 正本文号 + 全部 diff 可见」。
 */
describe('WXG-T-230-B · 整帧漂移复评登记哨兵（未走复评通道的漂移自动报警）', () => {
    const entries = (): RecheckLedgerEntry[] => SEAL.recheckLedger.entries;
    // WXG-T-225 判据分片后 QA 正本 = `test-cases.md` 索引页 + `test-cases-<片>.md`；
    // qaAnchor 落在任一分片即在案（同一正本集合，不降级）。
    const QA_DIR = resolve(REPO, 'production/qa/beads');
    const qaDoc = (): string =>
        readdirSync(QA_DIR)
            .filter((f) => /^test-cases.*\.md$/.test(f))
            .map((f) => readFileSync(resolve(QA_DIR, f), 'utf8'))
            .join('\n');

    it('台账覆盖腿：逐帧 Σ ≡ 帧差 + witness/qaAnchor 归因链在案 + 判据登记常数↔台账一一对应（真数据零违规）', () => {
        expect(ledgerCoverageViolations(entries(), SEAL, qaDoc())).toEqual([]);
        // 判据文件里的帧长登记常数不得脱离台账独立存在（防「只改常数」绕过）。
        const byId = new Map(entries().map((e) => [e.id, e]));
        expect(byId.get('recheck-1-zoom-ctrl')!.frame0).toBe(HUD_ZOOM_CTRL_TOTAL);
        expect(byId.get('recheck-1-zoom-ctrl')!.frame78).toBe(HUD_ZOOM_CTRL_TOTAL);
        expect(byId.get('recheck-6-socket-shade')!.frame0).toBe(SOCKET_INNER_SHADE_FRAME0);
        expect(byId.get('recheck-6-socket-shade')!.frame78).toBe(SOCKET_INNER_SHADE_FRAME78);
        expect(byId.get('recheck-9-filled-socket')!.frame0).toBe(0);
        expect(byId.get('recheck-9-filled-socket')!.frame78).toBe(FILLED_SOCKET_FRAME78);
        expect(byId.get('recheck-13-plate-bg-retire')!.frame0).toBe(-PLATE_BG_RETIRE_FRAME0);
        expect(byId.get('recheck-13-plate-bg-retire')!.frame78).toBe(-PLATE_BG_RETIRE_FRAME78);
        // [EP12-S2/S3] 第十八次复评登记常数 ↔ 台账一一对应（插入型批次）。
        expect(byId.get('recheck-18-ep12-s2s3')!.frame0).toBe(EP12_S2S3_FRAME_DRIFT);
        expect(byId.get('recheck-18-ep12-s2s3')!.frame78).toBe(EP12_S2S3_FRAME_DRIFT);
        // [EP14-S2] 第十九次复评登记常数 ↔ 台账一一对应（插入型批次，两帧各 +1）。
        expect(byId.get('recheck-19-star-total-hud')!.frame0).toBe(EP14_S2_STAR_HUD);
        expect(byId.get('recheck-19-star-total-hud')!.frame78).toBe(EP14_S2_STAR_HUD);
        // [WXG-T-394] 第二十次复评登记常数 ↔ 台账一一对应（削减型批次，两帧各 −84）。
        expect(byId.get('recheck-20-t394-tray-tier')!.frame0).toBe(-T394_TRAY_TIER_FRAME_DRIFT);
        expect(byId.get('recheck-20-t394-tray-tier')!.frame78).toBe(-T394_TRAY_TIER_FRAME_DRIFT);
        // [WXG-T-462] 第二十一次复评登记常数 ↔ 台账一一对应（削减型批次）。
        expect(byId.get('recheck-21-zoom-ctrl-hide')!.frame0).toBe(-T462_ZOOM_CTRL_HIDE);
        expect(byId.get('recheck-21-zoom-ctrl-hide')!.frame78).toBe(-T462_ZOOM_CTRL_HIDE);
        expect(byId.get('recheck-22-board-outline')!.frame0).toBe(T927_BOARD_OUTLINE);
        expect(byId.get('recheck-22-board-outline')!.frame78).toBe(T927_BOARD_OUTLINE);
        expect(byId.get('recheck-23-outline-on-top')!.frame0).toBe(0);
        expect(byId.get('recheck-23-outline-on-top')!.frame78).toBe(0);
        expect(byId.get('recheck-24-outline-band')!.frame0).toBe(T929_BAND_SHAPE);
        expect(byId.get('recheck-24-outline-band')!.frame78).toBe(T929_BAND_SHAPE);
        expect(byId.get('recheck-25-outline-scale')!.frame0).toBe(0);
        expect(byId.get('recheck-25-outline-scale')!.frame78).toBe(0);
        // [WXG-T-1096] 第二十五次复评登记常数 ↔ 台账一一对应（插入型批次，两帧各 +2）。
        expect(byId.get('recheck-26-tray-container')!.frame0).toBe(T1096_TRAY_CONTAINER);
        expect(byId.get('recheck-26-tray-container')!.frame78).toBe(T1096_TRAY_CONTAINER);
        // [WXG-T-1206] 第三十次复评登记常数 ↔ 台账一一对应（插入型批次，两帧各 +6）。
        expect(byId.get('recheck-27-locate-hint')!.frame0).toBe(T1206_LOCATE_HINT_BUTTON);
        expect(byId.get('recheck-27-locate-hint')!.frame78).toBe(T1206_LOCATE_HINT_BUTTON);
        // [WXG-T-1261] 第三十一次复评登记常数 ↔ 台账一一对应（插入型批次，两帧各 +118）。
        expect(byId.get('recheck-28-plan-d-hud')!.frame0).toBe(T1261_PLAN_D_HUD_FRAME);
        expect(byId.get('recheck-28-plan-d-hud')!.frame78).toBe(T1261_PLAN_D_HUD_FRAME);
        // [WXG-T-1309] 寻珠钮退场（削减型批次，两帧各 −6）。
        expect(byId.get('recheck-29-locate-hint-retire')!.frame0).toBe(-T1309_LOCATE_HINT_RETIRE);
        expect(byId.get('recheck-29-locate-hint-retire')!.frame78).toBe(-T1309_LOCATE_HINT_RETIRE);
        // [WXG-T-1350] M5 3px 完成度进度条（插入型批次，两帧各 +2）。
        expect(byId.get('recheck-30-t1350-m5-progress')!.frame0).toBe(T1350_M5_RECTS);
        expect(byId.get('recheck-30-t1350-m5-progress')!.frame78).toBe(T1350_M5_RECTS);
        // [WXG-T-1424] D2=C 寻珠钮默认常开复出（插入型批次，两帧各 +6）。
        expect(byId.get('recheck-33-t1424-locate-hint-default')!.frame0).toBe(T1424_LOCATE_HINT_DEFAULT);
        expect(byId.get('recheck-33-t1424-locate-hint-default')!.frame78).toBe(T1424_LOCATE_HINT_DEFAULT);
        // 差分自洽腿的珠体族项（每颗填格 78×(−5)）必须同源入账（少一笔 = Σ 对不上帧差）。
        expect(byId.get('s3-formalization-bead-family')!.frame78).toBe(78 * -5);
    });

    it('防绕过反证腿（K-060）：拆项 / 伪 witness / 伪 qaAnchor / 手改基准 四种篡改在覆盖核对下必红（内存克隆，不写夹具）', () => {
        const cloneEntries = (): RecheckLedgerEntry[] => JSON.parse(JSON.stringify(SEAL.recheckLedger.entries));
        const doc = qaDoc();
        // ① 拆项：删掉 recheck-6（= 模拟「漂移不入账」）⇒ Σ 断裂必被指认到帧。
        const t1 = cloneEntries().filter((e) => e.id !== 'recheck-6-socket-shade');
        const v1 = ledgerCoverageViolations(t1, SEAL, doc).join('\n');
        expect(v1).toContain('未入账');
        expect(v1).toContain('frame0');
        // ② 伪 witness：归因文本不含所报字样 ⇒ 归因断裂必被指认。
        const t2 = cloneEntries();
        t2[0]!.witness = '绝不存在的字样';
        expect(ledgerCoverageViolations(t2, SEAL, doc).join('\n')).toContain('归因断裂');
        // ③ 伪 qaAnchor：QA 正本无此文号 ⇒ 手续不全必被指认。
        const t3 = cloneEntries();
        t3[0]!.qaAnchor = 'K.5.1-补999';
        expect(ledgerCoverageViolations(t3, SEAL, doc).join('\n')).toContain('手续不全');
        // ④ 手改基准：s3 基准被 +1 而台账未入账 ⇒ 未入账漂移必被指认（731100c 型直接命中）。
        const tampered = JSON.parse(JSON.stringify(SEAL)) as typeof SEAL;
        tampered.s3.frame0.total += 1;
        expect(ledgerCoverageViolations(cloneEntries(), tampered, doc).join('\n')).toContain('未入账');
    });

    it('报警腿：分类器双臂自证（已登记可认 / 未登记可拒）+ 文案指路锚 + 现役整帧实算按语义分类报警', () => {
        const es = entries();
        // ① 报警器本体先证真在工作（K-060：⛔ 恒静默的报警器 = 假绿装置）。
        const reg0 = classifyTotalDrift(SEAL.s3.frame0.total + SOCKET_INNER_SHADE_FRAME0, SEAL.s3.frame0.total, 'frame0', es);
        expect(reg0).toMatchObject({ kind: 'REGISTERED', entry: { id: 'recheck-6-socket-shade' } });
        // Δ=2 已随第二十七次复评（T-1096 托盘容器段 recheck-26）在册 ⇒ 未登记臂改用 Δ=5（无此入账）。
        expect(classifyTotalDrift(SEAL.s3.frame0.total + 5, SEAL.s3.frame0.total, 'frame0', es).kind).toBe('UNREGISTERED');
        const reg78 = classifyTotalDrift(SEAL.s3.frame78.total - PLATE_BG_RETIRE_FRAME78, SEAL.s3.frame78.total, 'frame78', es);
        expect(reg78).toMatchObject({ kind: 'REGISTERED', entry: { id: 'recheck-13-plate-bg-retire' } });
        // ② 报警文案锚：两条路都必须**指路**（WARN ⇒ 官方复取器重封；FAIL ⇒ K.5.1 复评流程 + 禁自改）。
        expect(driftWarnMessage((reg0 as { entry: RecheckLedgerEntry }).entry, 'frame0', SOCKET_INNER_SHADE_FRAME0)).toContain('官方复取器');
        expect(driftFailMessage('frame0', 2)).toContain('K.5.1');
        expect(driftFailMessage('frame78', 2)).toContain('⛔ 不得自改基准');
        // ③ 现役整帧实算：零漂移 ⇒ 报警静默（绿态）；有漂移 ⇒ 按分类报警——
        //    REGISTERED ⇒ console.warn 后放行本腿（字节锁腿 4a 仍红 = 预期，WARN 不是绿灯）；
        //    UNREGISTERED ⇒ 本腿 FAIL + 指路复评流程。
        const emptyLen = emptyBoardFlow().length;
        const f78 = frameSeal();
        for (const [frame, cls, observed, registered] of [
            ['frame0', classifyTotalDrift(emptyLen, SEAL.s3.frame0.total, 'frame0', es), emptyLen, SEAL.s3.frame0.total],
            ['frame78', classifyTotalDrift(f78.total, SEAL.s3.frame78.total, 'frame78', es), f78.total, SEAL.s3.frame78.total],
        ] as const) {
            if (cls.kind === 'REGISTERED') console.warn(driftWarnMessage(cls.entry, frame, observed - registered));
            if (cls.kind === 'UNREGISTERED') throw new Error(driftFailMessage(frame, observed - registered));
        }
    });
});
