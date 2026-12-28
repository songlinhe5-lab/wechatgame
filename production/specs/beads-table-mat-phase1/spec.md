# WXG-T-1453 · 台面垫一期可感升级与海报双端差异化（规格说明书）

- **Task ID**：`WXG-T-1453`
- **Feature**：`beads-table-mat-phase1`
- **Target**：`beads`（`games/beads/`）
- **Base Commit**：`cc57dff71f3ab064ea43f3fa1bf9466b88b2e6d2`
- **Orchestration Mode**：`轻量单域`
- **设计真源**：`games/beads/design/proposals/2026-12-27-table-mat-upgrade-design.md`（v1.1，已获用户拍板确认）

---

## 上下文读取预算声明（执行端 / 盲审端）

> 遵循 `wxgame-handoff-plan` 与 `WXG-T-1400` 纪律：本单所有直读文件总计 **~1,550 行 / ~18k tokens（远低于 60k 上限）**；`wood-controls.ts`（934L）与 `poster-view.ts`（685L）仅需局部读取相关函数段，无需通读全件。

| 文件 | 预估行数 | 预估 Token | 读取目的 |
| --- | ---: | ---: | --- |
| `production/specs/beads-table-mat-phase1/{spec,tasks,checklist}.md` | ~380L | ~5.5k | 唯一施工契约与验收门禁 |
| `games/beads/src/config/skins/{registry,warm-paper,cool-violet}.ts` | 264L | ~3.2k | `BeadsSkin` 扩展与一期 4 款 / 二期 3 款爷爷条款 |
| `games/beads/src/view/wood-controls.ts`（仅 L768–934） | 167L | ~2.0k | 抽离 `drawTableMatSurface` 至独立模块并保留重导出 |
| `games/beads/src/view/poster-view.ts`（仅 L1–45, L160–200, L320–360） | ~125L | ~1.8k | 5:4 分享卡与竖版预览弹窗双端画芯同步 + 印章接入 |
| `games/beads/src/view/skins-content/confirm-page.ts`（仅 L160–265） | ~105L | ~1.5k | 确认页 `matSkin.tagline` 氛围短句展示 |
| `games/beads/tests/table-mats.test.ts` | 500L | ~4.2k | 随迁 4 款注册表断言与爷爷条款断言 |

---

## §1 背景与目标

现役《千面拼豆》台面垫系统虽已有 `drawTableMatSurface` 铺底，但存在四大问题：
1. 商店一次铺开 7 款、全部无加成且缺乏层次，一期应聚焦 **「1 默认 + 3 轻量付费（无加成）」**，单页 2×2 清爽呈现；其余 3 款（`walnut-light` / `winter-fleece` / `gingham-linen`）保留在注册表 `BY_ID` 供历史/开发存档爷爷条款兼容，暂不上架一期商店（留待二期高定微加成）。
2. 盘面底纹视觉识别度偏弱，需在 **严守静底红线（中央 `PUZZLE_BAND` 零干扰、HSV `S ≤ 0.12 && V ≥ 0.78`、外缘 ≤10%、alpha 0.10–0.24）** 前提下，为 3 款一期付费垫增加程序化四角/边缘轻装饰（默认暖纸保持零新增图元、金样零漂移）。
3. **海报双端不一致（P0 缺陷）**：`poster-view.ts` 中 5:4 分享卡 `buildPosterRenderModel` 已联动 `skinId` 画芯，但竖版预览弹窗 `drawPosterPreviewPage`（`272×272` `galleryFrameCard`）漏绘台面垫画芯，导致“预览与实际分享不一致”。一期须修复双端同步，并在两端的画芯左下角（对称避让右下角火漆章 `memorialSeal`）渲染每款付费垫专属 4 字印章 `posterStamp`。
4. 装扮馆二次确认页 `confirm-page.ts` 仅展示 `vfxTheme.tagline`，台面垫缺少氛围短句。一期为 `BeadsSkin` 补充纯表现字段 `tagline` / `posterStamp` 并在确认页展示。

---

## §2 架构与棘轮防御决策

1. **抽离 `view/table-mat-surface.ts`（≤320L）防 `wood-controls.ts` 棘轮违例**：
   - `wood-controls.ts` 当前 934L（`arch-baseline.json` 基线 644L）。将 `drawTableMatSurface` 整段（~160L）迁入新建模块 `games/beads/src/view/table-mat-surface.ts`，并在 `wood-controls.ts` 保留 `export { drawTableMatSurface } from './table-mat-surface.js';` 单行重导出。
   - 效果：`wood-controls.ts` **净减 ~155 行**，所有既有调用方零导入变更；`table-mat-surface.ts` 同时承载海报画芯与印章辅助函数 `drawTableMatPosterMat` / `drawTableMatPosterStamp`，使 `poster-view.ts`（685L）**净减 ~5 行**，绝不触碰任何文件行数棘轮。
