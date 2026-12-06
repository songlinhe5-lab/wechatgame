# TODO-MT-01：我的拼豆展厅（Gallery）主菜单子页 Spec

- **Feature**: `beads-mt-01-gallery`
- **Task ID**: `WXG-T-1186`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（跨越 UX/导航、存档/云同步、缩略渲染与测试四域；复用现役 S10 元游戏页族设施，零新增核心玩法系统、零改 `§3` 冻结常量）
- **Base Commit**: `faf9f23f6f134137e04eae85a715910e212f87f8`
- **用户拍板裁定（2026-12-06）**：
  - **Q1 = A**：主菜单入口为 CTA 右侧对称纸钮「展厅」（`x=586..726`, `140×88`，与左侧 `bot-demo`「看演示」左右对称、零新切图；同批更新菜单动作白名单 9→10 并按锚重抓 `main-menu` 金样本）；
  - **Q2 = A**：扩档记录首次通关纪念数据（`SAVE_VERSION` `6→7` + `migrateV6ToV7` + `cloud-sync.ts` CRDT 合并；新增稀疏账 `firstClearByUid` 记首通用时/首通星/首通时间戳；老档已通关关优雅兼容）；
  - **Q3 = A**：材质预览切换仅允许切换**已拥有**材质做局部预览（未拥有材质置灰锁态并提示「装扮馆解锁」；**不修改**玩家全局 `settings.beadStyle`）；
  - **Q4 = A**：双层弹窗栈（`gallery` 3×3 章节图鉴 → `gallery-card` 首次完成纪念卡）+ 纯观赏只读（复用无孔闭缝烫熨态渲染，纪念卡底部仅「返回」，不造第二进关入口）。
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §4.3 & Track E TODO-MT-01`
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源；本单零改动）
  - `games/beads/design/gdd/meta-ui.md §2.1 / §2.4 / §8-2 / §8-3 / §8-8`（Q5=甲 完成度纯显示、页族零玩法事件、派生量不双真源）
  - `docs/architecture/control-manifest.md §0 / §2 / §3 / §5 / §20`（L1–L6、热路径零分配、存档版本迁移、UI 架构五守则）
  - `docs/architecture/ui-architecture-beads.md §5 / §12`（金样本与容器边界登记）
  - 知识库同域教训：`K-045`（并发脏文件隔离，工作树存在 `M games/beads/package.json` 不得夹带）、`K-046`（领号认全局最大）、`K-051`（视觉改动须走官采重抓与 §12 登记，禁手改夹具）、`K-089`（禁假绿守卫）、`K-167`（干净 worktree 重抓金样自证确定性）、`K-175`（门禁与产物同步）、`K-243`（存量/环境红只报不修）、`K-245`（多帧对比防浅拷别名）。

---

## 1. Why

当前「千面拼豆」玩家在过关完成 1400ms 烫熨融合成型演出（`TODO-AV-01` / `WXG-T-1164`）后，缺乏长线回看与炫耀成品的收藏空间。`TODO-MT-01` 在主菜单落地「我的拼豆展厅（Gallery）」子页：按 23 个大关陈列已烫熨定型的像素画作、展示全库与章内收藏进度、点击已收藏画作打开「首次完成纪念卡」回看首通纪念信息并在已拥有的 4 款正式珠面材质（`facet-4 / matte / jelly / pearl`）间实时切换预览，为长线留存及后续 `TODO-MT-02`（一键成品海报分享）奠定只读数据与渲染基础。

---

## 2. What Changes

- `games/beads/src/game/save-schema.ts`: 新增 `FirstClearRecord` 与稀疏账 `BeadsSave.firstClearByUid`，`SAVE_VERSION` `6→7`，注册 `migrateV6ToV7` 与 `normalizeFirstClearLedger`（孤儿剔除、逐字段钳正、非法条目降级不弃整档）。
- `games/beads/src/game/cloud-sync.ts`: `mergeBeadsSave` 升级至 v7 并实现 `firstClearByUid` 确定性 CRDT 合并（优先更早首通时间戳，平票取更短耗时/更高星）。
- `games/beads/src/game/beads-game-types.ts` & `games/beads/src/game/beads-game.ts`: `BeadsGameOptions` 新增可注入墙钟 `clock?: () => number`；首通帧（`prevStars === 0 && !replaySandbox`）一次性写入 `_firstClearByUid[uid]`（复刷永不覆写）并随既有 `_persistProgress` 单次落盘；提供只读 getter `firstClearByUid`、`firstClearForLevel(index)`、`settleBestForLevel(index)`。
- `games/beads/src/config/tuning/gallery.ts` & `games/beads/src/config/tuning.ts`: 新增展厅几何单源 `GALLERY_MENU_BTN`、`GALLERY_IRONED_EDGE_RATIO`、`GALLERY_GEO`（复用 581×1044 木牌与 3×3 选关网格坐标，零魔法数字、零裸 hex）。
- `games/beads/src/config/copy-tokens.ts` & `games/beads/src/view/meta-widgets.ts`: 新增 `btn_gallery_label: '展厅'` 并接入 `label('open-gallery', data)`。
- `games/beads/src/view/menu-signage.ts`: `drawBeadFace` 末尾新增可选参数 `ironed = false`（缺省零漂移；`true` 时强制无孔 `hideHole = true` + 闭缝满格融合 `pitch * GALLERY_IRONED_EDGE_RATIO` 并兼容 4 款珠面 `styleId`）。
- `games/beads/src/view/gallery-view.ts`: 新建纯视图渲染模块（`drawGalleryPage`、`drawGalleryCardPage`、`formatDurationMmSs`、`formatDateYmd`），遵循 L5 只读、`§20` 零导航分支与零裸 hex/rgba。
- `games/beads/src/view/meta-types.ts`、`meta-layout.ts`、`meta-menu.ts`、`meta-view.ts`: 接入 `MetaOverlay`（`'gallery' | 'gallery-card'`）、`MetaAction`（展厅全部动作）、`AnchoredMenuGeo.galleryBox/galleryHit`、`MetaViewData` 只读投影字段及 `LAYOUT_BUILDERS` / `META_PAGES` / `BASE_PAGE` 表查项。
- `games/beads/src/ui/phase-route-binder.ts` & `games/beads/src/game/beads-shell.ts`: 注册 `gallery` / `gallery-card` 模态路由（带 `UI_SCRIM.alpha`）；壳层管理章节浏览下标、纪念卡瞬态与局部预览材质 `_galleryPreviewStyle`（绝不写回 `settings.beadStyle`）；预分配缓存数组零热路径分配；透传 `clock: this._clock` 给 `BeadsGame`。
- `games/beads/tests/gallery.test.ts` + 既有锁适配（`save-schema` / `cloud-sync` / `meta-menu-wall` / `beads-shell` / `save-pointer-identity` / `smart-cadence` / `bead-style-settings` / `skin-system`）+ `main-menu` 金样本官方重抓 + `docs/architecture/ui-architecture-beads.md §12` 漂移登记 + `framework:sync` 镜像同步。

---

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名、枚举与常量在此锁定；零新增 `systems-index.md §3` 冻结常量，零新增裸 `#rrggbb` / `rgba(...)`。

