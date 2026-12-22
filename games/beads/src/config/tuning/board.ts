// [WXG-T-1372] Wave B1 拆分片：薄重导出桶（守卫锚点常量保留本体）（原 `config/tuning/board.ts`，由 barrel 重导出）。

// TILE_BLEED / TINT_MASK_GAUGE_PIN 仍在本文件声明：check-board-seam.mjs(C1) 与 check-cocos-mask.mjs 直接正读本文件源码。

/**
 * `[WXG-T-235 / 2026-10-03 用户裁定「甲」]` **B0 底图接缝外扩量**（单位：设计px，每边）。
 *
 * ## 要解决的实测现象（不是推测）
 * `zoom 1.0 × dpr 2` 盘面带像素剖面（`temp/tint-wiring/` 截图）实测：
 * 板底 `edge` 色 `(150,71,99) lum 97.8`，而**格边界上出现 1 device px 的亮线**
 * `(172,112,133) lum 132.3`；解混合三通道一致 ⇒ **约 20% 的白面板从相邻两个 B0 rect
 * 的接缝漏上来**（R 需 0.18 / G 0.22 / B 0.22）。
 *
 * 成因：格距在设备像素上多为分数（`gridPitch × zoom × dpr`），相邻 rect 的 AA 边缘各只
 * 覆盖一部分、合计不足 100% ⇒ 缝里透出底下浅色板。⇒ **线的强弱是 `zoom × dpr × 窗口宽`
 * 的相位函数**（用户初判「与放大缩小时采样有关」经实测成立）。
 *
 * ## 为什么两臂都有、且不是 tint 引入
 * 同位置 `?tint=off`（矢量臂）像素分布几乎一致（p99 均 157）⇒ B0 lattice 由
 * `drawTargetTile` 在**两臂共用** ⇒ 既有现象，**不构成 tint 臂的阻塞项**。
 *
 * ## 取值 0.5 的依据
 * 每边 0.5 ⇒ 相邻两格**重叠 1 设计px**。⚠️ **重叠的设备像素 = `zoom × dpr`**（外扩量在设计域，
 * 设计→设备要乘缩放）⇒ 只有 `zoom × dpr ≥ 1` 时才够 1 设备px；`zoom 0.5 × dpr 1` 只有 0.5。
 * ⛔ **本值不能只按「重叠 ≥ 1 设备px」论证**：定点实测 8 点里接缝**只在 `zoom = 1.0`** 出现
 * （那里重叠 = 1.0 / 2.0 设备px），而重叠更小的低 zoom 反而**未检出** ⇒ 「接缝是否出现与
 * `zoom × dpr` 是什么关系」**尚未建立**，不把该机理当已证事实（与同批被推翻的「低倍率最显眼」
 * 同类：机理自洽不等于成立）。要盖住 1 设备px 的 AA 缝，0.5/边是**已实测有效**的取值，
 * 实测到的 1px 缝；再大只会让**相邻异色格**的色界多偏 0.5px（无收益）。
 *
 * ## 为什么不改 `BEAD_GAP`（判例留档）
 * `BEAD_GAP = 2` 治的是**珠与珠之间的缝**；本值治的是**底图与底图之间的缝**，两者层级不同。
 * 改 `BEAD_GAP` 会动 §3 冻结值并波及珠体绘制边长（26dp 口径）⇒ ⛔ 本值**只放大绘制边长、
 * 不动布局格距**（`gridPitch` 语义不变、命中判定不变、封箱快照的 `gridPitch` 逐字节不变）。
 *
 * ⛔ 可视代价：相邻**异色**格的色界位置整体平移 0.5px（同色格完全不可见）。
 */
export const TILE_BLEED = 0.5;

/**
 * `[WXG-T-255 / ADR-0030 §5.5]` **mask 档位宏**（编码切换旋钮，⛔ 不是 §3 冻结数值）。
 *
 * 来历（2026-10-05）：Cocos 构建期只打包**被引用**的资产，四张定稿 mask 里当时只有 `holed` 两张进主包
 * （另两张的唯一引用体是宿主里的 uuid **字符串** ⇒ 依赖分析看不见）。那段窗口期用本宏把运行期钉到
 * `holed` 以解除注入前提；随后用户裁定把 `assets/textures` 配成 Bundle（**引擎侧**目录级全量收录，
 * 压缩类型默认「合并依赖」= 仍留主包本地目录，⛔ 不是微信分包）⇒ `pnpm run build:cocos` 后
 * `pnpm run check:cocos-mask` 实测 **4/4** ⇒ 本宏改回 `null`（债已偿）。
 *
 * 生效面 = `view/bead-tint-mask.ts` 的**查表处**（一处守卫覆盖两宿主 × 两形态，
 * ⛔ 不在 `view-model` 两个调用点各写一遍）；同时驱动两宿主的 **装载/预热/warmup 需求集**
 * （`requiredTintMaskIds()`）。
 *
 * 留作旋钮的用场：想临时比某一档观感 ⇒ 本值改 `'holed'` / `'holeless'`（一行，⛔ 不动调用点）。
 * ⚠ **长期钉住就是债**：两档恒同一张图 ⇒ 未被选中的一对 mask 无消费者，且小豆档（玩家设「小巧」，
 * 非默认档 `BEAD_SIZE_DEFAULT = full`）在 tint 臂与矢量臂（按 `hideHole`）会**观感分叉**。默认档零影响。
 */
export const TINT_MASK_GAUGE_PIN: 'holed' | 'holeless' | null = null;

export * from './board-grid.js';

export * from './board-tray.js';

export * from './board-camera.js';
