# 规格说明书：TODO-MT-02 成品海报一键生成与微信分享

> **任务号**：`WXG-T-1187`（路线图来源：`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-02` / §4.3）
> **Base Commit**：`8ece7e06772b4dece5cef31fa843efff15cd28c4`（`develop`）
> **规划端**：Antigravity / Neon · 2026-12-06（用户已拍板 Q1–Q4 均为推荐方案 A）
> **必读教训**：`K-045`、`K-046`、`K-051`、`K-089`、`K-167`、`K-175`、`K-243`、`K-245`

---

## §1 背景与目标

`WXG-T-1186`（`TODO-MT-01`）已落盘「我的拼豆展厅」与「完成纪念卡（`gallery-card`）」及首通纪念账 `firstClearByUid`。玩家完成作品并烫熨定型后，尚缺**一键将成品画作导出为分享海报并拉起微信分享**的闭环，且通关页（`FinishPanel`）的「炫耀」按钮目前仍只发固定静态图 `share-card.jpg` 与固定文案。

本批目标（用户 2026-12-06 四问拍板）：
1. **Q1=A（入口范围）**：在展厅纪念卡（`gallery-card`）底部改为对称双钮「返回 + 分享海报」，并同步升级通关页（`FinishPanel`）现有「炫耀」钮走动态海报导出；**不改** `ClearPanel` / `FinishPanel` 既有版面 ⇒ **零 UI 金样本漂移**。
2. **Q2=A（海报构图与画幅）**：采用微信分享卡原生 **5:4 (`640×512`)** 纯矢量离屏渲染（`RenderModelBuilder` + `Canvas2DRenderer`），复用既有木纹纸框与 `drawBeadFace(..., ironed = true)` 无孔闭缝烫熨态渲染当前预览/穿戴材质作品、章节与全局馆藏号 `#N`、星级、首通耗时/品质分、色/豆/难度与品牌名，**零新图片资源、零新色值字面量**。
3. **Q3=A（分享渠道、炫耀文案与降级）**：确定性动态炫耀文案（恒 ≤ 30 字，严守 `copy-tokens.ts` 红线）；点击即导出海报，优先经 `SocialPort.share` 拉起主动分享（`wx.shareAppMessage`）并同步刷新 `SocialPort.setPassiveShare`；浏览器 harness 导出 `data:image/png` 并通过宿主回调支持下载/日志查看；无离屏画布或异常时静默优雅降级回静态 `share-card.jpg`，绝不抛错、绝不打断主流程。
4. **Q4=A（离屏能力与核心契约边界）**：**零改动 `packages/framework/src/contracts/**`**（及整个 `packages/framework/**`），避免触碰 ADR-0040/0042 契约锁；游戏层新增纯视图 `view/poster-view.ts` 与 UI 绑定导出器 `ui/poster-export.ts`（严格满足 L6 依赖方向 `game/ → ui/ → view/`），通过 `BeadsShellOptions` 注入离屏画布工厂（`BeadsBootstrap.ts` 接 `hostEnv.createOffscreenCanvas`，`dev/harness/main.ts` 接 `document.createElement('canvas')`）。

---

## §2 范围与非范围（In / Out of Scope）