### 3.1 存档与云同步契约（`Q2 = A`）

- `games/beads/src/game/save-schema.ts`:
  ```ts
  export interface FirstClearRecord {
    /** 首次通关有效对局耗时（ms，不含暂停/后台；整数 ∈ [0, LEVEL_TIME_MAX * 1000]）。 */
    readonly elapsedMs: number;
    /** 首次通关星级（整数 ∈ [1, STAR_MAX]）。 */
    readonly stars: number;
    /** 首次通关墙钟时间戳（Unix ms，整数 ≥ 0；0 = 无时间戳）。 */
    readonly clearedAtMs: number;
  }

  export const SAVE_VERSION = 7;
  export function migrateV6ToV7(doc: Record<string, unknown>): Record<string, unknown>;
  ```
  - `BeadsSave` 新增 `firstClearByUid: Record<string, FirstClearRecord>`（稀疏记账，`defaultBeadsSave()` 为 `{}`）。
  - `BEADS_MIGRATIONS` 必须包含 `6: migrateV6ToV7`（每级返回 `n+1`，守 S-7 逐级迁移）。
  - 归一化规则（`normalizeFirstClearLedger`）：
    - 孤儿键（不在 `levelKeys` 中）丢弃并置 `changed = true`；
    - 非对象值或 `stars < 1`（或非有限数）整条丢弃并置 `changed = true`；
    - `elapsedMs` 钳至 `[0, LEVEL_TIME_MAX * 1000]` 并 `Math.floor`；`stars` 钳至 `[1, STAR_MAX]` 并 `Math.floor`；`clearedAtMs` 非有限或 `< 0` 钳为 `0`，否则 `Math.floor`。
