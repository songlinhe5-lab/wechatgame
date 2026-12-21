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

> **一轮独立盲审结论（2026-12-21 · `2c36802bb..894ef4fa5`）：FAIL（0 P0 / 5 P1 / 0 P2）**
> - **白名单追认记注**：`games/beads/src/game/beads-game-types.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/game/beads-game-types.ts`）系 `BeadsGameOptions` 所在文件，属 `spec.md §2.4` 明确要求但 §3 列表漏记，本轮追认合规；`ctx/index.json` 为 `pre-commit` 自动重建产物，合规。
> - **门禁基线**：定向 10 套 Vitest **202/202 PASS**；`pnpm run verify` **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为既有陈旧构建产物 `check:cocos-mask`，与本单 0 PNG 无关，按 K-243 如实披露）。

- [x] **T-Fix-01（P1）— 修复签到单页兼容门绘制与命中版式错位（`medium` vs `tall`）**
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（`_hitMetaGated` L2216 附近）、`games/beads/tests/progressive-ui-and-shell.test.ts`（+ `framework:sync` 镜像）
  - **具体修改要求**：在 `_hitMetaGated` 中使用与 `_metaViewData`（L3961-3964）同源的门控：`const hitSigninTab = !this._progressiveUnlock || this._unlockFlags?.dailyPrepTabVisible === true ? this._signinTab : undefined;` 并传入 `hitTestMeta`（避免 `dailyPrepTabVisible === false` 时视图画 `medium` 单页日历而命中按 `tall` 双页签算热区，导致 L02–L06 玩家点不到「领取」/「✕」且留 `signin-tab-*` 幽灵热区）。在专项测试补测 `cleared = 5` 打开 `signin` 后，点 `metaLayout('signin', ..., undefined)` 算出的 `claim` 与 `close-signin` 中心坐标可真实领签与关闭。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts tests/ui-golden.test.ts`

- [x] **T-Fix-02（P1）— 生产真输入链 `_readMenuInput()` 补关闭回厅通知气泡 + 清展厅「工坊研习」页翻页幽灵热区**
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（`_readMenuInput` L3584-3692、`_hitMetaGated` L2218-2225、`_hiddenByProgressive`）、`games/beads/tests/progressive-ui-and-shell.test.ts`（+ 镜像）
  - **具体修改要求**：
    1. 生产输入通道 `_readMenuInput()` 不走测试钩子 `_dispatchMetaTap`，当前 `this._dismissMetaNotice()` 仅写在 `_dispatchMetaTap` 中，导致真机/Harness 点击永远关不掉猫爪气泡且不写 `seenNoticeMask`（K-038）。在 `_readMenuInput()` 的 `if (snap.justDown)` 分支中（`tapDebugPanel` 判定之后）补调 `if (this._noticeActive !== null) this._dismissMetaNotice();`。
    2. `_hitMetaGated()` 在 `this._progressiveUnlock && this._galleryRightTab === 'apprentice'`（L01–L08「工坊研习」无分页器）时向 `hitTestMeta` 传 `stampsTotal = 0`，并在 `_hiddenByProgressive` 中拦截 `stamps-page-prev` / `stamps-page-next`（当 `this._galleryRightTab === 'apprentice'`），彻底清除幽灵热区。
    3. 专项测试补真 `InputManager`（down/up + `shell.update`）关闭通知气泡并落盘 `seenNoticeMask` 用例，以及 `cleared = 1` 展厅「工坊研习」页点 `stamps-page-next` 返回 `false` 断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts tests/beads-shell.test.ts`