**In Scope**：
- `config/tuning/poster.ts`：海报尺寸（`POSTER_W = 640`、`POSTER_H = 512`）、标题上限（`POSTER_SHARE_TITLE_MAX = 30`）、静态兜底图常量（`SHARE_IMAGE_REL = 'share-card.jpg'`，与 `effects-dispatch.ts` 共用单源）、海报版面坐标与文案常量。
- `config/tuning/gallery.ts`：新增纪念卡底部双钮几何 `cardBack` 与 `cardShare`（与 `cardInfo` 等宽对齐，`back` 保留给 `gallery` 总览页）。
- `view/poster-view.ts`：纯只读 `PosterCardModel` + `buildPosterRenderModel(builder, model, palette)`，零 `#rrggbb`/`rgba()` 字面量，零游戏状态，零 `Math.random()`。
- `ui/poster-export.ts`：纯函数 `buildPosterShareTitle(model)`、结构化离屏渲染导出 `exportPosterImage(model, palette, factory)` 与分享派发 `sharePoster(services, result)`。
- `view/meta-types.ts`、`view/meta-layout.ts`、`view/gallery-view.ts`：纪念卡新增 `'gallery-share-poster'` 动作、「分享海报」确认态木钮与 `galleryShareHint` 非侵入状态提示。
- `game/beads-game-types.ts`、`game/beads-game.ts`、`game/beads-shell.ts`、`game/beads-game/effects-dispatch.ts`：`BeadsGameOptions.onShareRequest` 钩子 + `BeadsShellOptions.createOffscreenCanvas` / `onPosterExported` + 纪念卡与通关页「炫耀」双入口收敛到同一动态海报分享管线。
- 宿主接线：`BeadsBootstrap.ts`、`dev/harness/main.ts` 与 `framework:sync` 镜像。
- 自动化单测：`games/beads/tests/poster-share.test.ts`（覆盖文案红线、纯矢量渲染、微信 `toTempFilePathSync` / Web `toDataURL` / 异常与无画布降级、双入口接线、`SocialPort.share` + `setPassiveShare` 去重与零副作用）。

**Out of Scope**：
- **不修改** `packages/framework/**`（含 `contracts/**`、`platform/**`、`adapters/**`）。
- **不修改** `ClearPanel` 版面、**不重录**任何 `ui-golden` 金样本。
- **不接入** `wx.saveImageToPhotosAlbum` 相册隐私授权流与 9:16 竖版相册海报（留作后续独立需求）。
- **不改动** `SAVE_VERSION`（维持 7）、`systems-index.md §3` 冻结常量、`palette.ts` / `wood-palette.ts` 色表。
- **不涵盖** `TODO-MT-03/04/05`。

---

## §3 架构与核心契约锁定

### §3.1 模块分层与 L6 依赖方向（强制）

```
BeadsBootstrap.ts / dev/harness/main.ts
        │  createOffscreenCanvas / onPosterExported
        ▼
game/beads-shell.ts  ──▶  ui/poster-export.ts  ──▶  view/poster-view.ts
        │                         │                         │
        ▼                         ▼                         ▼
game/beads-game.ts         config/tuning.ts          view/menu-signage.ts
(onShareRequest)           config/copy-tokens.ts     view/wood-controls.ts
```

- **严守 `check-architecture.mjs` L6-direction**：`game/**` 禁止运行时 `import` `view/**`；`view/**` 禁止运行时 `import` `game/**`（只允许 `import type`）；因此离屏导出与分享编排**必须落位在 `ui/poster-export.ts`**，而非 `game/`！
- **严守 L2 / L3 / L4 / L5 / §3 / §20**：
  - `games/beads/src/**` 零 `import 'cc'`、零 `wx.`/`window.`/`document.` 全局访问（全部经结构化接口与宿主注入穿越）、零 `Math.random()`。
  - `view/poster-view.ts` 与 `view/gallery-view.ts` 零 `#rrggbb` / `rgba()` 字面量（全走 `palette.*` 与 `wood-controls.ts` 导出常量），零 `overlay ===` / `phase ===` 判断。
  - 严禁非数组对象 spread 违规（通过 `check:es5spread`；构造 options 时用条件赋值或纯对象字面量，禁止在 shipped 文件中对未知/非数组做不兼容展开）。

### §3.2 几何与配置单源（`config/tuning/poster.ts` & `config/tuning/gallery.ts`）

