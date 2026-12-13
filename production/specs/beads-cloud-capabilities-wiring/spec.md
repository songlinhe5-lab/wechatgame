# beads 云能力玩法侧接线 Spec（W1 昵称内容安全 + W2 公告面板 + W3 远端开关）

- **Feature**: `beads-cloud-capabilities-wiring`
- **Task ID**: `WXG-T-1265`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（玩法侧云能力消费接线，零改 `packages/framework/src/**` 与 `cloud/**`，零新增 `games/beads/src/*.ts`）
- **Base Commit**: `d8cc6e6e90d4f342221349dd74bafecad70b723c`
- **Authoritative Sources**:
  - `production/specs/beads-wechat-launch-preflight-and-cld06/spec.md`（`WXG-T-1264` 能力层收口与 `wechat.msgSecCheck` 网关契约）
  - `production/release/beads/wechat-device-acceptance-runbook.md §1/§5`（Pass 1 实测缺口基线）
  - `games/beads/src/config/announcements.ts`（`AnnouncementEntry` 形状与「数组序 = 展示序、保序不排序」纪律）
  - `games/beads/src/config/tuning/dialog.ts` & `games/beads/src/view/dialog-template.ts`（统一对话框模版与 `check:arch §20-1` 硬门）
  - `docs/architecture/control-manifest.md §0/§2/§20`（L1–L5、热路径零分配、`§20-1..§20-5`）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量真源；本单零改动）
  - `knowledge/lessons/` 命中条目：`K-035`、`K-045`、`K-046`、`K-111`、`K-186`、`K-243`、`K-251`

---

## 1. Why

`WXG-T-1202` 与 `WXG-T-1264` 已完成微信云开发能力层闭环（`game-gateway` 的 `wechat.msgSecCheck` / `announcements.list` / `config.get`、`BeadsCloudSyncController` 拉取与快照存储、真机 0.2/1.1 实测 PASS），但 `games/beads/src/` 玩法侧存在三处同型零消费缺口，导致 `wechat-device-acceptance-runbook.md` 1.2 UI 腿、1.3 消费腿与 1.4/1.5 真机验收无法闭环：

1. **W1（内容安全）**：无玩家文本编辑入口与 `wechat.msgSecCheck` 调用点；
2. **W2（公告面板）**：`shell.announcements` 快照就绪但主菜单无入口、无统一模版展示面板；
3. **W3（远端开关）**：`shell.remoteConfig` 快照就绪但无功能消费开关。

**用户 2026-12-13 审裁拍板**：
- **Q1（W1 兜底策略）**：**fail-open** —— 走 `services.capabilities.cloud.invoke('wechat.msgSecCheck', { content, scene: 2 })` 严格区分违规拒绝（`ok: true && data.pass === false` ⇒ 拦停、弹窗提示、不落库）与云不可用/超时（放行 + 埋点），零改 `packages/framework/src/**`；
- **Q2（W1 输入载体）**：设置弹窗新增「玩家昵称」行 + 宿主注入 `promptTextInput`（微信 `BeadsBootstrap` 薄封装 `wx.showKeyboard`，浏览器 `dev/harness` 用 `window.prompt`），`BeadsMeta` 扁平追加 `nickname: string` 不升 `META_SAVE_VERSION`；
- **Q3（W2 入口与文件形态）**：主菜单 CTA 左侧「看演示」正上方对称纸钮「公告」（空表或开关关时隐藏 ⇒ **`ui-golden` 13 帧零漂移**）+ 统一模版 `drawDialogTemplate` 单钮弹窗 + 视图并入既有文件 `games/beads/src/view/signin-content.ts`（**零新增 `games/beads/src/*.ts`，零 Cocos `.ts.meta` 债**）。

---

## 2. What Changes

- **W1 · 玩家昵称持久化 + `wechat.msgSecCheck`（fail-open）**：
  - `meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts`：`BeadsMeta` 扁平增 `nickname: string`（不升 `META_SAVE_VERSION = 3`），提供 `sanitizeNickname` 与 `mergeBeadsMeta` 合并。
  - `settings-content.ts`：设置列表 `MENU_ORDER` 在 `toggle-smart-auto-select` 之后（`toggle-debug-guides` 之前）追加 `'edit-nickname'` 行（行索引 10，超出 `scroll = 0` 可视窗 ⇒ `settings` 金样本零漂移，且 release 档可见）。
  - `beads-shell.ts`：新增 `promptTextInput` / `secCheckTimeoutMs` 选项、`submitNickname(raw)` 异步状态机（三态：pass / reject / fail-open 兜底 + 埋点 + 并发防重入 `_nicknameBusy`）与 `'notice-alert'` 通用提示弹窗路由；
  - `BeadsBootstrap.ts` & `dev/harness/main.ts`：分别注入微信 `wx.showKeyboard` 与浏览器 `window.prompt` 文本输入回调。
