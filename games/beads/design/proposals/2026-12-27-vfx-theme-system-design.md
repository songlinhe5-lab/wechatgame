# 装扮馆「光效主题（`VfxTheme`）」全案设计与两期演进方案

- **状态**：一期规划中 / 二期储备
- **日期**：2026-12-27
- **来源**：装扮馆光效功能 Review 与局内体感排查
- **相关代码锚点**：
  - `games/beads/src/config/vfx-themes.ts`（主题注册表与色彩红线常量）
  - `games/beads/src/config/tuning/menu-shop-cat.ts`（`VFX_THEME_PRICES_COINS` 定价表与折扣券）
  - `games/beads/src/view/play-page.ts`（局内各渲染层 `theme` 分发入口）
  - `games/beads/src/view/play-page/draw-tray.ts`（底槽托盘渲染）
  - `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`（落子冲击环/星屑、烫熨拍 4、色波齐备爆发）
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`（连击星芒、盘缘光晕、扫光、飞行珠、加时飞钟）
  - `games/beads/src/view/play-page/draw-powerup-band.ts`（`drawSweep` 道具横扫光带）
  - `games/beads/src/view/scene-vfx/finale-and-confetti.ts`（`drawFinaleFireworks` 通关礼花与彩带）
  - `games/beads/src/view/skins-content/theme-cards.ts` & `confirm-page.ts`（装扮馆卡片与确认页）
  - `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（光效购买与穿戴协调）
  - `games/beads/tests/vfx-theme-and-tray-skins.test.ts`（S1–S7 静态与运行时门禁）

---

## 1. 背景与现状诊断

装扮馆光效（`vfx-tray`）当前已完成基础数据通路（存档 `SAVE_VERSION = 7` / `META_SAVE_VERSION = 3`、云端 CRDT 合并、装扮馆分页与购买穿戴），但实机体验存在**「换了光效几乎感觉不到差异」**的核心短板：

1. **高频落子反馈过弱且形态单一**：玩家每局放置数十至上百颗豆子，但 `drawImpactEffects` 仅绘制极细的 2px 圆环与 `0.07 * gridCell` 微小圆点；更严重的是，最贵的「金箔星尘（900 豆）」甚至跳过了落子星屑并把环透明度压到 `0.45`，反而显得比免费版更暗淡。
2. **多处高潮节点未接入主题**：道具横扫光带（`drawSweep`）、加时飞钟（`drawTimeBonusFlies`）、通关礼花彩带（`drawFinaleFireworks`）均写死默认配色；烫熨拍 4 星屑仅对 `gold-stardust` 生效，其余付费主题被忽略。
3. **「暖木原韵（350 豆）」与默认档完全撞色**：其 9 个色值与 `classic` 逐字节一致，在装扮馆中无法肉眼区分，进局后又因退化为纯色矩形而观感不如经典的 9-slice 纹理底槽。
4. **装扮馆表达与反馈缺口**：卡片仅画迷你托盘 + 右上角 1 颗小星，玩家购买前不知道局内究竟会变什么；买断/穿戴缺少音效与成功 Toast；页签与弹窗文案在「光效 / 光效托盘 / 该光效托盘」间不统一；`VfxTheme.ink` 与 `theme.stardustFlashMaxMs` 为未消费死字段。

---

## 2. 总体架构设计（一次定型，一期→二期零破坏）

### 2.1 五通道 `VfxTheme` 契约

在保持所有既有字段向后兼容、不改动存档版本号的前提下，将 `VfxTheme` 升级为 **5 通道描述契约**。二期能力通过可选字段平滑挂载，一期未启用字段不产生任何渲染开销：

```ts
export type VfxImpactStyle =
    | 'classic'       // 经典原木：原版细环 + 4 粒圆点星屑（走既有分支，零漂移）
    | 'amber-bloom'   // 暖木原韵：双层暖琥珀柔光晕 + 暖金微屑
    | 'sakura-petal'  // 晴窗樱落：柔粉扩散环 + 3–4 枚带旋转倾角的椭圆花瓣飘散
    | 'water-ripple'  // 青瓷水韵：错拍双圈扩散水波环（外细内柔）+ 轻水光点
    | 'gold-glint';   // 金箔星尘：流光环 + 旋转四角星芒 + 亮金星屑

export interface VfxTrayVisualSpec {
    /** 二期预留：专属 9-slice 外框纹理键；缺省时一期自动走程序化立体多层框。 */
    readonly outerTextureKey?: string;
    /** 二期预留：专属 9-slice 内槽纹理键；缺省时一期自动走哑光内槽 + 内阴影。 */
    readonly innerTextureKey?: string;
}

export interface VfxColorWaveBurstSpec {
    /** 单色齐备爆发闪耀窗时长（ms）；0 表示不触发专属爆发。 */
    readonly maxMs: number;
    /** 爆发星芒数量（确定性黄金角分布）。 */
    readonly starCount: number;
}

export interface VfxFlightTrailSpec {
    /** 二期预留：飞行珠轻尾迹形态（一期不启用，置 undefined）。 */
    readonly style: 'none' | 'warm-glow' | 'petal-drift' | 'water-drop' | 'gold-dust';
    /** 二期预留：单颗飞行珠最大尾迹粒子数（硬上限 ≤ 3）。 */
    readonly maxParticles: number;
}

export interface VfxAudioAccentSpec {
    /** 二期预留：落子/连击叠加主题音色键（一期不启用，置 undefined）。 */
    readonly impactOverlayKey?: string;
    readonly comboOverlayKey?: string;
}
```