- `config/tuning/poster.ts`（并从 `config/tuning.ts` 再导出）：
  - `POSTER_W = 640`、`POSTER_H = 512`（微信 5:4 分享卡原生尺寸）。
  - `POSTER_SHARE_TITLE_MAX = 30`（微信 `shareAppMessage.title` 硬上限）。
  - `SHARE_IMAGE_REL = 'share-card.jpg'`（与 `effects-dispatch.ts` 共用，删除 `effects-dispatch.ts` 内部重复常量，改从此导入）。
  - `POSTER_BRAND_TITLE = '千面拼豆'`、`POSTER_TAGLINE = '一组组拼回完整画作'`、`POSTER_LEGACY_BADGE = '烫熨完工'`、`POSTER_FALLBACK_NAME = '拼豆作品'`。
  - `POSTER_GEO`（y-up 坐标，`0..640 × 0..512`）：
    - `outerFrame: { x: 16, y: 16, w: 608, h: 480 }`
    - `artFrame: { x: 36, y: 56, w: 320, h: 400 }`
    - `artFace: { x: 52, y: 88, w: 288, h: 336 }`（留白居中，无孔闭缝烫熨态 `ironed = true`）
    - `infoX: 376`、`infoW: 228`、`brandY: 446`、`chapterY: 394`、`nameY: 344`、`starsY: 282`
    - `statsBox: { x: 376, y: 126, w: 228, h: 124 }`（3 行分别在 `y = 222 / 186 / 150`）
    - `taglineY: 78`
- `config/tuning/gallery.ts`（扩展 `GALLERY_GEO`，保留现有 `back` 给 `gallery` 总览页）：
  - `cardBack: { x: 132, yDown: 1038, w: 232, h: 88 }`（左钮「返回」，`'cancel'` 样式）
  - `cardShare: { x: 396, yDown: 1038, w: 232, h: 88 }`（右钮「分享海报」，`'confirm'` 样式）
  - 几何验证：与 `cardInfo`（`x=132, w=496 → x∈[132,628]`）左右齐边，双钮间距 `396 - (132+232) = 32px`，纵向距 `cardInfo` 底（`yDown=1010`）间距 `28px`，触控尺寸 `232×88 ≥ TOUCH_MIN(88)`，位于木牌（`x∈[89,670]`）内部零越界、零重叠。

### §3.3 视图契约（`view/poster-view.ts` & `view/gallery-view.ts`）

```ts
export interface PosterCardModel {
  readonly level: BeadsLevelRaw;
  readonly levelSeq: number;        // 1-based 全局关号
  readonly chapterTitle: string;    // 章节标题，可空
  readonly beadStyle: string;       // 当前预览或穿戴的材质 ID
  readonly beadSize: string;        // 豆径档
  readonly stars: number;           // 0..3
  readonly bestSettle: number;      // ≥0
  readonly firstClear?: FirstClearRecord;
  readonly colorCount: number;
  readonly beadCount: number;
  readonly tierLabel: string;
}

export function buildPosterRenderModel(
  builder: RenderModelBuilder,
  model: PosterCardModel,
  palette: BeadsPalette,
): void;
```

- `buildPosterRenderModel` 绘制顺序：底色 `palette.bg` 全幅矩形 → 外框 `drawWoodContentFrame(outerFrame)` → 左侧画框 `drawWoodContentFrame(artFrame)` → `drawBeadFace(..., model.beadStyle, model.beadSize, 'center', false, undefined, true)` → 右侧品牌名/章名+`#seq`/作品名/星级（`STAR_LABELS`）/统计卡（首通耗时或 `POSTER_LEGACY_BADGE`；`bestSettle > 0 ? 品质 N : 材质 · 标签`；`C色 · N豆 · 档位`）/底部标语 `POSTER_TAGLINE`。
- `gallery-view.ts`：
  - `drawGalleryCardPage` 底部从单钮 `backButton` 改为双钮：左 `cardBack`（`'close-gallery-card'`，「返回」，`'cancel'`）+ 右 `cardShare`（`'gallery-share-poster'`，「分享海报」，`'confirm'`）；总览页 `drawGalleryPage` 维持单钮 `GALLERY_GEO.back`。
  - `galleryShareHint`：当 `data.galleryLockedHint` 为空且 `data.galleryShareHint` 非空时，在 `yDown = 720`（作品底 `690` 与材质条视觉顶 `752` 之间）以 `WOOD_CONTENT_TEXT` 绘制提示文本，零重叠。