- `games/beads/src/game/cloud-sync.ts`:
  - `mergeBeadsSave` 返回 `version: 7` 与合并后的 `firstClearByUid`：
    - 单边存在直接保留；
    - 双边并存时确定性择优（可交换、幂等）：两者 `clearedAtMs > 0` 取较小 `clearedAtMs`；仅一方 `> 0` 取 `> 0` 方；时间戳相等取较小 `elapsedMs`；仍平票取较大 `stars`。
- `games/beads/src/game/beads-game-types.ts` & `games/beads/src/game/beads-game.ts`:
  - `BeadsGameOptions` 新增 `readonly clock?: () => number;`（默认 `() => Date.now()`）。
  - `BeadsGame` 新增只读公开接口：
    - `get firstClearByUid(): Readonly<Record<string, FirstClearRecord>>`
    - `firstClearForLevel(index: number): FirstClearRecord | undefined`
    - `settleBestForLevel(index: number): number`
  - 写入不变量：仅在普通模式 `level-clear` `onEnter`、且 `prevStars === 0`、且 `settleKey !== ''`、且 `this._firstClearByUid[settleKey] === undefined`、且 `!this._replaySandbox` 时写入一次；后续重玩该关**绝不覆写**已有首通记录；写入并入既有 `_persistProgress()` 的单次 `save.patch`，不增加 `save()` 写盘次数。

### 3.2 烫熨成品渲染契约（`Q4 = A`）

- `games/beads/src/view/menu-signage.ts`:
  - `drawBeadFace(..., ironed = false)`:
    - `ironed === false` 时指令流与改动前逐字节一致；
    - `ironed === true` 时：`hideHole = true`（强制无孔）；`shaped` 模式下 `beadEdge = pitch * GALLERY_IRONED_EDGE_RATIO`（`1.04` 闭缝融合，仍吃 `styleId` 切换 4 款珠面刻面/高光）；小尺寸回退方块模式下 `block = pitch`（零缝铺满）；轮廓 `drawThumbOutline` 仍在末笔压边。

### 3.3 导航、动作、几何与只读投影契约（`Q1 = A`, `Q3 = A`, `Q4 = A`）

- `games/beads/src/config/tuning/gallery.ts`（并从 `config/tuning.ts` re-export）：
  - `export const GALLERY_IRONED_EDGE_RATIO = 1.04;`
  - `export const GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 } as const;`（CTA 右侧对称，与 `demoBox` `x=24, w=140, h=88` 同底同高同 22px 净距）
  - `export const GALLERY_GEO`（统一 yDown 口径，复用 `LEVEL_DETAIL_GEO.plate` 581×1044、`title`、`close` 与 `LEVEL_SELECT_GEO.grid` 3×3 墙；`gallery` 章节翻页钮 `88×88` 左右锚于 `x=122` / `x=540`, `yDown=326`；`gallery-card` 材质切换 4 枚 pill 热区 `115×88` 排于 `x=132 + i*127, yDown=736`，视觉 pill 高 `56` 居中；纪念信息卡框 `x=132, yDown=834, w=496, h=176`；底部返回钮 `x=240, yDown=1038, w=280, h=88`）。**全部按钮热区严格 ≥ `TOUCH_MIN`（88）且两两零重叠**。
- `games/beads/src/config/copy-tokens.ts`:
  - 新增 `btn_gallery_label: '展厅'`。