- **W2 · 主菜单「公告」纸钮 + 统一模版公告弹窗**：
  - `copy-tokens.ts` / `tuning/menu.ts` / `tuning/dialog.ts`：增 `btn_announcements_label`、`ANNOUNCEMENTS_MENU_BTN`、`DialogTitleKey` 扩 `'announcements' | 'noticeAlert'`（24 → 26）。
  - `meta-types.ts` / `phase-route-binder.ts` / `meta-layout.ts` / `meta-menu.ts` / `meta-view.ts` / `meta-widgets.ts` / `signin-content.ts`：注册 `'announcements'` 与 `'notice-alert'` 模态路由与同源布局，主菜单左侧条件绘制「公告」纸钮，弹窗整版走 `drawDialogTemplate`（单钮「知道了」+ ✕ + 牌外关闭），公告列表**保序截取前 10 条**（遵循 `announcements.ts` 既定纪律，不按 `date` 重排）。
- **W3 · 远端开关消费**：
  - `cloud-sync.ts` / `beads-shell.ts`：`isRemoteAnnouncementsEnabled(remoteConfig)` 消费 `features.announcements`（仅显式 `=== false` 为关，缺省/脏值/true 均为开）；壳层只读快照、零 `update`/`step` 轮询；开关热切为 `false` 时若公告弹窗正打开则自动关闭。
- **测试补齐与同步**：
  - 新增 `games/beads/tests/cloud-capabilities-wiring.test.ts`，同步既有 3 份计数型断言单测（`beads-shell.test.ts`、`settings-content.test.ts`、`dialog-shell.test.ts`），执行 `pnpm run framework:sync` 更新 `games/beads/cocos/assets/scripts/game/**` 镜像。

---

## 3. 接口、数据与数值契约

> ⛔ **L0 契约零改动**：严禁修改 `packages/framework/src/**`（含 `contracts/**`、`core/**`、`platform/**`）与 `cloud/**`。
> ⛔ **零新增引擎侧 `.ts`**：严禁在 `games/beads/src/` 下新增 `.ts` 文件（防缺 `.ts.meta` 违 L1）。
> ⛔ **零 `systems-index.md §3` 变更**：本单不新增或修改任何冻结玩法数值常量。

### 3.1 昵称存档与合并契约

- **`games/beads/src/game/meta-save-schema.ts`**：
  - `export const PLAYER_NICKNAME_MAX_LEN = 16;`
  - `export function sanitizeNickname(raw: unknown): string`：非字符串 ⇒ `''`；去除首尾空白及控制字符 `[\r\n\t\u0000-\u001f]`；按字符数截断至 ≤ `PLAYER_NICKNAME_MAX_LEN`（用 `Array.from(cleaned).slice(0, PLAYER_NICKNAME_MAX_LEN).join('')` 保完整 Unicode / 中文 / emoji 不截断半个代理对）。
  - `BeadsMeta` 扁平追加字段：`nickname: string;`（`defaultBeadsMeta()` 默认 `''`；**保持 `META_SAVE_VERSION = 3` 不升版**；`normalizeBeadsMeta` 对缺省/非法值修复为 `sanitizeNickname(raw['nickname'])` 并计入 `changed`）。
- **`games/beads/src/game/meta-state.ts`**：
  - `get nickname(): string`
  - `setNickname(raw: string): string`（经 `sanitizeNickname` 归一；与当前值不同时写盘并触发 `_saveAndNotify()` 标脏云同步，返回最终保存值）。
- **`games/beads/src/game/cloud-sync.ts`**：
  - `mergeBeadsMeta` 合并策略：`nickname: remoteFresher ? (remote.nickname || local.nickname) : (local.nickname || remote.nickname)`（较新非空优先；空侧不抹除另一侧已有昵称）。

### 3.2 远端开关与公告裁剪契约