- [x] **T-Fix-03（P1）— 修复结算面板渐进文案与既有辅助行 / 快捷钮叠字压盖**
  - **目标文件**：`games/beads/src/systems/clear-panel.ts`（L381-386）、`games/beads/src/view/view-model.ts`（L1142-1228、L1273-1280）、`games/beads/tests/progressive-ui-and-shell.test.ts`（+ 镜像）
  - **具体修改要求**：
    1. **同 Y 槽互斥防叠字**：`view-model.ts::drawClearContent` 当前无条件在 `layout.hintY` 叠加 `clearApprenticeUnlockLine`、在 `layout.comboBonusY` 叠加 `clearNextTeaserLine`，与既有 `再快X可得N★` / `一气呵成` 及 `连击加时 +N秒` 同坐标叠字。改为：`hintY` 槽位当 `snap.clearApprenticeUnlockLine !== ''` 时优先绘制学徒行并跳过普通差距/连击辅助行（`calmMode` / `clearArtisanOrderTitle` 保留或按优先级单行互斥）；`comboBonusY` 槽位当 `comboBonusText !== ''` 时优先显示连击加时、否则才绘制 `clearNextTeaserLine`，保证同帧 `hintY` 与 `comboBonusY` 各自至多 1 条文本命令（`progressiveUnlock: false` 零改动）。
    2. **快捷钮防遮挡（对齐 v4.6 蓝图 L185）**：将 `skinsShortcutRect` 与 `postcardShareRect` 从覆盖 `hintY`/`comboBonusY` 的底左区（`content.y + 8..62`）迁至内容带顶部三星两侧 `98px` 净空带：左顶 `skinsShortcutRect = rect(content.x + 4, top - 48, 92, 44)`、右顶 `postcardShareRect = rect(content.x + content.w - 96, top - 48, 92, 44)`（或等效确保与星簇 `[content.x+98, content.x+358]`、`timeY`、`newBestBadge`、`rewardY`、`double-coins`、`hintY`、`comboBonusY`、`replay` 全部零交集）。
    3. 在专项测试增加几何零交集断言与 `drawClearContent` 渲染帧同 Y 文本去重断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts tests/clear-panel.test.ts tests/ui-golden.test.ts`

- [x] **T-Fix-04（P1）— 收紧结算「寄明信片」的 `isNewBest` 判据（禁非 Boss 1★/2★ 首通误弹）**
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（`_onProgressiveClear` L3250-3251）、`games/beads/tests/progressive-ui-and-shell.test.ts`（+ 镜像）
  - **具体修改要求**：`beads-shell.ts:3251` 当前 `this.play.lastSettleScore > this.play.clearScorePrevBest` 在每关首通（`prevBest === 0`）哪怕 1★ 也会为 `true`，导致非 Boss 普通关 L01–L08 每关都显示「寄明信片」。改为与结算「新纪录」印章同源：`const isNewBest = this.play.lastStars >= STAR_MAX && this.play.lastSettleScore > 0 && this.play.lastSettleScore > this.play.clearScorePrevBest;`。专项测试补测：非 Boss 关 1★/2★ 首通 ⇒ `clearPostcardShareVisible === false`；Boss 关或 3★ 创纪录 ⇒ `true`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts`

- [x] **T-Fix-05（P1）— 云合并回落重注学徒流、清冗余刷新并补全场景 7 梯次豆与 L09 `flushDeferredStamps` 断言**
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（`cloudSync.onMetaApplied` L1304、`_evaluateAndUnlockStamps` L2998-3005）、`games/beads/tests/progressive-ui-and-shell.test.ts`（+ 镜像）
  - **具体修改要求**：
    1. `cloudSync.onMetaApplied` 回调在 `this._progressiveUnlock` 为真时，继 `_markProgressiveDirty()` 后调用 `this._refreshProgressive()` 与 `this._applyApprenticeFlow()`，确保云合并同步的 `apprenticeRank` / `seenGuideMask` 即刻生效；
    2. 清理 `_evaluateAndUnlockStamps` L3002-3003 冗余双调 `this._refreshStamps()`；
    3. 在专项测试补齐 spec §5 场景 7 缺失的两项实测断言：① `progressiveUnlock: true` 下 A00 普通关首通走 `onClearCoins` 到账梯次豆（10/15/20，与 `progressiveUnlock: false` 的 20/30/40 区分）；② L09 前达成印章条件时 `unlockedStampIds` 保持空（已暂存），通 L09 后触发 `flushDeferredStamps` 追溯发章且 `s12_stamp_banner` 入队。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts`