2. **注册表双视图隔离（零触碰并发脏文件 `skins-geometry.ts` 与超基线文件 `meta-action-coordinator.ts`）**：
   - `config/skins/registry.ts` 中 `REGISTRY`（`registeredSkins()` / `registeredSkinIds()`）收敛为 **一期 4 款**；`ALL_SKINS`（导出只读 `allKnownSkins()` 供单测/HSV 门禁使用）保留全部 7 款并构建 `BY_ID`。
   - 效果：`skins-geometry.ts`（并发脏文件，禁碰）、`meta-action-coordinator.ts`（701L，禁碰）、`theme-cards.ts` 全部自动呈现 4 卡单页（无分页器），而 `skinById(id)` / `skinLabel(id)` 对 3 款二期预留垫保持 100% 爷爷条款兼容。

---

## §3 精确契约（TypeScript / 视觉 / 渲染）

### §3.1 `BeadsSkin` 与一期 4 款 / 二期 3 款数据契约

文件：`games/beads/src/config/skins/registry.ts`、`warm-paper.ts`、`cool-violet.ts`

```ts
export interface BeadsSkin {
    readonly id: string;
    readonly label: string;
    readonly pattern: TableMatPattern;
    /** `[WXG-T-1453]` 台面垫氛围短句（10–14 字，确认页展示，纯表现字段）。 */
    readonly tagline: string;
    /** `[WXG-T-1453]` 海报画芯专属印章短语（4 字；默认暖纸为 `''` 零绘制）。 */
    readonly posterStamp: string;
    readonly tokens: BeadsPalette;
}
```

- **禁止预留任何二期加成字段**（与 `registry.ts` 既定“未开放字段不得预留”纪律一致）。
- **一期活跃注册池 `REGISTRY`（`registeredSkins()` 返回，长度恒为 4，顺序冻结）**：

| 序号 | `id` | `label` | `pattern` | `tagline` | `posterStamp` | 价目（只读复用 `SKIN_PRICES_COINS`，本单不改） |
| ---: | --- | --- | --- | --- | --- | ---: |
| 0 | `warm-paper` | `暖纸拼豆台` | `'none'` | `午后暖纸素面，回归手作本味` | `''` | 0（默认） |
| 1 | `cool-violet` | `冷紫灰` | `'studio-grid'` | `静谧灰紫网格，专注每一颗落点` | `'静心手作'` | 150 豆 |
| 2 | `sakura-linen` | `浅樱亚麻` | `'sakura-linen'` | `窗边微风落樱，轻盈柔和桌面` | `'樱窗小记'` | 250 豆 |
| 3 | `celadon-cloth` | `青瓷素布` | `'celadon-weave'` | `温润青瓷布纹，清雅安神一局` | `'青瓷雅集'` | 350 豆 |

- **二期预留池（留在 `ALL_SKINS` / `BY_ID`，不进入 `REGISTRY`）**：
  - `walnut-light`：`tagline: '温润胡桃浅木，经典工坊质感'`，`posterStamp: '木艺珍藏'`
  - `winter-fleece`：`tagline: '冬夜暖绒柔灰，静谧手作时光'`，`posterStamp: '冬夜暖作'`
  - `gingham-linen`：`tagline: '素雅格纹棉麻，清新田园桌布'`，`posterStamp: '格纹手作'`
- 新增导出 `export function allKnownSkins(): readonly BeadsSkin[]` 返回冻结的 7 款 `ALL_SKINS`（供 HSV 静态门禁与爷爷条款测试使用）。
- **HSV 红线冻结**：全部 7 款（含 `cool-violet` 与一期/二期款）的 9 枚 `SKIN_SURFACE_TOKEN_KEYS` 继续满足 `S_hsv <= 0.12 && V >= 0.78`，本单不修改任何既有色值。

### §3.2 `view/table-mat-surface.ts` 程序化边缘轻装饰与海报辅助契约

新建文件：`games/beads/src/view/table-mat-surface.ts`（≤320L，零裸 hex、零 `Math.random()`、零 `import 'cc'`、零热路径临时对象/数组分配、仅用 `RenderModel` 12 条冻结命令）