- `games/beads/src/view/meta-types.ts` & `games/beads/src/ui/phase-route-binder.ts`:
  - `MetaOverlay` / `MenuOverlay` 新增 `'gallery' | 'gallery-card'`（路由表注册同构于 `levels` / `level-detail`，均声明 `scrimAlpha: UI_SCRIM.alpha`）。
  - `MetaAction` 新增：
    `'open-gallery' | 'gallery-prev-arc' | 'gallery-next-arc' | 'gallery-pick' | 'close-gallery' | 'dismiss-gallery' | 'gallery-select-style' | 'close-gallery-card' | 'dismiss-gallery-card'`。
  - `MetaViewData` 新增可选只读投影字段（热路径零分配，均由 `BeadsShell` 维护预分配缓冲）：
    `galleryArcIndex?`, `galleryArcCount?`, `galleryArcTitle?`, `galleryArcCleared?`, `galleryArcTotal?`, `galleryTotalCleared?`, `galleryTotalLevels?`, `galleryTotalStars?`, `galleryMaxStars?`, `gallerySlots?`, `galleryLevels?`, `galleryCardLevelIndex?`, `galleryCardLevel?`, `galleryCardChapterTitle?`, `galleryCardSeq?`, `galleryCardTierLabel?`, `galleryCardColorCount?`, `galleryCardBeadCount?`, `galleryCardBestStars?`, `galleryCardBestSettle?`, `galleryCardFirstClear?`, `galleryPreviewStyle?`, `galleryOwnedStyles?`, `galleryLockedHint?`。
- `games/beads/src/view/gallery-view.ts`:
  - `export const GALLERY_TITLE = '拼豆展厅';`
  - `export const GALLERY_CARD_TITLE = '完成纪念卡';`
  - `export function formatDurationMmSs(ms: number): string`（非法/负值 → `'00:00'`；按整秒 `Math.round(ms / 1000)` 格式化 `MM:SS`）
  - `export function formatDateYmd(ms: number): string`（`<= 0` 或非有限 → `''`；否则本地日历 `YYYY-MM-DD`）
  - `export function drawGalleryPage(builder: RenderModelBuilder, data: MetaViewData, palette: BeadsPalette, layout: MetaLayout): void`
  - `export function drawGalleryCardPage(builder: RenderModelBuilder, data: MetaViewData, palette: BeadsPalette, layout: MetaLayout): void`
- **色板与控件真源**：复用 `BeadsPalette` 与 `view/wood-controls.ts`（`drawWoodContentFrame`、`drawWoodActionButton`、`WOOD_CONTENT_TEXT`、`TEXT_SHADOW_DARK`、`WOOD_CLAIMED_SHADE`）与 `meta-widgets.ts`（`drawModalPlate`、`drawCloseInset`、`STAR_LABELS`）；**零新增裸 hex、零 `rgba(...)`**。
- **权限与隔离规则（`Q3 = A`）**：
  - 打开 `gallery` 时，`_galleryPreviewStyle` 初始化为当前 `this.play.beadStyle`；`_galleryArc` 初始化为当前走马灯大关下标（钳 `[0, OPEN_ARCS.length - 1]`）；
  - 点击 `gallery-select-style`（`slot` ∈ `0..3`）：查 `skinHallStyleIds()[slot]`，若无 `meta` 或 `meta.ownsBeadStyle(styleId)` 为真 ⇒ 更新 `_galleryPreviewStyle = styleId`、清空 `galleryLockedHint`、**不调用 `play.wearBeadStyle`**（全局 `settings.beadStyle` 恒不变）；若未拥有 ⇒ 保持 `_galleryPreviewStyle` 不变、写入 `galleryLockedHint = \`「\${beadStyleLabel(styleId)}」需在装扮馆解锁\``，无报错、无事件泄漏。
  - 点击 `gallery-pick`（`slot` ∈ `0..8`）：仅当对应关 `starsByLevel[levelIdx] > 0` 时压入 `gallery-card`；未通关格或空槽直接 `return false`（零事件、零弹窗）。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。**工作树现存未提交改动 `M games/beads/package.json` 属并发会话，严禁触碰或暂存（K-045）。**