### §3.4 离屏导出、炫耀文案与分享派发契约（`ui/poster-export.ts`）

```ts
export interface OffscreenCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): Canvas2DLike | null;
  toTempFilePathSync?(opts: {
    x: number; y: number; width: number; height: number;
    destWidth: number; destHeight: number; fileType?: 'png' | 'jpg'; quality?: number;
  }): string;
  toDataURL?(type?: string, quality?: number): string;
}

export type OffscreenCanvasFactory = (width: number, height: number) => unknown | null;

export interface PosterExportResult {
  readonly kind: 'wx-temp' | 'data-url' | 'fallback';
  readonly imageUrl: string;
  readonly title: string;
  readonly query: string;
}
```

- **`buildPosterShareTitle(model: PosterCardModel): string`**：
  - 取 `name = (model.level.name ?? model.level.title ?? POSTER_FALLBACK_NAME).trim() || POSTER_FALLBACK_NAME`；`stars = clamp(0..3)`；`starText = stars > 0 ? '★'.repeat(stars) : ''`。
  - 若 `model.firstClear && model.firstClear.elapsedMs > 0`：
    `千面拼豆｜${name}${starText}，${formatDurationMmSs(model.firstClear.elapsedMs)}烫熨完工！`
  - 否则（老档或无有效耗时）：
    `千面拼豆｜我拼出了「${name}」${starText}！`
  - **长度硬守卫**：若超过 `POSTER_SHARE_TITLE_MAX`（30 字），先截断 `name`（保留末尾 `…`）再重新拼装；若仍超长则硬截断至 30 字；若结果为空回退 `COPY_TOKENS.share_title`。
  - **文案红线硬守卫**：严禁出现 `拼豆小铺` / `免费` / `无限` / `一颗一颗` / 皮肤款数。
- **`exportPosterImage(model, palette, factory?): PosterExportResult`**：
  - 始终先生成 `title = buildPosterShareTitle(model)` 与 `query = 'from=poster&level=' + encodeURIComponent(model.level.uid ?? String(model.levelSeq))`。
  - 若 `!factory` 或 `factory(POSTER_W, POSTER_H)` 返回空 / 无 `getContext`，回退 `{ kind: 'fallback', imageUrl: SHARE_IMAGE_REL, title, query }`。
  - **微信关键补丁**（`wechat.ts:595` 中 `wx.createCanvas()` 忽略宽高参数）：调用 `getContext('2d')` **之前**必须显式赋值 `canvas.width = POSTER_W; canvas.height = POSTER_H;`！
  - 用 `new Viewport(POSTER_W, POSTER_H)` + `viewport.resize(POSTER_W, POSTER_H, 1)` + `new RenderModelBuilder(POSTER_W, POSTER_H)`（`begin()` → `buildPosterRenderModel` → `end()`）+ `new Canvas2DRenderer(ctx, viewport, { applyViewportTransform: true, pixelRatio: 1 }).draw(model)` 完成渲染。
  - 导出优先级（全部包在 `try/catch` 中，任一步抛错均降级回 `fallback`）：
    1. `typeof canvas.toTempFilePathSync === 'function'`：调用 `toTempFilePathSync({ x: 0, y: 0, width: POSTER_W, height: POSTER_H, destWidth: POSTER_W, destHeight: POSTER_H, fileType: 'png' })`，返回非空串 ⇒ `{ kind: 'wx-temp', imageUrl: path, title, query }`。
    2. `typeof canvas.toDataURL === 'function'`：调用 `toDataURL('image/png')`，返回以 `'data:image/'` 开头非空串 ⇒ `{ kind: 'data-url', imageUrl: dataUrl, title, query }`。
    3. 其余情况 ⇒ `{ kind: 'fallback', imageUrl: SHARE_IMAGE_REL, title, query }`。
