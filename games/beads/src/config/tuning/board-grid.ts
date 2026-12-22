// [WXG-T-1372] Wave B1 拆分片：盘格/字色常量与出生间隔（原 `config/tuning/board.ts`，由 barrel 重导出）。

// ──────────────────────────────────────────────── §3.2 palette & bead charset
/** Pattern row charset: `.`=空位 `x`=锁定格 `1-9`+`A-Z`=色板索引 1–35（**只收大写**：
 *  `x`=锁定符 vs `X`=索引 **33**（`Y`=34、`Z`=35）⇒ 解码必须大小写敏感）。§3.2 v1.55（提案 v1.54）。
 *  ⚠️ 本串是 **regex-style 区间记法**，`BEAD_CHARSET.includes(ch)` 是错的 ⇒ 展开表
 *  与唯一解码实现见 `config/bead-charset.ts`（判据 X1）。 */
export const BEAD_CHARSET = '.x1-9A-Z';
/** Per-level colour-count ceiling. §3.2 v1.55（提案登记 v1.54；用户 2026-09-24 改判
 *  「放开 10 色上限」）→ **本批用户裁定 35→16**：语义收窄为「单关 `pattern` **实际用色数**
 *  上限」，与用户表述对齐（格言「每关最多 16 色」）。推翻 v1.55 把本值当「编码天花板 = 不限制」
 *  的口径——`1-9`+`A-Z` 的 35 字符仍是 **rowstring 单字符编码天花板**（ADR-0004），但**设计上限
 *  现为 16**：`BEAD_COLOR_CHARS = COLOR_ALPHABET.slice(0, 16)`，第 17 色 `H` 起既不能编码也不能解码；
 *  >16 需改设计上限（正本 §8 / ADR-0004 复评节），非本常量单点可放。
 *  ⚠️ 本值**不约束候选色板规模**（`PALETTES[slug].codes` 上百条不受本值限制，v1.40 品牌引用制）。
 *  ⚠️ 撞数警告仍成立且更隐蔽：16 是设计上限、35 是编码天花板、`demo` 回落色板 10 色是第三个
 *  边界——「索引 > demo 色板却未携 `palette`+`paletteCodes`」会让 `view/palette.ts` 静默兑炭黑，
 *  改由 `levels.ts` B1 硬校兜住（正本 §2.6-ⓐ）；收紧到 16 **不解除** B1。 */
export const BEAD_COLOR_MAX = 16;
/** Per-level decoy-count ceiling. §3.2 v1.17 (U8=D, WXG-T-086): 2→0 — no decoys
 * are supplied; the spawner's A′ invariant (`held ≤ demand`) removes the tail
 * soft-lock at the source, so the decoy subsystem is inert (kept for the schema). */
export const DECOY_COLORS_MAX = 0;
/**
 * ⛔ v1.22 作废（WXG-T-130 案 A 供料关停 / WXG-T-136 代码摘除）：抽色权重随供料
 * 消失而失去消费方（`Spawner` 类整体转为死路径）。死值保留（systems-index §3.2
 * 同款口径：供料复活零成本；删除需先清 `Spawner` 死路径 + levels 校验面）。
 */
/** Spawn weight for a "still needed" colour. */
export const NEEDED_WEIGHT = 3;
/** Spawn weight for a decoy colour. Inert while `DECOY_COLORS_MAX = 0` (v1.17). */
export const DECOY_WEIGHT = 1;

// ──────────────────────────────────────────────────────────── §3.3 bead grid
/**
 * Grid pitch（设计 px，**格心距**）。**§3.3 v1.57（WXG-T-207-A）升为冻结量**
 * （旧：由 `BEAD_CELL + BEAD_GAP` 派生 = 52；本单为「冻结量换位」——钉住的是格心距，
 * 不是珠径 ⇒ 任何质感调参都不可能再挪动 5mm↔32 这条映射）。
 *
 * 语义 = **5mm 实物 peg 中心距**，与品牌 dip 同尺：`ADR-0021 §3` 冻结
 * `dip(mm) = 2 × round(mm × 6.4 / 2)` ⇒ `dip(5) = 32` ⇒ **zoom=1 时源图 1 px ↔ 渲染 1 设计 px
 * 逐格 1:1**。**⚠ 只对 5mm 参照档成立**：其它品牌档（2.6mm→dip16 / 10mm→dip64）不随本值
 * 搬家，「按所选品牌渲染」属另案（防再造「32 = 恒定量」的 v1.8 式误读；`levels-spec §3`
 * 的 `dip × dens` 口径才是正本）。
 *
 * **推翻 `ADR-0018 §3.4.1①`**（该条以 50 设计px = 5mm 实物等比参照）；被放弃的那一半等比是
 * 「真机屏上 ≈1:1 物理大小」（旧尺 750 设计px ≈ 72.1mm ≈ iPhone 屏宽；新尺 750/6.4 =
 * **117.2mm** ⇒ 屏上一颗 5mm 豆只画成 ≈3mm），取「与源图/做图域同尺」换掉它（用户
 * 2026-09-24 知情裁定；`ADR-0018 §3.4.4` 修订注已登记）。
 *
 * **⚠️ 撞数警告**：本值 32 与下行 `GRID_MAX_COLS` 的 64 **不是同一回事**（前者 = 设计px/渲染域，
 * 后者 = 格数/格数域）。旧注释「与每颗像素标准 32px 严丝合缝」在旧 52 基下只是巧合，
 * v1.57 后才是**结构性同尺**（studio `PER_BEAD_PX = brand.dip` 与本值第一次同源同值）。
 * 本批把 `GRID_MAX` 抬到 64 后两者不再同数，更须防止把「格数上限 64」误当成「渲染基尺 32」。
 */
