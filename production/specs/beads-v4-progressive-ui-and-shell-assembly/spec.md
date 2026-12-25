# Feature Spec — beads-v4-progressive-ui-and-shell-assembly

- **Task ID**: `WXG-T-1360`
- **Target**: `beads`（`games/beads/`）
- **Orchestration Mode**: Wave 2-B2（闭合 Wave 2；强依赖 `WXG-T-1359` 已合入 `966e0d2c6`；合入后解锁 `WXG-T-1356`）
- **Base Commit**: `966e0d2c6dd779aba58c7b9dee5e8570f9d1a01b`
- **Assets / Audio**: 0 Figma / 0 PNG / 0 新音效（全部使用纯矢量暖木原语 + 已合入 `WXG-T-1355` 音效 `sfx_apprentice_rankup` + 既有 `poster-export.ts`）
- **Authoritative Sources**:
  1. 总蓝图：`production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §3.1 / §5.2–§5.4 / §8）
  2. 前置核心：`production/specs/beads-v4-apprentice-and-unlock-core/spec.md`（`WXG-T-1351`，已合入）
  3. 前置对局：`production/specs/beads-v4-play-locate-and-guide-ui/spec.md`（`WXG-T-1359`，已合入 `966e0d2c6`）
  4. 印章规格：`games/beads/design/gdd/craft-stamps.md`（v1.1，L09 统一开张 / L27 授匾交棒）
  5. 海报分享：`games/beads/src/ui/poster-export.ts`（`exportPosterImage` / `sharePoster`）
  6. 命中教训：`K-038`（真输入链自测）、`K-045`（不动无关脏件）、`K-152`（先登后改/镜像同步）、`K-174`（热路径零分配）、`K-186`（L5 只读投影）、`K-243`（存量门禁红如实披露）、`K-267`（断言口径一致性）

---

## 1. 背景与目标

`WXG-T-1351`（Wave 2-A）已交付学徒成长轨、渐进开启纯函数矩阵、`MetaNoticeQueue`、`InRunGuideGate` 与 `BeadsMeta` 扁平字段；`WXG-T-1359`（Wave 2-B1）已交付对局侧 E4–E6 主动寻珠三拍、局内 6 类引导气泡与 `powerupBarVisible` 双端门控。本包完成 **Wave 2-B2**：

1. **主界面 12 钮渐进显隐**（零增第 13 钮；未开槽位以低饱和暖木静物填白、复用 `announcementsVisible === false` 零绘制 + 壳层吞点击模式）；
2. **猫爪印章软聚焦轻气泡**（0 PNG、≤12 字，消费 `MetaNoticeQueue` 单槽出队）；
3. **展厅双页签与 L09 过渡泡**（零重构复用 `wood-controls.ts::drawWoodDualTabs`）；
4. **签到「每日备料单」页签门控**（沿用 `signin-content.ts` 兼容门，透传 `DailyPrepUnlockFilter`）；
5. **结算面板渐进升级**（学徒解锁行、L01–L08 下关预告、严格仅 `coins >= 150` 装扮直达条、A02 毕业 / A03 正向包装、Boss / 新纪录明信片轻分享）；
6. **`beads-shell.ts` 全量总装**（学徒阶位解析、免费体力 / 茶歇、梯次豆、`evaluateStampsWithGate`/`flushDeferredStamps`、`setInRunGuidesEnabled`、`setPowerupBarVisible`、`seenGuideMask`/`seenNoticeMask`/`apprenticeRank` 落盘，以及 L01/L02/L03/L05/L09 五帧命令流目检）。

---

## 2. 详细契约

### 2.1 兼容开关（用户拍板 Q2=A）

- `BeadsShellOptions`（`games/beads/src/game/beads-shell.ts`）新增可选布尔：
  - `readonly progressiveUnlock?: boolean;`（**默认 `false`**）。
- **默认 `false`**：向 `resolveProgressiveUnlock(...)` 传 `legacyFullUnlock: true`，主界面 12 钮全开、展厅右页签恒 `'stamps'`、`powerupBarVisible = true`、`setInRunGuidesEnabled(false)`、L01–L03 照旧扣体力，确保 **27 份存量 shell 单测** 与 **`ui-golden` 15/15、`bead-style-seal` 12/12** 零改动零漂移。
- **仅以下入口显式传 `progressiveUnlock: true`**：
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（`createBeadsShell` 调用处）；
  - `dev/harness/main.ts`（`createBeadsShell` 调用处）；
  - 新增专项单测 `games/beads/tests/progressive-ui-and-shell.test.ts`。

### 2.2 纯视图辅助模块 `games/beads/src/view/progressive-ui.ts`（新建）

**铁律**：纯绘制与纯文案函数；零内部状态（L5）；零 `new` / `map` / `filter` 热路径分配（K-174）；零裸 hex（仅引 `palette.ts` / `WOOD_CONTROL_INK` / `WALNUT_INSET` 等既有 token）；零 `import 'cc'`（L3）；零 `Math.random()`（L4）。

导出以下 6 项：

1. `drawMenuTableStillLifeProps(builder, anchors, palette, state)`: 在 `progressiveUnlock === true` 且 L01–L03 未开槽位（`!openGallery` / `!openSignin` / `!openSkins` / `!botDemo` / `!openRank` / `!openDaily` / `!carouselAndLevels`）处绘制低饱和暖木静物占位（如木托小碟、线轴剪影、小木钉等纯矢量几何；**零文字、零交互热区**）。
2. `drawCatPawSpotlightBubble(builder, anchorBox, text, palette, reduceMotion)`: 绘制 ≤12 字暖木软聚焦气泡 + 极小纯矢量暖木猫爪印章（1 大掌垫 + 3 小指垫，0 PNG）。`text === ''` ⇒ 零命令。
3. `drawApprenticeStudyLeg(builder, geo, study, palette)`: 展厅右页签「工坊研习」只读内容腿，展示当前学徒阶位（0→4 阶）、距离下一阶条件（L01 / L05 或 12★ / L13 或 32★ / L27 或 58★+Lv2）、当前已享能力清单（与 `apprenticeFlowModifiers` 口径一致）。
4. `drawL09StampsTransitionBubble(builder, geo, palette)`: 展厅 L09 刚开启手艺印章时的一次性过渡轻气泡（≤16 字暖木短签，随点击或切页消隐）。
5. `clearNextTeaserText(clearedCount: number, arc0BossCleared: boolean): string`: L01–L08 结算下关预告文案（仅 `progressiveUnlock === true` 且 `!arc0BossCleared && clearedCount >= 1 && clearedCount <= 8` 返回简短暖木预告；L09 起返回 `''`）。
6. `clearApprenticeUnlockText(prevRank: number, newRank: number, s12HandedOff: boolean, arcIndex: number): string`: 结算学徒解锁/毕业/正向包装行：
   - 晋升（`newRank > prevRank`）⇒ 对应阶位解锁一句（如「学徒 2 阶 · 寻珠指路已开启」）；
   - A02 Boss（`arcIndex === 2 && s12HandedOff`）⇒ 毕业授匾交棒 S12 正向文案；
   - A03 起点（`arcIndex === 3`）⇒ 正向过渡包装文案（无惩罚、无负向措辞）；
   - 其余 ⇒ `''`。

### 2.3 主界面 / 展厅 / 签到视图

1. **`games/beads/src/view/meta-types.ts`**（只增可选字段，缺省行为 100% 不变）：
   - 新增只读类型：`MetaNoticeBubbleView`（`{ readonly id: string; readonly kind: MetaNoticeKind; readonly text: string; readonly anchorBtnId: string }`）、`ApprenticeStudyView`（`{ readonly rank: ApprenticeRank; readonly nextGoal: string; readonly unlockedPerks: readonly string[]; readonly s12HandedOff: boolean }`）；
   - `MetaViewData` 新增 6 个可选字段：
     - `readonly progressiveUnlock?: boolean;`
     - `readonly activeMetaNotice?: MetaNoticeBubbleView | null;`
     - `readonly galleryRightTab?: GalleryRightTab;`（`'apprentice' | 'stamps'`）
     - `readonly apprenticeStudy?: ApprenticeStudyView | null;`
     - `readonly showL09StampsTransitionBubble?: boolean;`
     - `readonly apprenticeSummaryBadge?: string;`（L09 起展厅汇总条承载「学徒 2→4 阶」短签）
2. **`games/beads/src/view/meta-menu.ts`**：
   - 沿用现有 `if (data.announcementsVisible === true)`（L750）零绘制模式：
     - 当 `data.progressiveUnlock !== true`（缺省）：所有 12 钮照常绘制（与现网逐指令一致）；
     - 当 `data.progressiveUnlock === true`：按 `data.unlock`（或由壳投影的可见布尔；建议新增可选只读 `readonly unlockFlags?: ProgressiveUnlockState;` 避免破坏既有字段）决定 `open-gallery` / `open-signin` / `open-skins` / `open-rank` / `open-daily` / `bot-demo` / `cat-pet` / 走马灯与选关入口显隐；隐藏态**零按钮绘制命令**，严禁新增第 13 钮；
     - 未开槽位改调 `drawMenuTableStillLifeProps(...)` 低饱和暖木静物填白；
     - 若 `data.activeMetaNotice` 非空，在对应已可见锚钮旁调 `drawCatPawSpotlightBubble(...)` 绘制猫爪印章软聚焦气泡（≤12 字）。
3. **`games/beads/src/view/gallery-view.ts`**：
   - 零重构复用 `wood-controls.ts::drawWoodDualTabs`：右页签文案读 `data.galleryRightTab === 'apprentice' ? '工坊研习' : '手艺印章'`（缺省 `'stamps'` ⇒ 逐字节保持「手艺印章」）；
   - 当 `active === 'stamps'` 且 `data.galleryRightTab === 'apprentice'` 且 `data.apprenticeStudy` 非空 ⇒ 调 `drawApprenticeStudyLeg(...)` 替代印章列表；
   - L09 起（`'stamps'`）在汇总条（`drawStampsLeg`）旁绘制 `data.apprenticeSummaryBadge`（若非空）；若 `data.showL09StampsTransitionBubble === true` ⇒ 叠加 `drawL09StampsTransitionBubble(...)`。
4. **`games/beads/src/view/signin-content.ts`**：
   - **不改既有兼容门**（L453：`const dual = data.signinTab !== undefined || data.dailyPrep !== undefined;`）：当 `progressiveUnlock === true && !dailyPrepTabVisible` 时由 `beads-shell.ts` 保持 `signinTab = undefined`、`dailyPrep = undefined` 即可自动退回单页日历；`dailyPrepTabVisible === true` 时透传 `DailyPrepUnlockFilter` 给 `meta.getDailyPrepViewData(canSwapAdUsable, filter)`。本单原则上不需改 `signin-content.ts`（不在强白名单内）。

### 2.4 结算面板升级（`state` / `snapshot-shards` / `snapshot-projection` / `clear-panel` / `view-model` / `beads-game`）

1. **`games/beads/src/game/state.ts` & `games/beads/src/game/snapshot-shards.ts` & `games/beads/src/game/beads-game/snapshot-projection.ts`**：
   - 新增 4 个中性缺省只读字段（缺省值保证旧单测与金样零命令变化）：
     - `clearApprenticeUnlockLine: string`（默认 `''`）
     - `clearNextTeaserLine: string`（默认 `''`）
     - `clearSkinsShortcutVisible: boolean`（默认 `false`）
     - `clearPostcardShareVisible: boolean`（默认 `false`）
2. **`games/beads/src/systems/clear-panel.ts`**：
   - `ClearPanelAction` 扩展：`'next' | 'retry' | 'menu' | 'replay' | 'double-coins' | 'open-skins-shortcut' | 'share-postcard'`；
   - `ClearPanelOptions` 扩展可选：`readonly showSkinsShortcut?: boolean;`、`readonly showPostcardShare?: boolean;`；
   - `ClearPanelLayout` 扩展可选矩形：`readonly skinsShortcutRect?: PanelRect;`、`readonly postcardShareRect?: PanelRect;`（位于内容带底部净空，与 `replay` / `double-coins` 零重叠，热区达标）。未开启时不加入 `buttons` 可命中集合。
3. **`games/beads/src/view/view-model.ts`**：
   - `drawClearContent` 按 `frameX / frameY / frameLen / frameFont` 绘制：
     - `snap.clearApprenticeUnlockLine !== ''` ⇒ 绘制暖木学徒解锁/毕业/正向包装短行；
     - `snap.clearNextTeaserLine !== ''` ⇒ 绘制下关预告短行；
     - `snap.clearSkinsShortcutVisible === true` ⇒ 绘制直达装扮条按钮（热区同 `skinsShortcutRect`）；
     - `snap.clearPostcardShareVisible === true` ⇒ 绘制明信片轻分享按钮（热区同 `postcardShareRect`）；
     - 缺省全空/`false` ⇒ **零新增绘制命令**（`ui-golden` `clear` 态零漂移）。
4. **`games/beads/src/game/beads-game.ts`**：
   - 新增回调 `onOpenSkinsFromClear?: () => void`、`onShareClearPostcard?: () => void`（挂 `BeadsGameOptions`）；
   - 新增注入方法 `setClearProgressiveMeta(meta: { apprenticeUnlockLine: string; nextTeaserLine: string; skinsShortcutVisible: boolean; postcardShareVisible: boolean }): void`；
   - 结算点击命中 `'open-skins-shortcut'` / `'share-postcard'` 时分别回调（缺省无操作不抛错）。

### 2.5 `meta-state.ts` 薄膜持久化接口

`BeadsMeta`（`games/beads/src/game/meta-save-schema.ts`）在 `WXG-T-1351` 中已落地 `apprenticeRank` / `teaBreakGranted` / `seenGuideMask` / `seenNoticeMask` 四扁平字段及 `normalizeBeadsMeta`（**不升版本、无需迁移**）。`games/beads/src/game/meta-state.ts` 仅补薄膜读写方法（同步 `applyMergedMeta`）：

- `get apprenticeRank(): 0 | 1 | 2 | 3 | 4 | undefined` / `setApprenticeRank(rank: 0 | 1 | 2 | 3 | 4): void`
- `get seenGuideMask(): number` / `setSeenGuideMask(mask: number): void`
- `get seenNoticeMask(): number` / `setSeenNoticeMask(mask: number): void`

（`teaBreakGranted` / `shouldChargeStartStamina` / `tryGrantApprenticeTeaBreak` / `grantClearCoins(..., arcIndex)` / `evaluateStampsWithGate` / `flushDeferredStamps` / `getDailyPrepViewData(..., filter)` 已存在，直接复用不改签名。）

### 2.6 `beads-shell.ts` 总装清单（仅 `progressiveUnlock === true` 激活渐进门控）

1. **事实推导**：从 `meta` 与 `play` 只读投影 `ApprenticeFacts`（`clearedCount`、`firstThreeArcsStars`、`bestNormalComboStreak`、`clearedArc0Boss`、`clearedArc1Boss`、`clearedArc2Boss`、`storedRank`）与 `ProgressiveUnlockFacts`（`coins`、`hasFailedInArc0Opening`、`usedPowerupCount`、`isNextDayLogin`、`legacyFullUnlock: !this._progressiveUnlock`）。
2. **主菜单渐进门控与吞点击**：当 `this._progressiveUnlock === true`，主菜单投影 `unlockFlags`；命中隐藏钮 id（`open-gallery` / `open-signin` / `open-skins` / `open-rank` / `open-daily` / `bot-demo` / `cat-pet`）时**直接吞掉点击、零路由、零音效、零事件**。
3. **`MetaNoticeQueue` 单槽出队**：使用位掩码 `seenNoticeMask` 持久化（bit 0..7 映射各功能开启 / S12 印章横幅 / 道具首赠提示）；每次回厅（`showMenu` 或结算回厅）最多 `dequeue()` 1 条投影到 `activeMetaNotice`；点击该锚钮或关闭气泡时清 `activeMetaNotice` 并写回 `seenNoticeMask`。
4. **对局开局注入**：
   - `this.play.applyApprenticeFlowModifiers(rank, hasDingXinSeal, s12HandedOff)`；
   - `this.play.setPowerupBarVisible(unlock.powerupBarVisible)`；
   - `this.play.setInRunGuidesEnabled(this._progressiveUnlock)`；
   - `this.play.setSeenGuideMask(meta.seenGuideMask)`；监听 `in_run_guide` 事件写回 `meta.setSeenGuideMask(this.play.seenGuideMask)`。
5. **体力与茶歇**：开局扣体力腿接入 `meta.shouldChargeStartStamina(levelIndex)`（~~仅 `progressiveUnlock === true` 时 L01–L03 免扣~~ **2026-12-25 用户真机令覆盖：取消免扣，所有关开局一律扣 1 心**）；A00 局内或体力不足处接入 `meta.tryGrantApprenticeTeaBreak(inArc0)`。
6. **发豆、晋升、音效与埋点**：
   - `onClearCoins` 向 `this.meta?.grantClearCoins(stars, isBoss, prevStars, arcIndexOfLevel(levelIndex))` 透传 `arcIndex`（仅 `progressiveUnlock === true` 时启用梯次首通豆；否则维持 `undefined` 默认行为）；
   - 结算后调 `resolveApprenticeRank(facts)`：若 `promoted`，`meta.setApprenticeRank(rank)`、播放 `sfx_apprentice_rankup`、上报 `apprentice:rankup` 埋点事件；
   - 组装并调 `this.play.setClearProgressiveMeta(...)`：`clearSkinsShortcutVisible` **严格仅 `meta.coins >= 150`**（与 `unlock.clearSkinsBannerEligible` 同源）；`clearPostcardShareVisible` 为 `isBoss || isNewBest`；`clearNextTeaserLine` 为 `clearNextTeaserText(...)`；`clearApprenticeUnlockLine` 为 `clearApprenticeUnlockText(...)`。
7. **印章闸门与每日备料单**：
   - 原 `this._evaluateAndUnlockStamps()` 在 `progressiveUnlock === true` 时走 `meta.evaluateStampsWithGate(facts, unlock.stampsUnlocked)`；当 `stampsUnlocked` 首次由 `false → true`（通 L09），调 `meta.flushDeferredStamps(facts)` 并入队 `s12_stamp_banner` 至 `MetaNoticeQueue`；
   - `getDailyPrepViewData` 传入 `DailyPrepUnlockFilter = { dailyUnlocked: unlock.openDaily, threeStarCount }`；当 `!unlock.dailyPrepTabVisible` 时保持 `signinTab = undefined` / `dailyPrep = undefined`。
8. **结算直达与明信片轻分享**：
   - `onOpenSkinsFromClear`：关闭结算并导航回厅打开 `skins` 覆盖层；
   - `onShareClearPostcard`：复用 `exportPosterImage` + `sharePoster`（`games/beads/src/ui/poster-export.ts`），安全降级不抛错。
9. **展厅 L09 一次性过渡泡**：`stampsUnlocked && (seenNoticeMask & L09_TRANSITION_BIT) === 0` 时展示 `showL09StampsTransitionBubble: true`；首次切至展厅阅后或点击关闭时置位持久化。

---

## 3. 硬白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/progressive-ui.ts`
- `games/beads/tests/progressive-ui-and-shell.test.ts`