1. **`drawTableMatSurface(builder, skin, x, y, w, h, back = false, fillBase = false, scale = 1, radius?: number): void`**
   - 签名与既有 `wood-controls.ts` **逐字一致**。
   - `warm-paper`（`pattern === 'none'`）：`fillBase !== true` 时立即返回（**0 新增图元，金样零漂移**）。
   - **边缘轻装饰安全区红线**：所有新增装饰图元严格落在 `[x, x + w]` × `[y, y + h]` 的 **外缘 ≤10% 边距内**，绝不侵入中央拼豆盘面区；装饰色值一律由 `withAlpha(t.slotDashed | t.slotBorder | t.panelBorder, alpha)` 派生，`alpha ∈ [0.10, 0.24]`（主线/框线保留原清晰度，新增轻装饰压在低透明区间）；所有几何尺寸随 `s = Math.max(0.1, scale)` 缩放，并设最小尺寸守卫（如 `w >= 64 * s && h >= 64 * s`）防止极小缩略图挤叠。
   - 三款一期付费垫差异化边缘轻装饰（均透传 `back`）：
     - `'studio-grid'`（冷紫灰）：保留网格与内框线；四角新增 **L 型裁切准星短臂**（每角 2 条 `line`，臂长 `min(18 * s, min(w, h) * 0.08)`）+ 左右外缘 **细刻度标尺短线**（每侧 3–5 条极短水平 `line`，长度 `min(8 * s, w * 0.03)`，避开四角准星，alpha `0.22`）。
     - `'sakura-linen'`（浅樱亚麻）：保留亚麻经纬与外框线；新增 **内缩第二道极细双边线**（与外框间距 `6 * s`，alpha `0.22`）+ **左上角与右下角极简 4 瓣几何小樱花**（每朵 = 4 个偏移小 `circle` 花瓣 + 1 个中心花蕊小 `circle`，半径 `3.2 * s` / `1.4 * s`，alpha `0.20`，完全零分配）。
     - `'celadon-weave'`（青瓷素布）：保留青瓷织带与外素框线；四角新增 **极简中式直角回纹（单折内勾角线）**（每角 4 条正交 `line`，整体占角边 ≤ `min(22 * s, min(w, h) * 0.09)`，alpha `0.24`）。
   - `'walnut-plank'` / `'winter-fleece'` / `'gingham'`：保持既有程序化底纹实现原样迁入（保障爷爷条款存档兼容）。
2. **`drawTableMatPosterMat(builder, skin, x, y, w, h, scale, radius?): void`**
   - 若 `skin === undefined || skin.pattern === 'none'`，直接返回（默认暖纸海报零变更、金样零漂移）。
   - 否则：`builder.clip(x, y, w, h)` → `drawTableMatSurface(builder, skin, x, y, w, h, false, true, scale, radius)` → `builder.unclip()` → 若 `skin.posterStamp !== ''`，调用 `drawTableMatPosterStamp(builder, skin, x, y, w, h, scale)`。
3. **`drawTableMatPosterStamp(builder, skin, x, y, w, h, scale): void`**
   - 若 `skin.posterStamp === ''` 或 `w < 120 || h < 120`，直接返回。
   - **定位防重叠（Cocos y-up）**：锚定在画芯 **左下角**（`sx = x + pad`, `sy = y + pad`，`pad = Math.max(6, Math.round(10 * scale))`），与右下角猫爪火漆章 `memorialSeal`（`af.x + af.w - 46` / `fx + frameSize - 38`）对称错开、绝不压豆画也绝不撞火漆章。
   - 绘制：轻量圆角印章签（`rect` 填充 `withAlpha(skin.tokens.panel, 0.88)` + 描边 `withAlpha(skin.tokens.slotDashed, 0.78)`，`lineWidth: 1`，`radius: 5`，尺寸随 `scale` 适配如 `stampW = Math.round(Math.max(68, 128 * scale))`、`stampH = Math.round(Math.max(20, 38 * scale))`）+ 居中文字 `skin.posterStamp`（`fill: WOOD_CONTROL_INK.linenText`，字号取 `UI_FONT.cell` 或轻量化无裸色字体；禁裸 hex）。

### §3.3 `view/poster-view.ts` 双端海报同步契约

