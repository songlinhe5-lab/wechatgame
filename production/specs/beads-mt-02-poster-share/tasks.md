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

> *(盲审未触发前为空；盲审若发现阻塞缺陷将在此追加 `T-Fix-01` 等条目。)*
