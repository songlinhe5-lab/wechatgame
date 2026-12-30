# Feature Spec: beads-table-mat-phase1-abc-comparison

- **Feature**：`beads-table-mat-phase1-abc-comparison`
- **Planned Task ID**：`WXG-T-1465`（待启动执行时正式领号登记 `TASKS.md`）
- **Target**：`beads`（`games/beads/` + 最小框架 `BlitCommand.back` 扩展）
- **Base Commit**：`68378b26e`（`WXG-T-1464`）
- **Orchestration Mode**：`跨域轻协同`（美术切图资产 + 框架 `BlitCommand.back` 最小通道 + `games/beads` 表现层与设置项；零玩法数值、零存档版本升级）
- **设计真源**：
  - `games/beads/design/proposals/2026-12-27-table-mat-upgrade-design.md`（v1.2）
  - `games/beads/design/art/proposals/table-mat-20261228/README.md`
  - `games/beads/design/art/proposals/table-mat-20261228/p1-light-{cool-violet,sakura-linen,celadon-cloth}-3options.jpg`

---

## 1. 背景与目标

对照 2026-12-28 最新设计拍板：
1. **默认款 `warm-paper` 保持纯色背景**：一期不做额外纹理、框架或角饰设计，保证默认金样（`ui-golden`）逐字节零漂移。
2. **一期 3 款付费垫采用「轻盈两层无框」结构**：取消第二层框架绘制（留作二期高定款拉开视觉层级），仅由 **第一层 · 轻盈无缝纹理通铺** + **第二层 · 淡雅 2D 水彩边角贴花** 组成；HUD 严格保持原样式仅改色。
3. **A/B/C 三套方向全量实现供真机对比**：将 3 款付费垫的 A/B/C 共 9 套方案全部接入工程，并在设置弹窗新增 **「台面垫方案（A / B / C）」** 循环切换按钮（沿 `cycle-cat-style` 先例），真机切换后下一帧实时生效，待真机目检终选后在收尾单中裁剪落选切图。

---

## 2. 9 套方案资产与切图矩阵

### 2.1 三主题 × 三方案清单

| 主题 ID | 方案 A (`'a'`) | 方案 B (`'b'`) | 方案 C (`'c'`) |
|---|---|---|---|
| `cool-violet`（冷紫灰） | **淡影薰衣草**：绒纸底纹 + 对角水彩薰衣草枝 | **星月微光**：细麻紫雾 + 对角新月、微光星芒与柔雾 | **紫罗兰淡彩**：棉纸淡紫 + 对角水彩紫罗兰与落瓣 |
| `sakura-linen`（浅樱亚麻） | **疏枝落樱**：平纹亚麻 + 右上樱枝、左下飘瓣 | **樱花印染角纹**：奶粉棉麻 + 对角日式布艺樱花簇 | **柔光樱瓣雨**：和纸纤维底 + 角落飘散落瓣与柔粉光晕 |
| `celadon-cloth`（青瓷素布） | **淡墨青竹**：天青细麻 + 对角水彩清竹叶与淡雾 | **冰裂浅梅**：粉青素布 + 极细冰裂釉丝与素梅枝 | **青莲淡云**：豆青平纹布 + 对角水彩流云与小青莲苞 |

### 2.2 切图规格与包体预算（严守 4096 KB 主包红线）
- **第一层 · 无缝平铺底纹（Seamless Tile）**：
  - 规格：`128×128` 灰度/微色偏无缝平铺 PNG（或 3 主题共享 3 张主材质：绒纸 / 平纹亚麻 / 细麻素布，必要时按方案微调叠加 alpha），单张目标 `≤ 8 KB`，9 张封顶 `≤ 72 KB`（共享 3 张仅 `≤ 24 KB`）。
  - 存放目录：`games/beads/cocos/assets/resources/textures/table-mats/tiles/`（同时供 Harness 静态资源路径直读）。
- **第二层 · 透明边角水彩贴花（Corner Decals）**：
  - 规格：每套 2 张对角透明底 PNG（`tl/br` 或 `tr/bl`，`256×256` RGBA，经 `pngquant` 无损/轻损压制，单张 `≤ 12 KB`），9 套 × 2 张 = 18 张，总包体预算严格控制在 **`≤ 220 KB`**（主包当前余量 ~574 KB，且终选裁剪 2/3 后最终线上仅占 `≤ 75 KB`）。
  - 存放目录：`games/beads/cocos/assets/resources/textures/table-mats/corners/`。