export const BEAD_PITCH = 32;
/** 格间距。**§3.3 v1.57 不动**：本单唯一不随基尺搬家的渲染域绝对像素量（缝 = 盘面露底色，
 *  2px 在 30px 珠上占比由 4% 升到 6.7%，缩到 1 有「真机看不见缝」风险，判例同 WXG-T-162 对
 *  `inset` 的裁定）。 */
export const BEAD_GAP = 2;
/**
 * `[WXG-T-616]` 选关九宫格缩略的**珠形档**：
 * 珠体边长 ≥ `minBeadEdge` 时逐珠走**盘面同款珠体腿** `drawFilledBead`（facet-4 层集，7 命令/珠），
 * 否则退化为方块（珠体更小时孔/孔环/刻面内缩只剩 1px 级，反而是噪点）。
 * `[WXG-T-620]` 用户令「直接接入游戏中的珠面纹理」⇒ 自绘糖珠（剪影/暗面弧/柔光/高光点）
 * 整组退役，只留 `drawFilledBead` 的 `size` 与回退阈值；珠面 recipe 唯一真源回到
 * `view/bead-styles/facet-4.ts`（菜单不再有第二套珠体画法）。
 *
 * `[WXG-T-622]` **回退阈值改量「珠体边长」**（旧名 `minBlock` 量的是方块腿的 `pitch − 缝`）：
 * 选关格与详情橱窗共用同一条换算，量的是**实际画出来的那一层**。旧口径在缝占比高的小盘上
 * 过保守（14×14 的块边 4.71 < 5 被误退方块，而真珠体 7.38 已可读）⇒ 同一关两处缩略一珠一方块。
 * 取 6 = 孔环 1px + 刻面内缩 1px 各占 ≤1/6 边长的可读下限；再小即糊成噪点。
 */
export const THUMB_BEAD_SHAPE = {
    minBeadEdge: 6,
    /** 珠体**边长 / pitch**（= `drawFilledBead` 的 `size` 口径；>1 ⇒ 相邻珠交叠，用户令「互相交错」）。 */
    diameterRatio: 1.10,
} as const;

/**
 * Bead edge length（正方形 1:1）。**§3.3 v1.57 由冻结量（旧 50）降为派生量 = 30**；
 * 珠屏幕径 = `BEAD_CELL × zoom`。绘制边长再减 `BEAD_DRAW_INSET × 2`（见 assets-spec §1.10.1
 * 「`stroke()` 的基准是绘制边长、不是格径」）⇒ 新尺静息档 = (30 − 8) = **22** 设计 px。
 */
export const BEAD_CELL = BEAD_PITCH - BEAD_GAP;

/**
 * `[WXG-T-220 / ADR-0025 DEC-2 · WXG-T-221 二批]` 烘焙基准尺寸（px）。
 *
 * 128 = 32dip（`BEAD_PITCH` 整格节距）× 2（dpr cap）× 2.0（`CAMERA_ZOOM_MAX`）—— 用户
 * 2026-09-28 拍板：基准从旧「26dip 珠体边长 ×2×2 + 防截边 pad ≈112」抬到「整格节距 ×2×2 = 128」，
 * 让底图（格面）与珠子在满 zoom + 满 dpr 下都不截边。所有烘焙纹理统一在此尺寸下创建，
 * 消费时由 `blit` 命令缩放到珠体当前视觉尺寸。LRU 缓存键不含本值（schema version 另管）。
 *
 * ⚠ 本值是烘焙管线的「源分辨率」，不是珠体渲染尺寸。渲染尺寸由 `BEAD_CELL` / `TRAY_BEAD_SIZE`
 * / `scale` / `lift` 等动态决定；烘焙纹理在 blit 时按目标尺寸缩放（Canvas2D drawImage）。
 */