- **`games/beads/src/game/cloud-sync.ts`**：
  ```ts
  export const ANNOUNCEMENTS_MAX_ITEMS = 10;

  export function isRemoteAnnouncementsEnabled(
    remoteConfig: Readonly<Record<string, unknown>>,
  ): boolean;

  export function visibleAnnouncements(
    list: readonly AnnouncementEntry[],
    limit = ANNOUNCEMENTS_MAX_ITEMS,
  ): readonly AnnouncementEntry[];
  ```
  - `isRemoteAnnouncementsEnabled`：仅当 `remoteConfig['features']` 为非空非数组对象且 `features['announcements'] === false` 时返回 `false`；其余全部返回 `true`（缺省 = 开）。
  - `visibleAnnouncements`：严格**保序不重排**（同 `announcements.ts` / `normalizeRemoteAnnouncements` 纪律）；`list.length <= limit` 时直接返回原引用 `list`（零分配）；超长时返回 `list.slice(0, Math.max(0, limit))`。

### 3.3 `BeadsShell` 文本输入、内容安全与公告投影契约

- **`games/beads/src/game/beads-shell.ts`**：
  ```ts
  export interface TextInputPromptOptions {
    readonly title: string;
    readonly defaultValue: string;
    readonly maxLength: number;
  }
  export type TextInputPrompt = (opts: TextInputPromptOptions) => Promise<string | null>;

  export interface NicknameSubmitResult {
    readonly status: 'saved' | 'rejected' | 'cancelled' | 'empty' | 'busy';
    readonly nickname: string;
    readonly fallback?: boolean;
    readonly reason?: string;
  }
  ```
  - `BeadsShellOptions` 新增可选字段：
    - `readonly promptTextInput?: TextInputPrompt;`
    - `readonly secCheckTimeoutMs?: number;`（默认 `3000`，仅正有限数生效）
  - `BeadsShell` 新增只读属性与方法：
    - `get announcementsEnabled(): boolean`（纯快照读 `isRemoteAnnouncementsEnabled(this._remoteConfig)`）
    - `get announcementsVisible(): boolean`（`this.announcementsEnabled && this.announcements.length > 0`）
    - `async submitNickname(raw: string): Promise<NicknameSubmitResult>`：
      1. `_nicknameBusy === true` ⇒ 返回 `{ status: 'busy', nickname: this.meta?.nickname ?? '' }`；
      2. `clean = sanitizeNickname(raw)`，空串 ⇒ 返回 `{ status: 'empty', nickname: this.meta?.nickname ?? '' }`；
      3. 置 `_nicknameBusy = true`（`try / finally` 释放，且 `await` 后检查 `this._disposed` 防销毁后写状态）；
      4. `cloud = this._services?.capabilities?.cloud`：
         - 若 `!cloud || !cloud.isAvailable()` ⇒ **fail-open**：保存 `this.meta?.setNickname(clean)`，派发 `events.emit('cloud:sec_check_fallback', { scene: 2, reason: 'cloud_unavailable' })` + `analytics?.track('cloud_sec_check_fallback', { scene: 2, reason: 'cloud_unavailable' })`，返回 `{ status: 'saved', nickname: clean, fallback: true, reason: 'cloud_unavailable' }`；
         - 否则调用 `cloud.invoke<{ content: string; scene: number }, { pass?: boolean; suggest?: string; label?: number }>('wechat.msgSecCheck', { content: clean, scene: 2 })`，并以 `this._secCheckTimeoutMs` 超时竞速（**必须 `clearTimeout` 防测试残留计时器**）：
           - `res.ok === true && res.data?.pass === true` ⇒ 保存 `this.meta?.setNickname(clean)`，派发 `events.emit('cloud:sec_check_pass', { scene: 2 })`，返回 `{ status: 'saved', nickname: clean, fallback: false }`；
           - `res.ok === true && res.data?.pass === false` ⇒ **不落库**（`meta.nickname` 保持原值）；打开通用提示弹窗 `'notice-alert'`（标题 `'内容提示'`，正文 `'包含违规内容，请修改后重试'`）；派发 `events.emit('cloud:sec_check_rejected', { scene: 2, suggest: res.data.suggest, label: res.data.label })`；返回 `{ status: 'rejected', nickname: this.meta?.nickname ?? '', reason: res.data.suggest ?? 'risky' }`；
           - 其余（超时 / Promise reject / `res.ok === false` / `res.data?.pass` 非布尔）⇒ **fail-open**：保存 `this.meta?.setNickname(clean)`，派发 `cloud:sec_check_fallback` 事件与 `analytics?.track('cloud_sec_check_fallback', { scene: 2, reason })`，返回 `{ status: 'saved', nickname: clean, fallback: true, reason }`。
    - 点击设置弹窗 `'edit-nickname'` 时：调用 `this._promptTextInput?.({ title: '修改昵称', defaultValue: this.meta?.nickname ?? '', maxLength: PLAYER_NICKNAME_MAX_LEN })`；返回 `null` ⇒ 取消（无写档）；返回字符串 ⇒ 调 `submitNickname(value)`（未注入 `promptTextInput` 时无操作不抛错）。
  - **热路径零分配**：
    - `_cachedVisibleAnnouncements: readonly AnnouncementEntry[]` 仅在 `init` 与 `onAnnouncementsUpdated` 回调时经 `visibleAnnouncements(...)` 刷新一次；`_syncMetaViewData` 只赋值引用，⛔ 不在 `update`/`step`/`buildRenderModel` 中做 `slice`/`filter`/`new`。
    - `onRemoteConfigUpdated` 收到新配置后若 `!this.announcementsEnabled && this._phase.overlay === 'announcements'`，自动关闭公告弹窗。