### 允许新增
- `games/beads/src/config/tuning/gallery.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/tests/gallery.test.ts`
- `games/beads/cocos/assets/scripts/game/config/tuning/gallery.ts`（仅由 `pnpm run framework:sync` 自动镜像生成，禁手改）
- `games/beads/cocos/assets/scripts/game/view/gallery-view.ts`（仅由 `pnpm run framework:sync` 自动镜像生成，禁手改）

### 允许修改
- `games/beads/src/config/tuning.ts`
- `games/beads/src/config/copy-tokens.ts`
- `games/beads/src/game/save-schema.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/ui/phase-route-binder.ts`
- `games/beads/src/view/menu-signage.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-menu.ts`
- `games/beads/src/view/meta-widgets.ts`
- `games/beads/src/view/meta-view.ts`
- 上述 14 份 `games/beads/src/**` 对应的 `games/beads/cocos/assets/scripts/game/**` 镜像件（仅由 `pnpm run framework:sync` 自动写入，禁手改）
- `games/beads/tests/save-schema.test.ts`
- `games/beads/tests/cloud-sync.test.ts`
- `games/beads/tests/save-pointer-identity.test.ts`
- `games/beads/tests/smart-cadence.test.ts`
- `games/beads/tests/bead-style-settings.test.ts`
- `games/beads/tests/skin-system.test.ts`
- `games/beads/tests/meta-menu-wall.test.ts`
- `games/beads/tests/beads-shell.test.ts`
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅允许在干净提交锚由 `ui-golden-capture.ts` 官采更新；2026-12-06 用户裁定口径：5 态漂移，其余 6 态 sha 逐字节不变）
- `docs/architecture/ui-architecture-beads.md`（仅 §12 登记 5 态金样本漂移归因）
- `production/specs/beads-mt-01-gallery/tasks.md`
- `production/specs/beads-mt-01-gallery/checklist.md`
- `production/specs/beads-mt-01-gallery/spec.md`（破例外：仅本单 §4 白名单注与 §6 Scenario 7 验收口径，2026-12-06 用户裁定「改口径为 5 态」）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/package.json`（工作树并发未提交修改，K-045）
- ⛔ `games/beads/design/gdd/systems-index.md`（零 §3 冻结常量变动）
- ⛔ `packages/framework/src/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/levels/**` 与 `games/beads/src/config/levels-data.ts`
- ⛔ `games/beads/src/view/palette.ts`（不增色表键，保持 59 键锁不变）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（盘面封箱基线零漂移）

---

## 5. Out of Scope（明确不做）

- ❌ `TODO-MT-02`：成品海报离屏渲染导出与 `SocialPort.share` 微信分享入口
- ❌ `TODO-MT-03`：禅意无倒计时重拼模式或展厅内重玩入口（Q4=A 纪念卡纯观赏只读）
- ❌ `TODO-MT-04`：每日同图挑战与开放数据域好友榜
- ❌ `TODO-MT-05`：高阶材质单局免费试用 IAA 钩子或结算 2× 领豆
- ❌ 展厅收集发奖、新增货币/解锁门槛或跳转装扮馆自动扣豆（守 `meta-ui.md` Q5=甲 完成度纯显示）
- ❌ 新增任何 `.png` 位图资产或 `.meta` 文件

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 主菜单入口打开展厅与收藏进度投影
- **WHEN** 玩家处于主菜单（`screen === 'menu'`, `overlay === 'none'`），点击 CTA 右侧「展厅」纸钮（`open-gallery`）
- **THEN** 栈顶切换至 `gallery` 模态路由并发出 `meta:overlay { open: true, name: 'gallery' }`；视图渲染标题「拼豆展厅」、全库总收藏进度（`galleryTotalCleared / galleryTotalLevels` 与 `★ galleryTotalStars / galleryMaxStars`）与当前大关名及章内收藏比；零玩法事件（`board:selected` / `tray:stored` / `bead:placed` 等恒为 0），零扣心。

### Scenario 2: 章节切换与边界钳制
- **WHEN** 玩家在 `gallery` 弹窗点击 `gallery-prev-arc` / `gallery-next-arc`
- **THEN** 章节在 `[0, OPEN_ARCS.length - 1]` 内切换并刷新当前章 3×3 作品槽位（`gallerySlots` / `galleryLevels`）；首章再点上一章或末章再点下一章被安全钳制且无异常；零每帧对象分配。

### Scenario 3: 已通关格渲染烫熨定型成品，未通关格点击拦截
- **WHEN** 某大关仅第 1、2 关已通关（`stars > 0`），第 3–9 关未通关（`stars === 0`）
- **THEN** 第 1、2 关格以 `drawBeadFace(..., ironed=true)` 渲染无孔闭缝烫熨成品并展示星级；第 3–9 关显示未解锁/未收藏态；点击未通关格或越界空槽返回 `false`，不打开 `gallery-card` 且不发 `meta:overlay`。

### Scenario 4: 首次完成纪念卡与首通记录不可变性（v6→v7）
- **WHEN** 玩家首次通关 L1（`prevStars === 0`，有效耗时 `84320ms`，获得 2★，墙钟 `clock() = 1796524800000`），随后重玩 L1 耗时 `45000ms` 获得 3★
- **THEN** `firstClearByUid[uid]` 仅在首通时写入 `{ elapsedMs: 84320, stars: 2, clearedAtMs: 1796524800000 }`，重玩后该记录**保持不变**（而 `starsByUid[uid]` 升为 3、`settleBestByUid[uid]` 取 max）；打开 L1 的 `gallery-card` 展示首通用时 `01:24`、首通日期、历史最高 3★、最佳品质分、色数/豆数/难度及馆藏编号 `#1`。

### Scenario 5: 材质局部预览切换与未拥有拦截（`Q3 = A`）
- **WHEN** 玩家仅拥有 `facet-4` 与 `matte`（未拥有 `jelly` / `pearl`），当前全局 `settings.beadStyle === 'facet-4'`，在 `gallery-card` 先点击 `matte` 材质钮、再点击未拥有的 `jelly` 材质钮，最后关闭展厅
- **THEN** 点 `matte` 后 `galleryPreviewStyle` 切换为 `'matte'` 并以磨砂珠面实时重绘无孔烫熨大图，`galleryLockedHint` 为空，且 **`play.beadStyle` 仍为 `'facet-4'`**；点 `jelly` 后 `galleryPreviewStyle` 保持 `'matte'` 且 `galleryLockedHint` 显示「装扮馆解锁」提示；关闭 `gallery-card` → 返回 `gallery`（双层栈逐层弹出），再关闭 `gallery` → 回主菜单，全局 `settings.beadStyle` 全程未被修改。

### Scenario 6: 老档 v1–v6 升级、异常脏档降级与云同步合并
- **WHEN** 载入 v6 存档（无 `firstClearByUid`，但 L1 已有 `starsByUid[L1] = 3`），或载入含孤儿 uid / 负数 `elapsedMs` / `stars = 0` / 非对象条目的脏 v7 存档，或经 `mergeBeadsSave` 合并本地与远端存档
- **THEN** v6 经 `migrateV6ToV7` 升级至 v7 且零数据丢失，打开 L1 纪念卡优雅显示最高 3★ / 最佳品质分与「早期版本通关」降级文案（不崩、不伪造 `00:00`）；脏条目被逐条裁剪/钳正（`changed === true`）而不弃整档；`mergeBeadsSave` 对 `firstClearByUid` 满足可交换性与幂等性，优先保留更早的 `clearedAtMs`。

### Scenario 7: 金样本与封箱基线零意外漂移
- **WHEN** 运行 `ui-golden.test.ts` 与 `bead-style-seal` / `drawBeadFace` 回归测试
- **THEN** 2026-12-06 用户裁定改口径：新增右侧「展厅」纸钮使主菜单底页多 1 rect + 1 text，故 `main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` 共 5 态（后四态为主菜单底页在遮罩下的同一增量）按官采流程重抓并登记 `ui-architecture-beads.md §12`；其余 6 态 sha 逐字节不变，`drawBeadFace(..., ironed=false)` 与盘面封箱 `wxg-t-211-s3-seal.json` 零漂移，`check:arch` / `check:es5spread` / `framework:sync:check` / `verify` 全绿。
