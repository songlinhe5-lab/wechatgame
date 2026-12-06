# 验收与盲审自查清单：TODO-MT-02 成品海报一键生成与微信分享

> **任务号**：`WXG-T-1187`
> **对应规格**：`production/specs/beads-mt-02-poster-share/spec.md`
> **Base Commit**：`8ece7e06772b4dece5cef31fa843efff15cd28c4`

---

## §1 执行端改动文件与白名单核对

- [ ] `git diff --name-only 8ece7e06..HEAD`（含未跟踪新增文件）全部落在 `spec.md §4` 30 文件白名单内。
- [ ] 并发脏文件 `games/beads/package.json`（K-045）未触碰、未暂存、未提交。
- [ ] `packages/framework/**`（含 `contracts/**`）零改动。
- [ ] `.scene` / `.prefab` / `.meta` 与 `tests/fixtures/ui-golden*` 零改动。

**执行端改动提交哈希与文件数**：
- 施工提交：`<待填>`
- 改动文件数：`<待填> / 30`

---

## §2 门禁与单测运行证据（执行端实测摘要）

- [ ] `pnpm run framework:sync`：`<待填>`
- [ ] 定向 vitest（`poster-share` / `gallery` / `effects-dispatch` / `ui-golden` / `beads-shell`）：`<待填>`
- [ ] `pnpm run verify`：`<待填 PASS / WARN / SKIP / FAIL>`

---

## §3 工程红线自查（L1–L6 / §3 / §20 / ES5）

- [ ] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`。
- [ ] **L2 / L3**：`games/beads/src/**` 零 `import 'cc'`，零 `wx.` / `window.` / `document.` 直接访问。
- [ ] **L4**：零 `Math.random()`。
- [ ] **L5**：`buildPosterRenderModel` 与 `drawGalleryCardPage` 纯只读、不持有/不修改游戏状态。
- [ ] **L6**：`game/beads-shell.ts → ui/poster-export.ts → view/poster-view.ts` 单向无环；零新增 `game/ → view/` 运行时依赖。
- [ ] **§3 / §20**：零硬编码 `#rrggbb` / `rgba()`，零 `overlay ===` / `phase ===` 视图判断，双钮热区与绘制同源 `GALLERY_GEO`。
- [ ] **文案红线**：动态分享标题恒 ≤ 30 字，不含 `拼豆小铺` / `免费` / `无限` / `一颗一颗` / 皮肤款数。

---

## §4 验收场景核对（Scenarios 1–7）

- [ ] Scenario 1：纪念卡双钮几何（`cardBack` + `cardShare`）与命中同源，总览页保持单钮 `back`。
- [ ] Scenario 2：5:4（`640×512`）纯矢量离屏渲染与 `canvas.width/height` 显式写入，透传 `galleryPreviewStyle` 且不改 `play.beadStyle`。
- [ ] Scenario 3：`wx-temp`（`toTempFilePathSync`）与 `data-url`（`toDataURL`）导出路径与 `onPosterExported` / `galleryShareHint`。
- [ ] Scenario 4：动态炫耀文案红线、≤ 30 字截断保护与老档安全降级。
- [ ] Scenario 5：`SocialPort.share` + `setPassiveShare` 同步与去重（不重复调 `services.share`，`NullSocialPort` 时安全回落 `services.share`）。
- [ ] Scenario 6：无画布或全链路异常优雅降级回 `share-card.jpg`，绝不抛错、零玩法副作用。
- [ ] Scenario 7：`FinishPanel`「炫耀」经 `onShareRequest` 升级动态海报导出，脱离壳独立 `BeadsGame` 仍兼容 `fireShare`，`ui-golden` 全绿零漂移。

---

## §5 执行端工具调用清单与偏差披露

- **工具调用摘要**：`<待填>`
- **偏差或环境披露**：`<待填；无则写「无」>`

---

## §6 独立盲审记录（规划 / 盲审端填写）

> *(执行端请勿填写本节。)*