### 3.4 UI 布局、路由、文案与色板真源

- **文案真源**（`games/beads/src/config/copy-tokens.ts`）：新增 `btn_announcements_label: '公告'`。
- **按钮几何真源**（`games/beads/src/config/tuning/menu.ts`）：
  - `export const ANNOUNCEMENTS_MENU_BTN = { x: 24, gapY: 8, w: 140, h: 88 } as const;`（与 `DAILY_MENU_BTN { x: 586, gapY: 8, w: 140, h: 88 }` 严格左右镜像，位于 `demoBox` 正上方 `y = ctaBox.y + 88 + gapY`）。
- **弹窗标题真源**（`games/beads/src/config/tuning/dialog.ts`）：
  - `DialogTitleKey` 新增 `'announcements' | 'noticeAlert'`（总计 24 → **26** 个键）；
  - `DIALOG_TITLE_TEXTURES` 补 `announcements: '', noticeAlert: ''`；`DIALOG_TITLE_BOX` 补 `announcements: { w: 0, h: 0 }, noticeAlert: { w: 0, h: 0 }`。
- **路由与视图契约**：
  - `MetaOverlay` & `MenuOverlay` 新增 `'announcements' | 'notice-alert'`；均在 `PhaseRouteBinder._modals` 以 `dialogRouteScrim('normal', drawers.modalScrimProgress)` 注册，在 `meta-view.ts` 的 `META_PAGES` / `BASE_PAGE`（值为 `null`）注册。
  - `MetaAction` 新增 `'open-announcements' | 'close-announcements' | 'dismiss-announcements' | 'edit-nickname' | 'close-notice-alert' | 'dismiss-notice-alert'`。
  - `MetaViewData` 新增只读可选字段：`announcements?: readonly AnnouncementEntry[]`、`announcementsVisible?: boolean`、`nickname?: string`、`noticeAlertTitle?: string`、`noticeAlertMessage?: string`。
  - **隐藏门控（金样零漂移 + 无幽灵热区）**：
    - `meta-menu.ts::drawMenuAnchored` 仅在 `data.announcementsVisible === true` 时绘制左侧「公告」纸钮；默认/空表/关开关时**零绘制指令** ⇒ `main-menu` 金样逐字节零漂移；
    - `beads-shell.ts` 在 `_hitMeta` / 按下 / 派发处对 `'open-announcements'` 施加 `this.announcementsVisible` 门控（隐藏态点击完全无响应、不亮按下态、不发事件）。
  - **设置列表落位（`settings` 金样零漂移）**：
    - `settings-content.ts`：`SettingsAction` 增 `'edit-nickname'`，`SettingsContentData` 增 `readonly nickname?: string;`；`MENU_ORDER` 在 `'toggle-smart-auto-select'` 之后（索引 10，`'toggle-debug-guides'` 之前）插入 `'edit-nickname'`；`toggle: null`（整行可点）；`scroll = 0` 时索引 10 在可视窗下方被跳过 ⇒ `settings` 金样逐字节零漂移。
  - **弹窗绘制**（并入 `games/beads/src/view/signin-content.ts`，严守 `check:arch §20-1..§20-5` 与 `K-186`）：
    - `export function drawAnnouncementsPage(builder, data, palette, layout): void`：走 `drawDialogTemplate`（`tall` / 1 钮「知道了」/ 右上 ✕ / `clipContent: true`）；内容区逐条绘制 `data.announcements`（最多 10 条，使用 `drawWoodContentFrame` + `WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` + `palette` 令牌，零裸 hex；空表显 `'暂无公告'`）；所有坐标/字号经 `frameX/frameY/frameLen/frameFont` 换算；模块级复用 `MutableDialogButtonSpec[]`，热路径零分配。
    - `export function drawNoticeAlertPage(builder, data, palette, layout): void`：走 `drawDialogTemplate`（`short` / 1 钮「知道了」/ 右上 ✕ / `clipContent: true`），`titleKey: 'noticeAlert'`，标题 `data.noticeAlertTitle ?? '提示'`，正文 `data.noticeAlertMessage ?? ''` 居中显示。
