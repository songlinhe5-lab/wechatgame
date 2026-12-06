# TODO-MT-03：禅意无倒计时重拼模式（Zen Mode）Spec

- **Feature**: `beads-mt-03-zen-mode`
- **Task ID**: `WXG-T-1189`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（跨越玩法状态机与计时器隔离、展厅纪念卡入口与结算/暂停 UX、对局 HUD 与音频表现、反污染门禁测试四域；零改动 `packages/framework/**`、`SAVE_VERSION(7)` 与 `systems-index.md §3` 冻结常量）
- **Base Commit**: `5252fb649aa570084cddf2a96f427c4a72168755`
- **用户拍板裁定（2026-12-06）**：
  - **Q1 = A（入口落位与关卡范围）**：仅展厅纪念卡（`gallery-card`）单入口，支持**已通关画作**无压重拼；纪念卡底部改为对称三钮「返回 / 禅意重拼 / 分享海报」（各 `156×88 ≥ TOUCH_MIN(88)`，间距 `14`，与 `cardInfo` 齐边）；不动 `level-detail` Figma `92:36` 稿面，**零 UI 金样本漂移**；
  - **Q2 = A（体力与局内道具/托盘策略）**：免体力（0 心进入与重玩），隐藏并禁用道具栏（防在 0 奖励局误耗账号级永久免费额度或 100 豆），托盘维持 12 槽且隐藏/禁用广告扩槽（零广告打断，全库关卡均已验证 12 槽可解）；主线星级、豆子、解锁位、首通账、品质分、榜单、崩溃快照、回放录槽与 LV-04 校准样本强制**零写入**；
  - **Q3 = A（HUD 与过关结算）**：顶栏胶囊保持 `220×64` 原几何但去除时钟与数字，柔和显示「禅意模式」（零告急红与心跳音），左上隐藏主线总星；完整保留 1400ms 烫熨融合成型演出（`TODO-AV-01`）与 ASMR 五声音阶/材质触觉（`TODO-AV-02/03/04`）；结算木牌切「禅意完工」态（隐藏金星、`+N 豆` 与星级差距提示），按钮为「再拼一次 / 分享 / 回展厅」；
  - **Q4 = A（内核架构形态）**：扩展一等模式 `GameMode = 'normal' | 'sprint' | 'zen'` + `BeadsGame.startZenLevel(index)`，编译期穷举所有模式分支，强制零污染主线进度游标与周边系统；零改动 `packages/framework/**`、`SAVE_VERSION(7)` 与 `§3` 冻结常量。
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §4.3 & Track E TODO-MT-03`
  - `games/beads/design/gdd/systems-index.md §3.5 / §3.6 / §3.7 / §3.14`（冻结常量唯一真源；本单零改动）
  - `docs/architecture/control-manifest.md §0 / §2 / §3 / §5 / §20`（L1–L6、热路径零分配、零裸 hex、UI 架构守则）
  - `production/specs/beads-mt-01-gallery/spec.md` & `production/specs/beads-mt-02-poster-share/spec.md`（展厅纪念卡与动态海报前置契约）
  - 知识库同域教训：`K-045`（并发脏文件隔离）、`K-046`（领号认全局最大）、`K-089`（禁假绿守卫）、`K-175`（门禁与产物同步）、`K-243`（存量/环境红只报不修）、`K-245`（多帧对比防浅拷别名）。

---

## 1. Why

当前「千面拼豆」已完成展厅收藏（`TODO-MT-01` / `WXG-T-1186`）与成品海报分享（`TODO-MT-02` / `WXG-T-1187`），但玩家想重温已通关画作的拼豆与 ASMR 烫熨手感时，仍必须承受倒计时、体力消耗与星级评价压力。`TODO-MT-03` 从展厅纪念卡接入一等「禅意无倒计时」重拼模式：零倒计时、零失败、零体力、零广告与零主线污染，让玩家专注拼豆手势、ASMR 音阶与 1400ms 烫熨仪式，完工后可一键再拼、直出动态海报分享或无缝回到展厅。

---

## 2. What Changes

- `games/beads/src/game/state.ts`：`GameMode` 扩展为 `'normal' | 'sprint' | 'zen'`（不增删 `BeadsSnapshot` 字段，零改动 `snapshot-shards.ts`）。
- `games/beads/src/game/beads-game.ts`：新增 `startZenLevel(index)` 与主线游标保护 `_zenSavedLevelIndex`（退回菜单/展厅时完整还原普通关 `levelIndex`）；`zen` 下停用倒计时/超时失败/道具/扩槽/新手引导/Boss 加时，过关 `level-clear` 零写档零发豆零发 `level:cleared` 但完整播放 1400ms 烫熨演出；保留 ASMR 音阶与材质反馈。
- `games/beads/src/game/beads-game/snapshot-projection.ts`：`zen` 下投影 `remaining = 0`、`timeTotal = 0`、`urgent = false`、`trayCanExpand = false`、`clearReplayAvailable = false`。
- `games/beads/src/game/beads-game/hud-router.ts` & `control-map.ts`：`zen` 下跳过道具卡与扩槽钮命中；`ControlMap.clearPanelOptions()` 新增冻结单例 `CLEAR_OPTS_ZEN`（热路径零分配）。
- `games/beads/src/game/beads-game/panel-router.ts`：`level-clear` 在 `zen` 下将 `'next'` 路由至免体力 `retryLevel()`、`'retry'` 路由至动态海报 `share()`、`'menu'` 路由至 `openMenu()`。
- `games/beads/src/game/beads-game/crash-snapshot-io.ts`：`write()` 在 `zen` 下早退零读写（不污染普通关残局）；`capture()` 显式收窄 `CrashMode`。
- `games/beads/src/replay/recorder.ts`：`tick(game)` 在 `zen` 下早退，既不入录也不覆盖玩家上一局普通关 `lastRecording`。
- `games/beads/src/systems/clear-panel.ts`：新增 `ZEN_CLEAR_PANEL_TITLE = '禅意完工'`，`ClearPanelOptions` 新增可选 `mode?: GameMode`，`clearPanelLabel` 在 `zen` 下输出 `'再拼一次' / '分享' / '回展厅'`。
- `games/beads/src/config/tuning/gallery.ts`、`view/meta-types.ts`、`view/meta-layout.ts`、`view/gallery-view.ts`：纪念卡底部双钮扩展为对称三钮 `cardBack / cardZen / cardShare`（各 `156×88`，间距 `14`），新增动作 `'gallery-start-zen'`。
- `games/beads/src/game/beads-shell.ts`：接入 `'gallery-start-zen'`（校验已通关关，免体力进禅意）、`_zenReturnToGallery` 标志与 `showMenu()` 无缝回展厅并保留当前浏览章下标、`onCommandApplied` 禅意早退。
- `games/beads/src/view/play-page.ts` & `view/view-model.ts`：禅意对局隐藏道具带与左上总星、顶栏胶囊静默渲染「禅意模式」；禅意结算面板渲染「禅意完工」与作品名/无压完工副文；暂停面板文案适配「重新开始 / 回展厅」。
- `games/beads/tests/zen-mode.test.ts`（新增）+ `games/beads/tests/poster-share.test.ts`（更新 Scenario 1 纪念卡底部三钮几何断言）+ `pnpm run framework:sync` 自动同步 16 份 Cocos 镜像。

---

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名、枚举与常量在此锁定；零改动 `packages/framework/**`、`systems-index.md §3`、`SAVE_VERSION(7)` 与 `palette.ts`/`wood-palette.ts`（零裸 `#rrggbb` / `rgba(...)`）。

### 3.1 一等模式与内核隔离契约（`Q4 = A`, `Q2 = A`）

- `games/beads/src/game/state.ts`:
  ```ts
  export type GameMode = 'normal' | 'sprint' | 'zen';
  ```
- `games/beads/src/game/beads-game.ts`:
  ```ts
  /** 以「禅意无倒计时」模式装配指定关（免体力、零存档/星/豆/榜单/校准样本污染）。 */
  startZenLevel(index: number): void;
  ```
  - **入参保护**：`const idx = Number.isFinite(index) ? Math.floor(index) : 0; const clamped = Math.max(0, Math.min(idx, this._levels.length - 1));`
  - **主线游标保护**：进入禅意前若 `this._mode !== 'zen'`，缓存 `this._zenSavedLevelIndex = this._levelIndex`；调用 `exitToMenu()` 时若 `this._mode === 'zen'`，先将 `this._mode = 'normal'`，并把 `this._levelIndex` 还原为 `this._zenSavedLevelIndex`（随后清 `null`），确保主菜单「开始游戏」与走马灯定位零漂移。`goToLevel` / `startNormal` / `startSprintRun` / `restartRun` 均清空 `_zenSavedLevelIndex = null`。
  - **倒计时与超时关闭**：
    - `_stepPlaying(dt)`：仅当 `this._mode !== 'zen' && this._clockArmed` 时调用 `this._timer.tick(dt)`；禅意局推进任意长 `dt` 均不发 `timer:tick` / `timer:urgent` / `level:failed`，不入 `game-over`；
    - `_maybeColorCue(colorIdx)`：单色齐备提示照常触发；Boss 加时门保持 `this._mode === 'normal'`（不发 `timer:bonus`）。
  - **道具与扩槽双保险禁用（`Q2 = A`）**：
    - `usePowerup(type)`、`confirmPowerupBuy()`、`requestTrayExpand()`、`expandTray()` 在 `this._mode === 'zen'` 时直接 `return false`（零状态变化、零事件、零扣费、零广告）；
    - `HudRouterHost` 新增 `readonly mode: GameMode`，`HudRouter.route` 与 `ControlMap.hitUi` 在 `mode === 'zen'` 时跳过 `hitPowerupCard` 与 `hitExpandButton`；
    - `HudRouterHost.trayCanExpand` 与 `ControlMapHost.trayCanExpand` 接线改为 `self._mode !== 'zen' && self._tray.canExpand`。
  - **音频与引导口径**：
    - `attachAudioCues` 第四参 `isNormalMode` 改为 `() => this._mode !== 'sprint'`；`_armPlaceCombo` 与 `_emit` 中 `combo:break(timeout)` 去震门同步改为 `this._mode !== 'sprint'`（禅意局保留普通关 ASMR 五声音阶与材质触觉，不播冲刺连击音、停顿断连静默）；
    - `_isOnboardingActive()` 与 `snapshot-projection.ts` 的 `s.onboarding` 维持 `mode === 'normal'`（禅意局零软引导）。
  - **禅意过关零污染（`level-clear` `onEnter`）**：
    - `game._mode === 'zen'` 时独占分支：
      1. `game._fx.clearColorWavePending();`
      2. `game._clearElapsed = Math.max(0, game.elapsedPlayingMs / 1000);`
      3. `game._lastStars = 0; game._clearCoins = null;`
      4. **严禁**调用 `_onClearCoins`、`_persistProgress`、`submitRankScore`、`_crashIO.clear`，**严禁**修改 `_starsByLevel` / `_firstClearByUid` / `_settleBestByUid` / `_maxUnlockedLevel` / `_save`，**严禁** emit `level:cleared`（确保 `TimingSampleRing` LV-04 样本与 `analytics-feature` 零污染）；
      5. 清选区（`_tray.deselectAll()`、`_boardSelected = null`），置 `_clearStarsAnnounced = 0`，调用 `game._fx.startWave()` 与 `game._clearPanelPending = true`（完整走 1400ms 烫熨演出 + `onIronSteam`/`onIronDing` + 300ms 快进 + `reduceMotion` 400ms 退化）。
  - **重玩与崩溃快照/回放隔离**：
    - `retryLevel()` 与 `_resetLevelForArtifact()` 在 `this._mode === 'zen'` 时免体力重置当前关、保留 `this._mode === 'zen'` 且**不调用 `_crashIO.clear()`**；
    - `CrashSnapshotIO.write()`：首行 `if (this._host.mode === 'zen') return;`；`capture()` 将 `mode` 收窄为 `CrashMode`（`h.mode === 'sprint' ? 'sprint' : 'normal'`）；
    - `ReplayRecorder.tick(game)`：首行 `if (game.mode === 'zen') return;`；`BeadsShell` 的 `onCommandApplied` 在 `this.play.mode === 'zen'` 时早退。
  - **快照投影（`snapshot-projection.ts`）**：
    - `s.remaining = src.mode === 'zen' ? 0 : Math.max(0, Math.ceil(src.timer.remaining - 1e-9));`
    - `s.timeTotal = src.mode === 'zen' ? 0 : src.timer.total;`
    - `s.urgent = src.mode === 'zen' ? false : (src.timer.remaining <= TIMER_URGENT_T && src.timer.remaining > 0);`
    - `s.trayCanExpand = src.mode === 'zen' ? false : src.tray.canExpand;`
    - `s.clearReplayAvailable = src.mode === 'zen' ? false : src.replayAvailable;`

### 3.2 展厅纪念卡三钮入口与壳层闭环契约（`Q1 = A`）

- `games/beads/src/config/tuning/gallery.ts`（`GALLERY_GEO` 扩展，总览页 `back` 不变）：
  - `cardBack: { x: 132, yDown: 1038, w: 156, h: 88 }`
  - `cardZen: { x: 302, yDown: 1038, w: 156, h: 88 }`
  - `cardShare: { x: 472, yDown: 1038, w: 156, h: 88 }`
  - **几何自证**：`132 + 156 + 14 = 302`，`302 + 156 + 14 = 472`，`472 + 156 = 628`（与 `cardInfo` `x=132, w=496 → [132, 628]` 左右严格齐边），三钮间距 `14px`、零重叠、均 `156×88 ≥ TOUCH_MIN(88)`；`UI_FONT.panelButton`（30px）下 4 字宽 `120px ≤ 156px`，零穿框。
- `games/beads/src/view/meta-types.ts`：`MetaAction` 新增 `'gallery-start-zen'`。
- `games/beads/src/view/meta-layout.ts`：`galleryCardLayout()` 底部生成 `close-gallery-card`（`cardBack`）、`gallery-start-zen`（`cardZen`）、`gallery-share-poster`（`cardShare`）；总览页 `galleryLayout()` 不含 `'gallery-start-zen'`。
- `games/beads/src/view/gallery-view.ts`：`drawGalleryCardPage()` 底部绘制三钮：左 `'返回'`（`'cancel'`）、中 `'禅意重拼'`（`'confirm'`）、右 `'分享海报'`（`'confirm'`），字体均为 `UI_FONT.panelButton`。
- `games/beads/src/game/beads-shell.ts`：
  - `_applyMetaAction` 新增 `case 'gallery-start-zen': return this._startGalleryZen();`
  - `_startGalleryZen()`：校验 `index = this._viewData.galleryCardLevelIndex`、`this._wallBaseLevels[index]` 存在且 `(this.play.starsByLevelRaw[index] ?? 0) > 0`（不满足返回 `false` 零切屏）；**不检查/不扣体力**（0 心亦可放行）；置 `this._zenReturnToGallery = true`；清 `galleryLockedHint` / `galleryShareHint` 与 `pageFade`；`this._phase.resetTo('play')`；`this._emitOverlay(false)`；调用 `this.play.startZenLevel(index)`；返回 `true`。
  - `showMenu()`：在 `exitToMenu()` 前读取 `const returnToGallery = this._zenReturnToGallery && this.play.mode === 'zen'` 并清零 `_zenReturnToGallery`；完成标准 `exitToMenu` / `_replay.discard` / `resetTo('menu')` / `_cancelPageFx` / `_menu.seek` 后，若 `returnToGallery` 为真 ⇒ 调用 `this._openGallery(true)`（`preserveArc = true` 保留当前 `_galleryArc`，单次 `_emitOverlay(true)`）；否则沿用既有 `_emitOverlay(true)` 停主菜单。
  - `_startLevel()`：进入普通关时重置 `this._zenReturnToGallery = false`。

### 3.3 对局 HUD、暂停与禅意完工面板契约（`Q3 = A`）

- `games/beads/src/view/play-page.ts`：
  - 道具带：`if ((dbg & DBG_HIDE_CARDS) === 0 && snap.mode !== 'zen') drawPowerupBand(builder, snap, palette);`
  - 顶栏胶囊（`drawHud`）：
    - `snap.mode === 'zen'` 时：保留 `TIMER_CAPSULE` 纸胶囊与投影，**不画时钟图标、不画倒计时数字、无告急闪烁**；在 `(DESIGN_W / 2, midY)` 绘制 `'禅意模式'`（`fill: palette.textDim`, `font: UI_FONT.hud`, `align: 'center'`, `baseline: 'middle'`）；跳过左上 `★${snap.starsTotal}` 文本；右上 `LV ${snap.levelIndex + 1}/${snap.levelCount}` 纸 chip 保留。
    - `snap.mode !== 'zen'` 时：命令流与改前逐字节一致（**零金样漂移**）。
- `games/beads/src/systems/clear-panel.ts`：
  ```ts
  export const ZEN_CLEAR_PANEL_TITLE = '禅意完工';
  export interface ClearPanelOptions {
    readonly lastLevel: boolean;
    readonly showReplay?: boolean;
    readonly mode?: GameMode;
  }
  export function clearPanelLabel(id: ClearPanelAction, lastLevel: boolean, mode: GameMode = 'normal'): string;
  ```
  - `mode === 'zen'` 文案表：`'next' → '再拼一次'`（200px 橙主钮，4×44=176 ≤ 200）、`'retry' → '分享'`（124px 奶油次钮，2×34=68 ≤ 124）、`'menu' → '回展厅'`（130px 奶油次钮，3×34=102 ≤ 130）、`'replay' → '回放'`（隐藏不可点）。
  - `mode !== 'zen'` 文案与改前逐字一致。
- `games/beads/src/game/beads-game/panel-router.ts`：
  - `case 'level-clear'` 当 `h.mode === 'zen'`：`'next'` → `h.retryLevel()`、`'retry'` → `h.share()`（复走 MT-02 动态海报管线）、`'menu'` → `h.openMenu()`（回展厅）、`'replay'` 不可达忽略。
- `games/beads/src/view/view-model.ts`：
  - `drawClearPanel`：`snap.mode === 'zen'` 时标题绘 `ZEN_CLEAR_PANEL_TITLE`（`'禅意完工'`）；跳过金星循环、`+N 豆` 与星级差距提示；在 `layout.starsY` 绘作品名（`critLevel?.name || snap.levelName`）、在 `layout.timeY` 绘 `'无压烫熨完工'`（均用 `palette.clearTextInk` + 深棕阴影，`UI_FONT.clearTime` / `bodyFont(snap.largeText, 'sub')`）；按钮文案调用 `clearPanelLabel(button.id, snap.clearLastLevel, snap.mode)`；普通模式命令流逐字节不变。
  - `panelLabel`（暂停面板）：`'restart'` 在 `zen` 返回 `'重新开始'`，`'go-menu'` 在 `zen` 返回 `'回展厅'`；普通/冲刺模式逐字不变。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。零新增 `src/` 文件 ⇒ 零新增 `.ts.meta`。

### 允许新增
- `games/beads/tests/zen-mode.test.ts`

### 允许修改
- `games/beads/src/config/tuning/gallery.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game/panel-router.ts`
- `games/beads/src/game/beads-game/crash-snapshot-io.ts`
- `games/beads/src/replay/recorder.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/view-model.ts`
- 上述 16 份 `games/beads/src/**` 对应的 `games/beads/cocos/assets/scripts/game/**` 镜像件（仅由 `pnpm run framework:sync` 自动写入，严禁手改）
- `games/beads/tests/poster-share.test.ts`（仅同步更新 Scenario 1 纪念卡底部三钮对称几何断言）
- `production/specs/beads-mt-03-zen-mode/tasks.md`
- `production/specs/beads-mt-03-zen-mode/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**`（含 `contracts/**` 与 `contracts.lock.json`）及 `games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md`（零 §3 冻结常量变动）
- ⛔ `games/beads/src/game/save-schema.ts`、`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/cloud-sync.ts`（`SAVE_VERSION` 维持 7）
- ⛔ `games/beads/src/view/palette.ts`、`games/beads/src/config/wood-palette.ts`（零新增色键与裸 hex）
- ⛔ `games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/config/tuning/level-detail.ts`（不动关卡详情 Figma 稿面）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 与 `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（11 态金样与盘面封箱零漂移）

---

## 5. Out of Scope（明确不做）

- ❌ 在 `level-detail`（关卡详情）或主菜单新增第二禅意入口，或允许未通关画作开启禅意模式
- ❌ 在禅意模式开放 24/48 槽免费扩槽或道具使用、或任何激励广告位
- ❌ 禅意模式新增独立存档统计（如「禅意完成次数」）、修改 `SAVE_VERSION` 或新增成就奖励
- ❌ `TODO-MT-04`（每日同图挑战与好友榜）与 `TODO-MT-05`（结算 2× 领豆 / 材质体验卡 IAA）
- ❌ 新增任何 `.png` 位图或 `.mp3` 音频资产

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 展厅纪念卡三钮几何同源与 0 心免体力进禅意
- **WHEN** 玩家体力 `stamina = 0`、主线游标位于 L3（`levelIndex = 2`）、L1 已通关（`stars = 3`），从主菜单打开展厅 → 打开 L1 纪念卡 → 点击中间「禅意重拼」（`gallery-start-zen`）
- **THEN** 纪念卡底部三钮 `cardBack / cardZen / cardShare` 均为 `156×88`、间距 `14`、零重叠且与 `cardInfo` 齐边；点击「禅意重拼」成功切入 `screen === 'play'`、`play.mode === 'zen'`、`play.levelIndex === 0`、`play.phase === 'playing'`，体力仍为 `0`（不弹体力不足、不拉广告），总览页无 `gallery-start-zen`。

### Scenario 2: 无倒计时永不超时、无告急与 HUD 柔和呈现
- **WHEN** 禅意局中完成首步有效操作（在普通关会启动倒计时）后持续推进仿真 `2000s`（远超 `LEVEL_TIME_MAX`）
- **THEN** 仍停留在 `phase === 'playing'`（永不入 `game-over`），零 `timer:tick` / `timer:urgent` / `timer:bonus` / `level:failed` 事件；快照恒满足 `remaining === 0`、`timeTotal === 0`、`urgent === false`、`onboarding === false`；渲染指令中顶栏胶囊出现 `'禅意模式'` 且无 `00:` 倒计时文本、无 `★` 总星、无道具带、无扩槽钮。

### Scenario 3: 道具与广告扩槽双保险禁用（触摸 + API）
- **WHEN** 禅意局中分别点击道具带热区、扩槽钮热区，以及直接调用 `usePowerup('windowRestore')` / `requestTrayExpand()` / `expandTray()`
- **THEN** 全部返回 `false` / 不消费，账号级免费道具额度与钱包豆子零变化，零 `powerup:used` / `tray:expanded` 事件，托盘容量恒为 `12`，激励广告零调用。

### Scenario 4: 完整烫熨演出与禅意过关零主线污染
- **WHEN** 玩家在禅意局拼完 L1 最后一颗豆（主线 L1 原记录 `stars = 2`, `firstClear = { elapsedMs: 84320, stars: 2, clearedAtMs: ... }`, `coins = 100`, `maxUnlockedLevel = 2`, 已有普通关 `lastRecording` 与崩溃快照）
- **THEN** 触发 1400ms 烫熨融合成型演出（`waveProgress > 0` → `ironFused === true`，300ms 后支持快进，`onIronDing` 响一次，零星级叮），演出结束后打开 `ClearPanel` 禅意完工态（标题 `'禅意完工'`、无星、无 `+N 豆`、无差距提示、三钮 `'再拼一次' / '分享' / '回展厅'`）；全程**零 `level:cleared` 事件**（`__lv04` / `TimingSampleRing` 计数不变），`starsByLevel` / `firstClearByUid` / `settleBestByUid` / `maxUnlockedLevel` / `coins` / `stamina` / 普通关 `lastRecording` / 普通关崩溃快照全部逐字节不变。

### Scenario 5: 禅意完工三钮闭环（再拼一次 / 动态海报分享 / 回展厅并还原游标）
- **WHEN** 在禅意完工面板依次验证：① 点「分享」（`retry` 槽）→ ② 点「再拼一次」（`next` 槽）→ ③ 暂停点「回展厅」（或完工点「回展厅」`menu` 槽）
- **THEN** ① 走 MT-02 动态海报管线导出 5:4 纯矢量图并派发分享，面板保持开启且零副作用；② 免体力（0 心亦成功）重置 L1 并保持 `mode === 'zen'`、不清除普通关崩溃快照；③ 返回 `screen === 'menu'` 且自动打开 `overlay === 'gallery'`（保留进入前的 `_galleryArc` 章节下标），且 `play.mode === 'normal'`、`play.levelIndex` 完整还原为进入禅意前的主线关（L3，`index = 2`）。

### Scenario 6: 边界与异常拦截（未通关关 / 越界下标 / 后台暂停）
- **WHEN** ① 对未通关关强行触发 `gallery-start-zen`；② 调用 `startZenLevel(-5)` / `startZenLevel(99999)` / `startZenLevel(Number.NaN)`；③ 禅意局中触发 `onPause()` 模拟切后台
- **THEN** ① 返回 `false`、留在原界面零切屏；② 下标安全钳位到 `[0, levelCount - 1]` 且正常进入 `zen` `playing` 无抛错；③ 暂停面板显示「继续 / 托管 / 重新开始 / 回展厅」，`CrashSnapshotStore` 零写入且既有普通关快照原封不动。

### Scenario 7: 全量金样、封箱基线与工程门禁零回归
- **WHEN** 运行 `ui-golden.test.ts`、`bead-style-seal.test.ts`、`snapshot-shards.test.ts`、`poster-share.test.ts`、`gallery.test.ts` 与 `pnpm run verify`
- **THEN** 全部 11 态 UI 金样本与 S3 封箱基线**零修改直接全绿**，`framework:sync:check`、`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:tasks`、`verify` 全绿。
