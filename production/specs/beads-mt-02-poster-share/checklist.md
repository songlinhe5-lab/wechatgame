# 验收与盲审自查清单：TODO-MT-02 成品海报一键生成与微信分享

> **任务号**：`WXG-T-1187`
> **对应规格**：`production/specs/beads-mt-02-poster-share/spec.md`
> **Base Commit**：`8ece7e06772b4dece5cef31fa843efff15cd28c4`

---

## §1 执行端改动文件与白名单核对

- [x] `git diff --name-only 8ece7e06..HEAD`（含未跟踪新增文件）全部落在 `spec.md §4` 30 文件白名单内。
- [x] 并发脏文件 `games/beads/package.json`（K-045）未触碰、未暂存、未提交。
- [x] `packages/framework/**`（含 `contracts/**`）零改动。
- [x] `.scene` / `.prefab` / `.meta` 与 `tests/fixtures/ui-golden*` 零改动。

**执行端改动提交哈希与文件数**：
- 施工提交：`94ec3ea4`（feat(beads): WXG-T-1187 成品海报一键生成与微信分享）
- 改动文件数：`30 / 30`（src 13 + 宿主 2 + Cocos 镜像 13 + 测试 1 + 本 checklist 回填 1）

---

## §2 门禁与单测运行证据（执行端实测摘要）

- [x] `pnpm run framework:sync`：`✅ 同步完成：beads（framework 128 + game 165｜写入 13、未变 280、删除 0）；breakout（写入 0）`；`framework:sync:check` 绿（拷贝件与源码一致）。
- [x] 定向 vitest（`poster-share` / `gallery` / `effects-dispatch` / `ui-golden` / `beads-shell`）：`5 files passed ｜ 96 tests passed（poster-share 17 · gallery 12 · effects-dispatch 22 · ui-golden 13 · beads-shell 32）｜ 0 failed`，ui-golden 11 态零修改零漂移。
- [x] `pnpm run verify`：`PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0`（逐项执行未短路；`check:arch` / `check:es5spread` / `check:contracts` / `cocos:check` / `check:frozen-values` / `harness:build` / `harness:smoke` / `test` 全绿）。
  - 过程记录：首轮 verify `harness:build` FAIL（exit 2，`dev/harness/main.ts` 工厂参数 `w/h` 触发 harness tsconfig `noUnusedParameters`）⇒ 本单内改 `_w/_h` 后复跑全绿，非存量问题。

---

## §3 工程红线自查（L1–L6 / §3 / §20 / ES5）