1. `buildPosterRenderModel`（5:4 分享卡）：将既有 L177–185 内联 `drawTableMatSurface` 块替换为单行 `drawTableMatPosterMat(builder, matSkin, af.x + 14, af.y + 14, Math.max(1, af.w - 28), Math.max(1, af.h - 28), 0.45, 8);`。
2. `drawPosterPreviewPage`（竖版预览弹窗）：在 `galleryFrameCard` 绘制完毕后、`drawBeadFace` 之前，新增：
   ```ts
   const previewMatSkin = skinById(data.skinId ?? DEFAULT_SKIN_ID);
   drawTableMatPosterMat(builder, previewMatSkin, fx + 14, fy + 14, frameSize - 28, frameSize - 28, 0.52, 8);
   ```
   - 保持默认暖纸（`warm-paper` 或缺省 `data.skinId`）在两端均 **零新增图元**。

### §3.4 `view/skins-content/confirm-page.ts` 确认页氛围短句契约

- 在 `drawSkinConfirmContentLeg` 中，紧随 `if (vfxTheme !== null)` 分支增加 `else if (matSkin !== null && matSkin.tagline !== '')` 分支：
  - 锚位：`cx, content.y + h * 0.30`（与 `vfxTheme.tagline` 100% 对齐，位于 `nameY = 0.39` 与 `promptY = 0.21` 之间，零叠字）。
  - 样式：`fill: GOLD_ACCENT`, `font: frameFont(geo, UI_FONT.cell)`, `align: 'center'`, `baseline: 'middle'`, `shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 }`（全走 `frameFont` 遵循 K-186）。

---

## §4 改动文件硬白名单

### 允许修改 / 新增的源码与测试文件
1. `games/beads/src/config/skins/registry.ts`（扩展 `BeadsSkin`、`REGISTRY` 收敛 4 款、`ALL_SKINS`/`allKnownSkins` 保留 7 款供 `BY_ID` 爷爷条款）
2. `games/beads/src/config/skins/warm-paper.ts`（补充 `tagline` / `posterStamp`）
3. `games/beads/src/config/skins/cool-violet.ts`（补充 `tagline` / `posterStamp`）
4. `games/beads/src/view/table-mat-surface.ts`（**新增**，≤320L，台面垫底纹 + 一期 3 款边缘轻装饰 + 海报画芯/印章原语）
5. `games/beads/src/view/wood-controls.ts`（删除已迁出的 `drawTableMatSurface` 实现体，改为 1 行 `export { drawTableMatSurface } from './table-mat-surface.js'`）
6. `games/beads/src/view/poster-view.ts`（5:4 分享卡与竖版预览弹窗双端接入 `drawTableMatPosterMat`）
7. `games/beads/src/view/skins-content/confirm-page.ts`（确认页展示 `matSkin.tagline`）
8. `games/beads/tests/table-mats.test.ts`（随迁 4 款注册表断言与 3 款二期预留爷爷条款断言，保持 ≤520L 或不超原规模）
9. `games/beads/tests/table-mat-phase1-upgrade.test.ts`（**新增**，≤380L，覆盖一期 4 款契约、边缘轻装饰、双端海报同步与印章避让、确认页 `tagline`、金样零漂移与爷爷条款）

### 自动同步的 Cocos 镜像文件（仅由 `node tools/scripts/sync-framework-to-cocos.mjs` 生成，禁手改）
- `games/beads/cocos/assets/scripts/beads/config/skins/{registry,warm-paper,cool-violet}.ts`
- `games/beads/cocos/assets/scripts/beads/view/{table-mat-surface,wood-controls,poster-view}.ts`
- `games/beads/cocos/assets/scripts/beads/view/skins-content/confirm-page.ts`

### ⛔ 并发脏文件隔离声明（K-045 / K-243，严禁触碰或暂存）
当前工作树存在并发珠面改造 WIP 脏文件（含 `config/bead-styles/registry.ts`、`config/tuning/{bead-style,menu-meta,menu-textures,motion-flight}.ts`、`view/skins-geometry.ts`、`view/play-page/draw-tray.ts`、`tests/{bead-style-pool,bead-style-settings,beads-shell,skins-dual-tab}.test.ts` 及其 `cocos/` 镜像）。**本单严禁修改、清理或 `git add` 上述任何文件**；提交前仅精确暂存本单白名单文件。

---

## §5 Out of Scope（本单明确不做）

- ⛔ 不做夜间/暗色模式；不放宽 HSV `S <= 0.12 && V >= 0.78` 红线。
- ⛔ 不做任何多系统联动（不碰咪豆偏好台词、备料单、从容一局、三轴羁绊）。
- ⛔ 不做二期高定款（1,200–2,000 豆）与 4 选 1 零分值微加成（不碰 `FLOW_COMBO_WINDOWS_S`、`FLOW_COMBO_RETRIEVE_EXTEND_RATIO`、同色格微高亮、`OFFSCREEN_ENDGAME_MAX_MISPLACED`）。
- ⛔ 彻底不碰排行榜分数/结算算法/存档版本号（`save-schema.ts` / `meta-save-schema.ts` 零修改）。
- ⛔ 不新增任何 PNG / 音频资产；不手改 `.scene` / `.prefab` / `.meta`；不触碰 `packages/framework/src/**` 与 `systems-index.md §3` 冻结常量。

