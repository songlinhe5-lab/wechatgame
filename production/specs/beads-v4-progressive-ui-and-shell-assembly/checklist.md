# Checklist — beads-v4-progressive-ui-and-shell-assembly (`WXG-T-1360`)

## 1. 范围与工程铁律
- [x] 仅改动 `spec.md §3` 硬白名单文件；零越界修改 `systems-index.md`、`palette.ts`、`play-page.ts`、`locate-vfx.ts`、`signin-content.ts`、golden/seal 夹具、27 份存量 shell 单测。
- [x] 零触碰 / 零暂存并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`。
- [x] 0 PNG / 0 新音效；`L1` 零手改 `.scene/.prefab/.meta`；`L2/L3` 无 `cc`/DOM/`wx` 泄露；`L4` 零 `Math.random()`；`L5` `progressive-ui.ts` 纯无状态且热路径零分配。

## 2. 核心契约与 Q2=A 防线
- [x] `BeadsShellOptions.progressiveUnlock?: boolean` 默认 `false`（走 `legacyFullUnlock: true`）。
- [x] 仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与 `progressive-ui-and-shell.test.ts` 显式传 `progressiveUnlock: true`。
- [x] `meta-state.ts` 薄膜暴露 `apprenticeRank` / `seenGuideMask` / `seenNoticeMask` 并同步 `applyMergedMeta`（不升 `META_SAVE_VERSION`）。
- [x] `clearSkinsShortcutVisible` 严格仅在 `coins >= 150` 为 `true`（149 豆假、150 豆真）。
- [x] 展厅零重构复用 `wood-controls.ts::drawWoodDualTabs`；签到沿用 `signin-content.ts:453` 兼容门。
- [x] 结算明信片轻分享复用 `exportPosterImage` + `sharePoster`（`poster-export.ts`）。

## 3. 验收场景（spec §5）
- [x] 场景 1：L01 / L02 / L03 / L05 / L09 五帧命令流目检全过（无第 13 钮、L01–L03 未开槽位画静物零文字）。
- [x] 场景 2：真输入链点击隐藏钮全吞（零路由、零弹窗、零音效）。
- [x] 场景 3：`MetaNoticeQueue` 单槽出队（优先级 `feature_unlock > s12_stamp_banner > powerup_first_gift`）且 `seenNoticeMask` 持久化。
- [x] 场景 4：展厅双页签 `'工坊研习' | '手艺印章'`、L09 汇总短签与一次性过渡泡验证通过。
- [x] 场景 5：签到单页兼容门与 `DailyPrepUnlockFilter` 过滤验证通过。
- [x] 场景 6：结算下关预告、学徒晋升/A02 毕业/A03 正向文案、`coins >= 150` 装扮条、Boss/新纪录明信片轻分享验证通过。
- [x] 场景 7：L01–L03 免扣体力、A00 茶歇、梯次豆 `arcIndex`、晋升音效 `sfx_apprentice_rankup` + `apprentice:rankup` 埋点、L09 `flushDeferredStamps` 验证通过。
- [x] 场景 8：默认 `progressiveUnlock: false` 下存量 shell 测试全绿、`ui-golden` **15/15**、`bead-style-seal` **12/12** 零漂移。

## 4. 门禁与收尾
- [x] 定向 Vitest 全绿（贴出套件数与用例数）。
- [x] `pnpm run framework:sync:check` PASS。
- [x] `pnpm run verify` 结果如实披露（若仅 `check:cocos-mask` 因既有旧构建产物失败，按 K-243 如实记为 `26/27 PASS` 并列明缺失资源名）。
- [x] `node tools/scripts/check-tasks.mjs` 与 `node tools/scripts/check-ide-links.mjs` PASS。
- [x] `git status -s` 核对干净提交，无 `--no-verify`、无强推。

## 5. `[WXG-T-1363]` 裁定追记（2026-12-22 · 真机首启）

- **用户裁定**：删除小程序重装（本地档清空）后主界面橱窗空屏不可接受——“即使初始状态也需要有 A00 关的 boss 图案在橱窗里”。
- **改法**（只动视图腿，零壳层 / 零新资产）：`meta-menu.ts` 的渐进门控由**整块走马灯**收窄为**只导航腿**（`withNav`）——展品（豆面 + 木牌两行）在 L01–L03 恒画，`carouselAndLevels` 为假时只撤 ◀▶ 翻页与相邻页滑动；`progressive-ui.ts` 删除 `clipBox` 内的静物占位腿（0.14 暖木静物不再叠在豆面之下）。入口槽位的静物陈设（场景 1 所述）**不变**。
- **点击腿同源**：橱窗 → 选关的热区仍由 `beads-shell.ts::_hiddenByProgressive` 在命中层吞（`meta-menu.ts` 热区同样受门控）⇒ “看得见但进不去”属预期。
- **兼容**：`progressiveUnlock` 关 / `flags === undefined` ⇒ `withNav = true`，逐字旧行为 ⇒ `ui-golden` **15/15** 零漂移。
- **专项**：`tests/progressive-ui-and-shell.test.ts` 新增一条断言（L01 有 `clip` + `polygon > 100` + `ARCS[0].title` + `第 1 关` + 无 `‹/›`；cleared=5 时 `›` 回来），该套件 **27/27**。
- **真机收口**：本波五帧（L01/L02/L03/L05/L09）+ 删档重装恢复已并入 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md` 的 `V4-01..V4-06`。

## 6. `[WXG-T-1364]` 真机回填追记（2026-12-22 · `V4-06` 一条缺陷）

- **真机结果**：`V4-06` 首帧橱窗有 A00 展品 ✅、无二次新手引导 ✅；**但 `boot.sync` 回灌后入口与导航腿未按真实进度展开** ❌（缺陷 #1，P0）。
- **根因**：本套件总装的进度腿回调 `beads-shell.ts::onProgressApplied` 只 `applyMergedSave`，不标脏不重算，而 `clearedCount` 真源在进度档——即 §2 矩阵的**事件腿覆盖缺口**（只覆盖了 meta 腿），非 §3 冻结常量偏差。
- **修法**：进度腿自刷（`_markProgressiveDirty` + `_refreshProgressive` + `_applyApprenticeFlow`，均为幂等写，⛔ 不弹窗）；src + cocos 镜像同步。沉淀 **K-270**。
- **判据面提醒**：清档态与「回灌未刷」画面同形 ⇒ 本波五帧的「入口不全」不可单独当 L01 正确性证据，须配合 `V4-01`（真无云档）或单测单腿夹具（已落 `progressive-ui-and-shell.test.ts` 末段，28/28）。
