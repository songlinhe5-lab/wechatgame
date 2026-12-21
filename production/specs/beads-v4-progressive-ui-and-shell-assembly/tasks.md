# Tasks — beads-v4-progressive-ui-and-shell-assembly (`WXG-T-1360`)

## 可直接粘贴给执行端的启动 Prompt（`wxgame-handoff-exec`）

```text
请以 wxgame-handoff-exec 模式执行交接包 WXG-T-1360（beads-v4-progressive-ui-and-shell-assembly）。
Base Commit: 966e0d2c6dd779aba58c7b9dee5e8570f9d1a01b
交接三件套：
- production/specs/beads-v4-progressive-ui-and-shell-assembly/spec.md
- production/specs/beads-v4-progressive-ui-and-shell-assembly/tasks.md
- production/specs/beads-v4-progressive-ui-and-shell-assembly/checklist.md

硬约束：
1. 严格遵守 spec.md §3 硬白名单与 L1–L5 铁律；0 PNG / 0 新音效 / 零改 systems-index.md、palette.ts、play-page.ts、locate-vfx.ts、signin-content.ts、golden/seal 夹具与 27 份存量 shell 单测。
2. 严禁暂存或修改并发脏件：games/beads/package.json、production/plans/2026-12-21-beads-architecture-refactor-plan.md（K-045）。
3. 严格落实用户拍板 Q2=A：BeadsShellOptions.progressiveUnlock?: boolean 默认 false（legacyFullUnlock: true）；仅 BeadsBootstrap.ts、dev/harness/main.ts 及新增专项测试显式传 true。
4. 门禁口径（K-243）：跑定向 Vitest、node tools/scripts/check-tasks.mjs、node tools/scripts/check-ide-links.mjs 与 pnpm run verify；若 check:cocos-mask 因既有陈旧构建产物（games/beads/cocos/build/wechatgame 缺 ui_btn_side_wood_normal / ui_btn_dialog_close）FAIL，严禁伪造或重编构建掩盖，在报告中如实记为 26/27 PASS 并逐字注明原因。
5. 若遇到 kb:sync 提示新补号 0 且误截断 knowledge/CHANGELOG.md，请 git checkout -- knowledge/CHANGELOG.md 还原后再提交。
6. 完成后提交（不加 --no-verify）并回传工具调用清单与改动摘要，供 Antigravity 执行 wxgame-handoff-review 盲审。
```

---

## 原子任务拆解（按序执行）

- [x] **T1 — 纯视图辅助模块 `progressive-ui.ts`**：新建 `games/beads/src/view/progressive-ui.ts`，实现 `drawMenuTableStillLifeProps`、`drawCatPawSpotlightBubble`（≤12 字、纯矢量猫爪印章 0 PNG）、`drawApprenticeStudyLeg`、`drawL09StampsTransitionBubble`、`clearNextTeaserText`、`clearApprenticeUnlockText`（零状态、零裸 hex、零热路径分配）。
- [x] **T2 — 契约扩展与 `meta-state.ts` 薄膜持久化**：
  - 在 `games/beads/src/game/meta-state.ts` 为既有 `BeadsMeta` 扁平字段暴露 `apprenticeRank` / `setApprenticeRank`、`seenGuideMask` / `setSeenGuideMask`、`seenNoticeMask` / `setSeenNoticeMask` 并同步 `applyMergedMeta`（零升版）；
  - 在 `games/beads/src/view/meta-types.ts` 新增 `MetaNoticeBubbleView`、`ApprenticeStudyView` 与 6 个可选字段（及可选 `unlockFlags?: ProgressiveUnlockState`）；
  - 在 `games/beads/src/game/state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts` 新增 4 个中性缺省字段：`clearApprenticeUnlockLine`、`clearNextTeaserLine`、`clearSkinsShortcutVisible`、`clearPostcardShareVisible`。
- [x] **T3 — 主界面、展厅与结算视图接线**：
  - `games/beads/src/view/meta-menu.ts`：按 `progressiveUnlock === true` 门控 12 钮子集（复用 `announcementsVisible === false` 零绘制模式）、未开槽位调 `drawMenuTableStillLifeProps`、有 `activeMetaNotice` 时调 `drawCatPawSpotlightBubble`；
  - `games/beads/src/view/gallery-view.ts`：复用 `drawWoodDualTabs`，右页签文案按 `galleryRightTab` 切 `'工坊研习' | '手艺印章'`，挂载 `drawApprenticeStudyLeg`、L09 汇总条短签与一次性过渡泡；
  - `games/beads/src/systems/clear-panel.ts` + `games/beads/src/view/view-model.ts` + `games/beads/src/game/beads-game.ts`：新增 `'open-skins-shortcut' | 'share-postcard'` 动作与矩形、`setClearProgressiveMeta`、`onOpenSkinsFromClear` / `onShareClearPostcard` 回调，缺省零绘制命令。
- [x] **T4 — `beads-shell.ts` 全量总装 + 两端开关开启**：
  - 新增 `BeadsShellOptions.progressiveUnlock?: boolean`（默认 `false`）；
  - 接线 `ApprenticeFacts` / `ProgressiveUnlockFacts`、隐藏钮吞点击、`MetaNoticeQueue` 单槽出队与 `seenNoticeMask` 持久化、`applyApprenticeFlowModifiers`、`setPowerupBarVisible`、`setInRunGuidesEnabled`、`setSeenGuideMask` & `in_run_guide` 回写、L01–L03 `shouldChargeStartStamina`、A00 `tryGrantApprenticeTeaBreak`、`grantClearCoins(..., arcIndex)`、晋升 `sfx_apprentice_rankup` + `apprentice:rankup`、`evaluateStampsWithGate`/`flushDeferredStamps` + `s12_stamp_banner`、`getDailyPrepViewData(..., filter)` 与签到兼容门、装扮直达（严格 `coins >= 150`）与 `poster-export.ts` 明信片轻分享、L09 过渡泡；
  - 仅在 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` 与 `dev/harness/main.ts` 显式传 `progressiveUnlock: true`。
- [x] **T5 — 专项测试与 5 帧命令流目检**：
  - 新建 `games/beads/tests/progressive-ui-and-shell.test.ts`，覆盖 spec §5 全部 8 个场景（含 L01/L02/L03/L05/L09 五帧命令流断言、真输入链吞点击、`coins = 149 vs 150` 边界、Q2=A 默认关零漂移）；
  - 运行定向 Vitest（含 `progressive-ui-and-shell`、`apprentice-track`、`progressive-unlock`、`e4-e6-locate-and-guide-ui`、27 份存量 shell 相关测试、`ui-golden` 15/15、`bead-style-seal` 12/12）。
- [x] **T6 — 镜像同步与门禁收尾**：
  - 运行 `pnpm run framework:sync`（若有镜像改动）与 `pnpm run verify`；如实按 K-243 记录 `check:cocos-mask` 状态；
  - 核对 `git status -s` 零越界、零夹带脏件（`games/beads/package.json` 与 `2026-12-21-beads-architecture-refactor-plan.md`），勾选 `checklist.md` 后提交。

---

## Review Fix Queue

_（待盲审按需追加 `T-Fix-*`；当前无条目。）_