- [x] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`（镜像 `.meta` 两枚未跟踪脏件为并发遗留，未触碰未暂存）。
- [x] **L2 / L3**：`games/beads/src/**` 零 `import 'cc'`；`view/poster-view.ts` / `ui/poster-export.ts` 零 `wx.` / `window.` / `document.` 直接访问（画布全部经宿主注入工厂穿越）。
- [x] **L4**：零 `Math.random()`。
- [x] **L5**：`buildPosterRenderModel` 与 `drawGalleryCardPage` 纯只读；海报管线不写 `play.beadStyle`（单测钉死「所见即所得」腿）。
- [x] **L6**：`game/beads-shell.ts → ui/poster-export.ts → view/poster-view.ts` 单向；`beads-shell.ts` 对 `PosterCardModel` 仅 `import type`；`check:arch` 绿。
- [x] **§3 / §20**：新增源码零硬编码 `#rrggbb` / `rgba()`（grep 自查仅命中注释文本）；零 `overlay ===` / `phase ===` 视图判断；双钮热区与绘制同源 `GALLERY_GEO.cardBack / cardShare`。
- [x] **文案红线**：`buildPosterShareTitle` 恒 ≤ 30 字（超长先截作品名留 `…` 再硬截断）；禁词 `拼豆小铺 / 免费 / 无限 / 一颗一颗` 有剔除腿 + 单测断言；空结果回退 `COPY_TOKENS.share_title`。

---

## §4 验收场景核对（Scenarios 1–7）

- [x] Scenario 1：`metaLayout('gallery-card')` 双钮 `cardBack(132,232×88)` + `cardShare(396,232×88)` 间距 32 零重叠；总览页 `gallery` 仍单钮 `back(240,280)`；帧渲染含「分享海报」文本。
- [x] Scenario 2：工厂收 `(640, 512)`、0×0 mock 画布被显式写死 `width/height`；`fillText` 记录含 `千面拼豆` / `一组组拼回完整画作` / `#1`；预览切 `matte` 后 `play.beadStyle` 不变；`buildPosterRenderModel` facet-4 vs matte 命令流不同（`bestSettle=0` 标签腿可红）、零 `blit` 位。
- [x] Scenario 3：`toTempFilePathSync` ⇒ `wx-temp` + 「海报已生成，正在分享」；`toDataURL` ⇒ `data-url` + 「已导出海报 PNG」；双能力并存时 temp 优先；切材质 / 重开纪念卡 `galleryShareHint` 清零。
- [x] Scenario 4：首通含 `01:24` + `烫熨完工`；老档含「我拼出了」不伪造 `00:00`；25 字超长名截断留 `…` 且 ≤30；禁词剔除；空名兜底 `拼豆作品`。
- [x] Scenario 5：非 Null `social.share` / `setPassiveShare` 各恰 1 次且载荷完整，`services.share` 零重复；`NullSocialPort` ⇒ 回落 `services.share` 恰 1 次；share 抛错不外抛。
- [x] Scenario 6：无工厂 / 工厂返 null / 无 ctx / 工厂与 `toTempFilePathSync` 抛错 ⇒ 一律 `fallback` + `share-card.jpg`；纪念卡分享零玩法事件、体力不变、弹窗不关。
- [x] Scenario 7：壳内通关页 `finish` 相位点「炫耀」⇒ `onShareRequest` → 动态海报（`data-url`）→ `services.share` 恰 1 次且标题含 `千面拼豆`；独立 `BeadsGame`（无壳）仍走 `fireShare` 静态卡（`{ title: COPY_TOKENS.share_title, imageUrl: 'share-card.jpg' }` 逐字钉死）；`ui-golden.test.ts` 13 例零修改通过。

---

## §5 执行端工具调用清单与偏差披露

- **工具调用摘要**：
  - 命令：`pnpm run typecheck`（首轮 1 FAIL：`Viewport.resize` 第三参 boolean ⇒ 修正后绿）→ `pnpm run framework:sync` + `framework:sync:check`（写 13 镜像、校验一致）→ `pnpm exec vitest run games/beads/tests/poster-share.test.ts`（17/17）→ 定向五文件 vitest（96/96）→ `pnpm run verify` 首轮 25/26（`harness:build` FAIL，本单内修复）→ `pnpm run harness:build` 绿 → `pnpm run verify` 复跑 **26/26 全绿** → `git fetch origin develop`（`HEAD..origin/develop = 0`，无远端漂移）→ 红线 grep 自查（色值 / `Math.random` / `cc` / 宿主全局，命中仅注释）。
  - 修改文件：见 §1（30 件，全在白名单）。
- **偏差或环境披露**：
  1. **契约微偏（施工裁量，请盲审重点核对）**：`spec.md §3.4` 写 `viewport.resize(POSTER_W, POSTER_H, 1)`，但框架 `Viewport.resize(screenWidth, screenHeight, cover = false)` 第三参为 boolean ⇒ 落码为 `viewport.resize(POSTER_W, POSTER_H)`（画幅与屏幅同值，cover 与否 fit 恒等，行为无差）。
  2. **契约微偏**：`spec.md §3.3` 写底色 `palette.bg`，`BeadsPalette` 实际字段为 `background` ⇒ 取 `palette.background`（bg_base 暖米纸单源）。
  3. **契约微偏**：`spec.md §3.5` 写「取 `this.play.currentLevelIndex`」，`BeadsGame` 公开 getter 名为 `levelIndex` ⇒ 取 `play.levelIndex`，越界回退 `fireShare` 语义不变。
  4. `tasks.md` 复选框未勾（不在 §4 白名单内，留规划端收口时统一更新）；`gallery.test.ts` 零改动即全绿（预判兑现：其仅经 `pointFor` 取 `close-gallery-card` 首命中 = `cardBack`，不受双钮影响）。
  5. 测试运行期出现既有告警 `[beads] save pointer downgraded`（夹具存档指针口径，非本单引入，harness/单测既有行为）。
- **施工提交**：`94ec3ea4`（本 checklist 回填随 docs 收口提交同批推送）。

---

## §6 独立盲审记录（规划 / 盲审端填写）

### 第 1 轮独立盲审（Neon · 2026-12-06）
- **审阅范围**：`0ecf1d54..e4653c34`（施工提交 `94ec3ea4` + 回填 `e4653c34`）+ 工作树（并发提交 `d1bbc6f9..01bc2815` 属 WXG-T-1185 已隔离；工作树脏件 `M games/beads/package.json` 未触碰）。
- **白名单与自动化门禁**：30 / 30 精确命中硬白名单（含 13 份 Cocos 镜像；`ctx/index.json` 为 pre-commit 自动产物），零改动 `packages/framework/**`、`.scene/.prefab/.meta` 与金样；盲审端独立跑通定向 vitest（含工作树共 29 文件 603 passed；主仓目标 5 文件 96/96 全绿）、`check:arch` / `check:tasks` / `check:links` 全绿、`verify-all.mjs` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**。
- **契约微偏追认**：执行端披露的三处微偏（`viewport.resize(POSTER_W, POSTER_H)` / `palette.background` / `play.levelIndex`）均属规划稿笔误，实码正确，**追认保留**。
- **总体裁定**：**FAIL（需返工）** — 检出 3 项 P1 实帧可读性/版式缺陷（+ 1 项 P2 顺手收口），已追加 `T-Fix-01` ~ `T-Fix-03` 至 `tasks.md`：
  1. `T-Fix-01 [P1]` `poster-view.ts:79,101` — 深棕木底 `WOOD_CONTENT_BG`（`#6B3D1B`）上用深藏青 `palette.text`（1.51:1）与灰紫 `palette.textDim`（1.84:1），几乎不可读。
  2. `T-Fix-02 [P1]` `poster-view.ts:70-103` — 标语 `28px` 居中于 `x=320, y=78`（`x∈[194,446]`）斜穿 `artFrame` 右框（`x=356`）并压 `artFace` 底缘（`y=88`）；右侧列作品名 `40px` 与统计行 `28px`（≈264px）严重溢出 `196px` 统计框乃至 `640px` 画布。
  3. `T-Fix-03 [P1]` `gallery-view.ts:178` — `galleryShareHint` 以无阴影奶油白 `WOOD_CONTENT_TEXT`（`#FDF6E2`）绘在纸白回退底 `palette.panel`（`#FFFCF6`）上，对比度仅 1.06:1；顺手收口 `stars` 非整数取整与 `elapsedMs` 非有限数守卫（P2）。
