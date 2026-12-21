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
- [ ] 展厅零重构复用 `wood-controls.ts::drawWoodDualTabs`；签到沿用 `signin-content.ts:453` 兼容门（待 T-Fix-01 收口：`_hitMetaGated` 需传同源 `hitSigninTab`）。
- [x] 结算明信片轻分享复用 `exportPosterImage` + `sharePoster`（`poster-export.ts`）。

## 3. 验收场景（spec §5）
- [x] 场景 1：L01 / L02 / L03 / L05 / L09 五帧命令流目检全过（无第 13 钮、L01–L03 未开槽位画静物零文字）。
- [x] 场景 2：真输入链点击隐藏钮全吞（零路由、零弹窗、零音效）。
- [ ] 场景 3：`MetaNoticeQueue` 单槽出队（优先级 `feature_unlock > s12_stamp_banner > powerup_first_gift`）且 `seenNoticeMask` 持久化（待 T-Fix-02 收口：`_readMenuInput()` 生产输入链未调 `_dismissMetaNotice()`）。
- [ ] 场景 4：展厅双页签 `'工坊研习' | '手艺印章'`、L09 汇总短签与一次性过渡泡验证通过（待 T-Fix-02 收口：「工坊研习」页需清翻页幽灵热区）。
- [ ] 场景 5：签到单页兼容门与 `DailyPrepUnlockFilter` 过滤验证通过（待 T-Fix-01 收口：绘制与命中版式错位）。
- [ ] 场景 6：结算下关预告、学徒晋升/A02 毕业/A03 正向文案、`coins >= 150` 装扮条、Boss/新纪录明信片轻分享验证通过（待 T-Fix-03、T-Fix-04 收口：同 Y 叠字、快捷钮迁顶与 `isNewBest` 判据收紧）。
- [ ] 场景 7：L01–L03 免扣体力、A00 茶歇、梯次豆 `arcIndex`、晋升音效 `sfx_apprentice_rankup` + `apprentice:rankup` 埋点、L09 `flushDeferredStamps` 验证通过（待 T-Fix-05 收口：补云合并重注、去冗余刷新与两项实测断言）。
- [x] 场景 8：默认 `progressiveUnlock: false` 下存量 shell 测试全绿、`ui-golden` **15/15**、`bead-style-seal` **12/12** 零漂移。

## 4. 门禁与收尾
- [x] 定向 Vitest 全绿（贴出套件数与用例数）。
- [x] `pnpm run framework:sync:check` PASS。
- [x] `pnpm run verify` 结果如实披露（若仅 `check:cocos-mask` 因既有旧构建产物失败，按 K-243 如实记为 `26/27 PASS` 并列明缺失资源名）。
- [x] `node tools/scripts/check-tasks.mjs` 与 `node tools/scripts/check-ide-links.mjs` PASS。
- [x] `git status -s` 核对干净提交，无 `--no-verify`、无强推。