---

## §6 验收场景（WHEN / THEN）

1. **S1 · 一期 4 款纯净池与爷爷条款**：
   - WHEN 调用 `registeredSkins()` / `registeredSkinIds()` THEN 精确返回 4 款（`warm-paper`, `cool-violet`, `sakura-linen`, `celadon-cloth`），每款携带非空 `tagline`（`warm-paper` 的 `posterStamp === ''`，其余 3 款均为 4 字中文）。
   - WHEN 旧存档持有或穿戴 `walnut-light` / `winter-fleece` / `gingham-linen` 并调用 `skinById(id)` / `skinLabel(id)` THEN 仍返回完整冻结 `BeadsSkin` 与中文名，不静默丢档；且 `allKnownSkins()` 全部 7 款通过 `S_hsv <= 0.12 && V >= 0.78` 门禁。
2. **S2 · 默认暖纸金样零漂移**：
   - WHEN 以 `warm-paper` 调用 `drawTableMatSurface(..., back=true, fillBase=false)`、`buildPosterRenderModel`、`drawPosterPreviewPage` THEN 新增图元数恒为 `0`，不渲染任何 `posterStamp` 印章。
3. **S3 · 三款一期付费垫差异化边缘轻装饰**：
   - WHEN 分别以 `cool-violet` / `sakura-linen` / `celadon-cloth` 调用 `drawTableMatSurface(builder, skin, 0, 0, 750, 1334, true, false, 1)` THEN：
     - 全部图元带 `back: true`；
     - `cool-violet` 含四角 L 型准星与左右外缘刻度短线；`sakura-linen` 含双细边线与左上/右下几何小樱花 `circle`；`celadon-cloth` 含四角回纹正交 `line`；
     - 新增装饰图元严格位于外缘 ≤10% 边距内（中央 80% 区域零新增装饰干扰），且零裸 hex / 零异常。
4. **S4 · 双端海报画芯与专属印章 100% 同步**：
   - WHEN 穿戴 `sakura-linen`（以及 `cool-violet` / `celadon-cloth`）分别渲染 `buildPosterRenderModel`（5:4 分享卡）与 `drawPosterPreviewPage`（竖版预览弹窗） THEN 两端均渲染该台面垫底色 + 质感图元 + 左下角 `posterStamp` 印章文字（`'樱窗小记'` / `'静心手作'` / `'青瓷雅集'`），且印章盒与右下角火漆章坐标零重叠。
5. **S5 · 确认页氛围短句展示**：
   - WHEN 在装扮馆台面垫页签打开任意一期台面垫的二次确认弹窗（`buy-mat` 或 `equip` 态，含 `modalProgress = 0.5` 开合中途帧） THEN 确认页绘制该款 `matSkin.tagline`，字号随 `geo.scale` 同比缩放（K-186）。

---

## §7 必须遵守的架构与历史坑

- **K-045 / K-243**：严禁触碰或暂存并发 WIP 脏文件；运行测试时若 `skins-dual-tab.test.ts` 因并发脏树或旧 2 页断言失败，按 K-243 披露隔离，不越界修改脏文件。
- **K-046 / Cocos 镜像同步**：修改 `games/beads/src/**` 后必须执行 `node tools/scripts/sync-framework-to-cocos.mjs` 并通过 `pnpm run framework:sync:check`。
- **K-169 / K-172 / R-7 棘轮**：`wood-controls.ts` 必须通过抽离 `table-mat-surface.ts` 净减行数；`poster-view.ts` 不增行数；新建 `table-mat-surface.ts` 严控 ≤320L；`table-mat-phase1-upgrade.test.ts` 严控 ≤380L；`pnpm run check:architecture` 零本单新增违规。
- **K-186**：确认页 `matSkin.tagline` 必须使用 `frameFont(geo, UI_FONT.cell)`，禁止裸字号。
- **K-258 / 零裸 hex & 禁 barrel**：所有色值走 `skin.tokens.*` / `WOOD_CONTROL_INK.*` / `withAlpha(...)`；所有 `tuning` 导入直连子文件，严禁 `config/tuning.js`。