- **L1 硬约束**：所有新 PNG 放入 `cocos/assets/resources/textures/table-mats/` 后，必须由 **Cocos Creator 编辑器打开自动生成 `.meta`**，严禁手写或伪造 `.meta` 文件。

---

## 3. 核心工程契约

### 3.1 框架最小扩展：`BlitCommand.back?: boolean`（L0 + 渲染后端）
现状 `packages/framework/src/contracts/render.ts` 的 `BlitCommand` 缺少 `back` 通道，导致所有贴图均绘制在珠面层之上。本次做最小向后兼容扩展：
1. `BlitOptions` 与 `BlitCommand` 新增可选字段 `readonly back?: boolean`（缺省 `undefined/false` 行为逐字节不变）。
2. `RenderModelBuilder.blit(textureId, x, y, w, h, opts)` 透传 `opts?.back`。
3. **Canvas2D / Harness 渲染器**：在背景层（与 `back: true` 矢量图元同阶段、严格位于珠面层之下）先行绘制 `cmd.back === true` 的 `BlitCommand`。
4. **Cocos 渲染器**：`back: true` 的 `BlitCommand` 路由至 `backSpriteLayer`（挂载于 `backGraphics` 之上、珠面盘面节点之下），确保局内台面垫底纹与角饰恒压在拼豆与托盘之下。
5. **平铺绘制策略**：第一层无缝纹理在 `table-mat-surface.ts` 中以固定步长循环发射 `back: true` 的 `blit`（或新增可选 `tileSize`），确保 Canvas2D 与 Cocos 双端渲染结果 100% 一致、零 Shader 兼容风险。

### 3.2 设置弹窗 A/B/C 实时切换开关（沿 `cycle-cat-style` 先例）
1. **类型与存档契约（免升版本号）**：
   - 新增 `export type TableMatVariant = 'a' | 'b' | 'c'`，`export const DEFAULT_MAT_VARIANT: TableMatVariant = 'a'`。
   - `BeadsSettings` 新增可选字段 `readonly matVariant?: TableMatVariant`；`normalizeSettings` 缺失或非法值默认归一化为 `'a'`，旧存档零破坏。
2. **设置动作与 UI 排布**：
   - `SettingsAction` / `PausePanelAction` 新增 `'cycle-mat-variant'`。
   - `MENU_ORDER` 中置于 `'cycle-cat-style'` 之后（索引 12，初始 `scroll = 0` 时落在视窗之外 ⇒ **现有设置弹窗金样零漂移**）。
   - 文案（`settings-content-text.ts`）：名称 `台面垫款式`，副标题动态显示 `当前：方案 A（淡影薰衣草 / 疏枝落樱 / 淡墨青竹）` 或按当前穿戴主题显示具体方案名（如 `方案 A · 疏枝落樱`）。
   - 切换逻辑（`GameSettings._cycleMatVariant`）：`'a' → 'b' → 'c' → 'a'`，单次调用 `persist()` 恰 1 次，下一帧在局内桌面、装扮馆预览卡、双端分享海报同步生效。

### 3.3 台面垫渲染改造与多屏尺寸适配（`table-mat-surface.ts`）
- **多屏尺寸与异形比例适配硬契约**（覆盖 `16:9` `750×1334`、超长全面屏 `19.5:9 / 20:9` 如 `750×1624`、折叠屏/iPad 宽屏 `4:3 / 3:4` 如 `960×1334`）：
  1. **第一层（无缝纹理通铺）铺满真实可视视口**：铺底矩形必须使用真实全屏可视边界 `[visXMin, visYMin, visW, visH]`（涵盖宽屏左右外扩区与长屏上下延伸区），而非写死 `0..750 × 0..1334`，杜绝宽屏留白边或长屏接缝。
  2. **第二层（对角透明水彩贴花）锚定真实视口外角 + 中心安全区避让**：
     - 贴花定位锚定在真实可视视口的对角（`visXMin / visXMax`, `visYMin / visYMax`），而非固定 750×1334 坐标；
     - 贴花尺寸按短边自适应并设上下限：`cornerSize = clamp(Math.min(visW, visH) * 0.30, 120, 230)`；
     - **盘面/托盘防侵入守卫**：在 `16:9` 与 `4:3` 较紧凑屏幕下，计算顶/底边与 `PUZZLE_BAND` / `TRAY_BAND` 的实际可用留白，必要时自动等比收紧贴花尺寸或适度外推贴花锚点，确保中心核心拼豆盘面与托盘槽位绝对零遮挡。