- **`sharePoster(services: GameServices | undefined, result: PosterExportResult): void`**：
  - `payload: ShareOptions = { title: result.title, imageUrl: result.imageUrl, query: result.query }`。
  - **被动分享同步**：若 `services?.capabilities?.social?.setPassiveShare` 可用，包在 `try/catch` 内调用 `setPassiveShare(payload)`。
  - **主动分享去重派发**（防止微信小游戏上同时触发 `social.share` 与 `services.share` 造成重复拉起面板，同时兼容只 mock `services.share` 的单测）：
    - 若 `social && !(social instanceof NullSocialPort) && typeof social.share === 'function'` → 调用 `social.share(payload)`；
    - 否则若 `typeof services?.share === 'function'` → 调用 `services.share(payload)`；
    - 否则若 `social && typeof social.share === 'function'` → 调用 `social.share(payload)`（`NullSocialPort` 为静默 noop）。
    - 全程 `try/catch` 吞错，分享失败绝不抛异常。

### §3.5 双入口与宿主接线契约

- **`BeadsGameOptions`（`beads-game-types.ts`）**：新增 `readonly onShareRequest?: () => void;`。
- **`BeadsGame._share()`（`beads-game.ts`）**：若 `this._onShareRequest` 存在则调之并返回；否则沿用 `fireShare(this._services)`（保持脱离壳单测与既有 `effects-dispatch.test.ts` 100% 兼容）。
- **`BeadsShellOptions`（`beads-shell.ts`）**：新增可选字段：
  - `readonly createOffscreenCanvas?: OffscreenCanvasFactory;`
  - `readonly onPosterExported?: (result: PosterExportResult) => void;`
- **`BeadsShell` 双入口**：
  1. 展厅纪念卡 `'gallery-share-poster'`：以当前 `galleryCardLevel` / `galleryCardLevelIndex` / `galleryCardChapterTitle` / `galleryPreviewStyle`（**所见即所得**，使用当前局部预览材质）构造 `PosterCardModel`，调用 `exportPosterImage` → `sharePoster` → `onPosterExported`，清空 `galleryLockedHint` 并写入 `galleryShareHint`（`wx-temp` ⇒ `'海报已生成，正在分享'`；`data-url` ⇒ `'已导出海报 PNG'`；`fallback` ⇒ `'已发起分享'`）；切换材质 / 重开 / 关闭纪念卡时清零 `galleryShareHint`。
  2. 通关页（`FinishPanel`）「炫耀」：构造 `BeadsGame` 时注入 `onShareRequest: () => this._shareFinishPoster()`，取 `this.play.currentLevelIndex` 对应关卡（越界则回退 `fireShare(this._services)`），以当前正式穿戴 `this.play.beadStyle` / `this.play.beadSize` 构造 `PosterCardModel` 走同一 `exportPosterImage` → `sharePoster` → `onPosterExported` 管线。
- **宿主接线**：
  - `BeadsBootstrap.ts`：`createBeadsShell` 始终传入 `createOffscreenCanvas: (w, h) => hostEnv.createOffscreenCanvas(w, h)`（不改变 `studio` 可选逻辑）。
  - `dev/harness/main.ts`：`createBeadsShell` 传入 `createOffscreenCanvas`（安全检测 `typeof document?.createElement === 'function'`，兼容 smoke DOM stub）与 `onPosterExported`（`result.kind === 'data-url'` 且存在 `document.createElement` 时触发 `<a download="beads-poster.png">` 下载并输出控制台日志，全程 `try/catch` 保护）。

---

## §4 改动文件白名单（Hard Whitelist）与禁止清单

### 硬白名单（共 30 个文件；超出即视为越界）

**新增源码（3 件）**：
1. `games/beads/src/config/tuning/poster.ts`
2. `games/beads/src/view/poster-view.ts`
3. `games/beads/src/ui/poster-export.ts`