在 `VfxTheme` 上新增以下只读字段（保留原 9 个色值字段及 `isClassic` / `stardustFlashOnly` / `stardustFlashMaxMs`）：
- `readonly tagline: string`：装扮馆确认页一行生效摘要（≤ 18 字）。
- `readonly impactStyle: VfxImpactStyle`：落子冲击图形形态。
- `readonly colorWaveBurst: VfxColorWaveBurstSpec`：替代硬编码 `gold-stardust` 特例，允许所有主题按需配置单色齐备反馈。
- `readonly finaleTintRatio: number`：通关礼花/彩带混入主题主副色的比例（`0` = 原版，`0.55–0.7` = 主题主导并保留庆典层次）。
- `readonly trayVisual?: VfxTrayVisualSpec`（二期挂载）
- `readonly flightTrail?: VfxFlightTrailSpec`（二期挂载）
- `readonly audioAccent?: VfxAudioAccentSpec`（二期挂载）

### 2.2 架构红线与门禁（两期通用）

| 门禁编号 | 约束内容 | 验证方式 |
| --- | --- | --- |
| **S1 色彩无障碍** | `trayInnerWell` 满足 `S_hsv ≤ 0.12`；`vfxAccent` 满足 `S_hsv ≤ 0.60`；`CR(ink, trayInnerWell) ≥ 4.5:1` | `tests/vfx-theme-and-tray-skins.test.ts` 自动计算校验 |
| **S2 经典零漂移** | `classic` 及未知/空 `vfxThemeId` 100% 走原始代码路径，渲染指令流逐字节一致 | S2 逐字节快照比对 |
| **S4 盘缘优先级** | 紧急红框（U1）与青瓷冻框（M2）永远覆盖主题盘缘光晕，仅保留主题连击星芒 | S4 优先级单测 |
| **L3/L4 纯净度** | `view/` 与 `game/` 零裸 hex（白名单仅限 `config/vfx-themes.ts` 等 3 处）；零 `Math.random()`；零 `import 'cc'` | 静态扫描门禁 |
| **性能与可访问性** | 渲染热路径零临时数组/对象分配（复用模块级 scratch）；`reduceMotion === true` 时降级为静态轻光环，不输出高频旋转/散射颗粒 | 静态/单测 + 实机检查 |
| **存档兼容** | 保持 `SAVE_VERSION = 7`、`META_SAVE_VERSION = 3`，不新增迁移成本 | S7 存档/云同步单测 |

---

## 3. 五套主题的差异化视觉语义与两期对比

### 3.1 主题色板修正（「暖木原韵」去撞色）

其余 4 套沿用现网通过 S1 检测的色板；**仅修正「暖木原韵（`warm-wood-origin`）」**，调整为温润蜜糖琥珀木调（与经典原木 `#9C612B` / `#E6C06A` 和金箔星尘 `#8E6B32` / `#EBC66C` 拉开色相与明度）：

- `trayOuterFrame`: `#A85A34` / `trayOuterBorder`: `#6E341A` / `trayOuterHighlight`: `#D68E64`
- `trayInnerWell`: `#F4EAE1`（`S_hsv = 0.078 ≤ 0.12`）
- `traySlotRing`: `#522714` / `ink`: `#4E2312`（`CR ≈ 11.7:1 ≥ 4.5:1`）
- `vfxAccent`: `#E8A068`（`S_hsv = 0.552 ≤ 0.60`）
- `vfxGlow`: `#F5C49B` / `vfxSecondary`: `#DB9560`（`S_hsv = 0.562`）

### 3.2 一期 vs 二期体感清单