- **`drawTableMatSurface(..., matVariant: TableMatVariant = 'a')`**：
  - `warm-paper`（`pattern === 'none'`）：`fillBase !== true` 时严格 0 图元；`fillBase === true` 仅填纯色基底。
  - `cool-violet` / `sakura-linen` / `celadon-cloth`：
    - 移除旧版矢量外框线、虚线框、准星、回纹（取消第二层框架）；
    - **第一层**：若无缝底纹贴图已就绪（`matBitmapReady(tileTexId)`），以低透明度（`alpha ∈ [0.18, 0.35]`）按固定步长平铺铺满真实可视区（`back: true`）；贴图未就绪（单测/无图环境）静默降级为纯色静底；
    - **第二层**：若对角贴花已就绪，按上述多屏自适应尺寸与安全区守卫绘制对角 2 枚透明贴花（`back: true`，`alpha ∈ [0.45, 0.68]`）。
- **商店预览卡（`drawTableMatPreviewSwatch`）与双端海报（`drawTableMatPosterMat`）**：
  - 透传 `matVariant`，同步呈现对应 A/B/C 方案的纹理与角饰，保持三面同源。
  - `drawTableMatPreviewSwatch` 继续保持零 `clip`/`unclip`（S6 仅限制不引入嵌套裁切，贴图若需走 `blit` 须同步更新 S6 断言口径或保留无图降级腿）。

---

## 4. 文件变更预估白名单

### 框架层（最小扩展）
- `packages/framework/src/contracts/render.ts`
- `packages/framework/src/render/render-model-builder.ts`
- `packages/framework/src/render/canvas2d-renderer.ts`
- `games/beads/cocos/assets/scripts/render/CocosRenderHost.ts`（或对应 Cocos Blit 渲染承载件）

### 业务与视图层（`games/beads/src/` + Cocos 自动镜像）
- `games/beads/src/config/skins/mat-variants.ts`（**新增**：A/B/C 9 套方案纹理 ID、中文名称与渲染参数单源表）
- `games/beads/src/game/save-schema.ts`（`BeadsSettings.matVariant` + `normalizeSettings`）
- `games/beads/src/game/beads-game/game-settings.ts`（`cycle-mat-variant` 逻辑与持久化）
- `games/beads/src/systems/pause-panel.ts`（动作类型联合）
- `games/beads/src/view/settings-content.ts` & `settings-content-text.ts`（设置列表新增「台面垫款式」行）
- `games/beads/src/view/table-mat-surface.ts`（两层无框渲染 + `matVariant` 分发 + 无图降级）
- `games/beads/src/view/play-page.ts`、`poster-view.ts`、`skins-content/theme-cards.ts`（透传 `matVariant`）

### 资产与测试
- `games/beads/cocos/assets/resources/textures/table-mats/{tiles,corners}/*.png`（+ Cocos 编辑器签发 `.meta`）
- `games/beads/tests/table-mat-abc-variants.test.ts`（**新增**，≤ 350L）

---

## 5. 验收场景（WHEN / THEN）

1. **S1 · 默认暖纸纯净无漂移**：`WHEN` 穿戴 `warm-paper` 且任意切换 `matVariant = 'a' | 'b' | 'c'`，`THEN` 对局桌面与海报均零新增纹理/角饰图元，`ui-golden` 零漂移。
2. **S2 · 设置页 A/B/C 循环切换与持久化**：`WHEN` 在设置弹窗点击「台面垫款式」，`THEN` 按 `'a' → 'b' → 'c' → 'a'` 循环、单次写档恰 1 次、读档恢复正确；初始 `scroll = 0` 设置弹窗金样零漂移。
3. **S3 · 两层无框渲染与层级正确**：`WHEN` 穿戴 `cool-violet` / `sakura-linen` / `celadon-cloth` 进入对局，`THEN` 渲染流中不含任何第二层边框矩形，底纹与角饰 `BlitCommand` 均携带 `back: true` 且位于珠面渲染之前，中心盘面与托盘区无遮挡。
4. **S4 · 无图安全降级**：`WHEN` 在单测或位图未就绪环境下渲染任意 A/B/C 方案，`THEN` 安全降级为纯色静底、零异常、零 NaN 坐标。
5. **S5 · 包体与门禁红线**：`WHEN` 接入 9 套临时比选切图后构建检验，`THEN` 微信小游戏主包仍严格 `< 4096 KB`，且 `typecheck`、`check:es5spread`、`framework:sync:check`、`check:tasks` 全绿。