export const BAKE_CANONICAL_SIZE = 128;
/**
 * `[WXG-T-226 EP12-B4 / ADR-0029 DEC-4]` tint mask 的**放大回退阈值**（zoom LOD）。
 *
 * 机制（Q4 ③ 裁定）：`mask 绘制设备像素 > MASK_CANONICAL_SIZE × 本值` ⇒ **该帧回矢量臂**，
 * 以满足 `control-manifest §19`「⛔ 运行时放大」——**不靠「显式豁免」绕过**。
 *
 * ⚠ **`null` = 永不回退 = 本批默认**：阈值 `[待真机]`（ADR-0029 DEC-4 明文「不落数值」），
 * 真机测出可接受上限前**不填**。`null` 语义取「永不回退」而非「永不 tint」，是为守住
 * V-5 绿线锚：注入即与今日矢量臂逐字节相同，回退是**显式开启**的阀。
 *
 * 实测算式（blit 矩形边长 = `outer` = `BEAD_CELL 30` ⇒ `30 × zoom × dpr` vs 128）：
 * `dpr = 2` 全区间安全（zoom 2.0 时 120px = 0.94×，只缩不放大）；
 * ⛔ `dpr = 3` ⇒ zoom > **1.42** 即放大（zoom 2.0 时 180px = 1.41× 须回退）。
 *
 * @see `view/bead-tint-mask.ts` 的 `tintUpscaleAllowed()`（纯判据）与 `BeadTintRuntime.allowTint()`（宿主注入口）
 */
export const TINT_LOD_MAX_UPSCALE: number | null = null;

/**
 * Max columns per level. **本批用户裁定 32 → 64**：语义由 v1.45 的「单图/组合图（Plate）切块阈值」
 * **改写为单图硬顶**——用户明确「玩法无组合图逻辑」，单张设计图到 64 也不切块。随之 studio 侧
 * `isPlate` / `sliceBoard({gridMax})` 的切块阈值同步 32→64（见 `apps/beads-studio/server.mjs`
 * 与 `tools/scripts/level-slice.mjs`），即任一维 > 64 才走 `sliceBoard`（k = ceil(n/64)）。
 * ⚠️ 用户裁定的是**引擎硬顶**：`validateBeadsLevel` 承认到 64 列合法；这不等于 64×64 可玩——
 * ADR-0018 §2.3 的 29×29 触控不可玩裁定在册，64×64 的可玩性/性能**未经真机验证**，登记为 CONCERNS。
 * ⚠️ 撞数警告仍成立且换了对象：本值 64（格数域）与 `BEAD_PITCH = 32`（设计px/渲染域）
 * **不是同一回事**，更不可把「64 = 格数上限」读成「64 = 10mm 品牌 dip」之类的渲染量。
 * 历史：13 → 29（v1.34，对齐 5mm Midi 标准方盘）→ 50（v1.37「最大可玩硬顶」）→ 32（v1.45
 * 「单图切块阈值」）→ 64（本批「单图硬顶，玩法无组合图逻辑」）。
 * ⚠️ 连带（诚实登记）：① 单屏放不下 64 列（64×`BEAD_PITCH` = 2048px ≫ 750px 设计宽）⇒ 靠缩放
 * （ADR-0015 丁-3 已落码）；② 64×64 = 4096 格静态图元 ≈ 4.5 万 ⇒ **LOD 仍待立项**，性能未经真机
 * 验证，比旧 32 档更吃紧；③ E1 实测 32×32 全错位已超 420s，64×64 的时间预算风险只高不低；
 * ④ 32–64 维度旧组合图现按「单图」放行（不再自动切块），入关不会因此拒收。
 */
export const GRID_MAX_COLS = 64;
/** Max rows per level（12 → 29（v1.34）→ 50（v1.37）→ 32（v1.45）→ **64**（本批，同上））。 */
export const GRID_MAX_ROWS = 64;
/** Demo minimum columns. */
export const GRID_MIN_COLS = 6;
/** Demo minimum rows. */
export const GRID_MIN_ROWS = 5;

/**
 * ⛔ v1.22 作废（WXG-T-130 案 A 供料关停 / WXG-T-136 代码摘除，systems-index §3.4
 * 同款口径）：供料 tick 已从主循环摘除 ⇒ 三常量无活消费方。死值保留——①
 * `Spawner` 死路径与快照 `spawnInterval` 字段往返仍引用；② `levels.ts` 校验与
 * `levels-data.ts` 逐关 `spawnInterval` 字段（E5 swaps/JSON 批次统一清理）仍消费
 * MIN/MAX。供料复活时三值自动恢复生效。
 */
/** Default spawn interval (s); levels may override within [SPAWN_INTERVAL_MIN, MAX]. */
export const SPAWN_INTERVAL_DEFAULT = 4.0;
/** Spawn interval legal minimum (s). */
export const SPAWN_INTERVAL_MIN = 2.0;
/** Spawn interval legal maximum (s). */
export const SPAWN_INTERVAL_MAX = 6.0;