**修改源码（10 件）**：
4. `games/beads/src/config/tuning.ts`
5. `games/beads/src/config/tuning/gallery.ts`
6. `games/beads/src/view/meta-types.ts`
7. `games/beads/src/view/meta-layout.ts`
8. `games/beads/src/view/gallery-view.ts`
9. `games/beads/src/game/beads-game-types.ts`
10. `games/beads/src/game/beads-game.ts`
11. `games/beads/src/game/beads-game/effects-dispatch.ts`
12. `games/beads/src/game/beads-shell.ts`
13. `games/beads/src/index.ts`

**宿主接线（2 件）**：
14. `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
15. `dev/harness/main.ts`

**自动同步的 Cocos 镜像（13 件，须经 `pnpm run framework:sync` 生成，严禁手改）**：
16. `games/beads/cocos/assets/scripts/game/config/tuning/poster.ts`
17. `games/beads/cocos/assets/scripts/game/view/poster-view.ts`
18. `games/beads/cocos/assets/scripts/game/ui/poster-export.ts`
19. `games/beads/cocos/assets/scripts/game/config/tuning.ts`
20. `games/beads/cocos/assets/scripts/game/config/tuning/gallery.ts`
21. `games/beads/cocos/assets/scripts/game/view/meta-types.ts`
22. `games/beads/cocos/assets/scripts/game/view/meta-layout.ts`
23. `games/beads/cocos/assets/scripts/game/view/gallery-view.ts`
24. `games/beads/cocos/assets/scripts/game/game/beads-game-types.ts`
25. `games/beads/cocos/assets/scripts/game/game/beads-game.ts`
26. `games/beads/cocos/assets/scripts/game/game/beads-game/effects-dispatch.ts`
27. `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`
28. `games/beads/cocos/assets/scripts/game/index.ts`

**测试与交接清单（2 件）**：
29. `games/beads/tests/poster-share.test.ts`（新增）
30. `production/specs/beads-mt-02-poster-share/checklist.md`（执行端回填 §1–§5）

*(注：若既有 `games/beads/tests/gallery.test.ts` 中无需改动即可全绿，则不触碰该文件；`gallery.test.ts` 经查仅通过 `pointFor(..., 'close-gallery-card')` 取坐标，不受双钮排布影响。)*

### 严格禁止清单（Prohibitions）

- ⛔ **禁止修改** `packages/framework/**`（含 `contracts/**`、`contracts.lock.json`）。
- ⛔ **禁止触碰或暂存**并发未提交文件 `games/beads/package.json`（K-045）。
- ⛔ **禁止修改** `.scene` / `.prefab` / `.meta`（L1）及任何 UI 金样本夹具（`tests/fixtures/ui-golden*`）。
- ⛔ **禁止修改** `systems-index.md §3` 冻结常量、`palette.ts` / `wood-palette.ts` 色表、`save-schema.ts`（`SAVE_VERSION` 保持 7）。
- ⛔ **禁止**在 `games/beads/src/**` 中引入 `#rrggbb` / `rgba()` 字面量、`Math.random()`、`import 'cc'` 或 `wx.`/`document.`/`window.` 全局直访。

---

## §5 验收标准（Given / When / Then）

- **Scenario 1（纪念卡双钮几何与命中同源）**：
  - Given 打开任意已通关作品的 `gallery-card`；
  - When 检查 `metaLayout('gallery-card', ...)` 与渲染指令；
  - Then 底部同时呈现「返回」（`close-gallery-card`，`x=132, w=232, h=88`）与「分享海报」（`gallery-share-poster`，`x=396, w=232, h=88`），两钮零重叠、均 ≥ `TOUCH_MIN(88)`，总览页 `gallery` 仍为单钮 `back`。
- **Scenario 2（纯矢量 5:4 离屏海报渲染与材质透传）**：
  - Given 在纪念卡切换局部预览材质（如已拥有的 `matte`），注入可记录绘制调用的 mock `OffscreenCanvasLike`；
  - When 点击「分享海报」；
  - Then 离屏画布尺寸被显式设为 `640×512`（即使工厂初返 `0×0`），`buildPosterRenderModel` 输出无孔闭缝熨烫态珠面、品牌名 `千面拼豆`、章节/作品名/`#N`、星级、首通耗时与标语 `一组组拼回完整画作`，且不改动 `play.beadStyle`。
- **Scenario 3（微信 `toTempFilePathSync` 与 Web `toDataURL` 导出路径）**：
  - Given 分别注入带 `toTempFilePathSync` 的微信风格画布与仅带 `toDataURL` 的 Web 风格画布；
  - When 触发海报导出；
  - Then 微信风格返回 `kind === 'wx-temp'` 及临时文件路径、Web 风格返回 `kind === 'data-url'` 及 `data:image/png...`，并触发 `onPosterExported` 回调与对应 `galleryShareHint`。
- **Scenario 4（动态炫耀文案红线与超长/老档保护）**：
  - Given 分别传入：① 有 `firstClear` 普通关、② 无 `firstClear` 老档关、③ 25 字超长作品名关；
  - When 调用 `buildPosterShareTitle`；
  - Then 三者输出均满足 `0 < title.length <= 30`、零违规词（不含 `拼豆小铺`/`免费`/`无限`/`一颗一颗`），有首通耗时则含 `mm:ss`，老档不伪造 `00:00`。
- **Scenario 5（`SocialPort.share` + `setPassiveShare` 同步与去重）**：
  - Given 注入非 `NullSocialPort` 的 `services.capabilities.social`（含 `share` 与 `setPassiveShare` spy）同时存在 `services.share` spy；
  - When 触发一次海报分享；
  - Then `social.setPassiveShare` 与 `social.share` 各被调用**恰好 1 次**且收到完整 `{ title, imageUrl, query }`，`services.share` **不被重复调用**；当 `capabilities.social` 为 `NullSocialPort` 时，回落调用 `services.share` 恰好 1 次。
- **Scenario 6（降级韧性与零副作用）**：
  - Given 未注入 `createOffscreenCanvas`，或画布工厂/`getContext`/`toTempFilePathSync`/`share` 抛出异常；
  - When 点击「分享海报」；
  - Then 绝不抛出未捕获异常，自动降级返回 `kind === 'fallback'` 且 `imageUrl === 'share-card.jpg'`，不改变体力、不派发玩法事件、不关闭纪念卡弹窗。
- **Scenario 7（通关页 `FinishPanel`「炫耀」升级且零金样漂移）**：
  - Given 游戏处于 `finish` 相位（通过 `BeadsShell` 运行），点击 `FinishPanel` 的 `'share'` 按钮；
  - When 路由执行 `h.share()`；
  - Then 经 `onShareRequest` 进入动态海报导出与 `SocialPort.share` 派发，脱离 `BeadsShell` 独立运行 `BeadsGame` 时仍兼容走 `fireShare`；全部 11 态 `ui-golden.test.ts` 零修改直接通过。

---

## §6 门禁与交付要求

执行端收尾前必须独立跑通并把原始摘要写入 `checklist.md`：
1. `pnpm run framework:sync`（同步全部 13 份 Cocos 镜像，且 `framework:check` 绿）。
2. 定向单测：`vitest run games/beads/tests/poster-share.test.ts games/beads/tests/gallery.test.ts games/beads/tests/effects-dispatch.test.ts games/beads/tests/ui-golden.test.ts games/beads/tests/beads-shell.test.ts`。
3. 架构/全仓总门禁：`pnpm run verify`（须全绿，零新增 WARN/FAIL，且 `check:contracts` / `check:arch` / `check:es5spread` / `check:cocos` 全绿）。
4. 若运行期间遇到存量环境问题，遵循 `K-243` 只披露不越界修；严禁触碰并发脏文件 `games/beads/package.json`。