### 允许修改
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-menu.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/view-model.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `dev/harness/main.ts`
- 自动同步的 Cocos 镜像文件（经 `pnpm run framework:sync` 生成，不得手工另改）
- `production/specs/beads-v4-progressive-ui-and-shell-assembly/tasks.md`
- `production/specs/beads-v4-progressive-ui-and-shell-assembly/checklist.md`

### 严禁修改
- `games/beads/design/gdd/systems-index.md`（§3 冻结常量只读）
- `games/beads/src/view/palette.ts`（零新色）
- `games/beads/src/view/play-page.ts`、`games/beads/src/view/locate-vfx.ts`（已由 `WXG-T-1359` 封箱）
- `games/beads/src/view/signin-content.ts`（沿用既有兼容门，无需改动）
- 所有 golden / seal 夹具文件（`ui-golden` 15 帧、`bead-style-seal` 12 帧）
- 27 份既有 shell 测试文件（严禁为适配新功能而篡改旧断言）
- 任何 `.scene` / `.prefab` / `.meta`（L1 铁律）
- 并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（K-045）

---

## 4. Out of Scope（本单不做）

- `WXG-T-1356`：道具库存化、定格沙漏、老三件提质、Soft Cap 经济；
- `WXG-T-1357`：程序化 `VfxTheme` 光效主题与托盘皮肤；
- 任何新 PNG 切图、新 BGM / SFX、Figma 改稿；
- 修改 `BeadsMeta` schema 版本号（复用 `WXG-T-1351` 已落字段）。