| 主题与价格 | `impactStyle` | 确认页生效文案（`tagline`） | 一期实装效果（0 新图） | 二期升级效果 |
| --- | --- | --- | --- | --- |
| **经典原木**（免费） | `classic` | 经典木纹底槽与原版光效 | 100% 原始 9-slice 底槽与默认圆环/星屑 | 保持基准不变 |
| **暖木原韵**（350 豆） | `amber-bloom` | 琥珀底槽 · 暖金双晕落子与琥珀礼花 | 蜜糖琥珀立体底槽；落子双层暖金柔光晕；连击/飞钟/道具扫光/烫熨/通关礼花染琥珀金 | 琥珀木纹 9-slice 底槽 + 暖光微尾迹 |
| **晴窗樱落**（500 豆） | `sakura-petal` | 樱木底槽 · 落子樱瓣飘散与樱粉礼花 | 樱粉立体底槽；落子炸开 3–4 枚带旋转倾角椭圆花瓣；全链路高潮染樱粉色系 | 樱木 9-slice 底槽 + 飞行飘瓣尾迹 + 风铃轻叠音 |
| **青瓷水韵**（700 豆） | `water-ripple` | 青瓷底槽 · 落子双圈涟漪与碧波扫光 | 青瓷立体底槽；落子错拍双圈扩散水波环；道具扫光与礼花呈青碧水波色 | 青瓷冰裂纹 9-slice + 水珠飞溅微粒 + 水滴清响 |
| **金箔星尘**（900 豆） | `gold-glint` | 鎏金底槽 · 四角星芒落子与齐备星尘 | 鎏金立体底槽；落子旋转四角星芒 + 恢复星屑；单色齐备触发 300ms 鎏金 6 星爆发；全链路金箔高光 | 鎏金雕花 9-slice + 飞行金粉轨迹 + 金属清响 |

---

## 4. 一期详细任务规划（初级功能 · 真切可感）

一期以**「不新增任何图片/音频资产、每步落子立竿见影、测试全绿」**为目标，共拆分为 **6 个开发任务 + 1 个顺带修复任务**，按依赖顺序推进：

### Task 1：升级 `VfxTheme` 数据契约与修正「暖木原韵」色板
- **目标文件**：`games/beads/src/config/vfx-themes.ts`
- **具体改动**：
  - 新增 `VfxImpactStyle`、`VfxColorWaveBurstSpec`、`VfxTrayVisualSpec`、`VfxFlightTrailSpec`、`VfxAudioAccentSpec` 类型定义；
  - 在 `VfxTheme` 增加 `tagline`、`impactStyle`、`colorWaveBurst`、`finaleTintRatio` 及二期预留可选字段；
  - 将 `WARM_WOOD_ORIGIN_VFX_THEME` 更新为上述验证通过的暖琥珀色板；
  - 保持 `DEFAULT_VFX_THEME_ID`、`REGISTRY` 顺序与导出函数签名不变。
- **验收**：`typecheck` 通过，S1 色彩/对比度门禁全部通过，5 套主题色板两两可肉眼区分。

### Task 2：落子冲击形态差异化与烫熨拍 4 全面接通
- **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
- **具体改动**：
  - `drawImpactEffects` 按 `theme.impactStyle` 分发绘制：
    - `classic`：100% 走原路径（零漂移）；
    - `amber-bloom`：内外双层暖金柔光环（略宽柔边）+ 4 粒暖琥珀微屑；
    - `sakura-petal`：柔粉细环 + 4 枚确定性黄金角外飞、带倾角旋转的椭圆樱瓣（用 `drawEllipse` / 旋转胶囊，不引入贴图）；
    - `water-ripple`：错拍双圈扩散涟漪（外圈细锐、内圈延时 0.18 拍柔化扩散）+ 3 粒轻水光点；
    - `gold-glint`：流光环 + 中心/外圈旋转四角星芒（用 2 条正交菱形/星芒指令合成）+ **恢复星屑**（取消此前对 `gold-stardust` 的星屑跳过与 0.45 过度压暗）；
  - 单色齐备爆发改读 `theme.colorWaveBurst.maxMs` 与 `starCount`（消除死字段 `stardustFlashMaxMs`），仍严格满足 `> 300ms` 立即 0 命令门禁；
  - 烫熨拍 4 星屑（`ironStage === 4`）对所有 `!theme.isClassic` 主题生效，统一取 `theme.vfxAccent` / `theme.vfxGlow`；
  - `reduceMotion === true` 时统一退化为单层轻柔和光环，不输出散射与旋转微粒。
- **验收**：每套主题在任意一次正确落子时都有肉眼清晰的形态差异；`classic` 指令流逐字节不变；无热路径对象分配。

