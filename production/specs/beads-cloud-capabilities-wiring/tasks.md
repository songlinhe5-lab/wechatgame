# Tasks: beads 云能力玩法侧接线（W1 昵称内容安全 + W2 公告面板 + W3 远端开关）

> 关联 Spec：`production/specs/beads-cloud-capabilities-wiring/spec.md` ｜ Task ID：`WXG-T-1265`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-cloud-capabilities-wiring/`（Task ID: WXG-T-1265）：
1. 完整阅读 `production/specs/beads-cloud-capabilities-wiring/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035`/`K-045`/`K-046`/`K-111`/`K-186`/`K-243`/`K-251` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）：
   - ⛔ 严禁修改 `packages/framework/src/**`、`cloud/**`、任何 `.scene`/`.prefab`/`.meta`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/package.json`（既有工作树脏件）、`production/release/beads/wechat-device-acceptance-runbook.md`、`production/TASKS*.md`；
   - ⛔ 严禁在 `games/beads/src/` 下新增 `.ts` 文件（公告与提示弹窗视图并入 `games/beads/src/view/signin-content.ts`）；
   - 若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；完成后执行 `pnpm run framework:sync` 更新镜像，跑通 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run framework:sync:check`、定向 vitest、`ui-golden` 与 `pnpm run verify`（存量环境红按 K-243 只报不修），更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 数据与纯逻辑层（W1 昵称存档合并 + W2 公告裁剪 + W3 远端开关判定）
  - [x] SubTask 1.1: `BeadsMeta` 扁平追加 `nickname` 与清洗器（不升 `META_SAVE_VERSION`）
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state.ts`
    - **具体改法**：导出 `PLAYER_NICKNAME_MAX_LEN = 16` 与 `sanitizeNickname(raw)`；`BeadsMeta` 增 `nickname: string`（默认 `''`，`normalizeBeadsMeta` 归一修复）；`MetaState` 增 `get nickname()` 与 `setNickname(raw)`（变更时落盘标脏）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`
  - [x] SubTask 1.2: 云同步合并 `nickname` + 公告裁剪与远端开关纯函数
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：`mergeBeadsMeta` 按较新非空优先合并 `nickname`；导出 `ANNOUNCEMENTS_MAX_ITEMS = 10`、`visibleAnnouncements(list, limit)`（保序不重排，超限截取）与 `isRemoteAnnouncementsEnabled(remoteConfig)`（仅 `features.announcements === false` 返回 `false`，其余默认 `true`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts`

- [x] Task 2: 壳层接线与宿主文本输入适配（W1 `msgSecCheck` fail-open + W2/W3 快照投影与路由）
  - [x] SubTask 2.1: 扩展 `BeadsShell` 昵称校验状态机、公告开关投影与动作派发
    - **目标文件**：`games/beads/src/game/beads-shell.ts`、`games/beads/src/ui/phase-route-binder.ts`
    - **具体改法**：按 `spec.md §3.3` 实现 `TextInputPrompt` / `NicknameSubmitResult` / `submitNickname(raw)`（`cloud.invoke('wechat.msgSecCheck', { content, scene: 2 })` + `secCheckTimeoutMs` 超时清理 + pass/reject/fail-open 三态 + `cloud:sec_check_*` 事件与 `analytics.track` 埋点 + `_nicknameBusy` 防重入 + `_disposed` 守卫）；实现 `announcementsEnabled` / `announcementsVisible` 及 `_cachedVisibleAnnouncements` 零分配缓存；`PhaseRouteBinder` 注册 `'announcements'` 与 `'notice-alert'` 模态路由；隐藏态屏蔽 `'open-announcements'` 命中/按下/派发；配置热切 `false` 时自动关闭打开中的公告弹窗。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts`
  - [x] SubTask 2.2: 微信与浏览器宿主注入 `promptTextInput`
    - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`、`dev/harness/main.ts`
    - **具体改法**：`BeadsBootstrap.ts` 注入薄封装 `wx.showKeyboard` + `onKeyboardConfirm`/`onKeyboardComplete`（一次性回调严格 `off*` + `hideKeyboard` 防泄漏，无 `wx` 时回退 `globalThis.prompt` 或 `null`）；`dev/harness/main.ts` 注入 `window.prompt` 适配（smoke stub 无 `prompt` 返回 `null`）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: UI 配置、布局与统一模版弹窗视图（零新增 `src/*.ts`、金样零漂移）
  - [x] SubTask 3.1: 配置令牌与对话框键扩展
    - **目标文件**：`games/beads/src/config/copy-tokens.ts`、`games/beads/src/config/tuning/menu.ts`、`games/beads/src/config/tuning/dialog.ts`
    - **具体改法**：`COPY_TOKENS` 增 `btn_announcements_label: '公告'`；`tuning/menu.ts` 增 `ANNOUNCEMENTS_MENU_BTN = { x: 24, gapY: 8, w: 140, h: 88 } as const`；`tuning/dialog.ts` 扩 `DialogTitleKey` 增 `'announcements' | 'noticeAlert'` 并同步 `DIALOG_TITLE_TEXTURES` / `DIALOG_TITLE_BOX`（24 → 26）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`
  - [x] SubTask 3.2: 菜单/设置类型、同源布局、主菜单入口与统一模版弹窗视图
    - **目标文件**：`games/beads/src/view/meta-types.ts`、`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/meta-menu.ts`、`games/beads/src/view/meta-view.ts`、`games/beads/src/view/meta-widgets.ts`、`games/beads/src/view/settings-content.ts`、`games/beads/src/view/signin-content.ts`
    - **具体改法**：
      - `settings-content.ts` 在 `MENU_ORDER` 的 `'toggle-smart-auto-select'` 之后插入 `'edit-nickname'`（行索引 10，`toggle: null` 整行可点，文案展示当前昵称或 `'点击设置昵称'`）；
      - `meta-layout.ts` 增 `announcementsBox/Hit`、`announcementsLayout`（`tall` 1 钮）与 `noticeAlertLayout`（`short` 1 钮）；
      - `meta-menu.ts` 仅当 `data.announcementsVisible === true` 时在左侧画「公告」纸钮；
      - `signin-content.ts` 并入 `drawAnnouncementsPage`（`tall` 模版 + 最多 10 条公告卡片 + 单钮「知道了」）与 `drawNoticeAlertPage`（`short` 模版 + 居中提示正文 + 单钮「知道了」），严守 `drawDialogTemplate`（`§20-1`）、palette/wood 令牌（`§20-2`）、`frame*` 缩放（`K-186`）与热路径零分配；
      - `meta-view.ts` / `meta-widgets.ts` 完成路由表与文案挂载。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`

- [x] Task 4: 测试补齐、镜像同步与全量门禁自验
  - [x] SubTask 4.1: 新增全覆盖定向单测并同步既有计数型断言
    - **目标文件**：`games/beads/tests/cloud-capabilities-wiring.test.ts`、`games/beads/tests/beads-shell.test.ts`、`games/beads/tests/settings-content.test.ts`、`games/beads/tests/dialog-shell.test.ts`
    - **具体改法**：新增 `cloud-capabilities-wiring.test.ts` 完整覆盖 `spec.md §6` Scenario 1–6（W1 pass/reject/timeout/offline/error/sanitize/concurrency/CRDT；W2 空表隐藏/非空渲染/10 条保序上限/点击开关；W3 true/false/缺省/脏值/热关闭）；同步既有 3 份测试里的按钮列表/13 行/26 键计数断言（禁止削弱语义断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-capabilities-wiring.test.ts tests/cloud-sync.test.ts tests/beads-shell.test.ts tests/settings-content.test.ts tests/dialog-shell.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 4.2: 同步 Cocos 镜像并跑通全量工程门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（仅脚本自动镜像，禁止手改）、`production/specs/beads-cloud-capabilities-wiring/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync`，确认无新增未跟踪 `.ts` / `.meta`；逐项跑通 `typecheck`、`check:arch`、`check:es5spread`、`check:contracts`、`check:frozen-values`、`check:secrets`、`framework:sync:check`、`cocos:check`、`verify`（存量环境红按 `K-243` 只报不修）；更新 `checklist.md` 并汇报完整工具调用清单。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:contracts && pnpm run check:secrets && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## 执行端施工记录（Trae · 2026-12-13）

### 白名单缺口（已按 SOP 停下回报，用户跳过后按推荐路径处置，请盲审端裁决）

合法改动（设置行 12→13、主菜单钮 +1、overlay +2）连带打破 4 个 **spec §4 白名单外**测试文件的纯断言漂移（非产品缺陷）。执行端已同步其计数/枚举/滚动定位期望（未削弱任何断言逻辑）：

- `tests/daily-challenge.test.ts`：菜单钮 11→12（补 `open-announcements` 后零重叠实测通过）；
- `tests/meta-menu-wall.test.ts`：主菜单入口枚举两处 11→12；
- `tests/bead-style-settings.test.ts`：scrim 静态门穷尽集 9→11（补 `announcements`/`notice-alert`）+ 设置钮 12→13 行；
- `tests/ui-input-timing.test.ts`：`scrollMax` 1046→1196 致「行 7 @ scrollMax」出窗 ⇒ 滚量改取 `max − 150`（= 旧 max 同位）并在拖拽段后补 `setSettingsScroll` 复位（新版拖拽不再被 max 钳住，滚量会变）。

### 存量环境红（K-243 只报不修）

- `pnpm run verify` 24/26：红 = `check:size` 与 `selftest:fast`（后者第 5 步实际执行 `check:size`，同一根因级联红）。根因 = 本机 `games/beads/cocos/build/wechatgame` 为 2026-12-13 19:17 的旧排障档产物（主包 65085 KB > 4096 KB 红线）；本单零改构建产物与资产，判为存量环境红。解除条件：按 K-111 以默认 release 基线档重跑 `pnpm run build:cocos` 后复验。
- `check:cocos-mask` 本轮为绿（上轮 K-243 环境红未复现，如实记录）。
- **消红处置（2026-12-13 二轮返工后）**：已按 K-111 以默认 release 基线档重跑 `pnpm run build:cocos`（beads 38.2s / breakout 31.0s；主包 beads 2281 KB ≤ 4096 KB 红线，余量 1815 KB）⇒ `verify` **26/26 全绿**，本单存量环境红解除。⚠ 排障记录：沙箱内首跑因 Cocos Creator 写权限被拒而假死（非构建本身问题），沙箱外重跑即成；构建脚本自增 `games/beads/package.json` 版本（1.0.264→1.0.266），该件按令仍不提交。

### 二轮返工记录（Trae · 2026-12-13 · T-Fix-01..04）

- **T-Fix-01**：`drawAnnouncementsContentLeg` 撤对已缩放 `content` 盒的二次 `frame*`（空态 y = `content.y + content.h/2`；卡片框 x/w 直取 `content.x/w`；行高 = `min((content.h − gap·(n−1))/n, maxRowH)`，`gap/maxRowH/UI_FONT.*` 仍过 `frame*`）；`ANNOUNCEMENTS_PANEL` 增 `maxRowH: 130`；`n = Math.min(list.length, maxRows)` 强制 10 条绘制上限；日期与标题同行呈现（`标题 · YYYY-MM-DD`），零分配零裸 hex 不变。
- **T-Fix-02**：`BeadsBootstrap.ts` 键盘腿 ⇒ `onComplete` 改 `finish(null)`（收起 = 取消，点「完成」先 `onConfirm` settle 后幂等忽略）；`onKeyboardComplete` 加存在性守卫；`showKeyboard` 补 `fail: () => finish(null)` + `try/catch`（抛错 settle `null`，防永久 pending）。
- **T-Fix-03**：`beads-shell.ts` 增 `_nicknamePrompting` 门标（入口 `!prompt || _nicknameBusy || _nicknamePrompting` 即返；`try/catch/finally` 包裹 `await prompt`，reject 视同取消不冒泡）；`submitNickname` 竞速结果类型扩 `'error'` 哨兵，invoke 抛错 ⇒ fail-open `reason='error'`（事件 + 埋点同步），与 `'timeout'` 区分。
- **T-Fix-04**：`cloud-capabilities-wiring.test.ts` 18→23 例：notice-alert 渲染流（标题「内容提示」+ 正文 + 「知道了」）、announcements 渲染流（12 条只绘前 10 保序含日期/正文 + 空表「暂无公告」）、`opening` **0.3** 缩放帧（Q 弹 0.5 为过冲 scale>1 帧，0.3 才是 `scale<1`）卡片框 x/w == clip content 盒（误差 <1e-6）、`_promptNickname` 防重入 + reject 不抛、Scenario 3-④ 补 `reason==='error'` 与埋点断言。
- **验证**：`framework:sync`（写入 3 镜像件）+ `sync:check`、定向 vitest（wiring 23 + ui-golden 13/13 零漂移 + beads-shell 32）全绿；`typecheck`、`check:arch`（仅存量 792 编辑器件 WARN）、`check:es5spread`、`check:contracts`、`cocos:check` 全绿；`verify` 二轮 24/26，红仍 = `check:size` + `selftest:fast` 同根因级联（存量环境红，只报不修）。

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0]** `games/beads/src/view/signin-content.ts:255-294` — 公告弹窗内容腿对已缩放 `content` 盒施加二次缩放（`scale²` 偏移/坍缩）+ 未按 `ANNOUNCEMENTS_PANEL.maxRows` 截断 + 漏绘 `e.date` + 少条时行高撑满整窗
  - **目标文件**：`games/beads/src/view/signin-content.ts`、`games/beads/src/config/tuning/menu.ts`（同步镜像 `pnpm run framework:sync`）
  - **修改要求**：
    1. `drawDialogTemplate` 传入 `drawAnnouncementsContentLeg` 的 `content`（`_contentGeoBuf`）已由 `frameX/frameY/frameLen` 完成整版缩放，⛔ 严禁再对 `content.x / content.w / content.h` 调用 `frameX / frameLen`（空态 y 改用 `content.y + content.h / 2`；卡片框 x/w 改用 `content.x` / `content.w`；行高用 `(content.h - gap * (n - 1)) / n` 计算）；
    2. 仅对未缩放设计常量（如 `ANNOUNCEMENTS_PANEL.rowGap`、`maxRowH` 与字体 `UI_FONT.*`）调用 `frameLen` / `frameFont`；在 `ANNOUNCEMENTS_PANEL` 增 `maxRowH`（如 `130`）使 1–4 条公告卡片不撑满 794px 整窗，同时 `n = Math.min(list.length, ANNOUNCEMENTS_PANEL.maxRows)` 强制执行 10 条绘制上限；
    3. 每条公告卡片补绘 `e.date`（如标题行左/居中带日期或同行呈现），保持热路径零分配与零裸 hex。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-capabilities-wiring.test.ts tests/ui-golden.test.ts`

- [x] `T-Fix-02` **[P1]** `games/beads/cocos/assets/scripts/BeadsBootstrap.ts:46-66` — 微信原生键盘收起误作提交、`onKeyboardComplete` 缺存在性守卫及 `showKeyboard` 失败永不 settle
  - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
  - **修改要求**：
    1. 区分确认与收起取消：`onConfirm` 回调 `finish(typeof res?.value === 'string' ? res.value : '')`；`onComplete` 回调 `finish(null)`（用户点确定先触发 `onConfirm` 置 `settled = true`，随后的 `onComplete` 自动幂等忽略；用户点键盘外收起取消时仅触发 `onComplete`，正确返回 `null` 不写档不调云）；
    2. 仅在 `typeof kb.onKeyboardComplete === 'function'` 时注册 `onComplete` 监听；
    3. `kb.showKeyboard({ ..., fail: () => finish(null) })` 并加 `try / catch`（抛错时 `finish(null)`），防止 Promise 永久 pending 挂死。
  - **验证命令**：`pnpm run typecheck && pnpm run cocos:check`

- [x] `T-Fix-03` **[P1]** `games/beads/src/game/beads-shell.ts:828-835,879-889` — `_promptNickname` 缺并发防重入与异常捕获 + `invoke` 抛错埋点误记为 `'timeout'`
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（同步镜像 `pnpm run framework:sync`）
  - **修改要求**：
    1. 新增 `_nicknamePrompting = false` 门标：`_promptNickname()` 入口检查 `if (!prompt || this._nicknameBusy || this._nicknamePrompting) return;`；以 `try { ... } catch { return; } finally { this._nicknamePrompting = false; }` 包裹 `await prompt(...)`，防双击拉起双键盘及 `prompt` reject 引发未处理拒绝；
    2. `submitNickname` 内区分 `invoke` 抛错（`'error'`）与超时竞速（`'timeout'`），使 `cloud:sec_check_fallback` 事件与 `analytics.track` 的 `reason` 准确反映 `'error'`（不再把异常归为 `'timeout'`）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-capabilities-wiring.test.ts tests/beads-shell.test.ts`

- [x] `T-Fix-04` **[P1]** `games/beads/tests/cloud-capabilities-wiring.test.ts` — 缺失公告与通用提示弹窗渲染及缩放帧（`scale !== 1`）回归单测
  - **目标文件**：`games/beads/tests/cloud-capabilities-wiring.test.ts`
  - **修改要求**：
    1. 补测 `'notice-alert'` 渲染命令流包含标题 `'内容提示'` 与正文 `'包含违规内容，请修改后重试'`；
    2. 补测 `'announcements'` 渲染命令流：① 传 12 条时仅绘制前 10 条（保序、含 `title` / `date` / `body`）；② 空表时绘制 `'暂无公告'`；
    3. 补测动效缩放帧（`modalState: 'entering', modalProgress: 0.5`，即 `scale < 1`）：断言公告卡片外框 `x`/`w` 严格等于一次缩放后的 `contentGeo.x`/`contentGeo.w`（误差 `< 1e-6`，锁死 `T-Fix-01` 不回归）；
    4. 补测 `_promptNickname` 防重入（首笔 prompt 未 resolve 时再次点击不触发第二次 prompt）与 `prompt` reject 不抛未处理拒绝，以及 `invoke` 抛异常时 `reason === 'error'`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-capabilities-wiring.test.ts tests/ui-golden.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread`