---

## 5. 验收场景（8 Scenarios）

1. **五帧命令流目检（L01 / L02 / L03 / L05 / L09）**：`progressiveUnlock: true` 下模拟五个进度快照渲染主界面命令流，逐帧断言按钮可见集合与 v4.6 §5.2 矩阵 100% 吻合、无第 13 钮、L01–L03 未开槽位出现静物原语指令且零隐藏按钮文字。
2. **隐藏零绘制 + 吞点击（K-038 真输入链）**：`progressiveUnlock: true` 新档（`clearedCount = 0`）下走真输入点击 `open-gallery` / `open-signin` / `open-skins` / `open-daily` / `bot-demo` / `open-rank` 坐标 ⇒ 零路由跳转、零弹窗打开、零音效触发。
3. **`MetaNoticeQueue` 单槽与 `seenNoticeMask` 持久化**：同帧满足多个通知条件（功能开启 + S12 印章横幅 + 道具首赠）⇒ 回厅仅弹出优先级最高 1 条猫爪气泡（≤12 字）；交互/关闭后写回 `seenNoticeMask`，重开 `MetaState` 不再重复弹出。
4. **展厅双页签与 L09 过渡泡**：L01–L08 右页签文案为 `'工坊研习'` 并渲染学徒阶位与目标；L09 起右页签切换 `'手艺印章'`、汇总条含学徒阶位短签且首次展示 L09 一次性过渡泡，阅后不再出现。
5. **签到兼容门与备料单解锁过滤**：`progressiveUnlock: true` 下 `dailyPrepTabVisible === false` 时 `signinTab` / `dailyPrep` 保持 `undefined`（单页日历）；开启后备料单透传 `DailyPrepUnlockFilter`（未开每日不含 `prep_daily_1`，3★ 关数 `<3` 不含 `prep_artisan_1`）。
6. **结算升级与明信片轻分享**：L01–L08 显示下关预告；学徒晋升 / A02 毕业 / A03 起点显示对应正向文案；**严格仅 `coins >= 150`** 显示装扮直达条（149 豆不可见、不可点，150 豆可见可跳装扮馆）；仅 Boss 或新纪录显示明信片轻分享并调 `exportPosterImage` + `sharePoster`。
7. **体力扣心 / 茶歇 / 梯次豆 / 晋升音埋点**：~~`progressiveUnlock: true` 下 L01–L03 开局不扣体力~~ **（2026-12-25 用户令覆盖：L01 起所有关开局一律扣 1 心，放弃/失败回主界面可见心数 −1）**、A00 低体力触发一次 `tryGrantApprenticeTeaBreak`；`grantClearCoins` 收到正确 `arcIndex`；跨阶晋升写盘 `apprenticeRank` 并触发 `sfx_apprentice_rankup` 与 `apprentice:rankup` 事件；通 L09 追溯 `flushDeferredStamps`。
8. **Q2=A 默认关闭零回归**：默认 `createBeadsShell(...)`（不传 `progressiveUnlock`）下，全部既有 shell 单测（27 份）、`ui-golden` **15/15**、`bead-style-seal` **12/12** 零改动全绿。