### Task 3：打通局内剩余 3 处高潮链路 + 增强程序化托盘立体感
- **目标文件**：
  - `games/beads/src/view/play-page.ts`
  - `games/beads/src/view/play-page/draw-powerup-band.ts`
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`
  - `games/beads/src/view/scene-vfx/finale-and-confetti.ts`
  - `games/beads/src/view/play-page/draw-tray.ts`
- **具体改动**：
  - `play-page.ts` 将已解析的 `vfxTheme` 透传给 `drawSweep`、`drawTimeBonusFlies`、`drawFinaleFireworks`；
  - `drawSweep` 在 `!theme.isClassic` 时以 `theme.vfxAccent` / `theme.vfxGlow` 渲染道具横扫光带；
  - `drawTimeBonusFlies` 在 `!theme.isClassic` 时以 `theme.vfxAccent` 渲染加时飞字与星光点；
  - `drawFinaleFireworks` 使用模块级预分配颜色缓冲（零分配），按 `theme.finaleTintRatio` 将主题主色/光晕/副色混入礼花与彩带主色池（`classic` 保持原数组引用不变）；
  - `drawTray` 为非经典程序化底槽补强顶部内凹阴影边、底部柔反光条与略清晰的槽位环（提升立体感，同时保持低饱和不抢豆面）。
- **验收**：使用道具、连击加时、关卡胜利时均可见对应主题光效色调；帧耗与分配无退化。

### Task 4：装扮馆预览徽标、确认页说明、文案统一与购买反馈
- **目标文件**：
  - `games/beads/src/view/skins-content/theme-cards.ts`
  - `games/beads/src/view/skins-content/confirm-page.ts`
  - `games/beads/src/view/skins-content.ts`
  - `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- **具体改动**：
  - `drawVfxThemeTrayRaw` 在迷你底槽右上角按 `theme.impactStyle` 绘制专属光效徽标（双暖晕 / 樱花瓣 / 双水波 / 四角星芒），让玩家在卡片上就能直观分辨 4 套主题特色；
  - `confirm-page.ts` 在光效确认页展示 `theme.tagline` 一行生效说明，并统一所有入口文案为「光效」（页签与弹窗一致）；
  - `meta-action-coordinator.ts` 补齐 `vfx-tray` 购买成功（播放解锁音效 + Toast「已解锁并穿戴：XX」）与切换穿戴（播放切换音效 + Toast「已切换：XX」）反馈。
- **验收**：装扮馆卡片、确认页文案、购买/切换反馈闭环完整。

### Task 5：顺带排查并修复「豆子不够时点击确认购买无反应」的 Toast 显示问题
- **目标文件**：`games/beads/src/view/toast-view.ts`、`games/beads/src/ui/ui-root.ts`、`games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- **具体改动**：核查弹窗打开状态下 Toast 容器的层级、显隐与屏幕坐标，确保点击确认购买但豆子不足时，「豆子不足，还差 X 豆」的 warning Toast 清晰浮现于确认弹窗之上且不吞掉交互。
- **验收**：余额不足点击确认购买，弹窗上方明确弹出提示条。

### Task 6：同步镜像、补齐测试门禁与回归验证
- **目标文件**：`games/beads/tests/vfx-theme-and-tray-skins.test.ts` + Cocos 同步镜像
- **具体改动**：
  - 更新/新增测试用例：校验 5 套主题色板互不重复、S1 饱和度/对比度、S2 经典零漂移、4 套非经典 `impactStyle` 落子指令形态差异、烫熨/道具扫光/飞钟/通关礼花接通、静态零裸 hex 与零 `Math.random`；
  - 执行 `node tools/scripts/sync-framework-to-cocos.mjs` 同步至 `games/beads/cocos/assets/scripts/game/` 并跑 `--check`；
  - 运行 `typecheck` 及相关 vitest 用例集确认全绿。

---

## 5. 二期储备规划（完备体验，待一期上线验证后启动）

1. **确认页动态试看盒**：在确认页中央嵌入微型实时预览（自动节拍或点击触发落子冲击 + 连击星芒），所见即所得。
2. **飞行珠轻尾迹**：接入 `VfxTheme.flightTrail`，每颗飞行珠复用 ≤ 3 枚确定性粒子，严格控制微信小游戏 DrawCall 与帧时。
3. **专属 9-slice 底槽贴图**：产出樱木、青瓷、鎏金、琥珀 4 套手绘底槽贴图，通过 `trayVisual.outerTextureKey / innerTextureKey` 零代码改造替换程序化底槽。
4. **听觉与收集体系联动**：接入 `audioAccent` 轻叠音（风铃/水滴/金箔清响）；在印章系统中新增光效收集成就；提供激励视频「试用 1 局」拉动转化。
