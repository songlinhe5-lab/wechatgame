# 执行任务拆解：TODO-MT-02 成品海报一键生成与微信分享

> **任务号**：`WXG-T-1187`
> **对应规格**：`production/specs/beads-mt-02-poster-share/spec.md`
> **原则**：按序执行 T1 → T5，严守 `spec.md §4` 30 文件硬白名单与 L1–L6 红线；禁止修改 `packages/framework/**` 与并发脏文件 `games/beads/package.json`。

---

## T1 · 锁定海报与纪念卡双钮配置单源

- [ ] 新增 `games/beads/src/config/tuning/poster.ts`：定义 `POSTER_W = 640`、`POSTER_H = 512`、`POSTER_SHARE_TITLE_MAX = 30`、`SHARE_IMAGE_REL = 'share-card.jpg'`、品牌/标语/兜底文案常量与 `POSTER_GEO` 坐标单源。
- [ ] 更新 `games/beads/src/config/tuning.ts` 再导出 `./tuning/poster.js`。
- [ ] 更新 `games/beads/src/game/beads-game/effects-dispatch.ts`：改为从 `../../config/tuning.js` 导入 `SHARE_IMAGE_REL`（消除双份硬编码）。
- [ ] 更新 `games/beads/src/config/tuning/gallery.ts`：在 `GALLERY_GEO` 新增对称双钮 `cardBack`（`x:132, yDown:1038, w:232, h:88`）与 `cardShare`（`x:396, yDown:1038, w:232, h:88`），保留 `back` 给总览页。

## T2 · 实现纯矢量 5:4 海报视图与 UI 离屏导出/分享管线

- [ ] 新增 `games/beads/src/view/poster-view.ts`：
  - 定义 `PosterCardModel` 与纯函数 `buildPosterRenderModel(builder, model, palette)`。
  - 复用 `drawWoodContentFrame`、`drawBeadFace(..., ironed = true)`、`STAR_LABELS`、`UI_FONT`、`formatDurationMmSs` 与 `palette.*` / `wood-controls.ts` 令牌；**零 `#rrggbb`/`rgba()` 字面量，零 `game/` 运行时导入**。
- [ ] 新增 `games/beads/src/ui/poster-export.ts`：
  - 定义结构化 `OffscreenCanvasLike`、`OffscreenCanvasFactory`、`PosterExportResult`。
  - 实现 `buildPosterShareTitle(model)`（≤30 字、红线合规、首通耗时/老档分流、超长作品名截断与空兜底）。
  - 实现 `exportPosterImage(model, palette, factory?)`：显式写 `canvas.width = POSTER_W; canvas.height = POSTER_H`（修复 `wx.createCanvas()` 忽略宽高参数），走 `new Viewport(POSTER_W, POSTER_H)` + `viewport.resize(POSTER_W, POSTER_H, 1)` + `RenderModelBuilder` + `Canvas2DRenderer` 离屏绘制，按 `toTempFilePathSync` → `toDataURL` → `fallback('share-card.jpg')` 降级导出。
  - 实现 `sharePoster(services, result)`：同步刷新 `social.setPassiveShare`，主动分享按 `!(social instanceof NullSocialPort) ? social.share : services.share` 去重派发并全程吞错。
- [ ] 更新 `games/beads/src/index.ts` 按需导出 `poster-export.js` / `poster-view.js` 公共类型与函数。

## T3 · 纪念卡双钮 UI、`FinishPanel` 钩子与 `BeadsShell` 双入口接线

- [ ] 更新 `games/beads/src/view/meta-types.ts`：`MetaAction` 新增 `'gallery-share-poster'`；`MetaViewData` 新增 `readonly galleryShareHint?: string`。
- [ ] 更新 `games/beads/src/view/meta-layout.ts`：`galleryCardLayout()` 将底部单钮改为 `close-gallery-card`（`g.cardBack`）+ `gallery-share-poster`（`g.cardShare`）。
- [ ] 更新 `games/beads/src/view/gallery-view.ts`：`drawGalleryCardPage()` 绘制底部左「返回」（`'cancel'`）+ 右「分享海报」（`'confirm'`），并在 `yDown = 720` 无锁提示时渲染 `galleryShareHint`。
- [ ] 更新 `games/beads/src/game/beads-game-types.ts` 与 `games/beads/src/game/beads-game.ts`：新增 `BeadsGameOptions.onShareRequest?: () => void`，`_share()` 优先回调之，缺省仍走 `fireShare(this._services)`。
- [ ] 更新 `games/beads/src/game/beads-shell.ts`：
  - `BeadsShellOptions` 新增 `createOffscreenCanvas?: OffscreenCanvasFactory` 与 `onPosterExported?: (result: PosterExportResult) => void`。
  - 构造 `BeadsGame` 时注入 `onShareRequest: () => this._shareFinishPoster()`。
  - 分派 `'gallery-share-poster'` 到 `_shareGalleryPoster()`（消费当前局部预览材质 `galleryPreviewStyle`，写入 `galleryShareHint`；开/关纪念卡及切材质时清空 `galleryShareHint`）。