- **宿主输入适配**：
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`：向 `createBeadsShell` 注入 `promptTextInput`（存在 `wx.showKeyboard` + `wx.onKeyboardConfirm` 时调原生键盘，并在 confirm / complete 回调后及时 `offKeyboardConfirm` + `offKeyboardComplete` + `hideKeyboard` 防泄漏；否则回退 `globalThis.prompt` 或 `null`）。
  - `dev/harness/main.ts`：向 `createBeadsShell` 注入 `promptTextInput`（`typeof window?.prompt === 'function'` 时调 `window.prompt`，否则返回 `null`）。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界（若必须改动立即停下回报）。

### 允许新增
- `games/beads/tests/cloud-capabilities-wiring.test.ts`

### 允许修改
- `games/beads/src/config/copy-tokens.ts`
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/ui/phase-route-binder.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-menu.ts`
- `games/beads/src/view/meta-view.ts`
- `games/beads/src/view/meta-widgets.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/signin-content.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `games/beads/cocos/assets/scripts/game/**`（**仅限 `pnpm run framework:sync` 自动镜像同步既有文件，⛔ 禁止手改、禁止新增 `.ts` 或 `.meta`**）
- `dev/harness/main.ts`
- `games/beads/tests/beads-shell.test.ts`
- `games/beads/tests/settings-content.test.ts`
- `games/beads/tests/dialog-shell.test.ts`
- `games/beads/tests/daily-challenge.test.ts`（一轮盲审追认：菜单钮 11→12 零重叠断言随迁）
- `games/beads/tests/meta-menu-wall.test.ts`（一轮盲审追认：主菜单 11→12 枚举/扫描集随迁）
- `games/beads/tests/bead-style-settings.test.ts`（一轮盲审追认：遮罩穷尽集 9→11、设置行 12→13 随迁）
- `games/beads/tests/ui-input-timing.test.ts`（一轮盲审追认：`scrollMax` +150px 滚量锚随迁）
- `production/specs/beads-cloud-capabilities-wiring/tasks.md`
- `production/specs/beads-cloud-capabilities-wiring/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**`（含 `contracts/**`、`core/**`、`platform/**`）与 `cloud/**`
- ⛔ 在 `games/beads/src/` 下新增任何 `.ts` 文件（防缺 `.ts.meta` 违 L1）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（本单承诺 `ui-golden` 13 帧零漂移，严禁改动夹具）
- ⛔ `games/beads/design/gdd/systems-index.md`（本单不动 §3 冻结常量）
- ⛔ `games/beads/package.json`（工作树既有版本号未提交改动，按 `K-045` 严禁触碰或暂存）
- ⛔ `production/release/beads/wechat-device-acceptance-runbook.md`（真机实测读数须物理机扫码后再回填，严禁代码阶段预填假通过，守 `K-035`/`K-251`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 收口后再统一回填）

---

## 5. Out of Scope（明确不做）

- ❌ 网关 / 框架能力层改动（`cloud/gateway` 与 `packages/framework/src/**` 已于 WXG-T-1202/1264 收口）
- ❌ 云存储 `uploadFile` / `getTempFileURL` 接线（runbook 1.6，当前无玩法消费场景）
- ❌ 公告未读红点、富文本跳转、滚动翻页或远端轮询（首版保序 ≤10 条单屏卡片，不加新提示位）
- ❌ 广告位接线（等流量主资质）、好友榜真机验收（Pass 2）、`publish` 首次上传（人工触发）
- ❌ Canvas 自研虚拟键盘（输入一律由宿主原生键盘 / 浏览器 `prompt` 注入）
- ❌ 存量环境红修复（如本机旧 build 产物导致的 `check:cocos-mask` 等，按 `K-243` 如实报告不越界修复）

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: W1 昵称校验 — 正常放行
- **WHEN** `cloud.isAvailable() === true`，玩家提交 `'拼豆达人'`，mock `cloud.invoke('wechat.msgSecCheck', { content: '拼豆达人', scene: 2 })` 返回 `{ ok: true, data: { pass: true, suggest: 'pass' } }`
- **THEN** `submitNickname` 返回 `{ status: 'saved', nickname: '拼豆达人', fallback: false }`，`meta.nickname === '拼豆达人'`，存档持久化并标脏云同步，发出 `cloud:sec_check_pass` 事件，未打开 `'notice-alert'` 弹窗

### Scenario 2: W1 昵称校验 — 违规拦截（不落库 + 通用弹窗提示）
- **WHEN** 玩家已有昵称 `'旧昵称'`，提交违规文本，mock `cloud.invoke('wechat.msgSecCheck', ...)` 返回 `{ ok: true, data: { pass: false, suggest: 'risky', label: 20001 } }`
- **THEN** `submitNickname` 返回 `{ status: 'rejected', nickname: '旧昵称', reason: 'risky' }`，`meta.nickname` 仍为 `'旧昵称'`（绝不落库），壳层弹出 `'notice-alert'` 通用对话框（正文含「包含违规内容」），发出 `cloud:sec_check_rejected` 事件；点击「知道了」/ ✕ / 牌外可正常关闭弹窗

### Scenario 3: W1 昵称校验 — 云不可用 / 超时 / 异常（fail-open 兜底 + 埋点）
- **WHEN** 分别处于 ① 离线（无 cloud 或 `isAvailable() === false`）、② `cloud.invoke` 返回 `{ ok: false, code: 'UNAVAILABLE' }`、③ `cloud.invoke` 超过 `secCheckTimeoutMs` 未返回、④ `cloud.invoke` 抛异常
- **THEN** 四种情形均走 **fail-open** 放行：`submitNickname` 返回 `{ status: 'saved', nickname: clean, fallback: true, reason }`，`meta.nickname` 成功落库，发出 `cloud:sec_check_fallback` 事件（且 `analytics.track` 收到同名埋点），无未处理拒绝与残留定时器

### Scenario 4: W1 边界 — 清洗截断 / 空串取消 / 并发防重入 / CRDT 合并
- **WHEN** 提交含换行控制符与超 16 字的文本（如 `'  \n测试昵称12345678901234567890  '`）、或纯空白串、或上一笔 `submitNickname` 尚在途时再次调用、或双端 `mergeBeadsMeta`（一侧空一侧非空 / 双侧非空）
- **THEN** 控制符被清洗且截断为 ≤16 字符；纯空白返回 `status: 'empty'` 不调云；并发调用返回 `status: 'busy'` 不重入；`mergeBeadsMeta` 较新非空优先且空侧不覆盖非空侧；老版 v3 存档缺失 `nickname` 经 `normalizeBeadsMeta` 安全补 `''` 零数据丢失

### Scenario 5: W2 公告入口与面板 — 空表隐藏 / 非空渲染 / 10 条上限保序 / 金样零漂移
- **WHEN** ① `announcements` 为空（默认离线态）时渲染主菜单；② 远端下发 12 条公告且开关未关闭时渲染主菜单并点击左侧「公告」纸钮
- **THEN** ① 空表时主菜单不画「公告」纸钮、点击该热区无响应，`ui-golden.test.ts` **13/13 全绿零漂移**；② 非空时左侧纸钮可见，点击打开 `'announcements'` 统一模版弹窗，严格保序渲染前 10 条（不按 `date` 重排），点击「知道了」/ ✕ / 牌外正常关闭

### Scenario 6: W3 远端开关消费 — 三态（true / false / 缺省）与热关闭
- **WHEN** 存在有效公告数据时，`remoteConfig` 分别为 ① `{}`（缺省）、② `{ features: { announcements: true } }`、③ `{ features: { announcements: false } }`、④ `{ features: { announcements: 'false' } }`（脏类型），以及在公告弹窗已打开时远端回调下发 `{ features: { announcements: false } }`
- **THEN** ①②④ 下 `announcementsEnabled === true` 且 `announcementsVisible === true`；③ 下 `announcementsEnabled === false` 且 `announcementsVisible === false`（主菜单入口隐藏、点击无响应）；弹窗打开态收到 `false` 时自动关闭弹窗；`update`/`step` 全程零新增云调用