## T4 · 宿主接线与 Cocos 镜像同步

- [ ] 更新 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`：在 `createBeadsShell(...)` 中注入 `createOffscreenCanvas: (w, h) => hostEnv.createOffscreenCanvas(w, h)`。
- [ ] 更新 `dev/harness/main.ts`：在 `createBeadsShell(...)` 中注入浏览器离屏 canvas 工厂与 `onPosterExported`（`data-url` 态安全触发 PNG 下载或日志记录，兼容 smoke DOM stub）。
- [ ] 执行 `pnpm run framework:sync`，生成/刷新全部 13 份 `games/beads/cocos/assets/scripts/game/**` 镜像文件。

## T5 · 自动化单测、全仓门禁与交接回填

- [ ] 新增 `games/beads/tests/poster-share.test.ts`，完整覆盖 `spec.md §5` Scenarios 1–7（纪念卡双钮几何与命中、5:4 纯矢量渲染与 `width/height` 显式写入、`wx-temp`/`data-url`/`fallback` 三路径、文案红线/≤30 字/老档/超长截断、`SocialPort` 去重与 `setPassiveShare`、全链路异常降级、通关页 `FinishPanel` 炫耀升级与独立 `BeadsGame` 兼容）。
- [ ] 运行定向单测：
  `pnpm exec vitest run games/beads/tests/poster-share.test.ts games/beads/tests/gallery.test.ts games/beads/tests/effects-dispatch.test.ts games/beads/tests/ui-golden.test.ts games/beads/tests/beads-shell.test.ts`
- [ ] 运行全仓门禁：`pnpm run verify`（须全绿，零新增 WARN/FAIL）。
- [ ] 检查 `git status` 与 `git diff --stat`，确认改动严格落在 `spec.md §4` 30 文件白名单内且未触碰 `games/beads/package.json`。
- [ ] 回填 `production/specs/beads-mt-02-poster-share/checklist.md` §1–§5，提交并推送至 `origin/develop`。

---

## 返工队列（T-Fix-*）

> 以下条目由一轮独立盲审（Neon，2026-12-06，审阅 `0ecf1d54..e4653c34`）追加；全部修复并同步 Cocos 镜像、补齐断言后回报提交哈希供复审。

### T-Fix-01 [P1] · 修复海报深棕木底上的深色字对比度失效（1.51:1 / 1.84:1）
- **目标文件**：`games/beads/src/view/poster-view.ts`（同步镜像 `games/beads/cocos/assets/scripts/game/view/poster-view.ts`）
- **问题定位**：`poster-view.ts:64` 用 `drawWoodContentFrame` 将整张海报铺成深核桃木棕 `WOOD_CONTENT_BG`（`#6B3D1B`），但第 79 行作品名使用深藏青 `palette.text`（`#2A2E43`，对比度 1.51:1）、第 101 行底部标语使用中灰 `palette.textDim`（`#6E7288`，对比度 1.84:1），实帧几乎不可读。
- **修改要求**：
  1. 作品名（第 79 行）改为 `fill: WOOD_CONTENT_TEXT`（`#FDF6E2`，对比度 8.3:1）并附 `shadow`；
  2. 底部标语（第 101 行）改为 `fill: palette.plateSubInk`（`#E8D098`，对比度 6.0:1）；
  3. 仍严禁引入任何硬编码 `#rrggbb` / `rgba()`。
- **验证命令**：`pnpm exec vitest run games/beads/tests/poster-share.test.ts` + `pnpm run check:arch`。

### T-Fix-02 [P1] · 修复海报底部标语穿框压画与右侧信息列 / 统计框文字溢出
- **目标文件**：`games/beads/src/view/poster-view.ts`、`games/beads/src/config/tuning/poster.ts`、`games/beads/tests/poster-share.test.ts`（同步 Cocos 镜像）
- **问题定位**：
  1. `poster-view.ts:101` 将 9 字标语「一组组拼回完整画作」以 `UI_FONT.label`（28px，宽 ≈ 252px）居中绘于 `(POSTER_W / 2 = 320, y = 78)`，水平占据 `x ∈ [194, 446]`、纵向 `y ∈ [64, 92]`，直接横穿 `artFrame` 右边框（`x = 356, y ∈ [56, 456]`）并擦压 `artFace` 底缘（`y = 88`）。
  2. 右侧信息列 `infoW = 228`、`statsBox` 内净宽仅 `196px`，而第 79 行作品名用 `UI_FONT.panelTitle`（bold 40px，6 字 ≈ 240px > 228px）、第 98 行 `${colorCount}色 · ${beadCount}豆 · ${tierLabel}` 用 `UI_FONT.label`（28px，如 `12色 · 280豆 · 超难` ≈ 264px > 196px，甚至冲出画布右缘 `640`）。
- **修改要求**：
  1. 底部标语移至右侧信息列 `statsBox` 正下方居中：`x = g.infoX + g.infoW / 2`（`490`），`y = g.taglineY`（`78`），`align: 'center'`，字号改为 `UI_FONT.cell`（22px，9 字 ≈ 198px ≤ `infoW = 228`），完全落于右列下方净空（`x ∈ [376, 604], y ∈ [16, 126]`），与 `artFrame` 零交集；
  2. 右侧信息列字号收敛：`brand` 改用 `UI_FONT.plateTitle`（bold 34px）或 `UI_FONT.panelButton`（bold 30px）；作品名改用 `UI_FONT.panelButton`（bold 30px，超 7 字截断留 `…` 保 ≤ 228px）；章节行与星级改用 `UI_FONT.levelCellName`（bold 24px）或 `UI_FONT.plateSub`（bold 22px）；`statsBox` 内三行统一改用 `UI_FONT.cell`（22px）并调整左内距至 `g.statsBox.x + 12`（净宽 204px，可完整容纳 2 位数色数 + 3 位数豆数 + 2 字档位）；
  3. 在 `poster-share.test.ts` 新增断言：① 标语 `x` 坐标严格位于右列（`>= POSTER_GEO.artFrame.x + POSTER_GEO.artFrame.w`）且字号为 22px；② 深棕底 `buildPosterRenderModel` 所有文本命令不使用低对比度暗色 `palette.text` / `palette.textDim`；③ 长作品名与 `12色 · 280豆 · 超难` 统计行字号 ≤ 30px / 22px。
- **验证命令**：`pnpm exec vitest run games/beads/tests/poster-share.test.ts`。

### T-Fix-03 [P1] · 修复纪念卡 `galleryShareHint` 在纸白回退底上不可见（1.06:1）及边界防御（含 P2 顺手收口）
- **目标文件**：`games/beads/src/view/gallery-view.ts`、`games/beads/src/ui/poster-export.ts`、`games/beads/src/view/poster-view.ts`、`games/beads/tests/poster-share.test.ts`（同步 Cocos 镜像）
- **问题定位**：
  1. `gallery-view.ts:178` 将 `galleryShareHint` 以无阴影 `WOOD_CONTENT_TEXT`（`#FDF6E2` 奶油白）绘在 `yDown = 720` 的木牌裸底上；在矢量回退态（`palette.panel = '#FFFCF6'` 暖纸白）对比度仅 **1.06:1**，几乎看不见（同页第 128 行副标题使用 `palette.text`）。
  2. （P2 顺手收口）`poster-export.ts:61` 与 `poster-view.ts:82` 的 `stars` 钳位未取整（非整数如 `2.5` 会导致 `STAR_LABELS[2.5]` 落空为 0 星）；`first.elapsedMs > 0` 未校验 `Number.isFinite(first.elapsedMs)`（`Infinity` 会拼出 `00:00`）。
- **修改要求**：
  1. `gallery-view.ts:178` 改为 `fill: palette.text`（与第 128 行 `subtitle` 同口径，木牌与纸白回退态均高对比可读）；
  2. `poster-export.ts` 与 `poster-view.ts` 统一 `const stars = Number.isFinite(model.stars) ? Math.max(0, Math.min(3, Math.floor(model.stars))) : 0;` 且耗时判断改为 `first !== undefined && Number.isFinite(first.elapsedMs) && first.elapsedMs > 0`；
  3. `poster-share.test.ts` 补一条边界断言（`stars: 2.5`、`elapsedMs: Infinity`、`galleryShareHint` 使用 `palette.text`）；
  4. 跑 `pnpm run framework:sync`、定向五文件 vitest 与 `pnpm run verify` 全绿并回填 `checklist.md`。
- **验证命令**：`pnpm run framework:sync && pnpm exec vitest run games/beads/tests/poster-share.test.ts games/beads/tests/gallery.test.ts games/beads/tests/effects-dispatch.test.ts games/beads/tests/ui-golden.test.ts games/beads/tests/beads-shell.test.ts && pnpm run verify`。
